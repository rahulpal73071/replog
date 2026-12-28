import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Dumbbell,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { displayToKg, kgToDisplay, weightUnitLabel, type UnitSystem } from '@/lib/fitness/units'
import { toIsoDate } from '@/lib/utils'
import { ApplyPlanDialog } from './ApplyPlanDialog'
import { AiProxyError, type SuggestedPlan, type WorkoutAnalysis } from './aiSchemas'
import {
  normalizeMuscleSlug,
  parseNaturalLanguageWorkout,
  runWorkoutAnalysis,
  saveConfirmedNlWorkout,
} from './aiService'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'

export function AiWorkoutAnalysisDialog({
  open,
  onOpenChange,
  workoutId,
  workoutTitle,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workoutId?: string
  workoutTitle?: string
}) {
  const [analysis, setAnalysis] = useState<WorkoutAnalysis | null>(null)
  const [modelUsed, setModelUsed] = useState('')
  const [errInfo, setErrInfo] = useState<{ code: string; message: string; hint: string } | null>(null)
  const [planToApply, setPlanToApply] = useState<SuggestedPlan | null>(null)

  const analyzeMutation = useMutation({
    mutationFn: () => runWorkoutAnalysis(workoutId),
    onSuccess: (res) => {
      setErrInfo(null)
      setAnalysis(res.data)
      setModelUsed(res.modelId)
    },
    onError: (err: unknown) => {
      if (err instanceof AiProxyError) {
        setErrInfo({ code: err.code, message: err.message, hint: err.hint })
      } else {
        setErrInfo({
          code: 'AI_ERROR',
          message: (err as Error)?.message ?? 'Workout analysis failed.',
          hint: 'Check AI Settings and retry.',
        })
      }
    },
  })

  useEffect(() => {
    if (open) {
      setAnalysis(null)
      setErrInfo(null)
      analyzeMutation.mutate()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, workoutId])

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#4B720B] dark:text-[#C5F36A]" />
              {workoutTitle ? `AI Analysis: ${workoutTitle}` : 'AI Training Block & Volume Analysis'}
            </DialogTitle>
            <DialogDescription>
              Evaluates session comparisons, stalled lifts, volume balance, missing muscle groups,
              substitutions, and next-session overload targets.
            </DialogDescription>
          </DialogHeader>

          {analyzeMutation.isPending && (
            <div className="space-y-3 py-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Sparkles className="h-4 w-4 animate-pulse text-[#C5F36A]" />
                Inspecting your workout sets, muscle volume, and PR history with Gemini...
              </div>
              <Skeleton className="h-20 w-full rounded-xl" />
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          )}

          {errInfo && !analyzeMutation.isPending && (
            <Card className="border-destructive/40 bg-destructive/10">
              <CardContent className="p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <AlertTriangle className="h-4 w-4 text-destructive" />
                  <span>{errInfo.message}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {errInfo.code}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{errInfo.hint}</p>
                <div className="flex gap-2 pt-1">
                  <Button size="sm" variant="outline" onClick={() => analyzeMutation.mutate()}>
                    <RefreshCw className="h-3.5 w-3.5" /> Retry
                  </Button>
                  <Button size="sm" variant="lime" asChild>
                    <Link to="/ai-settings" onClick={() => onOpenChange(false)}>
                      Open AI Settings
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {analysis && !analyzeMutation.isPending && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-secondary/35 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Executive Summary
                  </span>
                  {modelUsed && (
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {modelUsed}
                    </Badge>
                  )}
                </div>
                <p className="text-sm leading-relaxed">{analysis.summary}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-border bg-card p-3.5 space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Session-to-Session Comparison
                  </p>
                  <p className="text-sm leading-relaxed">{analysis.sessionComparison}</p>
                </div>

                <div className="rounded-xl border border-border bg-card p-3.5 space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Volume & Recovery Assessment
                  </p>
                  <p className="text-sm leading-relaxed">{analysis.volumeAssessment}</p>
                </div>
              </div>

              {(analysis.stalledExercises.length > 0 || analysis.muscleVolumeGaps.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border bg-card p-3.5 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-500">
                      Stalled / Plateaued Exercises
                    </p>
                    {analysis.stalledExercises.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {analysis.stalledExercises.map((ex, i) => (
                          <Badge key={i} variant="outline">
                            {ex}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">No stalled lifts flagged.</p>
                    )}
                  </div>

                  <div className="rounded-xl border border-border bg-card p-3.5 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#5E9BFF]">
                      Under-Trained Muscle Groups (7d)
                    </p>
                    {analysis.muscleVolumeGaps.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {analysis.muscleVolumeGaps.map((mg, i) => (
                          <Badge key={i} variant="blue" className="capitalize">
                            {mg}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">Balanced weekly stimulus detected.</p>
                    )}
                  </div>
                </div>
              )}

              {analysis.nextSessionTargets.length > 0 && (
                <div className="rounded-xl border border-border bg-card p-3.5 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#4B720B] dark:text-[#C5F36A]">
                    Next Session Progression Targets
                  </p>
                  <div className="space-y-1.5">
                    {analysis.nextSessionTargets.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary/40 px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-foreground">{item.exercise}</span>
                        <span className="text-[#4B720B] dark:text-[#C5F36A] font-medium">
                          {item.target}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {analysis.substitutions.length > 0 && (
                <div className="rounded-xl border border-border bg-card p-3.5 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Recommended Substitutions
                  </p>
                  <div className="space-y-2">
                    {analysis.substitutions.map((sub, idx) => (
                      <div key={idx} className="rounded-lg bg-secondary/40 p-2.5 text-xs space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                          <span>{sub.currentExercise}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="text-[#5E9BFF]">{sub.suggestedAlternative}</span>
                        </div>
                        <p className="text-muted-foreground">{sub.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {analysis.suggestedPlan && (
                <div className="rounded-xl border border-[#C5F36A]/40 bg-[#C5F36A]/5 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold flex items-center gap-2">
                      <Dumbbell className="h-4 w-4 text-[#4B720B] dark:text-[#C5F36A]" />
                      Suggested Follow-Up Plan: {analysis.suggestedPlan.name}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {analysis.suggestedPlan.exercises.length} exercises · ~
                      {analysis.suggestedPlan.estimatedDurationMin} min · Requires your confirmation to save
                    </p>
                  </div>
                  <Button
                    variant="lime"
                    size="sm"
                    onClick={() => setPlanToApply(analysis.suggestedPlan)}
                  >
                    Apply Suggestion
                  </Button>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            {analysis && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => analyzeMutation.mutate()}
                disabled={analyzeMutation.isPending}
              >
                <RefreshCw className="h-4 w-4" />
                Regenerate
              </Button>
            )}
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ApplyPlanDialog
        open={!!planToApply}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPlanToApply(null)
        }}
        plan={planToApply}
      />
    </>
  )
}

interface EditableWorkoutExercise {
  exerciseId: string | null
  exerciseName: string
  primaryMuscle: string
  sets: Array<{
    set_type: 'working' | 'warmup' | 'dropset' | 'failure'
    weightDisplay: string
    reps: string
    rpe: string
  }>
}

export function NlWorkoutLogDialog({
  open,
  onOpenChange,
  defaultDate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultDate?: string
}) {
  const { user, preferences } = useAuth()
  const unit: UnitSystem = (preferences?.unit_system as UnitSystem) ?? 'metric'
  const qc = useQueryClient()

  const [rawText, setRawText] = useState('')
  const [workoutDate, setWorkoutDate] = useState(defaultDate || toIsoDate(new Date()))
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [exercises, setExercises] = useState<EditableWorkoutExercise[]>([])
  const [warnings, setWarnings] = useState<string[]>([])
  const [hasPreview, setHasPreview] = useState(false)
  const [errInfo, setErrInfo] = useState<{ code: string; message: string; hint: string } | null>(null)

  const catalogQuery = useQuery({
    queryKey: ['ai-exercise-catalog', user?.id],
    enabled: !!user && open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('exercises')
        .select('id, name, primary_muscle')
        .order('name', { ascending: true })
        .limit(400)
      if (error) throw error
      return data ?? []
    },
  })

  useEffect(() => {
    if (open) {
      setWorkoutDate(defaultDate || toIsoDate(new Date()))
      setErrInfo(null)
    }
  }, [open, defaultDate])

  const parseMutation = useMutation({
    mutationFn: () => parseNaturalLanguageWorkout(rawText.trim()),
    onSuccess: (res) => {
      setErrInfo(null)
      const catalog = catalogQuery.data ?? []
      setTitle(res.data.title)
      setNotes(res.data.notes)
      setWarnings(res.data.warnings)
      setExercises(
        res.data.exercises.map((ex) => {
          const matchedRow =
            catalog.find((c) => c.id === ex.matched_exercise_id) ??
            catalog.find((c) => c.name.toLowerCase() === ex.exercise_name.toLowerCase()) ??
            null

          return {
            exerciseId: matchedRow?.id ?? null,
            exerciseName: matchedRow?.name ?? ex.exercise_name,
            primaryMuscle: matchedRow?.primary_muscle ?? normalizeMuscleSlug(ex.primary_muscle),
            sets: ex.sets.map((s) => ({
              set_type: s.set_type,
              weightDisplay: String(kgToDisplay(s.weight_kg, unit)),
              reps: String(s.reps),
              rpe: s.rpe !== null && s.rpe !== undefined ? String(s.rpe) : '',
            })),
          }
        })
      )
      setHasPreview(true)
    },
    onError: (err: unknown) => {
      if (err instanceof AiProxyError) {
        setErrInfo({ code: err.code, message: err.message, hint: err.hint })
      } else {
        setErrInfo({
          code: 'AI_ERROR',
          message: (err as Error)?.message ?? 'Could not parse workout entry.',
          hint: 'Verify AI Settings or refine your workout description.',
        })
      }
    },
  })

  const createCustomExerciseMutation = useMutation({
    mutationFn: async (exIdx: number) => {
      const target = exercises[exIdx]
      if (!user || !target) throw new Error('Missing exercise')
      const { data, error } = await supabase
        .from('exercises')
        .insert({
          user_id: user.id,
          name: target.exerciseName.trim(),
          primary_muscle: normalizeMuscleSlug(target.primaryMuscle),
          equipment: 'other',
          exercise_type: 'strength',
          is_compound: true,
        })
        .select('id, name, primary_muscle')
        .single()
      if (error || !data) throw error ?? new Error('Could not create custom exercise.')
      return { exIdx, created: data }
    },
    onSuccess: ({ exIdx, created }) => {
      qc.invalidateQueries({ queryKey: ['ai-exercise-catalog', user?.id] })
      qc.invalidateQueries({ queryKey: ['exercises', user?.id] })
      setExercises((prev) =>
        prev.map((e, i) =>
          i === exIdx
            ? { ...e, exerciseId: created.id, exerciseName: created.name, primaryMuscle: created.primary_muscle }
            : e
        )
      )
      toast.success(`Added "${created.name}" to your Exercise Library`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Sign in required')
      return saveConfirmedNlWorkout({
        userId: user.id,
        workoutDate,
        title,
        notes,
        exercises: exercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseName,
          primaryMuscle: ex.primaryMuscle,
          sets: ex.sets.map((s) => ({
            set_type: s.set_type,
            weight_kg: displayToKg(Number(s.weightDisplay) || 0, unit),
            reps: Math.max(0, Math.round(Number(s.reps) || 0)),
            rpe: s.rpe.trim() ? Number(s.rpe) : null,
            rir: null,
          })),
        })),
      })
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['workouts-list', user?.id] })
      qc.invalidateQueries({ queryKey: ['workouts', user?.id] })
      qc.invalidateQueries({ queryKey: ['overview-data', user?.id] })
      qc.invalidateQueries({ queryKey: ['personal-records', user?.id] })
      qc.invalidateQueries({ queryKey: ['prs', user?.id] })
      qc.invalidateQueries({ queryKey: ['calendar-data', user?.id] })
      if (res.newPRs.length > 0) {
        toast.success(`Workout logged with ${res.newPRs.length} new Personal Record(s)!`, {
          icon: <Award className="h-4 w-4 text-[#C5F36A]" />,
        })
      } else {
        toast.success('Workout logged and volume updated')
      }
      setRawText('')
      setHasPreview(false)
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const catalog = catalogQuery.data ?? []
  const hasUnmapped = exercises.some((e) => !e.exerciseId)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#4B720B] dark:text-[#C5F36A]" />
            Log Workout from Natural Language
          </DialogTitle>
          <DialogDescription>
            Describe your workout in plain English. Gemini extracts exercises and sets for your
            review before saving to your log.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="nl-workout-input">Workout Description</Label>
              <Textarea
                id="nl-workout-input"
                rows={3}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Today I did bench press 3 sets of 10 with 50 kg, then incline dumbbell press 3 sets of 8 with 20 kg."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nl-workout-date">Workout Date</Label>
              <Input
                id="nl-workout-date"
                type="date"
                value={workoutDate}
                onChange={(e) => setWorkoutDate(e.target.value)}
              />
              <Button
                type="button"
                variant="lime"
                className="w-full mt-2"
                disabled={!rawText.trim() || parseMutation.isPending}
                onClick={() => parseMutation.mutate()}
              >
                <Sparkles className="h-4 w-4" />
                {parseMutation.isPending ? 'Parsing...' : 'Parse Workout'}
              </Button>
            </div>
          </div>

          {errInfo && (
            <Card className="border-destructive/40 bg-destructive/10">
              <CardContent className="p-3 text-xs space-y-1">
                <div className="font-semibold flex items-center gap-1.5 text-foreground">
                  <AlertTriangle className="h-4 w-4 text-destructive" />
                  {errInfo.message}
                </div>
                <p className="text-muted-foreground">{errInfo.hint}</p>
              </CardContent>
            </Card>
          )}

          {hasPreview && (
            <div className="space-y-4 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">
                  Review & Confirm Structured Sets (Nothing Saved Yet)
                </h3>
                <Badge variant="blue">Preview Mode</Badge>
              </div>

              {warnings.length > 0 && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs space-y-1">
                  <p className="font-semibold text-amber-500">AI Parsing Notes</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                    {warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Workout Title</Label>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Workout Notes</Label>
                  <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>
              </div>

              <div className="space-y-3">
                {exercises.map((ex, exIdx) => (
                  <div
                    key={exIdx}
                    className="rounded-xl border border-border bg-card p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                        <Select
                          value={ex.exerciseId ?? '__unmapped__'}
                          onValueChange={(val) => {
                            if (val === '__unmapped__') return
                            const picked = catalog.find((c) => c.id === val)
                            if (!picked) return
                            setExercises((prev) =>
                              prev.map((item, i) =>
                                i === exIdx
                                  ? {
                                      ...item,
                                      exerciseId: picked.id,
                                      exerciseName: picked.name,
                                      primaryMuscle: picked.primary_muscle,
                                    }
                                  : item
                              )
                            )
                          }}
                        >
                          <SelectTrigger className="h-9">
                            <SelectValue placeholder="Match library exercise..." />
                          </SelectTrigger>
                          <SelectContent className="max-h-60">
                            {!ex.exerciseId && (
                              <SelectItem value="__unmapped__">
                                Unmapped: {ex.exerciseName} (select match or create)
                              </SelectItem>
                            )}
                            {catalog.map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.name} ({c.primary_muscle})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        {!ex.exerciseId ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={createCustomExerciseMutation.isPending}
                            onClick={() => createCustomExerciseMutation.mutate(exIdx)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Create "{ex.exerciseName}"
                          </Button>
                        ) : (
                          <Badge variant="lime" className="gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Matched
                          </Badge>
                        )}
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() =>
                          setExercises((prev) => prev.filter((_, i) => i !== exIdx))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    <div className="space-y-2">
                      {ex.sets.map((set, sIdx) => (
                        <div
                          key={sIdx}
                          className="grid grid-cols-12 gap-2 items-center text-xs"
                        >
                          <span className="col-span-1 text-muted-foreground tabular-nums">
                            #{sIdx + 1}
                          </span>
                          <div className="col-span-3">
                            <Select
                              value={set.set_type}
                              onValueChange={(val) =>
                                setExercises((prev) =>
                                  prev.map((e, i) =>
                                    i === exIdx
                                      ? {
                                          ...e,
                                          sets: e.sets.map((s, si) =>
                                            si === sIdx
                                              ? {
                                                  ...s,
                                                  set_type: val as
                                                    | 'working'
                                                    | 'warmup'
                                                    | 'dropset'
                                                    | 'failure',
                                                }
                                              : s
                                          ),
                                        }
                                      : e
                                  )
                                )
                              }
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="working">Working</SelectItem>
                                <SelectItem value="warmup">Warmup</SelectItem>
                                <SelectItem value="dropset">Dropset</SelectItem>
                                <SelectItem value="failure">Failure</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="col-span-3 flex items-center gap-1">
                            <Input
                              type="number"
                              step="0.5"
                              className="h-8 text-xs"
                              value={set.weightDisplay}
                              onChange={(e) =>
                                setExercises((prev) =>
                                  prev.map((item, i) =>
                                    i === exIdx
                                      ? {
                                          ...item,
                                          sets: item.sets.map((s, si) =>
                                            si === sIdx
                                              ? { ...s, weightDisplay: e.target.value }
                                              : s
                                          ),
                                        }
                                      : item
                                  )
                                )
                              }
                            />
                            <span className="text-muted-foreground">{weightUnitLabel(unit)}</span>
                          </div>
                          <div className="col-span-2 flex items-center gap-1">
                            <Input
                              type="number"
                              className="h-8 text-xs"
                              value={set.reps}
                              onChange={(e) =>
                                setExercises((prev) =>
                                  prev.map((item, i) =>
                                    i === exIdx
                                      ? {
                                          ...item,
                                          sets: item.sets.map((s, si) =>
                                            si === sIdx ? { ...s, reps: e.target.value } : s
                                          ),
                                        }
                                      : item
                                  )
                                )
                              }
                            />
                            <span className="text-muted-foreground">reps</span>
                          </div>
                          <div className="col-span-2">
                            <Input
                              placeholder="RPE"
                              className="h-8 text-xs"
                              value={set.rpe}
                              onChange={(e) =>
                                setExercises((prev) =>
                                  prev.map((item, i) =>
                                    i === exIdx
                                      ? {
                                          ...item,
                                          sets: item.sets.map((s, si) =>
                                            si === sIdx ? { ...s, rpe: e.target.value } : s
                                          ),
                                        }
                                      : item
                                  )
                                )
                              }
                            />
                          </div>
                          <div className="col-span-1 text-right">
                            <button
                              type="button"
                              aria-label="Delete set"
                              className="text-muted-foreground hover:text-destructive"
                              onClick={() =>
                                setExercises((prev) =>
                                  prev.map((item, i) =>
                                    i === exIdx
                                      ? {
                                          ...item,
                                          sets: item.sets.filter((_, si) => si !== sIdx),
                                        }
                                      : item
                                  )
                                )
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {hasUnmapped && (
                <p className="text-xs text-amber-500">
                  Match every exercise to your Exercise Library (or click Create) before confirming so
                  volume and Personal Records track accurately.
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {hasPreview && (
            <Button
              variant="lime"
              disabled={exercises.length === 0 || hasUnmapped || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              <CheckCircle2 className="h-4 w-4" />
              {saveMutation.isPending ? 'Saving Workout...' : 'Confirm & Save Workout'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
