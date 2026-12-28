import { supabase } from '@/lib/supabase'
import { toIsoDate } from '@/lib/utils'
import {
  clearActiveWorkoutDraft,
  listQueuedWorkoutOps,
  loadActiveWorkoutDraft,
  removeQueuedWorkoutOp,
  removeQueuedWorkoutOpIfMatch,
  saveActiveWorkoutDraft,
  saveDraftAndEnqueueOp,
  type ActiveWorkoutDraft,
  type ActiveWorkoutDraftExercise,
  type ActiveWorkoutDraftSet,
} from '@/lib/offline/workoutQueue'
import type { WorkoutTemplateWithExercises } from '@/features/planner/plannerService'
import type { Tables } from '@/types/database'

export interface PreviousExerciseSession {
  workoutDate: string
  workoutTitle: string
  sets: Tables<'workout_sets'>[]
}

let syncQueueLock: Promise<unknown> = Promise.resolve()

function withSyncLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = syncQueueLock.then(fn, fn)
  syncQueueLock = next.catch(() => {})
  return next
}

export function flushWorkoutSyncQueue(userId: string): Promise<{ flushed: number; remaining: number }> {
  return withSyncLock(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const ops = await listQueuedWorkoutOps(userId)
      return { flushed: 0, remaining: ops.length }
    }

    let ops = await listQueuedWorkoutOps(userId)
    let flushed = 0

    while (ops.length > 0) {
      const op = ops[0]
      let err: unknown = null
      if (op.kind === 'upsert_workout') {
        const { error } = await supabase.from('workouts').upsert(op.payload as never, { onConflict: 'id' })
        err = error
      } else if (op.kind === 'upsert_exercise') {
        const { error } = await supabase.from('workout_exercises').upsert(op.payload as never, { onConflict: 'id' })
        err = error
      } else if (op.kind === 'delete_exercise') {
        const { error } = await supabase
          .from('workout_exercises')
          .delete()
          .eq('id', String(op.payload.id))
          .eq('user_id', userId)
        err = error
      } else if (op.kind === 'upsert_set') {
        const { error } = await supabase.from('workout_sets').upsert(op.payload as never, { onConflict: 'id' })
        err = error
      } else if (op.kind === 'delete_set') {
        const { error } = await supabase
          .from('workout_sets')
          .delete()
          .eq('id', String(op.payload.id))
          .eq('user_id', userId)
        err = error
      }

      if (err) {
        break
      }

      // Only delete if no newer edit overwrote the same op.id while this network call was in flight
      if (op.nonce) {
        await removeQueuedWorkoutOpIfMatch(op.id, op.nonce)
      } else {
        await removeQueuedWorkoutOp(op.id)
      }
      flushed++
      ops = await listQueuedWorkoutOps(userId)
    }

    const remainingOps = await listQueuedWorkoutOps(userId)
    return { flushed, remaining: remainingOps.length }
  })
}

export async function saveAndQueueWorkoutMutation(
  draft: ActiveWorkoutDraft,
  kind: 'upsert_workout' | 'upsert_exercise' | 'delete_exercise' | 'upsert_set' | 'delete_set',
  payload: Record<string, unknown>
): Promise<{ synced: boolean }> {
  const op = {
    id: `${kind}:${String(payload.id ?? crypto.randomUUID())}`,
    nonce: crypto.randomUUID(),
    user_id: draft.user_id,
    workout_id: draft.id,
    kind,
    payload,
    created_at: Date.now(),
  }

  await saveDraftAndEnqueueOp(draft, op)
  const result = await flushWorkoutSyncQueue(draft.user_id)
  return { synced: result.remaining === 0 }
}

