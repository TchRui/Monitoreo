"use client"

import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart } from "recharts"
import { Badge } from "@/components/ui/badge"
import { TrendingUp, Activity } from "lucide-react"
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog"
import { useState, useEffect } from "react"

interface CountryChartProps {
  data: Array<{ time: string; count: number }>
  countryCode: string
  period: number
  deltaExecution?: number
  lastOrderCount: number
  lastUpdate: Date
  deltaAlert?: boolean
  orderAlert?: boolean
}

const COUNTRY_COLORS = {
  MX: "#eab308", // yellow
  CO: "#3b82f6", // blue
  PE: "#f59e0b", // amber
  EC: "#ef4444", // red
  PA: "#8b5cf6", // violet
  HN: "#06b6d4", // cyan
  SV: "#f97316", // orange
}

const COUNTRY_FLAGS = {
  MX: "🇲🇽",
  CO: "🇨🇴",
  PE: "🇵🇪",
  EC: "🇪🇨",
  PA: "🇵🇦",
  HN: "🇭🇳",
  SV: "🇸🇻",
}

function formatDateTime(timestamp: number, countryCode: string) {
  const date = new Date(timestamp)

  const tzMap: Record<string, string> = {
    MX: "America/Mexico_City",
    CO: "America/Bogota",
    PE: "America/Mexico_City",
    EC: "America/Mexico_City",
    PA: "America/Mexico_City",
    HN: "America/Mexico_City",
    SV: "America/Mexico_City",
  }

  const timeZone = tzMap[countryCode] || "UTC"
  const parts = new Intl.DateTimeFormat("es-ES", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date)

  const get = (type: string) => parts.find((p) => p.type === type)?.value || ""
  const day = get("day")
  const month = get("month")
  const year = get("year")
  const hour = get("hour")
  const minute = get("minute")
  const second = get("second")

  return `${day}-${month}-${year} ${hour}-${minute}-${second}`
}

function generateExtendedData(baseData: Array<{ time: string; count: number }>, countryCode: string) {
  if (baseData.length === 0) return []

  const extendedData = []
  const now = new Date()

  // Generar 30 puntos de datos para el modal (vs 7 originales)
  for (let i = 29; i >= 0; i--) {
    const time = new Date(now.getTime() - i * 2 * 60 * 1000) // cada 2 minutos
    const timeStr = time.toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
    })

    // Generar datos simulados basados en el país
    const baseCount = Math.floor(Math.random() * 50) + 10
    const countryMultiplier =
      {
        MX: 2.5,
        CO: 2.0,
        PE: 1.8,
        EC: 1.5,
        PA: 1.2,
        HN: 1.0,
        SV: 0.8,
      }[countryCode] || 1.0

    extendedData.push({
      time: timeStr,
      count: Math.floor(baseCount * countryMultiplier),
    })
  }

  return extendedData
}

