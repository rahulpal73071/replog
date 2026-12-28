import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { format, startOfISOWeek, subDays, subMonths, subYears } from 'date-fns'
import { Activity, BarChart3, Dumbbell, Scale, Utensils } from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { toIsoDate, roundTo } from '@/lib/utils'
import { kgToDisplay, weightUnitLabel, cmToDisplay, lengthUnitLabel, type UnitSystem } from '@/lib/fitness/units'
import { calculateEpley1RM, calculateWorkoutAdherence } from '@/lib/fitness/workout'
import {
  aggregateNutritionByDay,
  calculateMacroCalorieSplit,
  calculateNutritionAverages,
} from '@/lib/fitness/nutrition'
import { calculateWeeklyBodyweightAverages } from '@/lib/fitness/body'
import { ChartCard } from '@/components/charts/ChartCard'
import { ErrorState, KpiCard, PageHeader, PageSkeleton } from '@/components/shared/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type DateRangeKey = '7d' | '30d' | '90d' | '6m' | '1y' | 'all'

const RANGES: { key: DateRangeKey; label: string; daysApprox: number | null }[] = [
  { key: '7d', label: '7D', daysApprox: 7 },
  { key: '30d', label: '30D', daysApprox: 30 },
  { key: '90d', label: '90D', daysApprox: 90 },
  { key: '6m', label: '6M', daysApprox: 180 },
  { key: '1y', label: '1Y', daysApprox: 365 },
  { key: 'all', label: 'All Time', daysApprox: null },
]

function getCutoffIso(range: DateRangeKey): string | null {
  const now = new Date()
  if (range === '7d') return toIsoDate(subDays(now, 7))
  if (range === '30d') return toIsoDate(subDays(now, 30))
  if (range === '90d') return toIsoDate(subDays(now, 90))
  if (range === '6m') return toIsoDate(subMonths(now, 6))
  if (range === '1y') return toIsoDate(subYears(now, 1))
  return null
}

const MACRO_COLORS = ['#C5F36A', '#5E9BFF', '#FBBF24']

