import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRightLeft,
  Award,
  Check,
  Clock,
  Pause,
  Play,
  Plus,
  Sparkles,
  Timer,
  Trash2,
  TrendingUp,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { formatDurationClock, formatDurationHuman, roundTo } from '@/lib/utils'
import {
  displayToKg,
  formatVolume,
  kgToDisplay,
  weightUnitLabel,
  type UnitSystem,
} from '@/lib/fitness/units'
import {
  calculateWorkingVolume,
  computeElapsedWorkoutSeconds,
  countWorkingSets,
  getProgressiveOverloadSuggestion,
  type SetType,
} from '@/lib/fitness/workout'
import {
  listQueuedWorkoutOps,
  type ActiveWorkoutDraft,
  type ActiveWorkoutDraftExercise,
  type ActiveWorkoutDraftSet,
} from '@/lib/offline/workoutQueue'
import {
  completeWorkoutSession,
  discardWorkoutSession,
  fetchPreviousExerciseMap,
  flushWorkoutSyncQueue,
  loadWorkoutForTracker,
  saveAndQueueWorkoutMutation,
} from '@/features/workouts/workoutService'
import { fetchExercisesWithSettings, type ExerciseWithUserSettings } from '@/features/exercises/exerciseService'
import { ExercisePickerDialog } from '@/features/exercises/ExercisePickerDialog'
import { ConfirmDialog, ErrorState, PageSkeleton } from '@/components/shared/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { Tables } from '@/types/database'

function playRestCompleteChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.14)
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.45)
  } catch {
    // Audio playback optional if blocked by browser autoplay policy
  }
}

