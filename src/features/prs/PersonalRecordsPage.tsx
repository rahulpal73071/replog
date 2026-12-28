import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { format, subDays, subMonths, subYears } from 'date-fns'
import { Award, Filter, TrendingUp, Trophy } from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { kgToDisplay, weightUnitLabel, type UnitSystem } from '@/lib/fitness/units'
import { MUSCLE_CATEGORIES } from '@/features/exercises/exerciseService'
import { ChartCard } from '@/components/charts/ChartCard'
import { EmptyState, ErrorState, KpiCard, PageHeader, PageSkeleton } from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type RangeKey = '7d' | '30d' | '90d' | '6m' | '1y' | 'all'

function getRangeCutoff(range: RangeKey): Date | null {
  const now = new Date()
  if (range === '7d') return subDays(now, 7)
  if (range === '30d') return subDays(now, 30)
  if (range === '90d') return subDays(now, 90)
  if (range === '6m') return subMonths(now, 6)
  if (range === '1y') return subYears(now, 1)
  return null
}

const RECORD_TYPE_LABELS: Record<string, string> = {
  heaviest_weight: 'Heaviest Weight',
  estimated_1rm: 'Estimated 1RM (Epley)',
  best_reps_at_weight: 'Best Reps at Weight',
  best_volume: 'Best Session Volume',
}

