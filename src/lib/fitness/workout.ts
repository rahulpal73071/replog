import { roundTo } from '@/lib/utils'
import { kgToDisplay, weightUnitLabel, type UnitSystem } from './units'

export type SetType = 'warmup' | 'working' | 'dropset' | 'failure'
export type RecordType = 'heaviest_weight' | 'best_reps_at_weight' | 'estimated_1rm' | 'best_volume'

export interface SetPerformance {
  id?: string
  set_type: SetType
  weight_kg: number
  reps: number
  is_completed: boolean
  rpe?: number | null
  rir?: number | null
}

export interface ExerciseWithSets {
  exercise_id: string | null
  exercise_name_snapshot: string
  primary_muscle_snapshot: string
  sets: SetPerformance[]
}

export interface HistoricalPR {
  id: string
  exercise_id: string | null
  record_type: RecordType
  weight_bucket_kg: number | null
  value: number
  is_current: boolean
}

export interface DetectedPR {
  exercise_id: string
  exercise_name_snapshot: string
  primary_muscle_snapshot: string
  workout_set_id?: string
  record_type: RecordType
  weight_kg: number
  reps: number
  weight_bucket_kg: number | null
  value: number
  previous_value: number
}

/**
 * Workout volume = sum(weight * repetitions) for completed working sets (excluding warmup sets).
 */
export function calculateWorkingVolume(sets: readonly SetPerformance[]): number {
  const total = sets.reduce((acc, s) => {
    if (!s.is_completed || s.set_type === 'warmup') return acc
    if (s.weight_kg <= 0 || s.reps <= 0) return acc
    return acc + s.weight_kg * s.reps
  }, 0)
  return roundTo(total, 2)
}

export function countWorkingSets(sets: readonly SetPerformance[]): number {
  return sets.filter((s) => s.is_completed && s.set_type !== 'warmup').length
}

/**
 * Epley formula for estimated 1RM: e1RM = weight * (1 + reps / 30).
 * When reps === 1, returns weight directly.
 */
export function calculateEpley1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0
  if (reps === 1) return roundTo(weightKg, 2)
  return roundTo(weightKg * (1 + reps / 30), 2)
}

/**
 * Pure PR detector across all 4 record types without mutating historical records.
 */
