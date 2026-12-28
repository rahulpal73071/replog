import { format, startOfISOWeek } from 'date-fns'
import { roundTo } from '@/lib/utils'

export interface WeightPoint {
  log_date: string
  weight_kg: number
}

export interface WeeklyWeightAverage {
  weekStart: string
  label: string
  averageKg: number
  entriesCount: number
}

export function calculateWeeklyBodyweightAverages(points: readonly WeightPoint[]): WeeklyWeightAverage[] {
  const valid = points
    .filter((p) => p.weight_kg !== null && p.weight_kg !== undefined && p.weight_kg > 0)
    .sort((a, b) => a.log_date.localeCompare(b.log_date))

  const groups = new Map<string, number[]>()
  for (const p of valid) {
    const dt = new Date(`${p.log_date}T00:00:00`)
    const monday = startOfISOWeek(dt)
    const key = format(monday, 'yyyy-MM-dd')
    const arr = groups.get(key)
    if (arr) {
      arr.push(Number(p.weight_kg))
    } else {
      groups.set(key, [Number(p.weight_kg)])
    }
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, weights]) => {
      const avg = weights.reduce((s, w) => s + w, 0) / weights.length
      return {
        weekStart,
        label: format(new Date(`${weekStart}T00:00:00`), 'MMM d'),
        averageKg: roundTo(avg, 2),
        entriesCount: weights.length,
      }
    })
}

export function calculateMonthlyWeightTrendDelta(points: readonly WeightPoint[]): number | null {
  const valid = points
    .filter((p) => p.weight_kg > 0)
    .sort((a, b) => a.log_date.localeCompare(b.log_date))
  if (valid.length < 2) return null
  const latest = valid[valid.length - 1]
  const latestMs = new Date(`${latest.log_date}T00:00:00`).getTime()
  const thirtyDaysAgoMs = latestMs - 30 * 86400 * 1000
  const baseline = valid.find((p) => new Date(`${p.log_date}T00:00:00`).getTime() >= thirtyDaysAgoMs) ?? valid[0]
  if (baseline.log_date === latest.log_date) return null
  return roundTo(latest.weight_kg - baseline.weight_kg, 2)
}
