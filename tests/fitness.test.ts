import { describe, expect, it } from 'vitest'
import {
  calculateEpley1RM,
  calculateWorkingVolume,
  calculateWorkoutAdherence,
  computeElapsedWorkoutSeconds,
  detectNewPersonalRecords,
  getProgressiveOverloadSuggestion,
} from '../src/lib/fitness/workout'
import {
  aggregateNutritionByDay,
  calculateMacroCalorieSplit,
  calculateNutritionAverages,
  calculateProteinTargetCompletionPct,
  scaleFoodNutrition,
} from '../src/lib/fitness/nutrition'
import {
  calculateMonthlyWeightTrendDelta,
  calculateWeeklyBodyweightAverages,
} from '../src/lib/fitness/body'
import { parseCsv, serializeToCsv } from '../src/lib/fitness/csv'
import { displayToKg, kgToDisplay } from '../src/lib/fitness/units'

describe('Workout & PR Calculations', () => {
  it('computes working-set volume while excluding warmup and uncompleted sets', () => {
    const vol = calculateWorkingVolume([
      { set_type: 'warmup', weight_kg: 60, reps: 10, is_completed: true },
      { set_type: 'working', weight_kg: 100, reps: 8, is_completed: true },
      { set_type: 'working', weight_kg: 100, reps: 7, is_completed: true },
      { set_type: 'working', weight_kg: 100, reps: 8, is_completed: false },
      { set_type: 'dropset', weight_kg: 70, reps: 10, is_completed: true },
    ])
    expect(vol).toBe(100 * 8 + 100 * 7 + 70 * 10)
  })

  it('computes Epley estimated 1RM accurately', () => {
    expect(calculateEpley1RM(100, 1)).toBe(100)
    expect(calculateEpley1RM(100, 10)).toBe(133.33)
    expect(calculateEpley1RM(80, 5)).toBe(93.33)
    expect(calculateEpley1RM(0, 10)).toBe(0)
  })

  it('detects all 4 PR types without mutating historical records', () => {
    const existing = [
      {
        id: 'pr-old-1',
        exercise_id: 'ex-bench',
        record_type: 'heaviest_weight' as const,
        weight_bucket_kg: null,
        value: 95,
        is_current: true,
      },
      {
        id: 'pr-old-2',
        exercise_id: 'ex-bench',
        record_type: 'estimated_1rm' as const,
        weight_bucket_kg: null,
        value: 110,
        is_current: true,
      },
    ]

    const detected = detectNewPersonalRecords(
      [
        {
          exercise_id: 'ex-bench',
          exercise_name_snapshot: 'Barbell Bench Press',
          primary_muscle_snapshot: 'Chest',
          sets: [
            { id: 's1', set_type: 'warmup', weight_kg: 60, reps: 10, is_completed: true },
            { id: 's2', set_type: 'working', weight_kg: 100, reps: 6, is_completed: true },
            { id: 's3', set_type: 'working', weight_kg: 100, reps: 5, is_completed: true },
          ],
        },
      ],
      existing
    )

    expect(detected.find((p) => p.record_type === 'heaviest_weight')?.value).toBe(100)
    expect(detected.find((p) => p.record_type === 'estimated_1rm')?.value).toBe(120)
    expect(detected.find((p) => p.record_type === 'best_reps_at_weight')?.value).toBe(6)
    expect(detected.find((p) => p.record_type === 'best_volume')?.value).toBe(1100)
    // Historical inputs remain unmodified
    expect(existing[0].is_current).toBe(true)
  })

  it('tracks bodyweight reps PRs (e.g. Pull-Ups at 0 kg)', () => {
    const detected = detectNewPersonalRecords(
      [
        {
          exercise_id: 'ex-pullup',
          exercise_name_snapshot: 'Pull-Up',
          primary_muscle_snapshot: 'Back',
          sets: [{ id: 's1', set_type: 'working', weight_kg: 0, reps: 12, is_completed: true }],
        },
      ],
      []
    )
    expect(detected).toHaveLength(1)
    expect(detected[0].record_type).toBe('best_reps_at_weight')
    expect(detected[0].weight_bucket_kg).toBe(0)
    expect(detected[0].value).toBe(12)
  })

  it('suggests transparent progressive overload only when target reps are met cleanly', () => {
    const suggestion = getProgressiveOverloadSuggestion({
      targetSets: 3,
      targetRepsMin: 8,
      targetRepsMax: 10,
      targetWeightKg: 80,
      isCompound: true,
      unitSystem: 'metric',
      previousSets: [
        { set_type: 'working', weight_kg: 80, reps: 10, is_completed: true, rir: 2 },
        { set_type: 'working', weight_kg: 80, reps: 10, is_completed: true, rir: 2 },
        { set_type: 'working', weight_kg: 80, reps: 10, is_completed: true, rir: 1 },
      ],
    })
    expect(suggestion?.type).toBe('increase_weight')
    expect(suggestion?.suggestedWeightKg).toBe(82.5)
  })

  it('computes adherence and pause-aware elapsed clock', () => {
    expect(calculateWorkoutAdherence(3, 4)).toBe(75)
    expect(calculateWorkoutAdherence(5, 4)).toBe(100)
    const elapsed = computeElapsedWorkoutSeconds({
      startedAtIso: '2026-12-28T10:00:00.000Z',
      pausedAtIso: '2026-12-28T10:45:00.000Z',
      accumulatedPausedSeconds: 300,
    })
    expect(elapsed).toBe(2400)
  })
})