export function detectNewPersonalRecords(
  exercises: readonly ExerciseWithSets[],
  existingRecords: readonly HistoricalPR[]
): DetectedPR[] {
  const detected: DetectedPR[] = []

  for (const ex of exercises) {
    if (!ex.exercise_id) continue
    const completedWorking = ex.sets.filter((s) => s.is_completed && s.set_type !== 'warmup')
    if (completedWorking.length === 0) continue

    const exRecords = existingRecords.filter((r) => r.exercise_id === ex.exercise_id)

    // 1. Heaviest Weight
    const loadedSets = completedWorking.filter((s) => s.weight_kg > 0 && s.reps > 0)
    if (loadedSets.length > 0) {
      const bestWeightSet = [...loadedSets].sort((a, b) =>
        b.weight_kg !== a.weight_kg ? b.weight_kg - a.weight_kg : b.reps - a.reps
      )[0]
      const prevMaxWeight = exRecords
        .filter((r) => r.record_type === 'heaviest_weight')
        .reduce((max, r) => Math.max(max, Number(r.value)), 0)

      if (bestWeightSet.weight_kg > prevMaxWeight) {
        detected.push({
          exercise_id: ex.exercise_id,
          exercise_name_snapshot: ex.exercise_name_snapshot,
          primary_muscle_snapshot: ex.primary_muscle_snapshot,
          workout_set_id: bestWeightSet.id,
          record_type: 'heaviest_weight',
          weight_kg: roundTo(bestWeightSet.weight_kg, 2),
          reps: bestWeightSet.reps,
          weight_bucket_kg: null,
          value: roundTo(bestWeightSet.weight_kg, 2),
          previous_value: prevMaxWeight,
        })
      }

      // 2. Estimated 1RM (Epley)
      const bestE1RM = loadedSets
        .map((s) => ({ set: s, e1rm: calculateEpley1RM(s.weight_kg, s.reps) }))
        .sort((a, b) => b.e1rm - a.e1rm)[0]

      const prevMaxE1RM = exRecords
        .filter((r) => r.record_type === 'estimated_1rm')
        .reduce((max, r) => Math.max(max, Number(r.value)), 0)

      if (bestE1RM && bestE1RM.e1rm > prevMaxE1RM) {
        detected.push({
          exercise_id: ex.exercise_id,
          exercise_name_snapshot: ex.exercise_name_snapshot,
          primary_muscle_snapshot: ex.primary_muscle_snapshot,
          workout_set_id: bestE1RM.set.id,
          record_type: 'estimated_1rm',
          weight_kg: roundTo(bestE1RM.set.weight_kg, 2),
          reps: bestE1RM.set.reps,
          weight_bucket_kg: null,
          value: bestE1RM.e1rm,
          previous_value: prevMaxE1RM,
        })
      }
    }

    // 3. Best reps at a given weight bucket (including 0 kg bodyweight)
    const repsByWeight = new Map<number, SetPerformance>()
    for (const s of completedWorking) {
      if (s.reps <= 0) continue
      const bucket = roundTo(s.weight_kg, 2)
      const current = repsByWeight.get(bucket)
      if (!current || s.reps > current.reps) {
        repsByWeight.set(bucket, s)
      }
    }

    for (const [bucket, bestSet] of repsByWeight.entries()) {
      const prevMaxReps = exRecords
        .filter(
          (r) =>
            r.record_type === 'best_reps_at_weight' &&
            r.weight_bucket_kg !== null &&
            roundTo(Number(r.weight_bucket_kg), 2) === bucket
        )
        .reduce((max, r) => Math.max(max, Number(r.value)), 0)

      if (bestSet.reps > prevMaxReps) {
        detected.push({
          exercise_id: ex.exercise_id,
          exercise_name_snapshot: ex.exercise_name_snapshot,
          primary_muscle_snapshot: ex.primary_muscle_snapshot,
          workout_set_id: bestSet.id,
          record_type: 'best_reps_at_weight',
          weight_kg: bucket,
          reps: bestSet.reps,
          weight_bucket_kg: bucket,
          value: bestSet.reps,
          previous_value: prevMaxReps,
        })
      }
    }

    // 4. Best Single-Session Exercise Volume
    const sessionVolume = calculateWorkingVolume(completedWorking)
    if (sessionVolume > 0) {
      const prevMaxVolume = exRecords
        .filter((r) => r.record_type === 'best_volume')
        .reduce((max, r) => Math.max(max, Number(r.value)), 0)

      if (sessionVolume > prevMaxVolume) {
        detected.push({
          exercise_id: ex.exercise_id,
          exercise_name_snapshot: ex.exercise_name_snapshot,
          primary_muscle_snapshot: ex.primary_muscle_snapshot,
          record_type: 'best_volume',
          weight_kg: 0,
          reps: 0,
          weight_bucket_kg: null,
          value: sessionVolume,
          previous_value: prevMaxVolume,
        })
      }
    }
  }

  return detected
}

export interface OverloadSuggestion {
  type: 'increase_weight' | 'add_reps'
  suggestedWeightKg: number | null
  suggestedReps: number | null
  reason: string
}

/**
 * Optional, transparent progressive overload suggestion based strictly on previous completed performance.
 * Never modifies the user's template automatically.
 */