export function LiveWorkoutPage() {
  const { workoutId } = useParams<{ workoutId: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { user, preferences, isOnline } = useAuth()
  const unitSystem: UnitSystem = (preferences?.unit_system as UnitSystem) || 'metric'
  const wLabel = weightUnitLabel(unitSystem)

  const [draft, setDraft] = useState<ActiveWorkoutDraft | null>(null)
  const draftRef = useRef<ActiveWorkoutDraft | null>(null)
  const applyDraft = useCallback((next: ActiveWorkoutDraft | null) => {
    draftRef.current = next
    setDraft(next)
  }, [])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [pendingOpsCount, setPendingOpsCount] = useState(0)

  // Live clock & rest timer
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [restRemaining, setRestRemaining] = useState<number | null>(null)
  const [restTotal, setRestTotal] = useState<number>(90)

  // Dialog states
  const [addExerciseOpen, setAddExerciseOpen] = useState(false)
  const [substituteTargetExId, setSubstituteTargetExId] = useState<string | null>(null)
  const [finishConfirmOpen, setFinishConfirmOpen] = useState(false)
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [summaryData, setSummaryData] = useState<{
    title: string
    totalExercises: number
    totalWorkingSets: number
    totalVolumeKg: number
    durationSeconds: number
    newPRs: Tables<'personal_records'>[]
    previousWorkout: Pick<
      Tables<'workouts'>,
      'id' | 'title' | 'workout_date' | 'total_volume_kg' | 'total_working_sets' | 'duration_seconds'
    > | null
  } | null>(null)

  const exercisesCatalogQuery = useQuery({
    queryKey: ['exercises-with-settings', user?.id],
    enabled: !!user?.id,
    queryFn: () => fetchExercisesWithSettings(user!.id),
  })
  const exercisesCatalogMap = useMemo(
    () => new Map((exercisesCatalogQuery.data ?? []).map((e) => [e.id, e])),
    [exercisesCatalogQuery.data]
  )

  const exerciseIds = useMemo(
    () => (draft?.exercises.map((e) => e.exercise_id).filter((id): id is string => !!id)) ?? [],
    [draft?.exercises]
  )

  const prevSessionsQuery = useQuery({
    queryKey: ['previous-exercise-sessions', user?.id, workoutId, exerciseIds.join(',')],
    enabled: !!user?.id && !!workoutId && exerciseIds.length > 0,
    queryFn: () => fetchPreviousExerciseMap(user!.id, exerciseIds, workoutId!),
  })

  const refreshQueueCount = useCallback(async () => {
    if (!user?.id) return
    const ops = await listQueuedWorkoutOps(user.id)
    setPendingOpsCount(ops.length)
  }, [user?.id])

  useEffect(() => {
    if (!user?.id || !workoutId) return
    let active = true
    setLoading(true)
    setLoadError(null)
    loadWorkoutForTracker(user.id, workoutId)
      .then((loaded) => {
        if (!active) return
        if (!loaded) {
          setLoadError('Workout session not found.')
        } else {
          applyDraft(loaded)
          setElapsedSeconds(
            computeElapsedWorkoutSeconds({
              startedAtIso: loaded.started_at,
              pausedAtIso: loaded.paused_at,
              accumulatedPausedSeconds: loaded.accumulated_paused_seconds,
            })
          )
        }
        setLoading(false)
        void refreshQueueCount()
      })
      .catch((err: Error) => {
        if (!active) return
        setLoadError(err.message)
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [user?.id, workoutId, refreshQueueCount, applyDraft])

  // Flush offline queue automatically when online
  useEffect(() => {
    if (!user?.id || !isOnline) return
    flushWorkoutSyncQueue(user.id).then(({ remaining }) => setPendingOpsCount(remaining))
  }, [user?.id, isOnline])

  // Elapsed clock tick
  useEffect(() => {
    if (!draft || draft.status === 'paused') return
    const id = window.setInterval(() => {
      setElapsedSeconds(
        computeElapsedWorkoutSeconds({
          startedAtIso: draft.started_at,
          pausedAtIso: draft.paused_at,
          accumulatedPausedSeconds: draft.accumulated_paused_seconds,
        })
      )
    }, 1000)
    return () => window.clearInterval(id)
  }, [draft])

  // Rest timer countdown
  const restEndTimeRef = useRef<number | null>(null)
  const isRestActive = restRemaining !== null
  useEffect(() => {
    if (!isRestActive) {
      restEndTimeRef.current = null
      return
    }
    const id = window.setInterval(() => {
      if (!restEndTimeRef.current) return
      const left = Math.max(0, Math.ceil((restEndTimeRef.current - Date.now()) / 1000))
      if (left <= 0) {
        setRestRemaining(null)
        restEndTimeRef.current = null
        playRestCompleteChime()
        toast.info('Rest timer finished — next set!')
      } else {
        setRestRemaining(left)
      }
    }, 250)
    return () => window.clearInterval(id)
  }, [isRestActive])

  const startRestTimer = (seconds: number) => {
    if (seconds <= 0) return
    restEndTimeRef.current = Date.now() + seconds * 1000
    setRestTotal(seconds)
    setRestRemaining(seconds)
  }

  const adjustRestTimer = (deltaSeconds: number) => {
    if (restEndTimeRef.current === null) return
    restEndTimeRef.current = Math.max(Date.now() + 1000, restEndTimeRef.current + deltaSeconds * 1000)
    setRestRemaining(Math.max(1, Math.ceil((restEndTimeRef.current - Date.now()) / 1000)))
  }

  const persistDraftLocallyAndQueue = useCallback(
    async (
      nextDraft: ActiveWorkoutDraft,
      kind: 'upsert_workout' | 'upsert_exercise' | 'delete_exercise' | 'upsert_set' | 'delete_set',
      payload: Record<string, unknown>
    ) => {
      await saveAndQueueWorkoutMutation(nextDraft, kind, payload)
      await refreshQueueCount()
    },
    [refreshQueueCount]
  )

  const updateDraftWorkoutMeta = async (patch: Partial<Pick<ActiveWorkoutDraft, 'title' | 'notes' | 'status' | 'paused_at' | 'accumulated_paused_seconds'>>) => {
    const current = draftRef.current
    if (!current) return
    const next: ActiveWorkoutDraft = {
      ...current,
      ...patch,
      updated_at: new Date().toISOString(),
    }
    applyDraft(next)
    await persistDraftLocallyAndQueue(next, 'upsert_workout', {
      id: next.id,
      user_id: next.user_id,
      title: next.title,
      notes: next.notes,
      status: next.status,
      paused_at: next.paused_at,
      accumulated_paused_seconds: next.accumulated_paused_seconds,
      duration_seconds: computeElapsedWorkoutSeconds({
        startedAtIso: next.started_at,
        pausedAtIso: next.paused_at,
        accumulatedPausedSeconds: next.accumulated_paused_seconds,
      }),
    })
  }

  const togglePause = async () => {
    const current = draftRef.current
    if (!current) return
    if (current.status === 'in_progress') {
      const pausedAt = new Date().toISOString()
      await updateDraftWorkoutMeta({ status: 'paused', paused_at: pausedAt })
      toast.info('Workout paused')
    } else {
      const pausedDuration = current.paused_at
        ? Math.max(0, Math.floor((Date.now() - new Date(current.paused_at).getTime()) / 1000))
        : 0
      await updateDraftWorkoutMeta({
        status: 'in_progress',
        paused_at: null,
        accumulated_paused_seconds: current.accumulated_paused_seconds + pausedDuration,
      })
      toast.success('Workout resumed')
    }
  }

  const updateSetField = async (
    exId: string,
    setId: string,
    updater: (s: ActiveWorkoutDraftSet) => ActiveWorkoutDraftSet,
    triggerRestForEx?: ActiveWorkoutDraftExercise
  ) => {
    const current = draftRef.current
    if (!current) return
    let updatedSet: ActiveWorkoutDraftSet | null = null
    const next: ActiveWorkoutDraft = {
      ...current,
      updated_at: new Date().toISOString(),
      exercises: current.exercises.map((ex) => {
        if (ex.id !== exId) return ex
        return {
          ...ex,
          sets: ex.sets.map((s) => {
            if (s.id !== setId) return s
            updatedSet = updater(s)
            return updatedSet
          }),
        }
      }),
    }
    applyDraft(next)
    if (updatedSet) {
      const s = updatedSet as ActiveWorkoutDraftSet
      if (
        triggerRestForEx &&
        s.is_completed &&
        s.set_type !== 'warmup' &&
        (preferences?.auto_start_rest_timer ?? true)
      ) {
        startRestTimer(triggerRestForEx.rest_seconds || preferences?.default_rest_seconds || 90)
      }
      await persistDraftLocallyAndQueue(next, 'upsert_set', {
        id: s.id,
        user_id: next.user_id,
        workout_id: next.id,
        workout_exercise_id: s.workout_exercise_id,
        set_number: s.set_number,
        set_type: s.set_type,
        weight_kg: s.weight_kg,
        reps: s.reps,
        duration_seconds: s.duration_seconds,
        rpe: s.rpe,
        rir: s.rir,
        is_completed: s.is_completed,
        completed_at: s.completed_at,
      })
    }
  }

  const addSetToExercise = async (exId: string) => {
    const current = draftRef.current
    if (!current) return
    let newSet: ActiveWorkoutDraftSet | null = null
    const next: ActiveWorkoutDraft = {
      ...current,
      updated_at: new Date().toISOString(),
      exercises: current.exercises.map((ex) => {
        if (ex.id !== exId) return ex
        const last = ex.sets[ex.sets.length - 1]
        newSet = {
          id: crypto.randomUUID(),
          workout_exercise_id: ex.id,
          workout_id: current.id,
          set_number: ex.sets.length + 1,
          set_type: 'working',
          weight_kg: last ? last.weight_kg : (ex.target_weight_kg ?? 0),
          reps: last ? last.reps : ex.target_reps_min,
          duration_seconds: null,
          rpe: null,
          rir: null,
          is_completed: false,
          completed_at: null,
        }
        return { ...ex, sets: [...ex.sets, newSet] }
      }),
    }
    applyDraft(next)
    if (newSet) {
      const s = newSet as ActiveWorkoutDraftSet
      await persistDraftLocallyAndQueue(next, 'upsert_set', {
        id: s.id,
        user_id: next.user_id,
        workout_id: next.id,
        workout_exercise_id: s.workout_exercise_id,
        set_number: s.set_number,
        set_type: s.set_type,
        weight_kg: s.weight_kg,
        reps: s.reps,
        is_completed: false,
      })
    }
  }

  const removeSetFromExercise = async (exId: string, setId: string) => {
    const current = draftRef.current
    if (!current) return
    const next: ActiveWorkoutDraft = {
      ...current,
      updated_at: new Date().toISOString(),
      exercises: current.exercises.map((ex) => {
        if (ex.id !== exId) return ex
        const filtered = ex.sets
          .filter((s) => s.id !== setId)
          .map((s, idx) => ({ ...s, set_number: idx + 1 }))
        return { ...ex, sets: filtered }
      }),
    }
    applyDraft(next)
    await persistDraftLocallyAndQueue(next, 'delete_set', { id: setId })
  }

  const addExerciseToWorkout = async (picked: ExerciseWithUserSettings) => {
    const current = draftRef.current
    if (!current) return
    const exId = crypto.randomUUID()
    const defaultRest = preferences?.default_rest_seconds ?? 90
    const initialSet: ActiveWorkoutDraftSet = {
      id: crypto.randomUUID(),
      workout_exercise_id: exId,
      workout_id: current.id,
      set_number: 1,
      set_type: 'working',
      weight_kg: 0,
      reps: 10,
      duration_seconds: null,
      rpe: null,
      rir: null,
      is_completed: false,
      completed_at: null,
    }
    const newEx: ActiveWorkoutDraftExercise = {
      id: exId,
      workout_id: current.id,
      exercise_id: picked.id,
      exercise_name_snapshot: picked.name,
      primary_muscle_snapshot: picked.primary_muscle,
      substituted_from_exercise_id: null,
      sort_order: current.exercises.length,
      target_sets: 3,
      target_reps_min: 8,
      target_reps_max: 12,
      target_weight_kg: null,
      rest_seconds: defaultRest,
      target_rpe: null,
      target_rir: 2,
      notes: picked.personal_notes || '',
      sets: [initialSet],
    }

    const next: ActiveWorkoutDraft = {
      ...current,
      updated_at: new Date().toISOString(),
      exercises: [...current.exercises, newEx],
    }
    applyDraft(next)
    await persistDraftLocallyAndQueue(next, 'upsert_exercise', {
      id: newEx.id,
      user_id: next.user_id,
      workout_id: next.id,
      exercise_id: newEx.exercise_id,
      exercise_name_snapshot: newEx.exercise_name_snapshot,
      primary_muscle_snapshot: newEx.primary_muscle_snapshot,
      substituted_from_exercise_id: null,
      sort_order: newEx.sort_order,
      target_sets: newEx.target_sets,
      target_reps_min: newEx.target_reps_min,
      target_reps_max: newEx.target_reps_max,
      rest_seconds: newEx.rest_seconds,
      target_rir: newEx.target_rir,
      notes: newEx.notes,
    })
    await persistDraftLocallyAndQueue(next, 'upsert_set', {
      id: initialSet.id,
      user_id: next.user_id,
      workout_id: next.id,
      workout_exercise_id: newEx.id,
      set_number: 1,
      set_type: 'working',
      weight_kg: 0,
      reps: 10,
      is_completed: false,
    })
  }

  const handleSubstituteExercise = async (picked: ExerciseWithUserSettings) => {
    const current = draftRef.current
    if (!current || !substituteTargetExId) return
    let updatedEx: ActiveWorkoutDraftExercise | null = null
    const next: ActiveWorkoutDraft = {
      ...current,
      updated_at: new Date().toISOString(),
      exercises: current.exercises.map((ex) => {
        if (ex.id !== substituteTargetExId) return ex
        updatedEx = {
          ...ex,
          substituted_from_exercise_id: ex.substituted_from_exercise_id ?? ex.exercise_id,
          exercise_id: picked.id,
          exercise_name_snapshot: picked.name,
          primary_muscle_snapshot: picked.primary_muscle,
        }
        return updatedEx
      }),
    }
    applyDraft(next)
    setSubstituteTargetExId(null)
    if (updatedEx) {
      const ex = updatedEx as ActiveWorkoutDraftExercise
      await persistDraftLocallyAndQueue(next, 'upsert_exercise', {
        id: ex.id,
        user_id: next.user_id,
        workout_id: next.id,
        exercise_id: ex.exercise_id,
        exercise_name_snapshot: ex.exercise_name_snapshot,
        primary_muscle_snapshot: ex.primary_muscle_snapshot,
        substituted_from_exercise_id: ex.substituted_from_exercise_id,
        sort_order: ex.sort_order,
        target_sets: ex.target_sets,
        target_reps_min: ex.target_reps_min,
        target_reps_max: ex.target_reps_max,
        target_weight_kg: ex.target_weight_kg,
        rest_seconds: ex.rest_seconds,
        notes: ex.notes,
      })
      toast.success(`Substituted with ${picked.name}`)
    }
  }

  const removeExercise = async (exId: string) => {
    const current = draftRef.current
    if (!current) return
    const next: ActiveWorkoutDraft = {
      ...current,
      updated_at: new Date().toISOString(),
      exercises: current.exercises
        .filter((e) => e.id !== exId)
        .map((e, idx) => ({ ...e, sort_order: idx })),
    }
    applyDraft(next)
    await persistDraftLocallyAndQueue(next, 'delete_exercise', { id: exId })
  }

  const liveAllSets = useMemo(() => draft?.exercises.flatMap((e) => e.sets) ?? [], [draft?.exercises])
  const liveVolumeKg = useMemo(() => calculateWorkingVolume(liveAllSets), [liveAllSets])
  const liveWorkingSets = useMemo(() => countWorkingSets(liveAllSets), [liveAllSets])

  const handleFinishWorkout = async () => {
    if (!draft || !user?.id) return
    setFinishing(true)
    try {
      const finalDuration = computeElapsedWorkoutSeconds({
        startedAtIso: draft.started_at,
        pausedAtIso: draft.paused_at,
        accumulatedPausedSeconds: draft.accumulated_paused_seconds,
      })
      const { newPRs, previousWorkout } = await completeWorkoutSession({
        userId: user.id,
        workoutId: draft.id,
        durationSeconds: finalDuration,
        notes: draft.notes,
      })

      qc.invalidateQueries({ queryKey: ['active-workout-summary', user.id] })
      qc.invalidateQueries({ queryKey: ['workouts-list', user.id] })
      qc.invalidateQueries({ queryKey: ['personal-records', user.id] })
      qc.invalidateQueries({ queryKey: ['overview-data', user.id] })
      qc.invalidateQueries({ queryKey: ['analytics-data', user.id] })
      qc.invalidateQueries({ queryKey: ['calendar-data', user.id] })

      if (newPRs.length > 0) {
        toast.success(`New Personal Record${newPRs.length > 1 ? 's' : ''} achieved (${newPRs.length})!`)
      } else {
        toast.success('Workout completed and saved!')
      }

      setFinishConfirmOpen(false)
      setSummaryData({
        title: draft.title,
        totalExercises: draft.exercises.length,
        totalWorkingSets: liveWorkingSets,
        totalVolumeKg: liveVolumeKg,
        durationSeconds: finalDuration,
        newPRs,
        previousWorkout,
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to finish workout')
    } finally {
      setFinishing(false)
    }
  }

  const handleDiscard = async () => {
    if (!draft || !user?.id) return
    await discardWorkoutSession(user.id, draft.id)
    qc.invalidateQueries({ queryKey: ['active-workout-summary', user.id] })
    toast.info('Workout discarded')
    navigate('/workouts', { replace: true })
  }

  if (loading) return <PageSkeleton cards={3} />
  if (loadError || !draft) {
    return (
      <ErrorState
        title="Workout session unavailable"
        message={loadError ?? 'Unable to load active workout'}
        onRetry={() => navigate('/workouts')}
      />
    )
  }

  const targetSubstituteCatalog = substituteTargetExId
    ? draft.exercises.find((e) => e.id === substituteTargetExId)
    : undefined
  const substituteMeta = targetSubstituteCatalog?.exercise_id
    ? exercisesCatalogMap.get(targetSubstituteCatalog.exercise_id)
    : undefined

  return (
    <div className="space-y-6 pb-20">
      {/* Top Sticky Live Telemetry Header */}
      <Card className="border-[#C5F36A]/35 bg-card/95 backdrop-blur-md">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant={draft.status === 'paused' ? 'secondary' : 'lime'}>
                  {draft.status === 'paused' ? 'Paused' : 'Live Session'}
                </Badge>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  {isOnline && pendingOpsCount === 0 ? (
                    <>
                      <Wifi className="h-3.5 w-3.5 text-[#4B720B] dark:text-[#C5F36A]" /> Auto-saved
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                      {pendingOpsCount > 0 ? `Offline — ${pendingOpsCount} change(s) queued` : 'Offline'}
                    </>
                  )}
                </span>
              </div>
              <Input
                value={draft.title}
                onChange={(e) => applyDraft({ ...draft, title: e.target.value })}
                onBlur={() => void updateDraftWorkoutMeta({ title: draft.title.trim() || 'Workout' })}
                className="mt-2 text-lg font-bold border-transparent px-0 h-auto bg-transparent focus-visible:ring-0 focus-visible:border-border"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={togglePause}>
                {draft.status === 'paused' ? (
                  <>
                    <Play className="h-4 w-4 fill-current" /> Resume
                  </>
                ) : (
                  <>
                    <Pause className="h-4 w-4" /> Pause
                  </>
                )}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={() => setDiscardConfirmOpen(true)}
              >
                Discard
              </Button>
              <Button variant="lime" size="sm" onClick={() => setFinishConfirmOpen(true)}>
                <Check className="h-4 w-4 stroke-[2.5]" /> Finish Workout
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-border">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" /> Elapsed
              </span>
              <p className="text-lg sm:text-xl font-bold tabular-nums font-mono mt-0.5">
                {formatDurationClock(elapsedSeconds)}
              </p>
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Working Sets
              </span>
              <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5">{liveWorkingSets}</p>
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Volume ({wLabel})
              </span>
              <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5">
                {formatVolume(liveVolumeKg, unitSystem)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Rest Timer Floating Control */}
      {restRemaining !== null ? (
        <div className="sticky top-16 lg:top-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#5E9BFF]/40 bg-[#121826] text-white px-4 py-3 shadow-lg">
          <div className="flex items-center gap-2.5">
            <Timer className="h-5 w-5 text-[#5E9BFF] animate-pulse" />
            <div>
              <span className="text-xs text-slate-300 block leading-none">Rest Timer</span>
              <span className="text-xl font-bold font-mono tabular-nums">
                {formatDurationClock(restRemaining)}
              </span>
              <span className="text-xs text-slate-400 ml-2">/ {formatDurationClock(restTotal)}</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="secondary" className="h-8 text-xs" onClick={() => adjustRestTimer(-15)}>
              -15s
            </Button>
            <Button size="sm" variant="secondary" className="h-8 text-xs" onClick={() => adjustRestTimer(15)}>
              +15s
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs border-slate-600 text-white hover:bg-slate-800"
              onClick={() => {
                restEndTimeRef.current = null
                setRestRemaining(null)
              }}
            >
              Skip
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-xl border border-border bg-card/60 px-4 py-2.5 text-xs">
          <span className="text-muted-foreground flex items-center gap-1.5">
            <Timer className="h-4 w-4" /> Manual Rest Timer
          </span>
          <div className="flex items-center gap-1.5">
            {[60, 90, 120, 180].map((sec) => (
              <Button key={sec} variant="secondary" size="sm" className="h-7 px-2.5 text-xs" onClick={() => startRestTimer(sec)}>
                {sec}s
              </Button>
            ))}
          </div>
        </div>
      )}

      {/* Workout Notes */}
      <Textarea
        value={draft.notes}
        onChange={(e) => applyDraft({ ...draft, notes: e.target.value })}
        onBlur={() => void updateDraftWorkoutMeta({ notes: draft.notes })}
        placeholder="Session notes (energy, sleep, belt/straps, cues)..."
        className="min-h-[64px]"
      />

      {/* Exercise Cards */}
      <div className="space-y-4">
        {draft.exercises.map((ex, exIdx) => {
          const prevSession = ex.exercise_id ? prevSessionsQuery.data?.get(ex.exercise_id) : undefined
          const catalogItem = ex.exercise_id ? exercisesCatalogMap.get(ex.exercise_id) : undefined
          const overloadHint =
            (preferences?.show_progression_hints ?? true) && prevSession
              ? getProgressiveOverloadSuggestion({
                  targetSets: ex.target_sets,
                  targetRepsMin: ex.target_reps_min,
                  targetRepsMax: ex.target_reps_max,
                  targetWeightKg: ex.target_weight_kg,
                  isCompound: catalogItem?.is_compound ?? true,
                  previousSets: prevSession.sets.map((s) => ({
                    set_type: s.set_type as SetType,
                    weight_kg: Number(s.weight_kg),
                    reps: s.reps,
                    is_completed: s.is_completed,
                    rpe: s.rpe !== null ? Number(s.rpe) : null,
                    rir: s.rir,
                  })),
                  unitSystem,
                })
              : null

          return (
            <Card key={ex.id}>
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle className="text-base">
                        {exIdx + 1}. {ex.exercise_name_snapshot}
                      </CardTitle>
                      <Badge variant="outline">{ex.primary_muscle_snapshot}</Badge>
                      {ex.substituted_from_exercise_id && (
                        <Badge variant="blue" className="text-[10px]">Substituted</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                      Target: {ex.target_sets} × {ex.target_reps_min}
                      {ex.target_reps_max !== ex.target_reps_min ? `–${ex.target_reps_max}` : ''} reps
                      {ex.target_weight_kg ? ` @ ${kgToDisplay(ex.target_weight_kg, unitSystem)} ${wLabel}` : ''}
                      {ex.target_rir !== null ? ` · RIR ${ex.target_rir}` : ''}
                      {ex.target_rpe !== null ? ` · RPE ${ex.target_rpe}` : ''}
                      {` · Rest ${ex.rest_seconds}s`}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => setSubstituteTargetExId(ex.id)}
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" /> Substitute
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => void removeExercise(ex.id)}
                      title="Remove exercise"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Previous session performance */}
                {prevSession && (
                  <div className="mt-2 rounded-xl bg-secondary/50 px-3 py-2 text-xs">
                    <span className="font-medium text-muted-foreground">
                      Previous ({prevSession.workoutDate}):{' '}
                    </span>
                    <span className="text-foreground tabular-nums">
                      {prevSession.sets
                        .filter((s) => s.is_completed)
                        .map(
                          (s) =>
                            `${s.set_type === 'warmup' ? 'W ' : ''}${kgToDisplay(Number(s.weight_kg), unitSystem)}${wLabel}×${s.reps}`
                        )
                        .join(', ') || 'No completed sets'}
                    </span>
                  </div>
                )}

                {/* Transparent Progressive Overload Hint */}
                {overloadHint && (
                  <div className="mt-2 flex items-start gap-2 rounded-xl border border-[#C5F36A]/30 bg-[#C5F36A]/8 px-3 py-2 text-xs text-foreground">
                    <Sparkles className="h-4 w-4 text-[#4B720B] dark:text-[#C5F36A] shrink-0 mt-0.5" />
                    <span>{overloadHint.reason}</span>
                  </div>
                )}
              </CardHeader>

              <CardContent className="space-y-2.5">
                {/* Set Headers */}
                <div className="grid grid-cols-12 gap-1.5 px-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  <div className="col-span-2 sm:col-span-2">Set / Type</div>
                  <div className="col-span-3 sm:col-span-3">Weight ({wLabel})</div>
                  <div className="col-span-2 sm:col-span-2">Reps</div>
                  <div className="col-span-2 sm:col-span-2">RIR</div>
                  <div className="col-span-1 sm:col-span-1">RPE</div>
                  <div className="col-span-2 sm:col-span-2 text-right">Done</div>
                </div>

                {ex.sets.map((setItem) => {
                  const displayW = roundTo(kgToDisplay(setItem.weight_kg, unitSystem), 1)
                  return (
                    <div
                      key={setItem.id}
                      className={`grid grid-cols-12 gap-1.5 items-center rounded-xl border px-2 py-1.5 transition-colors ${
                        setItem.is_completed
                          ? 'border-[#C5F36A]/40 bg-[#C5F36A]/8'
                          : setItem.set_type === 'warmup'
                            ? 'border-amber-500/25 bg-amber-500/5'
                            : 'border-border bg-background/40'
                      }`}
                    >
                      <div className="col-span-2 sm:col-span-2">
                        <Select
                          value={setItem.set_type}
                          onValueChange={(val) =>
                            void updateSetField(ex.id, setItem.id, (s) => ({
                              ...s,
                              set_type: val as SetType,
                            }))
                          }
                        >
                          <SelectTrigger className="h-8 px-2 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="working">#{setItem.set_number}</SelectItem>
                            <SelectItem value="warmup">W (Warmup)</SelectItem>
                            <SelectItem value="dropset">Drop</SelectItem>
                            <SelectItem value="failure">Fail</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="col-span-3 sm:col-span-3">
                        <Input
                          type="number"
                          step="0.5"
                          min={0}
                          className="h-8 px-2 text-sm tabular-nums"
                          value={displayW}
                          onChange={(e) => {
                            const nextDisplay = Number(e.target.value)
                            const nextKg = Number.isNaN(nextDisplay) ? 0 : displayToKg(Math.max(0, nextDisplay), unitSystem)
                            void updateSetField(ex.id, setItem.id, (s) => ({
                              ...s,
                              weight_kg: nextKg,
                            }))
                          }}
                        />
                      </div>

                      <div className="col-span-2 sm:col-span-2">
                        <Input
                          type="number"
                          min={0}
                          className="h-8 px-2 text-sm tabular-nums"
                          value={setItem.reps}
                          onChange={(e) => {
                            const reps = Math.max(0, parseInt(e.target.value || '0', 10) || 0)
                            void updateSetField(ex.id, setItem.id, (s) => ({ ...s, reps }))
                          }}
                        />
                      </div>

                      <div className="col-span-2 sm:col-span-2">
                        <Input
                          type="number"
                          min={0}
                          max={10}
                          placeholder="—"
                          className="h-8 px-2 text-xs tabular-nums"
                          value={setItem.rir ?? ''}
                          onChange={(e) => {
                            const val = e.target.value === '' ? null : Math.min(10, Math.max(0, Number(e.target.value)))
                            void updateSetField(ex.id, setItem.id, (s) => ({ ...s, rir: val }))
                          }}
                        />
                      </div>

                      <div className="col-span-1 sm:col-span-1">
                        <Input
                          type="number"
                          step="0.5"
                          min={1}
                          max={10}
                          placeholder="—"
                          className="h-8 px-1.5 text-xs tabular-nums"
                          value={setItem.rpe ?? ''}
                          onChange={(e) => {
                            const val = e.target.value === '' ? null : Math.min(10, Math.max(1, Number(e.target.value)))
                            void updateSetField(ex.id, setItem.id, (s) => ({ ...s, rpe: val }))
                          }}
                        />
                      </div>

                      <div className="col-span-2 sm:col-span-2 flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant={setItem.is_completed ? 'lime' : 'outline'}
                          className="h-8 w-8"
                          aria-label={`Complete set ${setItem.set_number}`}
                          onClick={() =>
                            void updateSetField(
                              ex.id,
                              setItem.id,
                              (s) => ({
                                ...s,
                                is_completed: !s.is_completed,
                                completed_at: !s.is_completed ? new Date().toISOString() : null,
                              }),
                              ex
                            )
                          }
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-7 text-muted-foreground hover:text-destructive"
                          aria-label={`Delete set ${setItem.set_number}`}
                          onClick={() => void removeSetFromExercise(ex.id, setItem.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  )
                })}

                <div className="flex items-center justify-between pt-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void addSetToExercise(ex.id)}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Set
                  </Button>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Exercise Vol: {formatVolume(calculateWorkingVolume(ex.sets), unitSystem)}
                  </span>
                </div>
              </CardContent>
            </Card>
          )
        })}

        <Button
          type="button"
          variant="outline"
          className="w-full py-6 border-dashed"
          onClick={() => setAddExerciseOpen(true)}
        >
          <Plus className="h-4 w-4" /> Add Exercise to Session
        </Button>
      </div>

      {/* Add Exercise Picker */}
      <ExercisePickerDialog
        open={addExerciseOpen}
        onOpenChange={setAddExerciseOpen}
        onSelect={(picked) => void addExerciseToWorkout(picked)}
      />

      {/* Substitute Exercise Picker */}
      <ExercisePickerDialog
        open={!!substituteTargetExId}
        onOpenChange={(o) => !o && setSubstituteTargetExId(null)}
        title="Substitute Exercise"
        description="Choose a replacement exercise for this session. Your planned template stays unchanged."
        preferredSubstituteIds={substituteMeta?.substitute_exercise_ids ?? []}
        preferredMuscle={targetSubstituteCatalog?.primary_muscle_snapshot}
        onSelect={(picked) => void handleSubstituteExercise(picked)}
      />

      {/* Confirm Finish */}
      <ConfirmDialog
        open={finishConfirmOpen}
        onOpenChange={setFinishConfirmOpen}
        title="Complete workout?"
        description={`You logged ${liveWorkingSets} completed working set(s) (${formatVolume(liveVolumeKg, unitSystem)}). REPLOG will save your session and automatically check for new Personal Records.`}
        confirmLabel="Complete & Save Workout"
        loading={finishing}
        onConfirm={handleFinishWorkout}
      />

      {/* Confirm Discard */}
      <ConfirmDialog
        open={discardConfirmOpen}
        onOpenChange={setDiscardConfirmOpen}
        title="Discard active workout?"
        description="This permanently deletes the in-progress workout and all logged sets from this session."
        confirmLabel="Discard Session"
        destructive
        onConfirm={handleDiscard}
      />

      {/* Post-Workout Summary Modal */}
      <Dialog
        open={!!summaryData}
        onOpenChange={(o) => {
          if (!o) {
            setSummaryData(null)
            navigate('/workouts')
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Award className="h-5 w-5 text-[#C5F36A]" />
              Workout Complete — {summaryData?.title}
            </DialogTitle>
            <DialogDescription>
              Session saved to your training log and PR engine.
            </DialogDescription>
          </DialogHeader>

          {summaryData && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-secondary/50 p-3">
                  <span className="text-xs text-muted-foreground">Duration</span>
                  <p className="text-lg font-bold tabular-nums">{formatDurationHuman(summaryData.durationSeconds)}</p>
                </div>
                <div className="rounded-xl bg-secondary/50 p-3">
                  <span className="text-xs text-muted-foreground">Total Volume</span>
                  <p className="text-lg font-bold tabular-nums">{formatVolume(summaryData.totalVolumeKg, unitSystem)}</p>
                </div>
                <div className="rounded-xl bg-secondary/50 p-3">
                  <span className="text-xs text-muted-foreground">Exercises</span>
                  <p className="text-lg font-bold tabular-nums">{summaryData.totalExercises}</p>
                </div>
                <div className="rounded-xl bg-secondary/50 p-3">
                  <span className="text-xs text-muted-foreground">Working Sets</span>
                  <p className="text-lg font-bold tabular-nums">{summaryData.totalWorkingSets}</p>
                </div>
              </div>

              {summaryData.previousWorkout && (
                <div className="rounded-xl border border-border p-3 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <TrendingUp className="h-4 w-4 text-[#5E9BFF]" />
                    Previous Session Comparison ({summaryData.previousWorkout.workout_date})
                  </div>
                  <p className="text-muted-foreground tabular-nums">
                    Volume delta:{' '}
                    <span className="font-semibold text-foreground">
                      {summaryData.totalVolumeKg - Number(summaryData.previousWorkout.total_volume_kg) >= 0 ? '+' : ''}
                      {formatVolume(
                        summaryData.totalVolumeKg - Number(summaryData.previousWorkout.total_volume_kg),
                        unitSystem
                      )}
                    </span>{' '}
                    · Sets delta:{' '}
                    <span className="font-semibold text-foreground">
                      {summaryData.totalWorkingSets - summaryData.previousWorkout.total_working_sets >= 0 ? '+' : ''}
                      {summaryData.totalWorkingSets - summaryData.previousWorkout.total_working_sets}
                    </span>
                  </p>
                </div>
              )}

              {summaryData.newPRs.length > 0 && (
                <div className="rounded-xl border border-[#C5F36A]/40 bg-[#C5F36A]/10 p-3 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#4B720B] dark:text-[#C5F36A]">
                    New Personal Records ({summaryData.newPRs.length})
                  </p>
                  <div className="space-y-1.5">
                    {summaryData.newPRs.map((pr) => (
                      <div key={pr.id} className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">{pr.exercise_name_snapshot}</span>
                        <Badge variant="lime" className="tabular-nums">
                          {pr.record_type.replace(/_/g, ' ')}:{' '}
                          {pr.record_type === 'best_reps_at_weight'
                            ? `${pr.value} reps @ ${kgToDisplay(Number(pr.weight_kg), unitSystem)}${wLabel}`
                            : `${kgToDisplay(Number(pr.value), unitSystem)} ${wLabel}`}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              variant="lime"
              onClick={() => {
                setSummaryData(null)
                navigate('/workouts')
              }}
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