export async function startWorkoutSession(params: {
  userId: string
  title: string
  template?: WorkoutTemplateWithExercises | null
  scheduleId?: string | null
}): Promise<string> {
  const nowIso = new Date().toISOString()
  const workoutId = crypto.randomUUID()
  const todayIso = toIsoDate(new Date())

  const exercises: ActiveWorkoutDraftExercise[] = (params.template?.workout_template_exercises ?? []).map(
    (item, idx) => {
      const workoutExerciseId = crypto.randomUUID()
      const sets: ActiveWorkoutDraftSet[] = Array.from({ length: item.target_sets }).map((_, sIdx) => ({
        id: crypto.randomUUID(),
        workout_exercise_id: workoutExerciseId,
        workout_id: workoutId,
        set_number: sIdx + 1,
        set_type: 'working',
        weight_kg: item.target_weight_kg ? Number(item.target_weight_kg) : 0,
        reps: item.target_reps_min,
        duration_seconds: null,
        rpe: null,
        rir: null,
        is_completed: false,
        completed_at: null,
      }))

      return {
        id: workoutExerciseId,
        workout_id: workoutId,
        exercise_id: item.exercise_id,
        exercise_name_snapshot: item.exercises?.name ?? 'Exercise',
        primary_muscle_snapshot: item.exercises?.primary_muscle ?? 'Chest',
        substituted_from_exercise_id: null,
        sort_order: idx,
        target_sets: item.target_sets,
        target_reps_min: item.target_reps_min,
        target_reps_max: item.target_reps_max,
        target_weight_kg: item.target_weight_kg ? Number(item.target_weight_kg) : null,
        rest_seconds: item.rest_seconds,
        target_rpe: item.target_rpe ? Number(item.target_rpe) : null,
        target_rir: item.target_rir ?? null,
        notes: item.notes ?? '',
        sets,
      }
    }
  )

  const draft: ActiveWorkoutDraft = {
    id: workoutId,
    user_id: params.userId,
    template_id: params.template?.id ?? null,
    schedule_id: params.scheduleId ?? null,
    title: params.title,
    workout_date: todayIso,
    status: 'in_progress',
    started_at: nowIso,
    paused_at: null,
    accumulated_paused_seconds: 0,
    notes: params.template?.notes ?? '',
    exercises,
    updated_at: nowIso,
  }

  await saveActiveWorkoutDraft(draft)

  const { error: wErr } = await supabase.from('workouts').insert({
    id: workoutId,
    user_id: params.userId,
    template_id: draft.template_id,
    schedule_id: draft.schedule_id,
    title: draft.title,
    workout_date: draft.workout_date,
    status: 'in_progress',
    started_at: draft.started_at,
    notes: draft.notes,
  })
  if (wErr) throw wErr

  if (exercises.length > 0) {
    const { error: exErr } = await supabase.from('workout_exercises').insert(
      exercises.map((e) => ({
        id: e.id,
        user_id: params.userId,
        workout_id: workoutId,
        exercise_id: e.exercise_id,
        exercise_name_snapshot: e.exercise_name_snapshot,
        primary_muscle_snapshot: e.primary_muscle_snapshot,
        substituted_from_exercise_id: e.substituted_from_exercise_id,
        sort_order: e.sort_order,
        target_sets: e.target_sets,
        target_reps_min: e.target_reps_min,
        target_reps_max: e.target_reps_max,
        target_weight_kg: e.target_weight_kg,
        rest_seconds: e.rest_seconds,
        target_rpe: e.target_rpe,
        target_rir: e.target_rir,
        notes: e.notes,
      }))
    )
    if (exErr) throw exErr

    const allSets = exercises.flatMap((e) =>
      e.sets.map((s) => ({
        id: s.id,
        user_id: params.userId,
        workout_id: workoutId,
        workout_exercise_id: e.id,
        set_number: s.set_number,
        set_type: s.set_type,
        weight_kg: s.weight_kg,
        reps: s.reps,
        is_completed: false,
      }))
    )
    if (allSets.length > 0) {
      const { error: setErr } = await supabase.from('workout_sets').insert(allSets)
      if (setErr) throw setErr
    }
  }

  return workoutId
}

