import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, subDays } from 'date-fns'
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Play,
  Plus,
  Scale,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Utensils,
} from 'lucide-react'
import { getAiStatus, listWeeklyReports } from '@/features/ai/aiService'
import { WeeklyReportSchema } from '@/features/ai/aiSchemas'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { formatDurationHuman, toIsoDate } from '@/lib/utils'
import {
  displayToKg,
  formatVolume,
  kgToDisplay,
  mlToDisplay,
  waterUnitLabel,
  weightUnitLabel,
  type UnitSystem,
} from '@/lib/fitness/units'
import { calculateEpley1RM, calculateWorkoutAdherence } from '@/lib/fitness/workout'
import { calculateProteinTargetCompletionPct, sumDailyMacros } from '@/lib/fitness/nutrition'
import { fetchTemplatesWithExercises, getMondayIso } from '@/features/planner/plannerService'
import { startWorkoutSession } from '@/features/workouts/workoutService'
import { ErrorState, KpiCard, PageHeader, PageSkeleton } from '@/components/shared/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface DashboardWidgetConfig {
  id: string
  visible: boolean
  order: number
}

const DEFAULT_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'today_workout', visible: true, order: 0 },
  { id: 'calories_macros', visible: true, order: 1 },
  { id: 'hydration_steps', visible: true, order: 2 },
  { id: 'bodyweight', visible: true, order: 3 },
  { id: 'weekly_consistency', visible: true, order: 4 },
  { id: 'strength_progression', visible: true, order: 5 },
  { id: 'recent_prs', visible: true, order: 6 },
  { id: 'recent_activity', visible: true, order: 7 },
]

const WIDGET_LABELS: Record<string, string> = {
  today_workout: "Today's Workout & Plan",
  calories_macros: 'Calories & Macro Targets',
  hydration_steps: 'Hydration & Daily Steps',
  bodyweight: 'Bodyweight & Quick Check-in',
  weekly_consistency: 'Weekly Consistency Score',
  strength_progression: 'Strength Progression Chart',
  recent_prs: 'Recent Personal Records',
  recent_activity: 'Recent Activity Feed',
}

