"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Settings, AlertTriangle, Clock, Activity, TrendingUp, BarChart3, Wifi, WifiOff, RefreshCw } from "lucide-react"
import { CountryChart } from "@/components/country-chart"
import { ConfigPanel } from "@/components/config-panel"
import { ThemeToggle } from "@/components/theme-toggle"

const COUNTRIES = [
  { code: "MX", name: "México", hasDelta: true, flag: "🇲🇽" },
  { code: "CO", name: "Colombia", hasDelta: true, flag: "🇨🇴" },
  { code: "PE", name: "Perú", hasDelta: true, flag: "🇵🇪" },
  { code: "EC", name: "Ecuador", hasDelta: true, flag: "🇪🇨" },
  { code: "PA", name: "Panamá", hasDelta: false, flag: "🇵🇦" },
  { code: "HN", name: "Honduras", hasDelta: false, flag: "🇭🇳" },
  { code: "SV", name: "El Salvador", hasDelta: false, flag: "🇸🇻" },
]

// Umbral mínimo de órdenes para activar alerta
const ORDER_RANGE_THRESHOLD = 3
const DELTA_STALE_THRESHOLD_MS = 3 * 60 * 1000
const MAX_RETRY_ATTEMPTS = 3
const RETRY_DELAY_MS = 2000

interface CountryData {
  code: string
  orders: Array<{ time: string; count: number }>
  deltaExecution?: number
  lastUpdate: Date
  period: number
  alerts: string[]
  connectionStatus: "connected" | "error" | "retrying"
  retryCount: number
  lastSuccessfulFetch?: Date
}