export async function loadWorkoutForTracker(userId: string, workoutId: string): Promise<ActiveWorkoutDraft | null> {
  const flushResult = await flushWorkoutSyncQueue(userId)
  const cached = await loadActiveWorkoutDraft(userId)

  if (flushResult.remaining > 0 || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    if (cached && cached.id === workoutId) {
      return cached
    }
  }

  const { data: workout, error: wErr } = await supabase
    .from('workouts')
    .select('*')
    .eq('id', workoutId)
    .eq('user_id', userId)
    .maybeSingle()

  if (wErr) {
    if (cached && cached.id === workoutId) return cached
    throw wErr
  }
  if (!workout) return null

  // If synchronous mirror captured an edit right before instant reload that beat Supabase's persisted state,
  // reconcile the cached exercises/sets up to Supabase before building UI state.
  if (
    cached &&
    cached.id === workoutId &&
    (workout.status === 'in_progress' || workout.status === 'paused') &&
    new Date(cached.updated_at).getTime() > new Date(workout.updated_at).getTime()
  ) {
    const setsToSync = cached.exercises.flatMap((e) =>
      e.sets.map((s) => ({
        id: s.id,
        user_id: userId,
        workout_id: workoutId,
        workout_exercise_id: e.id,
        set_number: s.set_number,
        set_type: s.set_type,
        weight_kg: s.weight_kg,
        reps: s.reps,
        duration_seconds: s.duration_seconds,
        rpe: s.rpe,
        rir: s.rir,
        is_completed: s.is_completed,
        completed_at: s.completed_at,
      }))
    )
    if (setsToSync.length > 0 && typeof navigator !== 'undefined' && navigator.onLine) {
      await supabase.from('workout_sets').upsert(setsToSync, { onConflict: 'id' })
    }
    return cached
  }

  const [exRes, setRes] = await Promise.all([
    supabase
      .from('workout_exercises')
      .select('*')
      .eq('workout_id', workoutId)
      .eq('user_id', userId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('workout_sets')
      .select('*')
      .eq('workout_id', workoutId)
      .eq('user_id', userId)
      .order('set_number', { ascending: true }),
  ])

  if (exRes.error) throw exRes.error
  if (setRes.error) throw setRes.error

  const setsByEx = new Map<string, ActiveWorkoutDraftSet[]>()
  for (const s of setRes.data) {
    const arr = setsByEx.get(s.workout_exercise_id) ?? []
    arr.push({
      id: s.id,
      workout_exercise_id: s.workout_exercise_id,
      workout_id: s.workout_id,
      set_number: s.set_number,
      set_type: s.set_type as ActiveWorkoutDraftSet['set_type'],
      weight_kg: Number(s.weight_kg),
      reps: s.reps,
      duration_seconds: s.duration_seconds,
      rpe: s.rpe !== null ? Number(s.rpe) : null,
      rir: s.rir,
      is_completed: s.is_completed,
      completed_at: s.completed_at,
    })
    setsByEx.set(s.workout_exercise_id, arr)
  }

  const draft: ActiveWorkoutDraft = {
    id: workout.id,
    user_id: workout.user_id,
    template_id: workout.template_id,
    schedule_id: workout.schedule_id,
    title: workout.title,
    workout_date: workout.workout_date,
    status: workout.status === 'paused' ? 'paused' : 'in_progress',
    started_at: workout.started_at,
    paused_at: workout.paused_at,
    accumulated_paused_seconds: workout.accumulated_paused_seconds,
    notes: workout.notes,
    updated_at: workout.updated_at,
    exercises: exRes.data.map((e) => ({
      id: e.id,
      workout_id: e.workout_id,
      exercise_id: e.exercise_id,
      exercise_name_snapshot: e.exercise_name_snapshot,
      primary_muscle_snapshot: e.primary_muscle_snapshot,
      substituted_from_exercise_id: e.substituted_from_exercise_id,
      sort_order: e.sort_order,
      target_sets: e.target_sets,
      target_reps_min: e.target_reps_min,
      target_reps_max: e.target_reps_max,
      target_weight_kg: e.target_weight_kg !== null ? Number(e.target_weight_kg) : null,
      rest_seconds: e.rest_seconds,
      target_rpe: e.target_rpe !== null ? Number(e.target_rpe) : null,
      target_rir: e.target_rir,
      notes: e.notes,
      sets: setsByEx.get(e.id) ?? [],
    })),
  }

  if (workout.status === 'in_progress' || workout.status === 'paused') {
    await saveActiveWorkoutDraft(draft)
  }

  return draft
}

export async function fetchPreviousExerciseMap(
  userId: string,
  exerciseIds: string[],
  excludeWorkoutId: string
): Promise<Map<string, PreviousExerciseSession>> {
  const uniqueIds = Array.from(new Set(exerciseIds.filter(Boolean)))
  const result = new Map<string, PreviousExerciseSession>()
  if (uniqueIds.length === 0) return result

  const { data: rows, error } = await supabase
    .from('workout_exercises')
    .select(`
      id,
      exercise_id,
      workouts!inner ( id, title, workout_date, status, completed_at ),
      workout_sets ( * )
    `)
    .eq('user_id', userId)
    .in('exercise_id', uniqueIds)
    .neq('workout_id', excludeWorkoutId)
    .eq('workouts.status', 'completed')

  if (error || !rows) return result

  const sorted = [...(rows as unknown as Array<{
    id: string
    exercise_id: string
    workouts: { id: string; title: string; workout_date: string; completed_at: string | null }
    workout_sets: Tables<'workout_sets'>[]
  }>)].sort((a, b) => {
    const aTime = a.workouts.completed_at ?? a.workouts.workout_date
    const bTime = b.workouts.completed_at ?? b.workouts.workout_date
    return bTime.localeCompare(aTime)
  })

  for (const r of sorted) {
    if (!r.exercise_id || result.has(r.exercise_id)) continue
    result.set(r.exercise_id, {
      workoutDate: r.workouts.workout_date,
      workoutTitle: r.workouts.title,
      sets: [...(r.workout_sets || [])].sort((a, b) => a.set_number - b.set_number),
    })
  }

  return result
}

export async function completeWorkoutSession(params: {
  userId: string
  workoutId: string
  durationSeconds: number
  notes: string
}): Promise<{
  newPRs: Tables<'personal_records'>[]
  previousWorkout: Pick<Tables<'workouts'>, 'id' | 'title' | 'workout_date' | 'total_volume_kg' | 'total_working_sets' | 'duration_seconds'> | null
}> {
  const flushRes = await flushWorkoutSyncQueue(params.userId)
  if (flushRes.remaining > 0) {
    throw new Error('Offline changes are still pending sync. Reconnect before finishing workout.')
  }

  const { data: currentW } = await supabase
    .from('workouts')
    .select('template_id, title')
    .eq('id', params.workoutId)
    .eq('user_id', params.userId)
    .single()

  const { data: prs, error } = await supabase.rpc('complete_workout_with_prs', {
    p_workout_id: params.workoutId,
    p_duration_seconds: params.durationSeconds,
    p_notes: params.notes,
  })
  if (error) throw error

  await clearActiveWorkoutDraft(params.userId)

  let prevQuery = supabase
    .from('workouts')
    .select('id, title, workout_date, total_volume_kg, total_working_sets, duration_seconds')
    .eq('user_id', params.userId)
    .eq('status', 'completed')
    .neq('id', params.workoutId)
    .order('completed_at', { ascending: false })
    .limit(1)

  if (currentW?.template_id) {
    prevQuery = prevQuery.eq('template_id', currentW.template_id)
  } else if (currentW?.title) {
    prevQuery = prevQuery.eq('title', currentW.title)
  }

  const { data: prevList } = await prevQuery

  return {
    newPRs: prs ?? [],
    previousWorkout: prevList?.[0] ?? null,
  }
}

export async function discardWorkoutSession(userId: string, workoutId: string): Promise<void> {
  await supabase.from('workouts').delete().eq('id', workoutId).eq('user_id', userId)
  await clearActiveWorkoutDraft(userId)
  const ops = await listQueuedWorkoutOps(userId)
  for (const op of ops) {
    if (op.workout_id === workoutId) {
      await removeQueuedWorkoutOp(op.id)
    }
  }
}
