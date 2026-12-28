import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, format, parseISO, subDays } from 'date-fns'
import {
  ArrowDown,
  ArrowUp,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Copy,
  Dumbbell,
  Layers,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate } from 'react-router-dom'
import { AiWorkoutAnalysisDialog } from '@/features/ai/AiWorkoutModals'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { displayToKg, kgToDisplay, weightUnitLabel, type UnitSystem } from '@/lib/fitness/units'
import { PageHeader, PageSkeleton, EmptyState, ConfirmDialog, ErrorState } from '@/components/shared/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ExercisePickerDialog } from '@/features/exercises/ExercisePickerDialog'
import type { ExerciseWithUserSettings } from '@/features/exercises/exerciseService'
import {
  duplicateWeekSchedule,
  fetchSplits,
  fetchTemplatesWithExercises,
  fetchWeekSchedule,
  getMondayIso,
  SPLIT_TYPE_LABELS,
  STARTER_SPLIT_PRESETS,
  WEEKDAYS,
  type SplitType,
  type WorkoutTemplateWithExercises,
} from '@/features/planner/plannerService'
import { startWorkoutSession } from '@/features/workouts/workoutService'

interface DraftTemplateExercise {
  localId: string
  exercise_id: string
  name: string
  primary_muscle: string
  equipment: string
  target_sets: number
  target_reps_min: number
  target_reps_max: number
  target_weight_display: string
  rest_seconds: number
  target_rpe: string
  target_rir: string
  notes: string
}