export function AnalyticsPage() {
  const { user, preferences, goals } = useAuth()
  const unitSystem: UnitSystem = (preferences?.unit_system as UnitSystem) || 'metric'
  const wLabel = weightUnitLabel(unitSystem)
  const lLabel = lengthUnitLabel(unitSystem)

  const [range, setRange] = useState<DateRangeKey>('30d')
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>('AUTO')

  const cutoffIso = useMemo(() => getCutoffIso(range), [range])

  const analyticsQuery = useQuery({
    queryKey: ['analytics-data', user?.id, range],
    enabled: !!user?.id,
    queryFn: async () => {
      let workoutsQ = supabase
        .from('workouts')
        .select('*')
        .eq('user_id', user!.id)
        .eq('status', 'completed')
        .order('workout_date', { ascending: true })
      if (cutoffIso) workoutsQ = workoutsQ.gte('workout_date', cutoffIso)

      let foodQ = supabase
        .from('food_logs')
        .select('*')
        .eq('user_id', user!.id)
        .order('log_date', { ascending: true })
      if (cutoffIso) foodQ = foodQ.gte('log_date', cutoffIso)

      let bodyQ = supabase
        .from('body_metrics')
        .select('*')
        .eq('user_id', user!.id)
        .order('log_date', { ascending: true })
      if (cutoffIso) bodyQ = bodyQ.gte('log_date', cutoffIso)

      const [wRes, fRes, bRes] = await Promise.all([workoutsQ, foodQ, bodyQ])
      if (wRes.error) throw wRes.error
      if (fRes.error) throw fRes.error
      if (bRes.error) throw bRes.error

      const workoutIds = wRes.data.map((w) => w.id)
      let exRows: Array<{
        id: string
        workout_id: string
        exercise_id: string | null
        exercise_name_snapshot: string
        primary_muscle_snapshot: string
      }> = []
      let setRows: Array<{
        workout_exercise_id: string
        workout_id: string
        set_type: string
        weight_kg: number
        reps: number
        is_completed: boolean
      }> = []

      if (workoutIds.length > 0) {
        const [weRes, wsRes] = await Promise.all([
          supabase
            .from('workout_exercises')
            .select('id, workout_id, exercise_id, exercise_name_snapshot, primary_muscle_snapshot')
            .eq('user_id', user!.id)
            .in('workout_id', workoutIds),
          supabase
            .from('workout_sets')
            .select('workout_exercise_id, workout_id, set_type, weight_kg, reps, is_completed')
            .eq('user_id', user!.id)
            .in('workout_id', workoutIds)
            .eq('is_completed', true),
        ])
        if (weRes.error) throw weRes.error
        if (wsRes.error) throw wsRes.error
        exRows = weRes.data
        setRows = wsRes.data
      }

      return {
        workouts: wRes.data,
        workoutExercises: exRows,
        workoutSets: setRows,
        foodLogs: fRes.data,
        bodyMetrics: bRes.data,
      }
    },
  })

  const data = analyticsQuery.data

  const workoutAnalytics = useMemo(() => {
    if (!data) return null
    const workouts = data.workouts
    const totalVolumeKg = workouts.reduce((s, w) => s + Number(w.total_volume_kg || 0), 0)
    const now = new Date()
    const weekStartIso = format(startOfISOWeek(now), 'yyyy-MM-dd')
    const monthPrefix = format(now, 'yyyy-MM')
    const weeklyCount = workouts.filter((w) => w.workout_date >= weekStartIso).length
    const monthlyCount = workouts.filter((w) => w.workout_date.startsWith(monthPrefix)).length

    const rangeMeta = RANGES.find((r) => r.key === range)
    const weeksInRange = rangeMeta?.daysApprox
      ? Math.max(1, rangeMeta.daysApprox / 7)
      : Math.max(
          1,
          workouts.length > 1
            ? (new Date(workouts[workouts.length - 1].workout_date).getTime() -
                new Date(workouts[0].workout_date).getTime()) /
                (7 * 86400 * 1000)
            : 1
        )
    const expectedWorkouts = Math.max(1, Math.round(weeksInRange * (goals?.weekly_workout_target ?? 4)))
    const adherencePct = calculateWorkoutAdherence(workouts.length, expectedWorkouts)

    const volumeTrend = workouts.map((w) => ({
      date: format(new Date(`${w.workout_date}T00:00:00`), 'MMM d'),
      volume: Math.round(kgToDisplay(Number(w.total_volume_kg || 0), unitSystem)),
      title: w.title,
    }))

    // Sets per muscle group + Exercise frequency + Strength progression
    const setsByExRowId = new Map<string, typeof data.workoutSets>()
    for (const s of data.workoutSets) {
      if (s.set_type === 'warmup') continue
      const arr = setsByExRowId.get(s.workout_exercise_id) ?? []
      arr.push(s)
      setsByExRowId.set(s.workout_exercise_id, arr)
    }

    const muscleSetsMap = new Map<string, number>()
    const freqMap = new Map<string, { id: string; name: string; sessions: number; sets: number }>()
    const workoutDateMap = new Map(workouts.map((w) => [w.id, w.workout_date]))

    for (const we of data.workoutExercises) {
      const workingSets = setsByExRowId.get(we.id) ?? []
      muscleSetsMap.set(
        we.primary_muscle_snapshot,
        (muscleSetsMap.get(we.primary_muscle_snapshot) ?? 0) + workingSets.length
      )
      const exKey = we.exercise_id ?? we.exercise_name_snapshot
      const existing = freqMap.get(exKey) ?? {
        id: exKey,
        name: we.exercise_name_snapshot,
        sessions: 0,
        sets: 0,
      }
      existing.sessions += 1
      existing.sets += workingSets.length
      freqMap.set(exKey, existing)
    }

    const muscleSets = Array.from(muscleSetsMap.entries())
      .map(([muscle, sets]) => ({ muscle, sets }))
      .sort((a, b) => b.sets - a.sets)

    const topExercises = Array.from(freqMap.values()).sort((a, b) => b.sessions - a.sessions)

    const targetExKey =
      selectedExerciseId === 'AUTO' ? topExercises[0]?.id ?? null : selectedExerciseId

    const strengthSeries = targetExKey
      ? data.workoutExercises
          .filter((we) => (we.exercise_id ?? we.exercise_name_snapshot) === targetExKey)
          .map((we) => {
            const workingSets = setsByExRowId.get(we.id) ?? []
            const bestE1RM = workingSets.reduce(
              (m, s) => Math.max(m, calculateEpley1RM(Number(s.weight_kg), s.reps)),
              0
            )
            const bestWeight = workingSets.reduce((m, s) => Math.max(m, Number(s.weight_kg)), 0)
            const wDate = workoutDateMap.get(we.workout_id) ?? ''
            return {
              date: wDate ? format(new Date(`${wDate}T00:00:00`), 'MMM d') : '',
              rawDate: wDate,
              e1rm: kgToDisplay(bestE1RM, unitSystem),
              topWeight: kgToDisplay(bestWeight, unitSystem),
            }
          })
          .filter((pt) => pt.e1rm > 0)
          .sort((a, b) => a.rawDate.localeCompare(b.rawDate))
      : []

    return {
      totalWorkouts: workouts.length,
      weeklyCount,
      monthlyCount,
      adherencePct,
      totalVolumeKg,
      volumeTrend,
      muscleSets,
      topExercises,
      targetExKey,
      strengthSeries,
    }
  }, [data, range, goals?.weekly_workout_target, unitSystem, selectedExerciseId])

  const nutritionAnalytics = useMemo(() => {
    if (!data) return null
    const daily = aggregateNutritionByDay(
      data.foodLogs.map((f) => ({
        log_date: f.log_date,
        calories: Number(f.calories),
        protein_g: Number(f.protein_g),
        carbs_g: Number(f.carbs_g),
        fats_g: Number(f.fats_g),
        fiber_g: Number(f.fiber_g),
      }))
    )

    const summary = calculateNutritionAverages(daily, {
      caloriesTarget: goals?.calories_target ?? 2400,
      proteinTarget: Number(goals?.protein_g_target ?? 160),
    })

    const avgProtein = daily.length
      ? roundTo(daily.reduce((s, d) => s + d.protein_g, 0) / daily.length, 1)
      : 0
    const avgCarbs = daily.length
      ? roundTo(daily.reduce((s, d) => s + d.carbs_g, 0) / daily.length, 1)
      : 0
    const avgFats = daily.length
      ? roundTo(daily.reduce((s, d) => s + d.fats_g, 0) / daily.length, 1)
      : 0

    const split = calculateMacroCalorieSplit({
      calories: summary.dailyCalorieAvg,
      protein_g: avgProtein,
      carbs_g: avgCarbs,
      fats_g: avgFats,
      fiber_g: 0,
    })

    const pieData =
      avgProtein + avgCarbs + avgFats > 0
        ? [
            { name: `Protein (${split.proteinPct}%)`, value: avgProtein },
            { name: `Carbs (${split.carbsPct}%)`, value: avgCarbs },
            { name: `Fats (${split.fatsPct}%)`, value: avgFats },
          ]
        : []

    const chartData = daily.map((d) => ({
      date: format(new Date(`${d.log_date}T00:00:00`), 'MMM d'),
      calories: d.calories,
      protein: d.protein_g,
    }))

    return { summary, pieData, chartData }
  }, [data, goals])

  const bodyAnalytics = useMemo(() => {
    if (!data) return null
    const weights = data.bodyMetrics
      .filter((b) => b.weight_kg !== null)
      .map((b) => ({
        log_date: b.log_date,
        weight_kg: Number(b.weight_kg),
      }))

    const weightSeries = weights.map((w) => ({
      date: format(new Date(`${w.log_date}T00:00:00`), 'MMM d'),
      weight: kgToDisplay(w.weight_kg, unitSystem),
    }))

    const weeklyAvgSeries = calculateWeeklyBodyweightAverages(weights).map((w) => ({
      label: w.label,
      avgWeight: kgToDisplay(w.averageKg, unitSystem),
    }))

    const withWaist = data.bodyMetrics.filter((b) => b.waist_cm !== null)
    const waistDelta =
      withWaist.length >= 2
        ? roundTo(
            cmToDisplay(Number(withWaist[withWaist.length - 1].waist_cm), unitSystem) -
              cmToDisplay(Number(withWaist[0].waist_cm), unitSystem),
            1
          )
        : null

    return { weightSeries, weeklyAvgSeries, waistDelta, entriesCount: data.bodyMetrics.length }
  }, [data, unitSystem])

  if (analyticsQuery.isLoading) return <PageSkeleton cards={4} />
  if (analyticsQuery.isError || !workoutAnalytics || !nutritionAnalytics || !bodyAnalytics) {
    return <ErrorState onRetry={() => analyticsQuery.refetch()} />
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & Reports"
        description="Dynamic training volume, muscle-group sets, Epley strength curves, nutrition adherence, and weight trends."
        actions={
          <div className="flex flex-wrap gap-1.5">
            {RANGES.map((r) => (
              <Button
                key={r.key}
                size="sm"
                variant={range === r.key ? 'lime' : 'secondary'}
                onClick={() => setRange(r.key)}
              >
                {r.label}
              </Button>
            ))}
          </div>
        }
      />

      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Workouts Completed"
          value={workoutAnalytics.totalWorkouts}
          subvalue={`This week: ${workoutAnalytics.weeklyCount} · This month: ${workoutAnalytics.monthlyCount}`}
          icon={<Dumbbell className="h-4 w-4" />}
          accent="lime"
        />
        <KpiCard
          label="Adherence & Volume"
          value={`${workoutAnalytics.adherencePct}%`}
          subvalue={`${Math.round(kgToDisplay(workoutAnalytics.totalVolumeKg, unitSystem)).toLocaleString()} ${wLabel} total volume`}
          icon={<Activity className="h-4 w-4" />}
          accent="blue"
        />
        <KpiCard
          label="Daily / Weekly Calorie Avg"
          value={nutritionAnalytics.summary.dailyCalorieAvg.toLocaleString()}
          subvalue={`Weekly avg: ${nutritionAnalytics.summary.weeklyCalorieAvg.toLocaleString()} kcal · ${nutritionAnalytics.summary.daysHittingCalorieTarget}/${nutritionAnalytics.summary.loggedDays}d on target`}
          icon={<Utensils className="h-4 w-4" />}
        />
        <KpiCard
          label="Protein Avg & Target Days"
          value={`${nutritionAnalytics.summary.dailyProteinAvg}g`}
          subvalue={`${nutritionAnalytics.summary.daysHittingProteinTarget}/${nutritionAnalytics.summary.loggedDays} logged days hit protein target`}
          icon={<Scale className="h-4 w-4" />}
        />
      </div>

      {/* Workout Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard
          title={`Training Volume Progression (${wLabel})`}
          description="Sum of weight × reps across working sets per session"
          empty={workoutAnalytics.volumeTrend.length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={workoutAnalytics.volumeTrend}>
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
              <Area
                type="monotone"
                dataKey="volume"
                stroke="#C5F36A"
                fill="#C5F36A"
                fillOpacity={0.18}
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Working Sets per Muscle Group"
          description="Distribution of completed non-warmup sets"
          empty={workoutAnalytics.muscleSets.length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={workoutAnalytics.muscleSets}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(141,151,167,0.16)" />
              <XAxis dataKey="muscle" tick={{ fill: '#8D97A7', fontSize: 11 }} />
              <YAxis tick={{ fill: '#8D97A7', fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#12161D',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  color: '#F4F6F9',
                }}
              />
              <Bar dataKey="sets" fill="#5E9BFF" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Strength & Epley e1RM Progression + Exercise Frequency */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <ChartCard
            title={`Strength & Estimated 1RM Progression (${wLabel})`}
            description="Epley e1RM vs top working weight across sessions"
            empty={workoutAnalytics.strengthSeries.length === 0}
            action={
              workoutAnalytics.topExercises.length > 0 && (
                <Select
                  value={workoutAnalytics.targetExKey ?? 'AUTO'}
                  onValueChange={setSelectedExerciseId}
                >
                  <SelectTrigger className="w-52 h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {workoutAnalytics.topExercises.map((ex) => (
                      <SelectItem key={ex.id} value={ex.id}>
                        {ex.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )
            }
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={workoutAnalytics.strengthSeries}>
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
                <Legend />
                <Line type="monotone" dataKey="e1rm" name={`e1RM (${wLabel})`} stroke="#C5F36A" strokeWidth={2.5} />
                <Line type="monotone" dataKey="topWeight" name={`Top Weight (${wLabel})`} stroke="#5E9BFF" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#C5F36A]" /> Exercise Frequency
            </CardTitle>
            <CardDescription>Most trained exercises in this window</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-64 overflow-y-auto">
            {workoutAnalytics.topExercises.length === 0 ? (
              <p className="text-sm text-muted-foreground">No completed exercises in this range.</p>
            ) : (
              workoutAnalytics.topExercises.slice(0, 10).map((ex) => (
                <div key={ex.id} className="flex items-center justify-between text-xs border-b border-border pb-2 last:border-0">
                  <span className="font-medium truncate pr-2">{ex.name}</span>
                  <span className="text-muted-foreground tabular-nums shrink-0">
                    {ex.sessions}x · {ex.sets} sets
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Nutrition & Body Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard
          title="Daily Calorie Intake"
          description={`Daily average: ${nutritionAnalytics.summary.dailyCalorieAvg} kcal (Target: ${goals?.calories_target ?? 2400})`}
          empty={nutritionAnalytics.chartData.length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={nutritionAnalytics.chartData}>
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
              <Bar dataKey="calories" fill="#C5F36A" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Macro Distribution (Average Split)"
          description="Caloric share from Protein, Carbohydrates, and Fats"
          empty={nutritionAnalytics.pieData.length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={nutritionAnalytics.pieData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={88}
                paddingAngle={4}
              >
                {nutritionAnalytics.pieData.map((_, idx) => (
                  <Cell key={idx} fill={MACRO_COLORS[idx % MACRO_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: '#12161D',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  color: '#F4F6F9',
                }}
              />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title={`Bodyweight Trend (${wLabel})`}
          description={
            bodyAnalytics.waistDelta !== null
              ? `Waist delta across period: ${bodyAnalytics.waistDelta > 0 ? '+' : ''}${bodyAnalytics.waistDelta} ${lLabel}`
              : 'Logged scale entries over time'
          }
          empty={bodyAnalytics.weightSeries.length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={bodyAnalytics.weightSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(141,151,167,0.16)" />
              <XAxis dataKey="date" tick={{ fill: '#8D97A7', fontSize: 12 }} />
              <YAxis domain={['auto', 'auto']} tick={{ fill: '#8D97A7', fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#12161D',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  color: '#F4F6F9',
                }}
              />
              <Line type="monotone" dataKey="weight" stroke="#5E9BFF" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title={`Weekly Bodyweight Averages (${wLabel})`}
          description="Smooths daily water-weight fluctuations week-over-week"
          empty={bodyAnalytics.weeklyAvgSeries.length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={bodyAnalytics.weeklyAvgSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(141,151,167,0.16)" />
              <XAxis dataKey="label" tick={{ fill: '#8D97A7', fontSize: 12 }} />
              <YAxis domain={['auto', 'auto']} tick={{ fill: '#8D97A7', fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#12161D',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  color: '#F4F6F9',
                }}
              />
              <Line type="monotone" dataKey="avgWeight" stroke="#C5F36A" strokeWidth={2.5} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  )
}
