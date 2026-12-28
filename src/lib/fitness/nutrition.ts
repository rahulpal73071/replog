import { roundTo } from '@/lib/utils'

export interface FoodNutritionBase {
  serving_size: number
  calories: number
  protein_g: number
  carbs_g: number
  fats_g: number
  fiber_g: number
}

export interface MacroTotals {
  calories: number
  protein_g: number
  carbs_g: number
  fats_g: number
  fiber_g: number
}

export interface DailyNutritionLog {
  log_date: string
  calories: number
  protein_g: number
  carbs_g: number
  fats_g: number
  fiber_g: number
}

/**
 * Scales nutrition values cleanly by multiplier of base serving (quantity = number of servings).
 */
export function scaleFoodNutrition(base: FoodNutritionBase, servingsMultiplier: number): MacroTotals {
  const factor = Math.max(0, servingsMultiplier)
  return {
    calories: roundTo(base.calories * factor, 1),
    protein_g: roundTo(base.protein_g * factor, 1),
    carbs_g: roundTo(base.carbs_g * factor, 1),
    fats_g: roundTo(base.fats_g * factor, 1),
    fiber_g: roundTo(base.fiber_g * factor, 1),
  }
}

export function sumDailyMacros(logs: readonly DailyNutritionLog[]): MacroTotals {
  const totals = logs.reduce(
    (acc, item) => ({
      calories: acc.calories + Number(item.calories || 0),
      protein_g: acc.protein_g + Number(item.protein_g || 0),
      carbs_g: acc.carbs_g + Number(item.carbs_g || 0),
      fats_g: acc.fats_g + Number(item.fats_g || 0),
      fiber_g: acc.fiber_g + Number(item.fiber_g || 0),
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fats_g: 0, fiber_g: 0 }
  )
  return {
    calories: Math.round(totals.calories),
    protein_g: roundTo(totals.protein_g, 1),
    carbs_g: roundTo(totals.carbs_g, 1),
    fats_g: roundTo(totals.fats_g, 1),
    fiber_g: roundTo(totals.fiber_g, 1),
  }
}

export function calculateProteinTargetCompletionPct(proteinConsumed: number, proteinTarget: number): number {
  if (proteinTarget <= 0) return 0
  return roundTo((proteinConsumed / proteinTarget) * 100, 1)
}

export function calculateMacroCalorieSplit(totals: MacroTotals): {
  proteinPct: number
  carbsPct: number
  fatsPct: number
} {
  const pCal = totals.protein_g * 4
  const cCal = totals.carbs_g * 4
  const fCal = totals.fats_g * 9
  const totalMacroCal = pCal + cCal + fCal
  if (totalMacroCal <= 0) return { proteinPct: 0, carbsPct: 0, fatsPct: 0 }
  return {
    proteinPct: Math.round((pCal / totalMacroCal) * 100),
    carbsPct: Math.round((cCal / totalMacroCal) * 100),
    fatsPct: Math.round((fCal / totalMacroCal) * 100),
  }
}

export interface AggregatedDayNutrition extends MacroTotals {
  log_date: string
}

export function aggregateNutritionByDay(logs: readonly DailyNutritionLog[]): AggregatedDayNutrition[] {
  const map = new Map<string, DailyNutritionLog[]>()
  for (const log of logs) {
    const bucket = map.get(log.log_date)
    if (bucket) {
      bucket.push(log)
    } else {
      map.set(log.log_date, [log])
    }
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([log_date, dayLogs]) => ({
      log_date,
      ...sumDailyMacros(dayLogs),
    }))
}

export function calculateNutritionAverages(
  dailySummaries: readonly AggregatedDayNutrition[],
  targets: { caloriesTarget: number; proteinTarget: number; calorieTolerancePct?: number }
): {
  loggedDays: number
  dailyCalorieAvg: number
  weeklyCalorieAvg: number
  dailyProteinAvg: number
  daysHittingCalorieTarget: number
  daysHittingProteinTarget: number
} {
  if (dailySummaries.length === 0) {
    return {
      loggedDays: 0,
      dailyCalorieAvg: 0,
      weeklyCalorieAvg: 0,
      dailyProteinAvg: 0,
      daysHittingCalorieTarget: 0,
      daysHittingProteinTarget: 0,
    }
  }

  const totalCal = dailySummaries.reduce((acc, d) => acc + d.calories, 0)
  const totalProt = dailySummaries.reduce((acc, d) => acc + d.protein_g, 0)
  const dailyCalorieAvg = Math.round(totalCal / dailySummaries.length)
  const dailyProteinAvg = roundTo(totalProt / dailySummaries.length, 1)

  const tol = targets.calorieTolerancePct ?? 0.1
  const minCal = targets.caloriesTarget * (1 - tol)
  const maxCal = targets.caloriesTarget * (1 + tol)

  const daysHittingCalorieTarget = dailySummaries.filter(
    (d) => d.calories >= minCal && d.calories <= maxCal
  ).length
  const daysHittingProteinTarget = dailySummaries.filter(
    (d) => d.protein_g >= targets.proteinTarget * 0.95
  ).length

  return {
    loggedDays: dailySummaries.length,
    dailyCalorieAvg,
    weeklyCalorieAvg: dailyCalorieAvg * 7,
    dailyProteinAvg,
    daysHittingCalorieTarget,
    daysHittingProteinTarget,
  }
}