export default function OrderMonitoringDashboard() {
  const [countriesData, setCountriesData] = useState<Record<string, CountryData>>({})
  const [showConfig, setShowConfig] = useState(false)
  const [globalAlerts, setGlobalAlerts] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [globalConnectionStatus, setGlobalConnectionStatus] = useState<"connected" | "partial" | "offline">("connected")

  const totalOrders = useMemo(() => {
    return Object.values(countriesData).reduce((total, data) => {
      const lastCount = data.orders.length ? data.orders[data.orders.length - 1].count : 0
      return total + lastCount
    }, 0)
  }, [countriesData])

  const activeCountries = useMemo(() => {
    return Object.values(countriesData).filter(
      (data) => data.orders.length > 0 && data.orders[data.orders.length - 1].count > 0,
    ).length
  }, [countriesData])

  const connectionStats = useMemo(() => {
    const statuses = Object.values(countriesData).map((d) => d.connectionStatus)
    const connected = statuses.filter((s) => s === "connected").length
    const errors = statuses.filter((s) => s === "error").length
    const retrying = statuses.filter((s) => s === "retrying").length

    if (errors === statuses.length) return "offline"
    if (errors > 0 || retrying > 0) return "partial"
    return "connected"
  }, [countriesData])

  useEffect(() => {
    setGlobalConnectionStatus(connectionStats)
  }, [connectionStats])

  useEffect(() => {
    const initialData: Record<string, CountryData> = {}
    const now = new Date()

    COUNTRIES.forEach((country) => {
      initialData[country.code] = {
        code: country.code,
        orders: [],
        deltaExecution: undefined,
        lastUpdate: now,
        period: 1,
        alerts: [],
        connectionStatus: "connected",
        retryCount: 0,
        lastSuccessfulFetch: undefined,
      }
    })

    setCountriesData(initialData)
    setIsLoading(false)
  }, [])

  const fetchCountryData = useCallback(async (country: (typeof COUNTRIES)[0], isRetry = false) => {
    const countryCode = country.code

    if (isRetry) {
      setCountriesData((prev) => ({
        ...prev,
        [countryCode]: {
          ...prev[countryCode],
          connectionStatus: "retrying",
        },
      }))
    }

    try {
      const [ordersRes, deltaRes] = await Promise.all([
        fetch(`/api/orders/${country.code.toLowerCase()}`),
        country.hasDelta ? fetch(`/api/delta-executions/${country.code.toLowerCase()}`) : Promise.resolve(null),
      ])

      if (!ordersRes.ok) {
        throw new Error(`Orders API returned ${ordersRes.status}: ${ordersRes.statusText}`)
      }

      const orders = await ordersRes.json()

      let newDeltaExecution: number | undefined
      if (country.hasDelta && deltaRes) {
        if (deltaRes.ok) {
          try {
            const deltaJson = await deltaRes.json()
            if (deltaJson && typeof deltaJson.execution_time === "number") {
              newDeltaExecution = deltaJson.execution_time
            }
          } catch (e) {
            console.warn(`Error parsing ${country.code} delta execution:`, e)
          }
        } else {
          console.warn(`Delta API returned ${deltaRes.status} for ${country.code}`)
        }
      }

      setCountriesData((prev) => {
        const prevCountry = prev[country.code]
        const finalDelta = newDeltaExecution ?? prevCountry?.deltaExecution
        const counts = orders.map((o) => o.count)
        const alerts: string[] = []

        // Activar alerta cuando el último valor esté por debajo del umbral
        if (counts.length >= 1) {
          const last = counts[counts.length - 1]
          if (last < ORDER_RANGE_THRESHOLD) {
            alerts.push(`(${country.code}) rango de órdenes menor a ${ORDER_RANGE_THRESHOLD}`)
          }
        }
        if (finalDelta && Date.now() - finalDelta > DELTA_STALE_THRESHOLD_MS) {
          alerts.push(`(${country.code}) delta execution sin actualizar más de 3 minutos`)
        }

        const newState = {
          ...prev,
          [country.code]: {
            ...prevCountry,
            orders,
            deltaExecution: finalDelta,
            lastUpdate: new Date(),
            alerts,
            connectionStatus: "connected" as const,
            retryCount: 0,
            lastSuccessfulFetch: new Date(),
          },
        }

        const aggregatedAlerts = Object.values(newState).flatMap((c) => c.alerts)
        setGlobalAlerts(aggregatedAlerts)
        return newState
      })
    } catch (error) {
      console.error(`Error fetching ${country.code} data:`, error)

      setCountriesData((prev) => {
        const prevCountry = prev[countryCode]
        const newRetryCount = (prevCountry?.retryCount || 0) + 1

        if (newRetryCount >= MAX_RETRY_ATTEMPTS) {
          return {
            ...prev,
            [countryCode]: {
              ...prevCountry,
              orders: [], // Sin datos simulados, array vacío
              lastUpdate: new Date(),
              connectionStatus: "error" as const,
              retryCount: newRetryCount,
              alerts: [
                ...(prevCountry?.alerts || []),
                `(${countryCode}) Error de conexión - verificar configuración de base de datos`,
              ],
            },
          }
        }

        setTimeout(() => {
          fetchCountryData(country, true)
        }, RETRY_DELAY_MS * newRetryCount)

        return {
          ...prev,
          [country.code]: {
            ...prevCountry,
            connectionStatus: "retrying" as const,
            retryCount: newRetryCount,
          },
        }
      })
    }
  }, [])

  const retryAllConnections = useCallback(() => {
    COUNTRIES.forEach((country) => {
      const countryData = countriesData[country.code]
      if (countryData?.connectionStatus === "error") {
        setCountriesData((prev) => ({
          ...prev,
          [country.code]: {
            ...prev[country.code],
            retryCount: 0,
            connectionStatus: "retrying",
          },
        }))
        fetchCountryData(country, true)
      }
    })
  }, [countriesData, fetchCountryData])

  const periodsKey = COUNTRIES.map((c) => countriesData[c.code]?.period ?? 0).join("-")
  useEffect(() => {
    if (Object.keys(countriesData).length === 0) return

    const intervals: NodeJS.Timeout[] = []

    COUNTRIES.forEach((country) => {
      const period = countriesData[country.code]?.period ?? 1
      fetchCountryData(country)
      intervals.push(setInterval(() => fetchCountryData(country), period * 60 * 1000))
    })

    return () => intervals.forEach(clearInterval)
  }, [periodsKey, fetchCountryData])

  const updateCountryPeriod = useCallback((countryCode: string, period: number) => {
    setCountriesData((prev) => ({
      ...prev,
      [countryCode]: {
        ...prev[countryCode],
        period,
      },
    }))
  }, [])

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/20 flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="text-muted-foreground font-[family-name:var(--font-montserrat)]">Cargando dashboard...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/20">
      <div className="sticky top-0 z-50 glass border-b border-border/50 animate-fade-in backdrop-blur-xl">
        <div className="max-w-full mx-auto px-8 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-6">
              <div className="p-4 bg-gradient-to-br from-primary/20 via-primary/10 to-accent/10 rounded-2xl shadow-lg ring-1 ring-primary/10">
                <Activity className="h-8 w-8 text-primary drop-shadow-sm" />
              </div>
              <div className="space-y-1">
                <h1 className="text-3xl font-bold bg-gradient-to-r from-primary via-primary to-accent bg-clip-text text-transparent font-[family-name:var(--font-montserrat)] tracking-tight">
                  Dashboard MAZ
                </h1>
                <p className="text-sm text-muted-foreground flex items-center gap-2 font-medium">
                  {globalConnectionStatus === "connected" && <Wifi className="h-4 w-4 text-green-500 animate-pulse" />}
                  {globalConnectionStatus === "partial" && <Wifi className="h-4 w-4 text-yellow-500 animate-pulse" />}
                  {globalConnectionStatus === "offline" && <WifiOff className="h-4 w-4 text-red-500 animate-pulse" />}
                  {globalConnectionStatus === "connected" && "Monitoreo en tiempo real"}
                  {globalConnectionStatus === "partial" && "Conexión parcial"}
                  {globalConnectionStatus === "offline" && "Modo offline - datos simulados"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden sm:flex items-center gap-6 text-sm">
                <div className="flex items-center gap-3 px-4 py-2.5 bg-primary/10 text-primary-foreground rounded-xl border border-primary/20 shadow-sm">
                  <TrendingUp className="h-4 w-4" />
                  <div className="text-center">
                    <div className="font-bold text-lg font-[family-name:var(--font-montserrat)]">
                      {totalOrders.toLocaleString()}
                    </div>
                    <div className="text-xs opacity-75 font-medium">órdenes</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 px-4 py-2.5 bg-accent/10 text-accent-foreground rounded-xl border border-accent/20 shadow-sm">
                  <BarChart3 className="h-4 w-4" />
                  <div className="text-center">
                    <div className="font-bold text-lg font-[family-name:var(--font-montserrat)]">{activeCountries}</div>
                    <div className="text-xs opacity-75 font-medium">activos</div>
                  </div>
                </div>
              </div>
              {globalConnectionStatus !== "connected" && (
                <Button
                  variant="outline"
                  onClick={retryAllConnections}
                  className="flex items-center gap-2 hover:bg-primary/5 transition-all duration-300 hover:scale-105 px-4 py-2.5 rounded-xl border-border/50 shadow-sm font-medium bg-transparent"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span className="hidden sm:inline font-[family-name:var(--font-montserrat)]">Reintentar</span>
                </Button>
              )}
              <ThemeToggle />
              <Button
                variant="outline"
                onClick={() => setShowConfig(!showConfig)}
                className="flex items-center gap-2 hover:bg-primary/5 transition-all duration-300 hover:scale-105 px-4 py-2.5 rounded-xl border-border/50 shadow-sm font-medium"
              >
                <Settings className="h-4 w-4" />
                <span className="hidden sm:inline font-[family-name:var(--font-montserrat)]">Configuración</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-full mx-auto p-8 space-y-8">
        {globalConnectionStatus === "offline" && (
          <Alert className="glass border-destructive/20 shadow-lg animate-slide-up">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription className="font-medium">
              <div className="space-y-2">
                <p>
                  <strong>Error de conexión a base de datos</strong>
                </p>
                <p>
                  Para que el dashboard funcione correctamente, necesitas configurar las siguientes variables de entorno
                  en Project Settings:
                </p>
                <ul className="list-disc list-inside space-y-1 text-sm">
                  <li>
                    <code>DB_MX</code> - Conexión a base de datos de México
                  </li>
                  <li>
                    <code>DB_CO</code> - Conexión a base de datos de Colombia
                  </li>
                  <li>
                    <code>DB_PE</code> - Conexión a base de datos de Perú
                  </li>
                  <li>
                    <code>DB_EC</code> - Conexión a base de datos de Ecuador
                  </li>
                  <li>
                    <code>DB_PA</code> - Conexión a base de datos de Panamá
                  </li>
                  <li>
                    <code>DB_HN</code> - Conexión a base de datos de Honduras
                  </li>
                  <li>
                    <code>DB_SV</code> - Conexión a base de datos de El Salvador
                  </li>
                </ul>
                <p className="text-xs">Cada variable debe contener la cadena de conexión PostgreSQL completa.</p>
              </div>
            </AlertDescription>
          </Alert>
        )}

        {globalAlerts.length > 0 && (
          <div className="space-y-3 animate-slide-up">
            {globalAlerts.map((alert, index) => (
              <Alert key={index} variant="destructive" className="glass border-destructive/20 shadow-lg">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="font-medium">{alert}</AlertDescription>
              </Alert>
            ))}
          </div>
        )}

        {showConfig && (
          <div className="animate-slide-up">
            <ConfigPanel
              countries={COUNTRIES}
              countriesData={countriesData}
              onUpdatePeriod={updateCountryPeriod}
              onClose={() => setShowConfig(false)}
            />
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4 animate-fade-in">
          {COUNTRIES.map((country, index) => {
            const data = countriesData[country.code]
            if (!data) return null
            const counts = data.orders.map((o) => o.count)
            const last = counts.length ? counts[counts.length - 1] : 0
            const isActive = last > 0
            const orderAlert = data.alerts.some((a) => a.includes("rango de órdenes"))

            return (
              <Card
                key={country.code}
                className={`glass hover:shadow-xl transition-all duration-300 hover:scale-105 border-0 animate-scale-in card-hover ${
                  data.connectionStatus === "error"
                    ? "ring-2 ring-red-500/20"
                    : data.connectionStatus === "retrying"
                      ? "ring-2 ring-yellow-500/20"
                      : ""
                }`}
                style={{ animationDelay: `${index * 50}ms` }}
              >
                <CardContent className="p-4 text-center space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-sm text-muted-foreground font-bold font-[family-name:var(--font-montserrat)] tracking-wide">
                      {country.code}
                    </div>
                    {data.connectionStatus === "retrying" && (
                      <RefreshCw className="h-3 w-3 text-yellow-500 animate-spin" />
                    )}
                    {data.connectionStatus === "error" && <WifiOff className="h-3 w-3 text-red-500" />}
                  </div>
                  <div
                    className={`text-2xl font-black font-[family-name:var(--font-montserrat)] tracking-tight ${
                      orderAlert ? "text-destructive" : isActive ? "text-primary" : "text-muted-foreground"
                    }`}
                  >
                    {last.toLocaleString()}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-8">
          {COUNTRIES.map((country, index) => {
            const data = countriesData[country.code]
            if (!data) return null

            return (
              <Card
                key={country.code}
                className={`glass border-0 shadow-xl hover:shadow-2xl transition-all duration-500 hover:scale-[1.02] animate-slide-up group card-hover ${
                  data.connectionStatus === "error"
                    ? "ring-2 ring-red-500/20"
                    : data.connectionStatus === "retrying"
                      ? "ring-2 ring-yellow-500/20"
                      : ""
                }`}
                style={{ animationDelay: `${index * 100}ms` }}
              >
                <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-xl"></div>

                <CardHeader className="pb-4 relative">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-xl font-semibold flex items-center gap-4 font-[family-name:var(--font-montserrat)]">
                      <span className="text-3xl filter drop-shadow-sm">{country.flag}</span>
                      <div>
                        <div className="text-foreground tracking-tight">{country.name}</div>
                        <div className="text-sm text-muted-foreground font-normal opacity-75">({country.code})</div>
                      </div>
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="secondary"
                        className="text-xs bg-primary/10 text-primary-foreground border-primary/20 hover:bg-primary/20 transition-colors px-3 py-1 rounded-lg font-medium font-[family-name:var(--font-montserrat)]"
                      >
                        <Clock className="h-3 w-3 mr-1.5" />
                        {data.period}min
                      </Badge>
                      {data.connectionStatus === "retrying" && (
                        <Badge variant="outline" className="text-xs text-yellow-600 border-yellow-200">
                          <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
                          Reintentando
                        </Badge>
                      )}
                      {data.connectionStatus === "error" && (
                        <Badge variant="destructive" className="text-xs">
                          <WifiOff className="h-3 w-3 mr-1" />
                          Sin conexión
                        </Badge>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="relative">
                  <CountryChart
                    data={data.orders}
                    countryCode={country.code}
                    period={data.period}
                    deltaExecution={country.hasDelta ? data.deltaExecution : undefined}
                    lastOrderCount={data.orders.length ? data.orders[data.orders.length - 1].count : 0}
                    lastUpdate={data.lastUpdate}
                    deltaAlert={data.alerts.some((a) => a.includes("delta execution"))}
                    orderAlert={data.alerts.some((a) => a.includes("rango de órdenes"))}
                  />
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    </div>
  )
}
