import { NextResponse } from "next/server";
import { Pool } from "pg";
export const runtime = "nodejs";

// Cache pools per country to avoid reconnecting on each request
const pools: Record<string, Pool> = {};

const SCHEMAS: Record<string, string> = {
  MX: "abmexico",
  CO: "abcolombia",
  PE: "abperu",
  EC: "abecuador",
  PA: "abpanama",
  HN: "abhonduras",
  SV: "absalvador",
};

function getPool(code: string): Pool {
  if (!pools[code]) {
    const connectionString = process.env[`DB_${code}`];
    if (!connectionString) {
      throw new Error(`Missing DB_${code} environment variable`);
    }
    pools[code] = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
    });
  }
  return pools[code];
}

export async function GET(
  request: Request,
  context: { params: Promise<{ country: string }> }
) {
  const { country } = await context.params;
  const code = country.toUpperCase();
  const schema = SCHEMAS[code];
  if (!schema) {
    return NextResponse.json({ error: "Unsupported country" }, { status: 400 });
  }

  let pool: Pool;
  try {
    pool = getPool(code);
  } catch (err: any) {
    console.error(`Failed to initialize pool for ${code}`, err.message);
    return NextResponse.json([], { status: 500 });
  }

  const ORDERS_QUERY = `
    SELECT
      date_trunc('minute', placementdate - INTERVAL '6 hours') AS minute,
      COUNT(*) AS orders_count
    FROM ${schema}.t_order
    WHERE placementdate >= now()::date
    GROUP BY minute
    ORDER BY minute DESC
    LIMIT 7;`;

  try {
    const { rows } = await pool.query(ORDERS_QUERY);
    const data = rows
      .map((row: any) => ({
        time: new Date(row.minute).toLocaleTimeString("es-ES", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        count: Number(row.orders_count),
      }))
      .reverse();

    return NextResponse.json(data);
  } catch (error: any) {
    console.error(`Failed to fetch ${code} orders`, {
      code: error.code,
      msg: error.message,
    });
    return NextResponse.json([], { status: 500 });
  }
}