export function WorkoutPlannerPage() {
  const { user, preferences } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const unitSystem: UnitSystem = (preferences?.unit_system as UnitSystem) || 'metric'
  const wLabel = weightUnitLabel(unitSystem)

  const [weekStart, setWeekStart] = useState<string>(() => getMondayIso(new Date()))
  const [selectedDay, setSelectedDay] = useState<number | null>(null)
  const [dayDialogOpen, setDayDialogOpen] = useState(false)
  const [dayTemplateId, setDayTemplateId] = useState<string>('NONE')
  const [dayIsRest, setDayIsRest] = useState(false)
  const [dayCustomTitle, setDayCustomTitle] = useState('')
  const [dayNotes, setDayNotes] = useState('')

  // Split dialog
  const [splitDialogOpen, setSplitDialogOpen] = useState(false)
  const [splitName, setSplitName] = useState('')
  const [splitType, setSplitType] = useState<SplitType>('ppl')
  const [splitDesc, setSplitDesc] = useState('')
  const [generateStarterPack, setGenerateStarterPack] = useState(true)

  // Template editor dialog
  const [tplDialogOpen, setTplDialogOpen] = useState(false)
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null)
  const [tplName, setTplName] = useState('')
  const [tplSplitId, setTplSplitId] = useState<string>('NONE')
  const [tplDuration, setTplDuration] = useState('60')
  const [tplNotes, setTplNotes] = useState('')
  const [tplExercises, setTplExercises] = useState<DraftTemplateExercise[]>([])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [deleteTplId, setDeleteTplId] = useState<string | null>(null)
  const [aiAnalysisOpen, setAiAnalysisOpen] = useState(false)

  const splitsQuery = useQuery({
    queryKey: ['workout-splits', user?.id],
    enabled: !!user?.id,
    queryFn: () => fetchSplits(user!.id),
  })

  const templatesQuery = useQuery({
    queryKey: ['workout-templates', user?.id],
    enabled: !!user?.id,
    queryFn: () => fetchTemplatesWithExercises(user!.id),
  })

  const scheduleQuery = useQuery({
    queryKey: ['weekly-schedule', user?.id, weekStart],
    enabled: !!user?.id,
    queryFn: () => fetchWeekSchedule(user!.id, weekStart),
  })

  const splits = splitsQuery.data ?? []
  const templates = templatesQuery.data ?? []
  const schedule = scheduleQuery.data ?? []

  const scheduleByDay = useMemo(() => {
    const map = new Map<number, (typeof schedule)[number]>()
    schedule.forEach((s) => map.set(s.day_of_week, s))
    return map
  }, [schedule])

  const templateMap = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates])

  const weekLabel = useMemo(() => {
    const start = parseISO(weekStart)
    const end = addDays(start, 6)
    return `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`
  }, [weekStart])

  const openDayEditor = (dayOfWeek: number) => {
    const existing = scheduleByDay.get(dayOfWeek)
    setSelectedDay(dayOfWeek)
    setDayTemplateId(existing?.template_id ?? 'NONE')
    setDayIsRest(existing?.is_rest_day ?? false)
    setDayCustomTitle(existing?.custom_title ?? '')
    setDayNotes(existing?.notes ?? '')
    setDayDialogOpen(true)
  }

  const saveDayMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id || selectedDay === null) return
      const tplId = dayIsRest || dayTemplateId === 'NONE' ? null : dayTemplateId
      const tpl = tplId ? templateMap.get(tplId) : null
      const { error } = await supabase.from('weekly_schedules').upsert(
        {
          user_id: user.id,
          week_start_date: weekStart,
          day_of_week: selectedDay,
          template_id: tplId,
          split_id: tpl?.split_id ?? null,
          is_rest_day: dayIsRest,
          custom_title: dayCustomTitle.trim(),
          notes: dayNotes.trim(),
        },
        { onConflict: 'user_id,week_start_date,day_of_week' }
      )
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['weekly-schedule', user?.id, weekStart] })
      qc.invalidateQueries({ queryKey: ['calendar-data', user?.id] })
      toast.success('Day schedule updated')
      setDayDialogOpen(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const duplicateToNextWeekMutation = useMutation({
    mutationFn: async () => {
      const nextWeek = format(addDays(parseISO(weekStart), 7), 'yyyy-MM-dd')
      const count = await duplicateWeekSchedule(weekStart, nextWeek)
      return { nextWeek, count }
    },
    onSuccess: ({ nextWeek, count }) => {
      qc.invalidateQueries({ queryKey: ['weekly-schedule', user?.id, nextWeek] })
      toast.success(`Duplicated ${count} scheduled day(s) to week of ${format(parseISO(nextWeek), 'MMM d')}`)
      setWeekStart(nextWeek)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const createSplitMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) return
      const name = splitName.trim() || (splitType !== 'custom' ? STARTER_SPLIT_PRESETS[splitType].name : 'Custom Split')

      await supabase.from('workout_splits').update({ is_active: false }).eq('user_id', user.id)

      const { data: createdSplit, error: splitErr } = await supabase
        .from('workout_splits')
        .insert({
          user_id: user.id,
          name,
          split_type: splitType,
          description: splitDesc.trim(),
          is_active: true,
        })
        .select('*')
        .single()

      if (splitErr) throw splitErr

      if (generateStarterPack && splitType !== 'custom') {
        const preset = STARTER_SPLIT_PRESETS[splitType]
        const { data: allEx } = await supabase.from('exercises').select('id, name').is('user_id', null)
        const exByName = new Map((allEx ?? []).map((e) => [e.name.toLowerCase(), e.id]))

        for (let dIdx = 0; dIdx < preset.days.length; dIdx++) {
          const day = preset.days[dIdx]
          const { data: tpl, error: tplErr } = await supabase
            .from('workout_templates')
            .insert({
              user_id: user.id,
              split_id: createdSplit.id,
              name: day.name,
              description: `${preset.name} session`,
              estimated_duration_min: 60,
            })
            .select('*')
            .single()

          if (tplErr) throw tplErr

          const exRows = day.exerciseNames
            .map((exName, idx) => {
              const exId = exByName.get(exName.toLowerCase())
              if (!exId) return null
              return {
                user_id: user.id,
                template_id: tpl.id,
                exercise_id: exId,
                sort_order: idx,
                target_sets: 3,
                target_reps_min: 8,
                target_reps_max: 12,
                rest_seconds: 90,
                target_rir: 2,
              }
            })
            .filter((x): x is NonNullable<typeof x> => x !== null)

          if (exRows.length > 0) {
            await supabase.from('workout_template_exercises').insert(exRows)
          }
        }
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workout-splits', user?.id] })
      qc.invalidateQueries({ queryKey: ['workout-templates', user?.id] })
      toast.success('Workout split saved')
      setSplitDialogOpen(false)
      setSplitName('')
      setSplitDesc('')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const openCreateTemplate = () => {
    setEditingTemplateId(null)
    setTplName('')
    setTplSplitId(splits.find((s) => s.is_active)?.id ?? 'NONE')
    setTplDuration('60')
    setTplNotes('')
    setTplExercises([])
    setTplDialogOpen(true)
  }

  const openEditTemplate = (tpl: WorkoutTemplateWithExercises) => {
    setEditingTemplateId(tpl.id)
    setTplName(tpl.name)
    setTplSplitId(tpl.split_id ?? 'NONE')
    setTplDuration(String(tpl.estimated_duration_min))
    setTplNotes(tpl.notes)
    setTplExercises(
      tpl.workout_template_exercises.map((item) => ({
        localId: item.id,
        exercise_id: item.exercise_id,
        name: item.exercises?.name ?? 'Exercise',
        primary_muscle: item.exercises?.primary_muscle ?? 'Chest',
        equipment: item.exercises?.equipment ?? 'Barbell',
        target_sets: item.target_sets,
        target_reps_min: item.target_reps_min,
        target_reps_max: item.target_reps_max,
        target_weight_display:
          item.target_weight_kg !== null && item.target_weight_kg !== undefined
            ? String(kgToDisplay(Number(item.target_weight_kg), unitSystem))
            : '',
        rest_seconds: item.rest_seconds,
        target_rpe: item.target_rpe !== null && item.target_rpe !== undefined ? String(item.target_rpe) : '',
        target_rir: item.target_rir !== null && item.target_rir !== undefined ? String(item.target_rir) : '',
        notes: item.notes,
      }))
    )
    setTplDialogOpen(true)
  }

  const addExerciseToDraft = (ex: ExerciseWithUserSettings) => {
    setTplExercises((prev) => [
      ...prev,
      {
        localId: crypto.randomUUID(),
        exercise_id: ex.id,
        name: ex.name,
        primary_muscle: ex.primary_muscle,
        equipment: ex.equipment,
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        target_weight_display: '',
        rest_seconds: preferences?.default_rest_seconds ?? 90,
        target_rpe: '',
        target_rir: '2',
        notes: '',
      },
    ])
  }

  const moveDraftExercise = (idx: number, dir: -1 | 1) => {
    setTplExercises((prev) => {
      const target = idx + dir
      if (target < 0 || target >= prev.length) return prev
      const copy = [...prev]
      const [moved] = copy.splice(idx, 1)
      copy.splice(target, 0, moved)
      return copy
    })
  }

  const saveTemplateMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) return
      if (!tplName.trim()) throw new Error('Enter a workout template name')

      let templateId = editingTemplateId
      const payload = {
        user_id: user.id,
        split_id: tplSplitId === 'NONE' ? null : tplSplitId,
        name: tplName.trim(),
        estimated_duration_min: Math.max(5, Math.min(300, Number(tplDuration) || 60)),
        notes: tplNotes.trim(),
      }

      if (templateId) {
        const { error } = await supabase
          .from('workout_templates')
          .update(payload)
          .eq('id', templateId)
          .eq('user_id', user.id)
        if (error) throw error

        const { error: delErr } = await supabase
          .from('workout_template_exercises')
          .delete()
          .eq('template_id', templateId)
          .eq('user_id', user.id)
        if (delErr) throw delErr
      } else {
        const { data, error } = await supabase
          .from('workout_templates')
          .insert(payload)
          .select('id')
          .single()
        if (error) throw error
        templateId = data.id
      }

      if (tplExercises.length > 0 && templateId) {
        const rows = tplExercises.map((item, idx) => {
          const parsedWeight = item.target_weight_display.trim()
            ? displayToKg(Number(item.target_weight_display), unitSystem)
            : null
          const minReps = Math.max(1, Number(item.target_reps_min) || 8)
          const maxReps = Math.max(minReps, Number(item.target_reps_max) || minReps)

          return {
            user_id: user.id,
            template_id: templateId!,
            exercise_id: item.exercise_id,
            sort_order: idx,
            target_sets: Math.max(1, Math.min(20, Number(item.target_sets) || 3)),
            target_reps_min: minReps,
            target_reps_max: maxReps,
            target_weight_kg: parsedWeight !== null && !Number.isNaN(parsedWeight) ? parsedWeight : null,
            rest_seconds: Math.max(0, Math.min(600, Number(item.rest_seconds) || 90)),
            target_rpe: item.target_rpe.trim() ? Number(item.target_rpe) : null,
            target_rir: item.target_rir.trim() ? Number(item.target_rir) : null,
            notes: item.notes.trim(),
          }
        })

        const { error: insErr } = await supabase.from('workout_template_exercises').insert(rows)
        if (insErr) throw insErr
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workout-templates', user?.id] })
      toast.success(
        editingTemplateId
          ? 'Template updated (past logged workouts remain unchanged)'
          : 'Workout template created'
      )
      setTplDialogOpen(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteTemplateMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('workout_templates').delete().eq('id', id).eq('user_id', user!.id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workout-templates', user?.id] })
      qc.invalidateQueries({ queryKey: ['weekly-schedule', user?.id] })
      toast.success('Workout template deleted')
      setDeleteTplId(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const startFromTemplateMutation = useMutation({
    mutationFn: async ({
      template,
      scheduleId,
    }: {
      template: WorkoutTemplateWithExercises
      scheduleId?: string | null
    }) => {
      if (!user?.id) throw new Error('Not signed in')
      return startWorkoutSession({
        userId: user.id,
        title: template.name,
        template,
        scheduleId: scheduleId ?? null,
      })
    },
    onSuccess: (workoutId) => {
      qc.invalidateQueries({ queryKey: ['active-workout-summary', user?.id] })
      navigate(`/workouts/live/${workoutId}`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (splitsQuery.isLoading || templatesQuery.isLoading || scheduleQuery.isLoading) {
    return <PageSkeleton cards={4} />
  }

  if (splitsQuery.isError || templatesQuery.isError || scheduleQuery.isError) {
    return (
      <ErrorState
        onRetry={() => {
          splitsQuery.refetch()
          templatesQuery.refetch()
          scheduleQuery.refetch()
        }}
      />
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Workout Planner"
        description="Design reusable workout splits, templates, and your Monday–Sunday training schedule without modifying historical sessions."
        actions={
          <>
            <Button variant="outline" onClick={() => setAiAnalysisOpen(true)}>
              <Sparkles className="h-4 w-4 text-[#4B720B] dark:text-[#C5F36A]" /> AI Split Review
            </Button>
            <Button variant="outline" onClick={() => setSplitDialogOpen(true)}>
              <Layers className="h-4 w-4" /> New Split
            </Button>
            <Button variant="lime" onClick={openCreateTemplate}>
              <Plus className="h-4 w-4" /> New Template
            </Button>
          </>
        }
      />

      {/* Active Splits Bar */}
      {splits.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground mr-1">Saved Splits:</span>
          {splits.map((s) => (
            <Badge
              key={s.id}
              variant={s.is_active ? 'lime' : 'secondary'}
              className="py-1 px-2.5 cursor-pointer"
              onClick={async () => {
                await supabase.from('workout_splits').update({ is_active: false }).eq('user_id', user!.id)
                await supabase.from('workout_splits').update({ is_active: true }).eq('id', s.id)
                qc.invalidateQueries({ queryKey: ['workout-splits', user?.id] })
                toast.success(`Active split set to ${s.name}`)
              }}
            >
              {s.name} ({SPLIT_TYPE_LABELS[s.split_type as SplitType] ?? s.split_type})
            </Badge>
          ))}
        </div>
      )}

      {/* Monday - Sunday Weekly Schedule */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Weekly Schedule</CardTitle>
            <CardDescription>{weekLabel}</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setWeekStart(format(subDays(parseISO(weekStart), 7), 'yyyy-MM-dd'))}
              title="Previous week"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setWeekStart(getMondayIso(new Date()))}
            >
              This Week
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setWeekStart(format(addDays(parseISO(weekStart), 7), 'yyyy-MM-dd'))}
              title="Next week"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => duplicateToNextWeekMutation.mutate()}
              disabled={duplicateToNextWeekMutation.isPending || schedule.length === 0}
            >
              <Copy className="h-3.5 w-3.5" /> Duplicate to Next Week
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
            {WEEKDAYS.map((day) => {
              const slot = scheduleByDay.get(day.dayOfWeek)
              const tpl = slot?.template_id ? templateMap.get(slot.template_id) : undefined
              const dayDate = addDays(parseISO(weekStart), day.dayOfWeek)
              const isToday = format(dayDate, 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd')

              return (
                <div
                  key={day.dayOfWeek}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 transition-colors ${
                    isToday ? 'border-[#C5F36A]/60 bg-[#C5F36A]/5' : 'border-border bg-background/40'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {day.short}
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {format(dayDate, 'MMM d')}
                      </span>
                    </div>

                    <div className="mt-2.5 min-h-[60px]">
                      {slot?.is_rest_day ? (
                        <div>
                          <Badge variant="blue">Rest Day</Badge>
                          {slot.notes && <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">{slot.notes}</p>}
                        </div>
                      ) : tpl ? (
                        <div>
                          <p className="text-sm font-semibold text-foreground leading-snug">
                            {slot?.custom_title || tpl.name}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {tpl.workout_template_exercises.length} exercises · ~{tpl.estimated_duration_min}m
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground italic">Unassigned</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 h-8 text-xs"
                      onClick={() => openDayEditor(day.dayOfWeek)}
                    >
                      <CalendarPlus className="h-3.5 w-3.5" /> Assign
                    </Button>
                    {tpl && !slot?.is_rest_day && (
                      <Button
                        variant="lime"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        title={`Start ${tpl.name}`}
                        onClick={() =>
                          startFromTemplateMutation.mutate({ template: tpl, scheduleId: slot?.id })
                        }
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Workout Templates Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Workout Templates ({templates.length})</h2>
        </div>

        {templates.length === 0 ? (
          <EmptyState
            icon={<Dumbbell className="h-6 w-6" />}
            title="No workout templates yet"
            description="Create a workout template from scratch or initialize a PPL, Upper/Lower, Arnold, or Bro Split pack."
            action={
              <div className="flex flex-wrap gap-2 justify-center">
                <Button variant="outline" onClick={() => setSplitDialogOpen(true)}>
                  <Sparkles className="h-4 w-4" /> Setup Split Pack
                </Button>
                <Button variant="lime" onClick={openCreateTemplate}>
                  <Plus className="h-4 w-4" /> Create Template
                </Button>
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {templates.map((tpl) => (
              <Card key={tpl.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle>{tpl.name}</CardTitle>
                      <CardDescription className="mt-1">
                        {tpl.workout_template_exercises.length} exercises · ~{tpl.estimated_duration_min} min
                      </CardDescription>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive h-8 w-8"
                      onClick={() => setDeleteTplId(tpl.id)}
                      title="Delete template"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5 text-xs">
                    {tpl.workout_template_exercises.slice(0, 5).map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-2 text-muted-foreground">
                        <span className="truncate text-foreground/90">{item.exercises?.name ?? 'Exercise'}</span>
                        <span className="tabular-nums shrink-0">
                          {item.target_sets} × {item.target_reps_min}
                          {item.target_reps_max !== item.target_reps_min ? `–${item.target_reps_max}` : ''}
                          {item.target_weight_kg ? ` @ ${kgToDisplay(Number(item.target_weight_kg), unitSystem)}${wLabel}` : ''}
                        </span>
                      </div>
                    ))}
                    {tpl.workout_template_exercises.length > 5 && (
                      <p className="text-[11px] text-muted-foreground">
                        +{tpl.workout_template_exercises.length - 5} more exercise(s)
                      </p>
                    )}
                    {tpl.workout_template_exercises.length === 0 && (
                      <p className="text-xs text-muted-foreground italic">No exercises added yet</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-border">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => openEditTemplate(tpl)}
                    >
                      Edit Plan
                    </Button>
                    <Button
                      variant="lime"
                      size="sm"
                      className="flex-1"
                      disabled={startFromTemplateMutation.isPending}
                      onClick={() => startFromTemplateMutation.mutate({ template: tpl })}
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> Start
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Assign Weekday Dialog */}
      <Dialog open={dayDialogOpen} onOpenChange={setDayDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Schedule {selectedDay !== null ? WEEKDAYS[selectedDay].label : 'Day'}
            </DialogTitle>
            <DialogDescription>
              Assign a workout template or mark this day as rest for the week of {weekLabel}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="text-sm font-medium">Rest / Recovery Day</p>
                <p className="text-xs text-muted-foreground">No structured lifting scheduled</p>
              </div>
              <Switch checked={dayIsRest} onCheckedChange={setDayIsRest} />
            </div>

            {!dayIsRest && (
              <>
                <div className="space-y-1.5">
                  <Label>Workout Template</Label>
                  <Select value={dayTemplateId} onValueChange={setDayTemplateId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a template" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Unassigned</SelectItem>
                      {templates.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Custom Title Override (optional)</Label>
                  <Input
                    value={dayCustomTitle}
                    onChange={(e) => setDayCustomTitle(e.target.value)}
                    placeholder="e.g., Heavy Push Focus"
                  />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <Label>Training Notes</Label>
              <Textarea
                value={dayNotes}
                onChange={(e) => setDayNotes(e.target.value)}
                placeholder="Sleep target, mobility cue, or progression note..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDayDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="lime" onClick={() => saveDayMutation.mutate()} disabled={saveDayMutation.isPending}>
              {saveDayMutation.isPending ? 'Saving...' : 'Save Day'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Split Dialog */}
      <Dialog open={splitDialogOpen} onOpenChange={setSplitDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Workout Split</DialogTitle>
            <DialogDescription>
              Choose a popular split style or custom split and optionally generate starter templates.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Split Type</Label>
              <Select value={splitType} onValueChange={(v) => setSplitType(v as SplitType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(SPLIT_TYPE_LABELS).map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Split Name</Label>
              <Input
                value={splitName}
                onChange={(e) => setSplitName(e.target.value)}
                placeholder={
                  splitType !== 'custom' ? STARTER_SPLIT_PRESETS[splitType].name : 'My Strength Block'
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                value={splitDesc}
                onChange={(e) => setSplitDesc(e.target.value)}
                placeholder="Block focus, progression targets, recovery notes..."
              />
            </div>
            {splitType !== 'custom' && (
              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <div>
                  <p className="text-sm font-medium">Generate starter templates</p>
                  <p className="text-xs text-muted-foreground">
                    Adds customizable workout templates for this split
                  </p>
                </div>
                <Switch checked={generateStarterPack} onCheckedChange={setGenerateStarterPack} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSplitDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="lime" onClick={() => createSplitMutation.mutate()} disabled={createSplitMutation.isPending}>
              {createSplitMutation.isPending ? 'Creating...' : 'Save Split'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Template Editor Dialog */}
      <Dialog open={tplDialogOpen} onOpenChange={setTplDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{editingTemplateId ? 'Edit Workout Template' : 'New Workout Template'}</DialogTitle>
            <DialogDescription>
              Configure target sets, rep range, weight ({wLabel}), rest timer, and RPE/RIR targets.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Template Name</Label>
                <Input
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="e.g., Upper Body Strength A"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Est. Duration (min)</Label>
                <Input
                  type="number"
                  min={5}
                  max={300}
                  value={tplDuration}
                  onChange={(e) => setTplDuration(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Split (Optional)</Label>
                <Select value={tplSplitId} onValueChange={setTplSplitId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">No Split</SelectItem>
                    {splits.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Template Notes</Label>
                <Input
                  value={tplNotes}
                  onChange={(e) => setTplNotes(e.target.value)}
                  placeholder="Warmup protocol or cue..."
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Label className="text-sm text-foreground">Planned Exercises ({tplExercises.length})</Label>
              <Button type="button" variant="secondary" size="sm" onClick={() => setPickerOpen(true)}>
                <Plus className="h-4 w-4" /> Add Exercise
              </Button>
            </div>

            {tplExercises.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                Add exercises to build your workout template.
              </div>
            ) : (
              <div className="space-y-3">
                {tplExercises.map((item, idx) => (
                  <div key={item.localId} className="rounded-xl border border-border bg-background/50 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm">{idx + 1}. {item.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.primary_muscle} · {item.equipment}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          disabled={idx === 0}
                          onClick={() => moveDraftExercise(idx, -1)}
                        >
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          disabled={idx === tplExercises.length - 1}
                          onClick={() => moveDraftExercise(idx, 1)}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          onClick={() =>
                            setTplExercises((prev) => prev.filter((x) => x.localId !== item.localId))
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      <div>
                        <Label className="text-[11px]">Sets</Label>
                        <Input
                          type="number"
                          min={1}
                          max={20}
                          className="h-8 mt-1"
                          value={item.target_sets}
                          onChange={(e) =>
                            setTplExercises((prev) =>
                              prev.map((x) =>
                                x.localId === item.localId ? { ...x, target_sets: Number(e.target.value) || 1 } : x
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[11px]">Min Reps</Label>
                        <Input
                          type="number"
                          min={1}
                          className="h-8 mt-1"
                          value={item.target_reps_min}
                          onChange={(e) =>
                            setTplExercises((prev) =>
                              prev.map((x) =>
                                x.localId === item.localId ? { ...x, target_reps_min: Number(e.target.value) || 1 } : x
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[11px]">Max Reps</Label>
                        <Input
                          type="number"
                          min={1}
                          className="h-8 mt-1"
                          value={item.target_reps_max}
                          onChange={(e) =>
                            setTplExercises((prev) =>
                              prev.map((x) =>
                                x.localId === item.localId ? { ...x, target_reps_max: Number(e.target.value) || 1 } : x
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[11px]">Target ({wLabel})</Label>
                        <Input
                          type="number"
                          step="0.5"
                          min={0}
                          placeholder="Opt."
                          className="h-8 mt-1"
                          value={item.target_weight_display}
                          onChange={(e) =>
                            setTplExercises((prev) =>
                              prev.map((x) =>
                                x.localId === item.localId ? { ...x, target_weight_display: e.target.value } : x
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[11px]">Rest (sec)</Label>
                        <Input
                          type="number"
                          min={0}
                          max={600}
                          className="h-8 mt-1"
                          value={item.rest_seconds}
                          onChange={(e) =>
                            setTplExercises((prev) =>
                              prev.map((x) =>
                                x.localId === item.localId ? { ...x, rest_seconds: Number(e.target.value) || 0 } : x
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[11px]">RIR / RPE</Label>
                        <div className="flex gap-1 mt-1">
                          <Input
                            type="number"
                            min={0}
                            max={10}
                            placeholder="RIR"
                            className="h-8 px-2"
                            value={item.target_rir}
                            onChange={(e) =>
                              setTplExercises((prev) =>
                                prev.map((x) =>
                                  x.localId === item.localId ? { ...x, target_rir: e.target.value } : x
                                )
                              )
                            }
                          />
                          <Input
                            type="number"
                            step="0.5"
                            min={1}
                            max={10}
                            placeholder="RPE"
                            className="h-8 px-2"
                            value={item.target_rpe}
                            onChange={(e) =>
                              setTplExercises((prev) =>
                                prev.map((x) =>
                                  x.localId === item.localId ? { ...x, target_rpe: e.target.value } : x
                                )
                              )
                            }
                          />
                        </div>
                      </div>
                    </div>

                    <Input
                      className="h-8 text-xs"
                      placeholder="Exercise execution note (optional)..."
                      value={item.notes}
                      onChange={(e) =>
                        setTplExercises((prev) =>
                          prev.map((x) =>
                            x.localId === item.localId ? { ...x, notes: e.target.value } : x
                          )
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setTplDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="lime" onClick={() => saveTemplateMutation.mutate()} disabled={saveTemplateMutation.isPending}>
              {saveTemplateMutation.isPending ? 'Saving...' : 'Save Template'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ExercisePickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={addExerciseToDraft}
      />

      <ConfirmDialog
        open={!!deleteTplId}
        onOpenChange={(o) => !o && setDeleteTplId(null)}
        title="Delete workout template?"
        description="This removes the template from your planner. Completed workout logs that used this template remain untouched."
        confirmLabel="Delete Template"
        destructive
        loading={deleteTemplateMutation.isPending}
        onConfirm={() => {
          if (deleteTplId) deleteTemplateMutation.mutate(deleteTplId)
        }}
      />

      <AiWorkoutAnalysisDialog open={aiAnalysisOpen} onOpenChange={setAiAnalysisOpen} />
    </div>
  )
}
