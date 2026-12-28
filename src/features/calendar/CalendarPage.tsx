import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfISOWeek,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns'
import { ChevronLeft, ChevronRight, Dumbbell, Scale, Utensils } from 'lucide-react'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { toIsoDate } from '@/lib/utils'
import { formatVolume, kgToDisplay, weightUnitLabel, type UnitSystem } from '@/lib/fitness/units'
import { ErrorState, PageHeader, PageSkeleton } from '@/components/shared/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export function CalendarPage() {
  const { user, preferences } = useAuth()
  const navigate = useNavigate()
  const unitSystem: UnitSystem = (preferences?.unit_system as UnitSystem) || 'metric'
  const wLabel = weightUnitLabel(unitSystem)

  const [viewMode, setViewMode] = useState<'month' | 'week'>('month')
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date())
  const [selectedIso, setSelectedIso] = useState<string>(() => toIsoDate(new Date()))

  const rangeBounds = useMemo(() => {
    if (viewMode === 'week') {
      const start = startOfISOWeek(cursorDate)
      const end = addDays(start, 6)
      return { start, end }
    }
    const monthStart = startOfMonth(cursorDate)
    const monthEnd = endOfMonth(cursorDate)
    return {
      start: startOfWeek(monthStart, { weekStartsOn: 1 }),
      end: endOfWeek(monthEnd, { weekStartsOn: 1 }),
    }
  }, [cursorDate, viewMode])

  const startIso = toIsoDate(rangeBounds.start)
  const endIso = toIsoDate(rangeBounds.end)

  const calendarQuery = useQuery({
    queryKey: ['calendar-data', user?.id, startIso, endIso],
    enabled: !!user?.id,
    queryFn: async () => {
      const weekStartsNeeded = new Set<string>()
      let d = rangeBounds.start
      while (d <= rangeBounds.end) {
        weekStartsNeeded.add(toIsoDate(startOfISOWeek(d)))
        d = addDays(d, 1)
      }

      const [schedRes, templatesRes, workoutsRes, foodRes, bodyRes] = await Promise.all([
        supabase
          .from('weekly_schedules')
          .select('*')
          .eq('user_id', user!.id)
          .in('week_start_date', Array.from(weekStartsNeeded)),
        supabase.from('workout_templates').select('id, name').eq('user_id', user!.id),
        supabase
          .from('workouts')
          .select('*')
          .eq('user_id', user!.id)
          .gte('workout_date', startIso)
          .lte('workout_date', endIso)
          .neq('status', 'discarded'),
        supabase
          .from('food_logs')
          .select('log_date, calories, protein_g')
          .eq('user_id', user!.id)
          .gte('log_date', startIso)
          .lte('log_date', endIso),
        supabase
          .from('body_metrics')
          .select('log_date, weight_kg')
          .eq('user_id', user!.id)
          .gte('log_date', startIso)
          .lte('log_date', endIso),
      ])

      if (schedRes.error) throw schedRes.error
      if (workoutsRes.error) throw workoutsRes.error
      if (foodRes.error) throw foodRes.error
      if (bodyRes.error) throw bodyRes.error

      return {
        schedules: schedRes.data ?? [],
        templates: templatesRes.data ?? [],
        workouts: workoutsRes.data ?? [],
        foods: foodRes.data ?? [],
        body: bodyRes.data ?? [],
      }
    },
  })

  const daysList = useMemo(() => {
    const arr: Date[] = []
    let cur = rangeBounds.start
    while (cur <= rangeBounds.end) {
      arr.push(cur)
      cur = addDays(cur, 1)
    }
    return arr
  }, [rangeBounds])

  const templateMap = useMemo(
    () => new Map((calendarQuery.data?.templates ?? []).map((t) => [t.id, t.name])),
    [calendarQuery.data?.templates]
  )

  const byDate = useMemo(() => {
    const map = new Map<
      string,
      {
        plannedTitle: string | null
        isRestDay: boolean
        completedWorkouts: NonNullable<typeof calendarQuery.data>['workouts']
        calories: number
        protein: number
        weightKg: number | null
      }
    >()

    const ensure = (iso: string) => {
      if (!map.has(iso)) {
        map.set(iso, {
          plannedTitle: null,
          isRestDay: false,
          completedWorkouts: [],
          calories: 0,
          protein: 0,
          weightKg: null,
        })
      }
      return map.get(iso)!
    }

    for (const s of calendarQuery.data?.schedules ?? []) {
      const dayDt = addDays(new Date(`${s.week_start_date}T00:00:00`), s.day_of_week)
      const iso = toIsoDate(dayDt)
      const slot = ensure(iso)
      if (s.is_rest_day) {
        slot.isRestDay = true
      } else if (s.template_id || s.custom_title) {
        slot.plannedTitle = s.custom_title || templateMap.get(s.template_id!) || 'Planned Workout'
      }
    }

    for (const w of calendarQuery.data?.workouts ?? []) {
      const slot = ensure(w.workout_date)
      slot.completedWorkouts.push(w)
    }

    for (const f of calendarQuery.data?.foods ?? []) {
      const slot = ensure(f.log_date)
      slot.calories += Number(f.calories || 0)
      slot.protein += Number(f.protein_g || 0)
    }

    for (const b of calendarQuery.data?.body ?? []) {
      const slot = ensure(b.log_date)
      if (b.weight_kg !== null) slot.weightKg = Number(b.weight_kg)
    }

    return map
  }, [calendarQuery.data, templateMap])

  if (calendarQuery.isLoading) return <PageSkeleton cards={2} />
  if (calendarQuery.isError) return <ErrorState onRetry={() => calendarQuery.refetch()} />

  const selectedDayData = byDate.get(selectedIso)
  const todayIso = toIsoDate(new Date())

  return (
    <div className="space-y-6">
      <PageHeader
        title="Training Calendar"
        description="Unified monthly and weekly timeline of planned workouts, completed sessions, rest days, weight, and nutrition."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl bg-secondary p-1">
              <Button
                size="sm"
                variant={viewMode === 'month' ? 'lime' : 'ghost'}
                className="h-7 px-3 text-xs"
                onClick={() => setViewMode('month')}
              >
                Month
              </Button>
              <Button
                size="sm"
                variant={viewMode === 'week' ? 'lime' : 'ghost'}
                className="h-7 px-3 text-xs"
                onClick={() => setViewMode('week')}
              >
                Week
              </Button>
            </div>
            <Button
              variant="outline"
              size="icon"
              onClick={() =>
                setCursorDate((d) => (viewMode === 'month' ? subMonths(d, 1) : addDays(d, -7)))
              }
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setCursorDate(new Date())}>
              Today
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() =>
                setCursorDate((d) => (viewMode === 'month' ? addMonths(d, 1) : addDays(d, 7)))
              }
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        }
      />

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#C5F36A]" /> Completed Workout
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border border-[#5E9BFF] bg-[#5E9BFF]/25" /> Planned Workout
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Rest Day
        </span>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>
            {viewMode === 'month'
              ? format(cursorDate, 'MMMM yyyy')
              : `Week of ${format(rangeBounds.start, 'MMM d, yyyy')}`}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-muted-foreground mb-2">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {daysList.map((day) => {
              const iso = toIsoDate(day)
              const info = byDate.get(iso)
              const inMonth = viewMode === 'week' || isSameMonth(day, cursorDate)
              const isSelected = iso === selectedIso
              const isToday = iso === todayIso
              const completed = info?.completedWorkouts.filter((w) => w.status === 'completed') ?? []

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedIso(iso)}
                  className={`min-h-[82px] sm:min-h-[96px] flex flex-col items-start justify-between rounded-xl border p-2 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-[#C5F36A] bg-[#C5F36A]/10'
                      : isToday
                        ? 'border-[#5E9BFF]/60 bg-[#5E9BFF]/5'
                        : 'border-border bg-background/40 hover:bg-secondary/40'
                  } ${!inMonth ? 'opacity-40' : ''}`}
                >
                  <span className="text-xs font-semibold tabular-nums">{format(day, 'd')}</span>

                  <div className="w-full space-y-1 mt-1">
                    {completed.map((w) => (
                      <div
                        key={w.id}
                        className="truncate rounded-md bg-[#C5F36A] text-[#090B0F] px-1.5 py-0.5 text-[10px] font-semibold"
                        title={`Completed: ${w.title}`}
                      >
                        ✓ {w.title}
                      </div>
                    ))}
                    {completed.length === 0 && info?.plannedTitle && (
                      <div
                        className="truncate rounded-md border border-dashed border-[#5E9BFF]/60 bg-[#5E9BFF]/10 text-[#2563EB] dark:text-[#5E9BFF] px-1.5 py-0.5 text-[10px] font-medium"
                        title={`Planned: ${info.plannedTitle}`}
                      >
                        {info.plannedTitle}
                      </div>
                    )}
                    {completed.length === 0 && info?.isRestDay && (
                      <div className="truncate rounded-md bg-secondary text-muted-foreground px-1.5 py-0.5 text-[10px]">
                        Rest
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1 text-[10px] text-muted-foreground tabular-nums">
                      {info && info.calories > 0 && <span>{Math.round(info.calories)}k</span>}
                      {info?.weightKg && <span>· {kgToDisplay(info.weightKg, unitSystem)}{wLabel}</span>}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Selected Day Inspector */}
      <Card>
        <CardHeader>
          <CardTitle>{format(new Date(`${selectedIso}T00:00:00`), 'EEEE, MMMM d, yyyy')}</CardTitle>
          <CardDescription>Daily schedule, logged training, calories, and scale weight</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-border p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Dumbbell className="h-3.5 w-3.5 text-[#C5F36A]" /> Training
            </div>
            {selectedDayData?.completedWorkouts.length ? (
              selectedDayData.completedWorkouts.map((w) => (
                <div key={w.id} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="lime">{w.status}</Badge>
                    <span className="font-medium text-sm">{w.title}</span>
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {w.total_working_sets} sets · {formatVolume(Number(w.total_volume_kg), unitSystem)}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-1 h-7 text-xs"
                    onClick={() =>
                      navigate(
                        w.status === 'completed' ? `/workouts/${w.id}` : `/workouts/live/${w.id}`
                      )
                    }
                  >
                    Open Session
                  </Button>
                </div>
              ))
            ) : selectedDayData?.isRestDay ? (
              <p className="text-sm text-muted-foreground">Scheduled Rest Day</p>
            ) : selectedDayData?.plannedTitle ? (
              <div className="space-y-2">
                <Badge variant="blue">Planned</Badge>
                <p className="font-medium text-sm">{selectedDayData.plannedTitle}</p>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => navigate('/planner')}>
                  Manage in Planner
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No workouts logged or scheduled.</p>
            )}
          </div>

          <div className="rounded-xl border border-border p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Utensils className="h-3.5 w-3.5 text-[#5E9BFF]" /> Nutrition
            </div>
            {selectedDayData && selectedDayData.calories > 0 ? (
              <div>
                <p className="text-lg font-bold tabular-nums">{Math.round(selectedDayData.calories)} kcal</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  Protein: {Math.round(selectedDayData.protein)}g
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No food logged on this date.</p>
            )}
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => navigate('/nutrition')}>
              Open Nutrition
            </Button>
          </div>

          <div className="rounded-xl border border-border p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Scale className="h-3.5 w-3.5" /> Bodyweight
            </div>
            {selectedDayData?.weightKg ? (
              <p className="text-lg font-bold tabular-nums">
                {kgToDisplay(selectedDayData.weightKg, unitSystem)} {wLabel}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">No weight logged on this date.</p>
            )}
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => navigate('/body')}>
              Body Metrics
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
