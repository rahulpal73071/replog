import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bot, Calendar, Clock, Dumbbell, Play, Plus, Sparkles, Trash2, Trophy } from 'lucide-react'
import { AiWorkoutAnalysisDialog, NlWorkoutLogDialog } from '@/features/ai/AiWorkoutModals'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { formatDurationHuman, toIsoDate } from '@/lib/utils'
import { formatVolume, type UnitSystem } from '@/lib/fitness/units'
import { fetchTemplatesWithExercises, getMondayIso } from '@/features/planner/plannerService'
import { startWorkoutSession } from '@/features/workouts/workoutService'
import { ConfirmDialog, EmptyState, ErrorState, PageHeader, PageSkeleton } from '@/components/shared/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export function WorkoutsPage() {
  const { user, preferences } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const unitSystem: UnitSystem = (preferences?.unit_system as UnitSystem) || 'metric'
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [aiAnalysisOpen, setAiAnalysisOpen] = useState(false)
  const [nlWorkoutOpen, setNlWorkoutOpen] = useState(false)

  const today = new Date()
  const mondayIso = getMondayIso(today)
  const dayOfWeek = (today.getDay() + 6) % 7 // Mon=0..Sun=6

  const workoutsQuery = useQuery({
    queryKey: ['workouts-list', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workouts')
        .select('*, personal_records ( id )')
        .eq('user_id', user!.id)
        .neq('status', 'discarded')
        .order('started_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data
    },
  })

  const templatesQuery = useQuery({
    queryKey: ['workout-templates', user?.id],
    enabled: !!user?.id,
    queryFn: () => fetchTemplatesWithExercises(user!.id),
  })

  const todayScheduleQuery = useQuery({
    queryKey: ['today-schedule', user?.id, mondayIso, dayOfWeek],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from('weekly_schedules')
        .select('*')
        .eq('user_id', user!.id)
        .eq('week_start_date', mondayIso)
        .eq('day_of_week', dayOfWeek)
        .maybeSingle()
      return data
    },
  })

  const startEmptyMutation = useMutation({
    mutationFn: async () =>
      startWorkoutSession({
        userId: user!.id,
        title: `Freestyle Session — ${format(new Date(), 'MMM d')}`,
      }),
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ['active-workout-summary', user?.id] })
      navigate(`/workouts/live/${id}`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const startTemplateMutation = useMutation({
    mutationFn: async (tplId: string) => {
      const tpl = (templatesQuery.data ?? []).find((t) => t.id === tplId)
      if (!tpl) throw new Error('Template not found')
      return startWorkoutSession({
        userId: user!.id,
        title: tpl.name,
        template: tpl,
        scheduleId: todayScheduleQuery.data?.id ?? null,
      })
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ['active-workout-summary', user?.id] })
      navigate(`/workouts/live/${id}`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('delete_workout_and_reconcile_prs', {
        p_workout_id: id,
      })
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workouts-list', user?.id] })
      qc.invalidateQueries({ queryKey: ['personal-records', user?.id] })
      qc.invalidateQueries({ queryKey: ['overview-data', user?.id] })
      toast.success('Workout deleted')
      setDeleteId(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (workoutsQuery.isLoading || templatesQuery.isLoading) return <PageSkeleton cards={3} />
  if (workoutsQuery.isError) return <ErrorState onRetry={() => workoutsQuery.refetch()} />

  const workouts = workoutsQuery.data ?? []
  const activeSession = workouts.find((w) => w.status === 'in_progress' || w.status === 'paused')
  const completedWorkouts = workouts.filter((w) => w.status === 'completed')
  const templates = templatesQuery.data ?? []
  const todaySlot = todayScheduleQuery.data
  const todayTemplate = todaySlot?.template_id ? templates.find((t) => t.id === todaySlot.template_id) : undefined

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workouts"
        description="Start a planned workout, launch a quick session, or inspect and edit your workout history."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setAiAnalysisOpen(true)}>
              <Bot className="h-4 w-4 text-[#5E9BFF]" /> AI Analysis
            </Button>
            <Button variant="outline" size="sm" onClick={() => setNlWorkoutOpen(true)}>
              <Sparkles className="h-4 w-4 text-[#4B720B] dark:text-[#C5F36A]" /> NL Quick Log
            </Button>
            <Button
              variant="lime"
              disabled={startEmptyMutation.isPending}
              onClick={() => startEmptyMutation.mutate()}
            >
              <Plus className="h-4 w-4" /> Quick Empty Workout
            </Button>
          </div>
        }
      />

      {/* Resume Active Workout Banner */}
      {activeSession && (
        <Card className="border-[#C5F36A]/50 bg-[#C5F36A]/10">
          <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <Badge variant="lime">{activeSession.status === 'paused' ? 'Paused Session' : 'Workout In Progress'}</Badge>
              <h3 className="text-lg font-bold mt-1.5">{activeSession.title}</h3>
              <p className="text-xs text-muted-foreground">
                Started {format(new Date(activeSession.started_at), 'h:mm a')} · Saved automatically
              </p>
            </div>
            <Button variant="lime" onClick={() => navigate(`/workouts/live/${activeSession.id}`)}>
              <Play className="h-4 w-4 fill-current" /> Resume Live Tracker
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Today's Plan + Templates Quick Start */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Today ({toIsoDate(today)})</CardTitle>
            <CardDescription>From your weekly planner</CardDescription>
          </CardHeader>
          <CardContent>
            {todaySlot?.is_rest_day ? (
              <div className="space-y-2">
                <Badge variant="blue">Scheduled Rest Day</Badge>
                <p className="text-xs text-muted-foreground">
                  Recovery day planned. You can still start an empty workout anytime.
                </p>
              </div>
            ) : todayTemplate ? (
              <div className="space-y-3">
                <div>
                  <p className="font-semibold text-base">{todaySlot?.custom_title || todayTemplate.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {todayTemplate.workout_template_exercises.length} exercises · ~{todayTemplate.estimated_duration_min}m
                  </p>
                </div>
                <Button
                  variant="lime"
                  className="w-full"
                  disabled={startTemplateMutation.isPending}
                  onClick={() => startTemplateMutation.mutate(todayTemplate.id)}
                >
                  <Play className="h-4 w-4 fill-current" /> Start Today&apos;s Workout
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">No workout scheduled for today.</p>
                <Button variant="outline" size="sm" onClick={() => navigate('/planner')}>
                  Assign in Planner
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Start from Template</CardTitle>
            <CardDescription>Launch any saved workout routine</CardDescription>
          </CardHeader>
          <CardContent>
            {templates.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No templates created yet. Build templates in the Workout Planner tab.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {templates.slice(0, 6).map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/40 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{tpl.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {tpl.workout_template_exercises.length} exercises
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => startTemplateMutation.mutate(tpl.id)}
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> Start
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Completed Workout History */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Completed History ({completedWorkouts.length})</h2>
        {completedWorkouts.length === 0 ? (
          <EmptyState
            icon={<Dumbbell className="h-6 w-6" />}
            title="No completed workouts yet"
            description="Complete your first session using the Live Workout Tracker to see volume, duration, and PRs here."
            action={
              <Button variant="lime" onClick={() => startEmptyMutation.mutate()}>
                <Plus className="h-4 w-4" /> Log First Workout
              </Button>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {completedWorkouts.map((w) => {
              const prCount = Array.isArray(w.personal_records) ? w.personal_records.length : 0
              return (
                <Card
                  key={w.id}
                  className="hover:border-foreground/20 transition-colors cursor-pointer"
                  onClick={() => navigate(`/workouts/${w.id}`)}
                >
                  <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-base">{w.title}</span>
                        {prCount > 0 && (
                          <Badge variant="lime" className="text-[11px]">
                            <Trophy className="h-3 w-3" /> {prCount} PR{prCount > 1 ? 's' : ''}
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" /> {w.workout_date}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> {formatDurationHuman(w.duration_seconds)}
                        </span>
                        <span>{w.total_working_sets} working sets</span>
                        <span className="font-medium text-foreground">
                          {formatVolume(Number(w.total_volume_kg), unitSystem)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <Button variant="outline" size="sm" onClick={() => navigate(`/workouts/${w.id}`)}>
                        Inspect / Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => setDeleteId(w.id)}
                        title="Delete workout"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && setDeleteId(null)}
        title="Delete completed workout?"
        description="This permanently deletes this logged workout, its sets, and any PR badges tied exclusively to it."
        confirmLabel="Delete Workout"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteId) deleteMutation.mutate(deleteId)
        }}
      />

      <AiWorkoutAnalysisDialog open={aiAnalysisOpen} onOpenChange={setAiAnalysisOpen} />
      <NlWorkoutLogDialog open={nlWorkoutOpen} onOpenChange={setNlWorkoutOpen} />
    </div>
  )
}