export function PersonalRecordsPage() {
  const { user, preferences } = useAuth()
  const unitSystem: UnitSystem = (preferences?.unit_system as UnitSystem) || 'metric'
  const wLabel = weightUnitLabel(unitSystem)

  const [muscleFilter, setMuscleFilter] = useState<string>('ALL')
  const [exerciseFilter, setExerciseFilter] = useState<string>('ALL')
  const [rangeFilter, setRangeFilter] = useState<RangeKey>('all')
  const [chartMetric, setChartMetric] = useState<'estimated_1rm' | 'heaviest_weight' | 'best_reps_at_weight'>('estimated_1rm')

  const prsQuery = useQuery({
    queryKey: ['personal-records', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('personal_records')
        .select('*')
        .eq('user_id', user!.id)
        .order('achieved_at', { ascending: false })
      if (error) throw error
      return data
    },
  })

  const exercisesQuery = useQuery({
    queryKey: ['exercises-basic', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('exercises')
        .select('id, name, primary_muscle')
        .order('name', { ascending: true })
      if (error) throw error
      return data
    },
  })

  const allPRs = prsQuery.data ?? []
  const allExercises = exercisesQuery.data ?? []

  // Prioritize exercises that have PRs or key lifts (Bench, Squat, Deadlift, OHP, Pull-Up)
  const selectableExercises = useMemo(() => {
    const prExIds = new Set(allPRs.map((r) => r.exercise_id).filter(Boolean))
    return allExercises.filter((e) => {
      if (muscleFilter !== 'ALL' && e.primary_muscle !== muscleFilter) return false
      return prExIds.has(e.id) || ['Barbell Bench Press', 'Barbell Back Squat', 'Barbell Deadlift', 'Overhead Barbell Press', 'Pull-Up'].includes(e.name)
    })
  }, [allExercises, allPRs, muscleFilter])

  const activeChartExerciseId = useMemo(() => {
    if (exerciseFilter !== 'ALL') return exerciseFilter
    const firstWithPR = allPRs.find(
      (r) => r.exercise_id && (muscleFilter === 'ALL' || r.primary_muscle_snapshot === muscleFilter)
    )
    return firstWithPR?.exercise_id ?? selectableExercises[0]?.id ?? null
  }, [exerciseFilter, allPRs, muscleFilter, selectableExercises])

  const filteredPRs = useMemo(() => {
    const cutoff = getRangeCutoff(rangeFilter)
    return allPRs.filter((r) => {
      if (muscleFilter !== 'ALL' && r.primary_muscle_snapshot !== muscleFilter) return false
      if (exerciseFilter !== 'ALL' && r.exercise_id !== exerciseFilter) return false
      if (cutoff && new Date(r.achieved_at) < cutoff) return false
      return true
    })
  }, [allPRs, muscleFilter, exerciseFilter, rangeFilter])

  const chartSeries = useMemo(() => {
    if (!activeChartExerciseId) return []
    const cutoff = getRangeCutoff(rangeFilter)
    return allPRs
      .filter(
        (r) =>
          r.exercise_id === activeChartExerciseId &&
          r.record_type === chartMetric &&
          (!cutoff || new Date(r.achieved_at) >= cutoff)
      )
      .sort((a, b) => a.achieved_at.localeCompare(b.achieved_at))
      .map((r) => ({
        date: format(new Date(r.achieved_at), 'MMM d'),
        value:
          chartMetric === 'best_reps_at_weight'
            ? Number(r.value)
            : kgToDisplay(Number(r.value), unitSystem),
        detail:
          chartMetric === 'best_reps_at_weight'
            ? `${r.value} reps @ ${kgToDisplay(Number(r.weight_kg), unitSystem)} ${wLabel}`
            : `${kgToDisplay(Number(r.weight_kg), unitSystem)} ${wLabel} × ${r.reps}`,
      }))
  }, [allPRs, activeChartExerciseId, chartMetric, rangeFilter, unitSystem, wLabel])

  const currentBests = useMemo(
    () => filteredPRs.filter((r) => r.is_current),
    [filteredPRs]
  )

  if (prsQuery.isLoading || exercisesQuery.isLoading) return <PageSkeleton cards={4} />
  if (prsQuery.isError) return <ErrorState onRetry={() => prsQuery.refetch()} />

  const chartExerciseName =
    allExercises.find((e) => e.id === activeChartExerciseId)?.name ?? 'Selected Exercise'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personal Records"
        description="Automatic Epley e1RM, heaviest weight, best reps at weight, and volume tracking with full immutable history."
      />

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Active PRs"
          value={allPRs.filter((r) => r.is_current).length}
          subvalue="Current best benchmarks"
          icon={<Trophy className="h-4 w-4" />}
          accent="lime"
        />
        <KpiCard
          label="Total Milestones Logged"
          value={allPRs.length}
          subvalue="Historical records preserved"
          icon={<Award className="h-4 w-4" />}
          accent="blue"
        />
        <KpiCard
          label="Exercises with PRs"
          value={new Set(allPRs.map((r) => r.exercise_id).filter(Boolean)).size}
          subvalue="Across all categories"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KpiCard
          label="Epley Formula"
          value="w × (1 + r/30)"
          subvalue="Computed on working sets"
          icon={<Filter className="h-4 w-4" />}
        />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Muscle Group</label>
            <Select
              value={muscleFilter}
              onValueChange={(v) => {
                setMuscleFilter(v)
                setExerciseFilter('ALL')
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Muscles</SelectItem>
                {MUSCLE_CATEGORIES.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Exercise</label>
            <Select value={exerciseFilter} onValueChange={setExerciseFilter}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Exercises</SelectItem>
                {selectableExercises.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Date Range</label>
            <Select value={rangeFilter} onValueChange={(v) => setRangeFilter(v as RangeKey)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7d">Last 7 days</SelectItem>
                <SelectItem value="30d">Last 30 days</SelectItem>
                <SelectItem value="90d">Last 90 days</SelectItem>
                <SelectItem value="6m">Last 6 months</SelectItem>
                <SelectItem value="1y">Last 1 year</SelectItem>
                <SelectItem value="all">All time</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Chart Metric</label>
            <Select
              value={chartMetric}
              onValueChange={(v) => setChartMetric(v as typeof chartMetric)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="estimated_1rm">Estimated 1RM</SelectItem>
                <SelectItem value="heaviest_weight">Heaviest Weight</SelectItem>
                <SelectItem value="best_reps_at_weight">Best Reps at Weight</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Historical Progression Chart */}
      <ChartCard
        title={`${chartExerciseName} — ${RECORD_TYPE_LABELS[chartMetric]}`}
        description="Every achieved PR milestone plotted chronologically without overwriting prior records."
        empty={chartSeries.length === 0}
        emptyMessage="Complete workouts containing this exercise to plot historical PR progression."
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(141,151,167,0.16)" />
            <XAxis dataKey="date" tick={{ fill: '#8D97A7', fontSize: 12 }} />
            <YAxis
              tick={{ fill: '#8D97A7', fontSize: 12 }}
              unit={chartMetric === 'best_reps_at_weight' ? 'r' : ` ${wLabel}`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#12161D',
                borderColor: 'rgba(255,255,255,0.12)',
                borderRadius: '12px',
                color: '#F4F6F9',
              }}
              formatter={(value: unknown) => [
                `${value} ${chartMetric === 'best_reps_at_weight' ? 'reps' : wLabel}`,
                RECORD_TYPE_LABELS[chartMetric],
              ]}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke="#C5F36A"
              strokeWidth={2.5}
              dot={{ r: 4, fill: '#C5F36A' }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* Current Bests & Full Historical Ledger */}
      {filteredPRs.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-6 w-6" />}
          title="No Personal Records in this filter"
          description="Complete a workout in the Live Tracker to automatically detect and record PRs."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Current Best Records ({currentBests.length})</CardTitle>
              <CardDescription>Top active milestones matching your filters</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 max-h-96 overflow-y-auto">
              {currentBests.map((pr) => (
                <div
                  key={pr.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/40 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{pr.exercise_name_snapshot}</p>
                    <p className="text-xs text-muted-foreground">
                      {RECORD_TYPE_LABELS[pr.record_type]} · {format(new Date(pr.achieved_at), 'MMM d, yyyy')}
                    </p>
                  </div>
                  <Badge variant="lime" className="tabular-nums shrink-0">
                    {pr.record_type === 'best_reps_at_weight'
                      ? `${pr.value} reps @ ${kgToDisplay(Number(pr.weight_kg), unitSystem)}${wLabel}`
                      : `${kgToDisplay(Number(pr.value), unitSystem)} ${wLabel}`}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Historical PR Timeline ({filteredPRs.length})</CardTitle>
              <CardDescription>Immutable log of every PR ever achieved</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 max-h-96 overflow-y-auto">
              {filteredPRs.map((pr) => (
                <div
                  key={pr.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate">{pr.exercise_name_snapshot}</span>
                      {pr.is_current && <Badge variant="lime" className="text-[10px]">Current</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {RECORD_TYPE_LABELS[pr.record_type]} · {format(new Date(pr.achieved_at), 'MMM d, yyyy')}
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums shrink-0">
                    {pr.record_type === 'best_reps_at_weight'
                      ? `${pr.value} reps @ ${kgToDisplay(Number(pr.weight_kg), unitSystem)}${wLabel}`
                      : `${kgToDisplay(Number(pr.value), unitSystem)} ${wLabel}`}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
