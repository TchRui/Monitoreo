import { NextResponse } from "next/server"
import { Pool } from "pg"

export const runtime = "nodejs"

// Cache pools por país para reutilizar conexiones
const pools: Record<string, Pool> = {}

// Mapear códigos de país a esquemas
const SCHEMAS: Record<string, string> = {
  MX: "abmexico",
  CO: "abcolombia",
  PE: "abperu",
  EC: "abecuador",
}

function getSSLConfig(connectionString?: string) {
  const mode = (process.env.PGSSLMODE || "").toLowerCase()
  if (mode === "disable") return false as const

  // Respetar banderas explícitas en el connection string
  const cs = (connectionString || "").toLowerCase()
  if (cs.includes("sslmode=disable") || cs.includes("ssl=false")) return false as const

  // Si PGSSLMODE exige cifrado, habilitar SSL (no validamos CA)
  if (["require", "verify-ca", "verify-full"].includes(mode)) {
    return { rejectUnauthorized: false } as const
  }

  // Activar SSL por defecto para hosts no locales o en producción
  const isLocal = /localhost|127\.0\.0\.1/.test(cs)
  if (!isLocal || process.env.NODE_ENV === "production") {
    return { rejectUnauthorized: false } as const
  }

  return false as const
}

function getPool(countryCode: string): Pool {
  if (pools[countryCode]) return pools[countryCode]

  const envVar = `DB_${countryCode}`
  const connectionString = process.env[envVar]
  if (!connectionString) {
    throw new Error(`Missing ${envVar} environment variable`)
  }

  const ssl = getSSLConfig(connectionString)
  const pool = new Pool({ connectionString, ssl })
  pools[countryCode] = pool
  return pool
}

export async function GET(request: Request, context: { params: Promise<{ country: string }> }) {
  const { country } = await context.params
  const code = country.toUpperCase()

  const schema = SCHEMAS[code]
  if (!schema) {
    return NextResponse.json({ error: "Unsupported country" }, { status: 400 })
  }

  let pool: Pool
  try {
    pool = getPool(code)
  } catch (err: any) {
    console.error(`Failed to initialize pool for ${code}:`, err?.message || err)
    return NextResponse.json({ error: "Database connection not configured" }, { status: 500 })
  }

  // Devolver milisegundos (ms) para mantener contrato con el frontend
  let query = ""
  switch (code) {
    case "MX":
      query = `
        select execution_time
        from ${schema}.delta_executions
      `
      break
    case "CO":
    case "PE":
    case "EC":
      query = `
        SELECT execution_time AT TIME ZONE 'America/Mexico_City' AS execution_time
        FROM   ${schema}.delta_executions
        WHERE  methodname = 'get-pending-orders';
      `
      break
    default:
      return NextResponse.json({ error: "Unsupported country" }, { status: 400 })
  }

  try {
    const { rows } = await pool.query(query)
    const row = rows[0]
    const value = row ? Number(row.execution_time) : null

    return NextResponse.json({ execution_time: Number.isFinite(value) ? value : null }, { status: 200 })
  } catch (error: any) {
    console.error(`Failed to fetch ${code} delta execution`, {
      code: error?.code,
      msg: error?.message,
    })
    return NextResponse.json({ error: "Query failed" }, { status: 500 })
  }
}

