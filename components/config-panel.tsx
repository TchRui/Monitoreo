"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { X, Settings, Clock, Zap } from "lucide-react"
import { useState } from "react"

interface Country {
  code: string
  name: string
  hasDelta: boolean
  flag: string
}

interface CountryData {
  code: string
  orders: Array<{ time: string; count: number }>
  deltaExecution?: number
  lastUpdate: Date
  period: number
  alerts: string[]
}

interface ConfigPanelProps {
  countries: Country[]
  countriesData: Record<string, CountryData>
  onUpdatePeriod: (countryCode: string, period: number) => void
  onClose: () => void
}

export function ConfigPanel({ countries, countriesData, onUpdatePeriod, onClose }: ConfigPanelProps) {
  const [tempPeriods, setTempPeriods] = useState<Record<string, number>>(() => {
    const periods: Record<string, number> = {}
    countries.forEach((country) => {
      periods[country.code] = countriesData[country.code]?.period || 5
    })
    return periods
  })

  const handleSave = () => {
    Object.entries(tempPeriods).forEach(([countryCode, period]) => {
      onUpdatePeriod(countryCode, period)
    })
    onClose()
  }

  return (
    <Card className="w-full border-0 shadow-xl bg-card/80 backdrop-blur-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4 bg-gradient-to-r from-primary/5 to-primary/10 rounded-t-lg">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-lg">
            <Settings className="h-5 w-5 text-primary" />
          </div>
          <div>
            <CardTitle className="text-xl">Configuración de Períodos</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">Ajusta la frecuencia de actualización por país</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} className="hover:bg-destructive/10 hover:text-destructive">
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>

      <CardContent className="space-y-6 p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {countries.map((country) => (
            <div
              key={country.code}
              className="space-y-3 p-4 rounded-lg bg-muted/30 dark:bg-muted/50 border border-border/50"
            >
              <div className="flex items-center gap-2">
                <span className="text-xl">{country.flag}</span>
                <div>
                  <Label htmlFor={`period-${country.code}`} className="text-sm font-semibold text-foreground">
                    {country.name}
                  </Label>
                  <p className="text-xs text-muted-foreground">({country.code})</p>
                </div>
              </div>

              <div className="flex items-center space-x-3">
                <div className="flex items-center gap-2 flex-1">
                  <Clock className="h-4 w-4 text-primary" />
                  <Input
                    id={`period-${country.code}`}
                    type="number"
                    min="1"
                    max="60"
                    value={tempPeriods[country.code]}
                    onChange={(e) =>
                      setTempPeriods((prev) => ({
                        ...prev,
                        [country.code]: Number.parseInt(e.target.value) || 5,
                      }))
                    }
                    className="w-16 text-center font-mono"
                  />
                  <span className="text-sm text-muted-foreground font-medium">min</span>
                </div>
              </div>

              {country.hasDelta && (
                <div className="flex items-center gap-2 text-xs bg-blue-500/10 text-blue-600 dark:text-blue-400 px-2 py-1 rounded-md">
                  <Zap className="h-3 w-3" />
                  <span className="font-medium">Delta Execution habilitado</span>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex justify-between items-center pt-6 border-t border-border/50">
          <div className="text-sm text-muted-foreground">
            Los cambios se aplicarán inmediatamente después de guardar
          </div>
          <div className="flex space-x-3">
            <Button variant="outline" onClick={onClose} className="hover:bg-muted/50 bg-transparent">
              Cancelar
            </Button>
            <Button onClick={handleSave} className="bg-primary hover:bg-primary/90">
              <Settings className="h-4 w-4 mr-2" />
              Guardar Cambios
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