export function CountryChart({
  data,
  countryCode,
  period,
  deltaExecution,
  lastOrderCount,
  lastUpdate,
  deltaAlert,
  orderAlert,
}: CountryChartProps) {
  const color = COUNTRY_COLORS[countryCode as keyof typeof COUNTRY_COLORS] || "#6b7280"
  const flag = COUNTRY_FLAGS[countryCode as keyof typeof COUNTRY_FLAGS] || "🏳️"

  const [extendedData, setExtendedData] = useState<Array<{ time: string; count: number }>>([])

  const safeData = Array.isArray(data) ? data : []

  useEffect(() => {
    setExtendedData(generateExtendedData(safeData, countryCode))
  }, [safeData, countryCode])

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-card/95 border border-border rounded-lg p-3 shadow-xl backdrop-blur-md">
          <p className="text-sm font-medium flex items-center gap-2 mb-1">
            <span className="text-lg">{flag}</span>
            <span className="text-muted-foreground">Hora:</span>
            <span className="font-mono">{label}</span>
          </p>
          <p className="text-sm font-semibold flex items-center gap-2">
            <span className="inline-block w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
            <span>Órdenes:</span>
            <span className="font-mono" style={{ color }}>
              {payload[0].value}
            </span>
          </p>
        </div>
      )
    }
    return null
  }

  const renderChart = (isModal = false) => {
    const chartData = isModal ? extendedData : safeData
    const yAxisTicks = isModal ? 10 : 4 // Más ticks en el modal

    return (
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 5, right: 5, left: isModal ? 0 : -25, bottom: 5 }}>
          <defs>
            <linearGradient id={`gradient-${countryCode}${isModal ? "-modal" : ""}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.4} />
              <stop offset="50%" stopColor={color} stopOpacity={0.2} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
            <filter id={`glow-${countryCode}${isModal ? "-modal" : ""}`}>
              <feGaussianBlur stdDeviation="3" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <CartesianGrid strokeDasharray="2 2" stroke="hsl(var(--muted-foreground))" opacity={0.6} />
          <XAxis
            dataKey="time"
            stroke="hsl(var(--foreground))"
            fontSize={isModal ? 14 : 12}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "hsl(var(--foreground))" }}
            angle={isModal ? -45 : 0}
            textAnchor={isModal ? "end" : "middle"}
            height={isModal ? 80 : 30}
          />
          <YAxis
            stroke="hsl(var(--foreground))"
            fontSize={isModal ? 14 : 12}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "hsl(var(--foreground))" }}
            tickCount={yAxisTicks}
          />
          <Tooltip content={<CustomTooltip />} />
          <Area
            type="monotone"
            dataKey="count"
            stroke={color}
            strokeWidth={isModal ? 3 : 2.5}
            fill={`url(#gradient-${countryCode}${isModal ? "-modal" : ""})`}
            dot={{ fill: color, strokeWidth: 2, r: isModal ? 5 : 4 }}
            activeDot={{
              r: isModal ? 8 : 6,
              stroke: color,
              strokeWidth: 3,
              fill: "white",
              filter: `url(#glow-${countryCode}${isModal ? "-modal" : ""})`,
            }}
          />
        </AreaChart>
      </ResponsiveContainer>
    )
  }

  return (
    <div className="space-y-4">
      <Dialog>
        <DialogTrigger asChild>
          <div className="cursor-pointer hover:bg-muted/20 transition-colors rounded-lg p-2 -m-2">
            <div className="h-48 w-full relative">
              {safeData.length === 0 && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-center space-y-2">
                    <div className="animate-pulse-glow text-2xl">{flag}</div>
                    <p className="text-sm text-muted-foreground">Cargando datos...</p>
                  </div>
                </div>
              )}
              {renderChart(false)}
            </div>

            <div className="bg-muted/20 dark:bg-muted/30 rounded-lg p-3 space-y-2 mt-4">
              <div className="flex justify-between items-center text-sm">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">Última ejecución:</span>
                  <Badge
                    variant="outline"
                    className={`font-mono text-xs font-bold ${
                      orderAlert ? "bg-destructive/10 text-destructive border-destructive/20" : ""
                    }`}
                  >
                    {lastOrderCount}
                  </Badge>
                </div>

                {deltaExecution && (
                  <div className="flex items-center gap-2 text-xs">
                    <TrendingUp className={`h-3 w-3 ${deltaAlert ? "text-destructive" : "text-blue-500"}`} />
                    <span className="text-muted-foreground">Delta:</span>
                    <Badge
                      variant="outline"
                      className={`font-mono text-xs ${
                        deltaAlert
                          ? "bg-destructive/10 text-destructive border-destructive/20"
                          : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                      }`}
                    >
                      {formatDateTime(deltaExecution, countryCode)}
                    </Badge>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse"></div>
                  <span className="font-mono text-xs text-muted-foreground">
                    {lastUpdate.toLocaleTimeString("es-ES")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </DialogTrigger>

        <DialogContent className="max-w-6xl w-[95vw] max-h-[90vh]">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="text-3xl">{flag}</span>
              <div>
                <h3 className="text-xl font-bold">Detalle {countryCode}</h3>
                <p className="text-sm text-muted-foreground">Vista extendida - Últimos 30 registros</p>
              </div>
            </div>

            <div className="h-[60vh] w-full">{renderChart(true)}</div>

            <div className="bg-muted/20 dark:bg-muted/30 rounded-lg p-4 space-y-3">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <Activity className="h-5 w-5 text-muted-foreground" />
                  <span className="text-muted-foreground font-medium">Última ejecución:</span>
                  <Badge
                    variant="outline"
                    className={`font-mono text-sm font-bold px-3 py-1 ${
                      orderAlert ? "bg-destructive/10 text-destructive border-destructive/20" : ""
                    }`}
                  >
                    {lastOrderCount}
                  </Badge>
                </div>

                {deltaExecution && (
                  <div className="flex items-center gap-3">
                    <TrendingUp className={`h-5 w-5 ${deltaAlert ? "text-destructive" : "text-blue-500"}`} />
                    <span className="text-muted-foreground font-medium">Delta Execution:</span>
                    <Badge
                      variant="outline"
                      className={`font-mono text-sm px-3 py-1 ${
                        deltaAlert
                          ? "bg-destructive/10 text-destructive border-destructive/20"
                          : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                      }`}
                    >
                      {formatDateTime(deltaExecution, countryCode)}
                    </Badge>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <div className="w-3 h-3 bg-yellow-500 rounded-full animate-pulse"></div>
                  <span className="text-muted-foreground font-medium">Última actualización:</span>
                  <span className="font-mono text-sm">{lastUpdate.toLocaleTimeString("es-ES")}</span>
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