describe('Nutrition & Body Metrics Calculations', () => {
  it('scales nutrition accurately by serving quantity', () => {
    const scaled = scaleFoodNutrition(
      { serving_size: 40, calories: 105, protein_g: 3.2, carbs_g: 20.5, fats_g: 1.2, fiber_g: 2.8 },
      2.5
    )
    expect(scaled).toEqual({
      calories: 262.5,
      protein_g: 8,
      carbs_g: 51.3,
      fats_g: 3,
      fiber_g: 7,
    })
  })

  it('aggregates daily and weekly nutrition averages and target hits', () => {
    const daily = aggregateNutritionByDay([
      { log_date: '2026-12-21', calories: 1200, protein_g: 90, carbs_g: 120, fats_g: 35, fiber_g: 15 },
      { log_date: '2026-12-21', calories: 1150, protein_g: 75, carbs_g: 110, fats_g: 35, fiber_g: 15 },
      { log_date: '2026-12-22', calories: 2450, protein_g: 165, carbs_g: 250, fats_g: 75, fiber_g: 30 },
    ])
    expect(daily).toHaveLength(2)
    expect(daily[0].calories).toBe(2350)
    const avg = calculateNutritionAverages(daily, { caloriesTarget: 2400, proteinTarget: 160 })
    expect(avg.dailyCalorieAvg).toBe(2400)
    expect(avg.daysHittingCalorieTarget).toBe(2)
    expect(avg.daysHittingProteinTarget).toBe(2)
    expect(calculateProteinTargetCompletionPct(160, 160)).toBe(100)
    const split = calculateMacroCalorieSplit(daily[1])
    expect(split.proteinPct + split.carbsPct + split.fatsPct).toBeGreaterThanOrEqual(99)
  })

  it('computes weekly bodyweight averages and monthly delta', () => {
    const points = [
      { log_date: '2026-12-01', weight_kg: 78.0 },
      { log_date: '2026-12-21', weight_kg: 76.4 },
      { log_date: '2026-12-23', weight_kg: 76.0 },
    ]
    const weekly = calculateWeeklyBodyweightAverages(points)
    expect(weekly).toHaveLength(2)
    expect(weekly[1].averageKg).toBe(76.2)
    expect(calculateMonthlyWeightTrendDelta(points)).toBe(-2)
  })

  it('round-trips unit conversions and CSV export/import safely', () => {
    const lb = kgToDisplay(100, 'imperial')
    expect(lb).toBe(220.5)
    expect(displayToKg(lb, 'imperial')).toBeCloseTo(100, 1)

    const csv = serializeToCsv(
      [{ date: '2026-12-28', title: 'Push "A", Heavy', notes: '=SUM(A1)' }],
      [
        { key: 'date', header: 'date' },
        { key: 'title', header: 'title' },
        { key: 'notes', header: 'notes' },
      ]
    )
    const parsed = parseCsv(csv)
    expect(parsed).toHaveLength(1)
    expect(parsed[0].title).toBe('Push "A", Heavy')
    expect(parsed[0].notes).toBe("'=SUM(A1)")
  })
})