export function getProgressiveOverloadSuggestion(params: {
  targetSets: number
  targetRepsMin: number
  targetRepsMax: number
  targetWeightKg: number | null
  isCompound: boolean
  previousSets: readonly SetPerformance[]
  unitSystem: UnitSystem
}): OverloadSuggestion | null {
  const working = params.previousSets.filter((s) => s.is_completed && s.set_type !== 'warmup')
  if (working.length === 0) return null

  const avgWeightKg = roundTo(working.reduce((acc, s) => acc + s.weight_kg, 0) / working.length, 2)
  const minReps = Math.min(...working.map((s) => s.reps))
  const maxReps = Math.max(...working.map((s) => s.reps))
  const repsLabel = minReps === maxReps ? `${minReps}` : `${minReps}–${maxReps}`

  // Bodyweight lift (0 kg)
  if (avgWeightKg === 0) {
    if (working.length >= params.targetSets && minReps >= params.targetRepsMax) {
      return {
        type: 'add_reps',
        suggestedWeightKg: null,
        suggestedReps: minReps + 1,
        reason: `Completed ${working.length}/${params.targetSets} sets at ${repsLabel} reps last time. Aim for ${minReps + 1}+ reps or add light load.`,
      }
    }
    return null
  }

  const rpeValues = working.map((s) => s.rpe).filter((v): v is number => v !== null && v !== undefined)
  const maxRpe = rpeValues.length > 0 ? Math.max(...rpeValues) : null
  const rirValues = working.map((s) => s.rir).filter((v): v is number => v !== null && v !== undefined)
  const minRir = rirValues.length > 0 ? Math.min(...rirValues) : null

  const recoveredEnough =
    (maxRpe === null || maxRpe <= 9) && (minRir === null || minRir >= 1)

  const targetBaselineWeight = params.targetWeightKg ?? avgWeightKg
  if (
    working.length >= params.targetSets &&
    minReps >= params.targetRepsMax &&
    avgWeightKg >= targetBaselineWeight &&
    recoveredEnough
  ) {
    const stepKg = params.unitSystem === 'imperial'
      ? (params.isCompound ? 2.27 : 1.13) // ~5 lb or ~2.5 lb
      : (params.isCompound ? 2.5 : 1.25)
    const nextWeightKg = roundTo(avgWeightKg + stepKg, 2)
    const unitLabel = weightUnitLabel(params.unitSystem)

    return {
      type: 'increase_weight',
      suggestedWeightKg: nextWeightKg,
      suggestedReps: params.targetRepsMin,
      reason: `Hit ${repsLabel} reps across ${working.length} working sets at ${kgToDisplay(avgWeightKg, params.unitSystem)} ${unitLabel}. Optional next step: ${kgToDisplay(nextWeightKg, params.unitSystem)} ${unitLabel} for ${params.targetRepsMin}–${params.targetRepsMax} reps.`,
    }
  }

  if (minReps >= params.targetRepsMin && minReps < params.targetRepsMax) {
    const unitLabel = weightUnitLabel(params.unitSystem)
    return {
      type: 'add_reps',
      suggestedWeightKg: avgWeightKg,
      suggestedReps: Math.min(params.targetRepsMax, minReps + 1),
      reason: `Logged ${repsLabel} reps at ${kgToDisplay(avgWeightKg, params.unitSystem)} ${unitLabel} last session. Keep weight steady and push toward ${params.targetRepsMax} reps.`,
    }
  }

  return null
}

export function calculateWorkoutAdherence(completedCount: number, plannedWorkoutsCount: number): number {
  if (plannedWorkoutsCount <= 0) return 0
  return Math.min(100, Math.round((completedCount / plannedWorkoutsCount) * 100))
}

export function computeElapsedWorkoutSeconds(params: {
  startedAtIso: string
  pausedAtIso: string | null
  accumulatedPausedSeconds: number
  nowMs?: number
}): number {
  const startMs = new Date(params.startedAtIso).getTime()
  if (Number.isNaN(startMs)) return 0
  const referenceMs = params.pausedAtIso ? new Date(params.pausedAtIso).getTime() : (params.nowMs ?? Date.now())
  const rawSeconds = Math.floor((referenceMs - startMs) / 1000) - (params.accumulatedPausedSeconds || 0)
  return Math.max(0, rawSeconds)
}