export function OverviewPage() {
  const { user, profile, preferences, goals, refreshProfileData } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const unitSystem: UnitSystem = (preferences?.unit_system as UnitSystem) || 'metric'
  const wLabel = weightUnitLabel(unitSystem)

  const [today] = useState(() => new Date())
  const todayIso = toIsoDate(today)
  const mondayIso = getMondayIso(today)
  const dayOfWeek = (today.getDay() + 6) % 7
  const thirtyDaysAgoIso = toIsoDate(subDays(today, 30))

  // Quick action dialogs
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [weightDialogOpen, setWeightDialogOpen] = useState(false)
  const [weightInput, setWeightInput] = useState('')
  const [stepsDialogOpen, setStepsDialogOpen] = useState(false)
  const [stepsInput, setStepsInput] = useState('')

  const aiStatusQuery = useQuery({
    queryKey: ['ai-status', user?.id],
    enabled: !!user?.id,
    queryFn: () => getAiStatus(),
  })

  const latestReportQuery = useQuery({
    queryKey: ['ai-weekly-reports', user?.id],
    enabled: !!user?.id,
    queryFn: () => listWeeklyReports(user!.id),
  })

  const widgets = useMemo<DashboardWidgetConfig[]>(() => {
    const raw = preferences?.dashboard_widgets
    if (Array.isArray(raw) && raw.length > 0) {
      return [...(raw as unknown as DashboardWidgetConfig[])].sort((a, b) => a.order - b.order)
    }
    return DEFAULT_WIDGETS
  }, [preferences?.dashboard_widgets])

  const [draftWidgets, setDraftWidgets] = useState<DashboardWidgetConfig[]>(widgets)

  const overviewQuery = useQuery({
    queryKey: ['overview-data', user?.id, todayIso],
    enabled: !!user?.id,
    queryFn: async () => {
      const [
        todayScheduleRes,
        templates,
        workoutsRes,
        todayFoodRes,
        weekFoodRes,
        todayWaterRes,
        todayStepsRes,
        bodyRes,
        prsRes,
        setsRes,
      ] = await Promise.all([
        supabase
          .from('weekly_schedules')
          .select('*')
          .eq('user_id', user!.id)
          .eq('week_start_date', mondayIso)
          .eq('day_of_week', dayOfWeek)
          .maybeSingle(),
        fetchTemplatesWithExercises(user!.id),
        supabase
          .from('workouts')
          .select('*')
          .eq('user_id', user!.id)
          .gte('workout_date', thirtyDaysAgoIso)
          .neq('status', 'discarded')
          .order('started_at', { ascending: false }),
        supabase.from('food_logs').select('*').eq('user_id', user!.id).eq('log_date', todayIso),
        supabase.from('food_logs').select('log_date').eq('user_id', user!.id).gte('log_date', mondayIso),
        supabase.from('water_logs').select('*').eq('user_id', user!.id).eq('log_date', todayIso),
        supabase
          .from('daily_activity_logs')
          .select('*')
          .eq('user_id', user!.id)
          .eq('log_date', todayIso)
          .maybeSingle(),
        supabase
          .from('body_metrics')
          .select('*')
          .eq('user_id', user!.id)
          .not('weight_kg', 'is', null)
          .order('log_date', { ascending: false })
          .limit(10),
        supabase
          .from('personal_records')
          .select('*')
          .eq('user_id', user!.id)
          .order('achieved_at', { ascending: false })
          .limit(6),
        supabase
          .from('workout_sets')
          .select('workout_id, weight_kg, reps, set_type, is_completed, workout_exercises!inner(exercise_name_snapshot)')
          .eq('user_id', user!.id)
          .eq('is_completed', true)
          .neq('set_type', 'warmup')
          .order('created_at', { ascending: false })
          .limit(120),
      ])

      return {
        todaySchedule: todayScheduleRes.data,
        templates,
        workouts: workoutsRes.data ?? [],
        todayFood: todayFoodRes.data ?? [],
        weekFoodDates: new Set((weekFoodRes.data ?? []).map((f) => f.log_date)),
        todayWater: todayWaterRes.data ?? [],
        todayActivity: todayStepsRes.data,
        bodyWeights: bodyRes.data ?? [],
        recentPRs: prsRes.data ?? [],
        recentSets: (setsRes.data ?? []) as unknown as Array<{
          workout_id: string
          weight_kg: number
          reps: number
          workout_exercises: { exercise_name_snapshot: string }
        }>,
      }
    },
  })

  const d = overviewQuery.data

  const quickWaterMutation = useMutation({
    mutationFn: async (amountMl: number) => {
      const { error } = await supabase.from('water_logs').insert({
        user_id: user!.id,
        log_date: todayIso,
        amount_ml: amountMl,
      })
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['overview-data', user?.id] })
      qc.invalidateQueries({ queryKey: ['nutrition-day', user?.id, todayIso] })
      toast.success('Water added')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const quickWeightMutation = useMutation({
    mutationFn: async () => {
      const val = Number(weightInput)
      if (!val || val <= 0) throw new Error('Enter a valid bodyweight')
      const { error } = await supabase.from('body_metrics').upsert(
        {
          user_id: user!.id,
          log_date: todayIso,
          weight_kg: displayToKg(val, unitSystem),
        },
        { onConflict: 'user_id,log_date' }
      )
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['overview-data', user?.id] })
      qc.invalidateQueries({ queryKey: ['body-metrics', user?.id] })
      toast.success('Bodyweight recorded')
      setWeightDialogOpen(false)
      setWeightInput('')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const quickStepsMutation = useMutation({
    mutationFn: async () => {
      const steps = Math.max(0, parseInt(stepsInput || '0', 10) || 0)
      const { error } = await supabase.from('daily_activity_logs').upsert(
        {
          user_id: user!.id,
          log_date: todayIso,
          steps,
        },
        { onConflict: 'user_id,log_date' }
      )
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['overview-data', user?.id] })
      toast.success('Daily steps updated')
      setStepsDialogOpen(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const startTodayMutation = useMutation({
    mutationFn: async () => {
      const active = d?.workouts.find((w) => w.status === 'in_progress' || w.status === 'paused')
      if (active) return active.id

      const tpl = d?.todaySchedule?.template_id
        ? d.templates.find((t) => t.id === d.todaySchedule?.template_id)
        : undefined
      return startWorkoutSession({
        userId: user!.id,
        title: d?.todaySchedule?.custom_title || tpl?.name || `Workout — ${format(today, 'MMM d')}`,
        template: tpl,
        scheduleId: d?.todaySchedule?.id ?? null,
      })
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ['active-workout-summary', user?.id] })
      navigate(`/workouts/live/${id}`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const saveWidgetsMutation = useMutation({
    mutationFn: async (next: DashboardWidgetConfig[]) => {
      const normalized = next.map((w, idx) => ({ ...w, order: idx }))
      const { error } = await supabase
        .from('user_preferences')
        .update({ dashboard_widgets: normalized })
        .eq('user_id', user!.id)
      if (error) throw error
    },
    onSuccess: async () => {
      await refreshProfileData()
      toast.success('Dashboard layout updated')
      setCustomizeOpen(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const computed = useMemo(() => {
    if (!d) return null

    const activeWorkout = d.workouts.find((w) => w.status === 'in_progress' || w.status === 'paused')
    const todayCompletedWorkout = d.workouts.find(
      (w) => w.workout_date === todayIso && w.status === 'completed'
    )
    const todayTemplate = d.todaySchedule?.template_id
      ? d.templates.find((t) => t.id === d.todaySchedule?.template_id)
      : undefined

    const weekCompletedWorkouts = d.workouts.filter(
      (w) => w.status === 'completed' && w.workout_date >= mondayIso
    )
    const weeklyTarget = goals?.weekly_workout_target ?? 4
    const workoutCompletionPct = calculateWorkoutAdherence(weekCompletedWorkouts.length, weeklyTarget)

    const todayMacros = sumDailyMacros(
      d.todayFood.map((f) => ({
        log_date: f.log_date,
        calories: Number(f.calories),
        protein_g: Number(f.protein_g),
        carbs_g: Number(f.carbs_g),
        fats_g: Number(f.fats_g),
        fiber_g: Number(f.fiber_g),
      }))
    )

    const calTarget = goals?.calories_target ?? 2400
    const protTarget = Number(goals?.protein_g_target ?? 160)
    const remainingCal = calTarget - todayMacros.calories
    const proteinPct = calculateProteinTargetCompletionPct(todayMacros.protein_g, protTarget)

    const waterMl = d.todayWater.reduce((s, w) => s + w.amount_ml, 0)
    const waterTargetMl = goals?.water_ml_target ?? 3000
    const stepsToday = d.todayActivity?.steps ?? 0
    const stepsTarget = goals?.steps_target ?? 8000

    const latestWeightKg = d.bodyWeights[0]?.weight_kg ? Number(d.bodyWeights[0].weight_kg) : null

    // Weekly Consistency Score: 50% workout adherence + 35% nutrition logging days + 15% today's hydration/steps
    const daysElapsedInWeek = Math.max(1, dayOfWeek + 1)
    const nutritionConsistency = Math.min(100, (d.weekFoodDates.size / daysElapsedInWeek) * 100)
    const todayHabitsPct = Math.min(
      100,
      ((waterMl / Math.max(1, waterTargetMl)) * 50) + ((stepsToday / Math.max(1, stepsTarget)) * 50)
    )
    const weeklyConsistencyScore = Math.round(
      workoutCompletionPct * 0.5 + nutritionConsistency * 0.35 + todayHabitsPct * 0.15
    )

    // Strength progression series: workout volume & top lift e1RM over recent completed sessions
    const completedList = d.workouts.filter((w) => w.status === 'completed').slice(0, 10).reverse()
    const strengthChart = completedList.map((w) => {
      const setsForW = d.recentSets.filter((s) => s.workout_id === w.id)
      const peakE1RM = setsForW.reduce(
        (m, s) => Math.max(m, calculateEpley1RM(Number(s.weight_kg), s.reps)),
        0
      )
      return {
        date: format(new Date(`${w.workout_date}T00:00:00`), 'MMM d'),
        e1rm: kgToDisplay(peakE1RM, unitSystem),
        volume: Math.round(kgToDisplay(Number(w.total_volume_kg), unitSystem)),
      }
    })

    return {
      activeWorkout,
      todayCompletedWorkout,
      todayTemplate,
      weekCompletedWorkouts,
      weeklyTarget,
      workoutCompletionPct,
      todayMacros,
      calTarget,
      protTarget,
      remainingCal,
      proteinPct,
      waterMl,
      waterTargetMl,
      stepsToday,
      stepsTarget,
      latestWeightKg,
      weeklyConsistencyScore,
      strengthChart,
    }
  }, [d, todayIso, mondayIso, dayOfWeek, goals, unitSystem])

  if (overviewQuery.isLoading) return <PageSkeleton cards={4} />
  if (overviewQuery.isError || !d || !computed) {
    return <ErrorState onRetry={() => overviewQuery.refetch()} />
  }

  const isWidgetVisible = (id: string) => widgets.find((w) => w.id === id)?.visible ?? true

  const renderWidget = (id: string) => {
    switch (id) {
      case 'today_workout':
        return (
          <Card key={id} className="border-[#C5F36A]/25">
            <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Dumbbell className="h-4 w-4 text-[#C5F36A]" /> Today&apos;s Training
                </CardTitle>
                <CardDescription>{format(today, 'EEEE, MMM d')}</CardDescription>
              </div>
              {computed.todayCompletedWorkout ? (
                <Badge variant="lime">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Completed
                </Badge>
              ) : computed.activeWorkout ? (
                <Badge variant="lime">In Progress</Badge>
              ) : d.todaySchedule?.is_rest_day ? (
                <Badge variant="blue">Rest Day</Badge>
              ) : (
                <Badge variant="outline">Pending</Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {computed.todayCompletedWorkout ? (
                <div className="space-y-1">
                  <p className="font-semibold text-lg">{computed.todayCompletedWorkout.title}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {computed.todayCompletedWorkout.total_working_sets} working sets ·{' '}
                    {formatVolume(Number(computed.todayCompletedWorkout.total_volume_kg), unitSystem)} ·{' '}
                    {formatDurationHuman(computed.todayCompletedWorkout.duration_seconds)}
                  </p>
                </div>
              ) : d.todaySchedule?.is_rest_day ? (
                <p className="text-sm text-muted-foreground">
                  Recovery day planned. Hit your step & protein targets today.
                </p>
              ) : (
                <div>
                  <p className="font-semibold text-lg">
                    {d.todaySchedule?.custom_title || computed.todayTemplate?.name || 'Freestyle Session Ready'}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {computed.todayTemplate
                      ? `${computed.todayTemplate.workout_template_exercises.length} exercises · ~${computed.todayTemplate.estimated_duration_min} min`
                      : 'No template assigned to today — launch a quick workout or open Planner.'}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  variant="lime"
                  size="sm"
                  disabled={startTodayMutation.isPending}
                  onClick={() => startTodayMutation.mutate()}
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {computed.activeWorkout ? 'Resume Workout' : 'Start Workout'}
                </Button>
                <Button variant="outline" size="sm" onClick={() => navigate('/planner')}>
                  View Today&apos;s Plan
                </Button>
              </div>
            </CardContent>
          </Card>
        )

      case 'calories_macros':
        return (
          <Card key={id}>
            <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-[#C5F36A]" /> Daily Nutrition
                </CardTitle>
                <CardDescription>
                  Remaining:{' '}
                  <span className={computed.remainingCal >= 0 ? 'font-semibold text-foreground' : 'font-semibold text-destructive'}>
                    {computed.remainingCal} kcal
                  </span>
                </CardDescription>
              </div>
              <Button size="sm" variant="secondary" onClick={() => navigate('/nutrition')}>
                <Utensils className="h-3.5 w-3.5" /> Log Food
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-3xl font-bold tabular-nums">{computed.todayMacros.calories}</span>
                <span className="text-xs text-muted-foreground tabular-nums">/ {computed.calTarget} kcal</span>
              </div>
              <Progress value={(computed.todayMacros.calories / Math.max(1, computed.calTarget)) * 100} />

              <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
                <div>
                  <span className="text-muted-foreground block">Protein ({computed.proteinPct}%)</span>
                  <span className="font-semibold">
                    {computed.todayMacros.protein_g} / {computed.protTarget}g
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Carbs</span>
                  <span className="font-semibold">
                    {computed.todayMacros.carbs_g} / {Number(goals?.carbs_g_target ?? 250)}g
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Fats</span>
                  <span className="font-semibold">
                    {computed.todayMacros.fats_g} / {Number(goals?.fats_g_target ?? 75)}g
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        )

      case 'hydration_steps':
        return (
          <Card key={id}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <Droplets className="h-4 w-4 text-[#5E9BFF]" /> Hydration & Steps
              </CardTitle>
              <CardDescription>Daily recovery & NEAT activity</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs tabular-nums">
                  <span className="text-muted-foreground">Water</span>
                  <span className="font-semibold">
                    {mlToDisplay(computed.waterMl, unitSystem)} / {mlToDisplay(computed.waterTargetMl, unitSystem)}{' '}
                    {waterUnitLabel(unitSystem)}
                  </span>
                </div>
                <Progress
                  value={(computed.waterMl / Math.max(1, computed.waterTargetMl)) * 100}
                  indicatorClassName="bg-[#5E9BFF]"
                />
                <div className="flex gap-1.5 pt-1">
                  <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => quickWaterMutation.mutate(250)}>
                    +250ml
                  </Button>
                  <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => quickWaterMutation.mutate(500)}>
                    +500ml
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-border">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Footprints className="h-3.5 w-3.5" /> Daily Steps
                  </span>
                  <button
                    type="button"
                    className="font-semibold hover:underline cursor-pointer"
                    onClick={() => {
                      setStepsInput(String(computed.stepsToday))
                      setStepsDialogOpen(true)
                    }}
                  >
                    {computed.stepsToday.toLocaleString()} / {computed.stepsTarget.toLocaleString()}
                  </button>
                </div>
                <Progress value={(computed.stepsToday / Math.max(1, computed.stepsTarget)) * 100} />
              </div>
            </CardContent>
          </Card>
        )

      case 'bodyweight':
        return (
          <KpiCard
            key={id}
            label="Current Bodyweight"
            value={
              computed.latestWeightKg
                ? `${kgToDisplay(computed.latestWeightKg, unitSystem)} ${wLabel}`
                : '—'
            }
            subvalue={
              d.bodyWeights[0]?.log_date
                ? `Last logged ${d.bodyWeights[0].log_date}`
                : 'Click Record Weight to log'
            }
            icon={<Scale className="h-4 w-4" />}
            accent="blue"
          />
        )

      case 'weekly_consistency':
        return (
          <KpiCard
            key={id}
            label="Weekly Consistency Score"
            value={`${computed.weeklyConsistencyScore}%`}
            subvalue={`${computed.weekCompletedWorkouts.length}/${computed.weeklyTarget} workouts (${computed.workoutCompletionPct}%)`}
            icon={<Activity className="h-4 w-4" />}
            accent="lime"
          />
        )

      case 'strength_progression':
        return (
          <Card key={id} className="lg:col-span-2">
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#C5F36A]" /> Strength & Peak e1RM Trend
                </CardTitle>
                <CardDescription>Peak working-set estimated 1RM across recent sessions</CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={() => navigate('/analytics')}>
                Full Analytics
              </Button>
            </CardHeader>
            <CardContent>
              {computed.strengthChart.length === 0 ? (
                <div className="h-48 flex items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
                  Complete workouts to visualize strength progression.
                </div>
              ) : (
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={computed.strengthChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(141,151,167,0.16)" />
                      <XAxis dataKey="date" tick={{ fill: '#8D97A7', fontSize: 12 }} />
                      <YAxis tick={{ fill: '#8D97A7', fontSize: 12 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#12161D',
                          borderColor: 'rgba(255,255,255,0.12)',
                          borderRadius: '12px',
                          color: '#F4F6F9',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="e1rm"
                        name={`Peak e1RM (${wLabel})`}
                        stroke="#C5F36A"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        )

      case 'recent_prs':
        return (
          <Card key={id}>
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-[#C5F36A]" /> Recent Personal Records
                </CardTitle>
              </div>
              <Button variant="ghost" size="sm" onClick={() => navigate('/prs')}>
                All PRs
              </Button>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {d.recentPRs.length === 0 ? (
                <p className="text-sm text-muted-foreground">No PRs achieved yet.</p>
              ) : (
                d.recentPRs.slice(0, 5).map((pr) => (
                  <div key={pr.id} className="flex items-center justify-between gap-2 text-xs border-b border-border pb-2 last:border-0">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{pr.exercise_name_snapshot}</p>
                      <p className="text-muted-foreground">
                        {pr.record_type.replace(/_/g, ' ')} · {format(new Date(pr.achieved_at), 'MMM d')}
                      </p>
                    </div>
                    <Badge variant="lime" className="tabular-nums shrink-0">
                      {pr.record_type === 'best_reps_at_weight'
                        ? `${pr.value}r`
                        : `${kgToDisplay(Number(pr.value), unitSystem)} ${wLabel}`}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )

      case 'recent_activity':
        return (
          <Card key={id}>
            <CardHeader className="pb-2">
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest logged sessions</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {d.workouts.length === 0 ? (
                <p className="text-sm text-muted-foreground">No workouts logged yet.</p>
              ) : (
                d.workouts.slice(0, 5).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() =>
                      navigate(
                        w.status === 'completed' ? `/workouts/${w.id}` : `/workouts/live/${w.id}`
                      )
                    }
                    className="w-full flex items-center justify-between text-left text-xs border-b border-border pb-2 last:border-0 hover:text-primary cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate text-foreground">{w.title}</p>
                      <p className="text-muted-foreground">{w.workout_date}</p>
                    </div>
                    <span className="tabular-nums font-medium shrink-0">
                      {w.status === 'completed'
                        ? formatVolume(Number(w.total_volume_kg), unitSystem)
                        : w.status}
                    </span>
                  </button>
                ))
              )}
            </CardContent>
          </Card>
        )

      default:
        return null
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${profile?.display_name || 'Athlete'}`}
        description="Real-time training, nutrition, hydration, and bodyweight telemetry."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDraftWidgets(widgets)
              setCustomizeOpen(true)
            }}
          >
            <SlidersHorizontal className="h-4 w-4" /> Customize Dashboard
          </Button>
        }
      />

      {/* Quick Actions Bar */}
      <div className="flex flex-wrap gap-2">
        <Button variant="lime" size="sm" onClick={() => startTodayMutation.mutate()}>
          <Play className="h-3.5 w-3.5 fill-current" />
          {computed.activeWorkout ? 'Resume Workout' : 'Start Workout'}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => navigate('/nutrition')}>
          <Utensils className="h-3.5 w-3.5" /> Log Food
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setWeightDialogOpen(true)}>
          <Scale className="h-3.5 w-3.5" /> Record Bodyweight
        </Button>
        <Button variant="secondary" size="sm" onClick={() => quickWaterMutation.mutate(250)}>
          <Plus className="h-3.5 w-3.5" /> Add Water (250ml)
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setStepsInput(String(computed.stepsToday))
            setStepsDialogOpen(true)
          }}
        >
          <Footprints className="h-3.5 w-3.5" /> Log Steps
        </Button>
        <Button variant="outline" size="sm" onClick={() => navigate('/planner')}>
          View Today&apos;s Plan
        </Button>
        <Button variant="outline" size="sm" onClick={() => navigate('/ai-coach')}>
          <Sparkles className="h-3.5 w-3.5 text-[#4B720B] dark:text-[#C5F36A]" /> Ask AI Coach
        </Button>
      </div>

      {/* AI Insights Strip */}
      {(() => {
        const aiSettings = aiStatusQuery.data?.settings
        const latestReport = latestReportQuery.data?.[0]
        const parsedReport = latestReport
          ? WeeklyReportSchema.safeParse(latestReport.report_json)
          : null

        return (
          <Card className="border-[#C5F36A]/25 bg-card">
            <CardContent className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#4B720B] dark:text-[#C5F36A]" />
                  <span className="text-sm font-semibold text-foreground">
                    REPLOG AI Insights
                  </span>
                  {aiSettings?.has_api_key ? (
                    <Badge variant={aiSettings.ai_enabled ? 'lime' : 'outline'} className="text-[10px]">
                      {aiSettings.ai_enabled ? `Gemini · ${aiSettings.model_id}` : 'AI Paused'}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px]">
                      Setup Required
                    </Badge>
                  )}
                </div>
                {parsedReport?.success ? (
                  <p className="text-xs text-muted-foreground">
                    <strong>Latest Weekly Report ({latestReport?.week_end_date}):</strong>{' '}
                    {parsedReport.data.headline} — {parsedReport.data.biggestImprovement}
                  </p>
                ) : aiSettings?.has_api_key ? (
                  <p className="text-xs text-muted-foreground">
                    Your personal Gemini coach is ready to review progressive overload, nutrition consistency, and recovery.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Add your personal Google Gemini API key in AI Settings to unlock coaching insights, natural-language logging, and weekly reports.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button variant="outline" size="sm" onClick={() => navigate('/ai-coach')}>
                  Open AI Coach
                </Button>
                <Button variant="ghost" size="sm" onClick={() => navigate('/ai-settings')}>
                  AI Settings
                </Button>
              </div>
            </CardContent>
          </Card>
        )
      })()}

      {/* Customizable Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {widgets.filter((w) => isWidgetVisible(w.id)).map((w) => renderWidget(w.id))}
      </div>

      {/* Record Bodyweight Modal */}
      <Dialog open={weightDialogOpen} onOpenChange={setWeightDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Record Bodyweight ({wLabel})</DialogTitle>
            <DialogDescription>Logged for today ({todayIso}).</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Weight ({wLabel})</Label>
            <Input
              type="number"
              step="0.1"
              placeholder={unitSystem === 'imperial' ? '165.0' : '75.0'}
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWeightDialogOpen(false)}>Cancel</Button>
            <Button variant="lime" onClick={() => quickWeightMutation.mutate()} disabled={quickWeightMutation.isPending}>
              Save Weight
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Log Steps Modal */}
      <Dialog open={stepsDialogOpen} onOpenChange={setStepsDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Daily Steps</DialogTitle>
            <DialogDescription>Update total steps for {todayIso}.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Steps</Label>
            <Input
              type="number"
              min={0}
              max={200000}
              value={stepsInput}
              onChange={(e) => setStepsInput(e.target.value)}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStepsDialogOpen(false)}>Cancel</Button>
            <Button variant="lime" onClick={() => quickStepsMutation.mutate()} disabled={quickStepsMutation.isPending}>
              Save Steps
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Customize Widgets Modal */}
      <Dialog open={customizeOpen} onOpenChange={setCustomizeOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Customize Overview Widgets</DialogTitle>
            <DialogDescription>Show, hide, or reorder dashboard cards.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {draftWidgets.map((w, idx) => (
              <div key={w.id} className="flex items-center justify-between rounded-xl border border-border px-3 py-2">
                <span className="text-sm font-medium">{WIDGET_LABELS[w.id] ?? w.id}</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    disabled={idx === 0}
                    onClick={() =>
                      setDraftWidgets((prev) => {
                        const copy = [...prev]
                        const [m] = copy.splice(idx, 1)
                        copy.splice(idx - 1, 0, m)
                        return copy
                      })
                    }
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    disabled={idx === draftWidgets.length - 1}
                    onClick={() =>
                      setDraftWidgets((prev) => {
                        const copy = [...prev]
                        const [m] = copy.splice(idx, 1)
                        copy.splice(idx + 1, 0, m)
                        return copy
                      })
                    }
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Switch
                    checked={w.visible}
                    onCheckedChange={(checked) =>
                      setDraftWidgets((prev) =>
                        prev.map((x) => (x.id === w.id ? { ...x, visible: checked } : x))
                      )
                    }
                  />
                </div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCustomizeOpen(false)}>Cancel</Button>
            <Button variant="lime" onClick={() => saveWidgetsMutation.mutate(draftWidgets)}>
              Save Layout
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
