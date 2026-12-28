import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Edit3, Plus, Save, Sparkles, Trash2, Trophy } from 'lucide-react'
import { AiWorkoutAnalysisDialog } from '@/features/ai/AiWorkoutModals'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { formatDurationHuman, roundTo } from '@/lib/utils'
import {
  displayToKg,
  formatVolume,
  kgToDisplay,
  weightUnitLabel,
  type UnitSystem,
} from '@/lib/fitness/units'
import { calculateWorkingVolume, type SetType } from '@/lib/fitness/workout'
import { ErrorState, PageHeader, PageSkeleton } from '@/components/shared/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Tables } from '@/types/database'

interface EditableSet {
  id: string
  workout_exercise_id: string
  set_number: number
  set_type: SetType
  weight_kg: number
  reps: number
  rpe: number | null
  rir: number | null
  is_completed: boolean
}

export function WorkoutDetailPage() {
  const { workoutId } = useParams<{ workoutId: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { user, preferences } = useAuth()
  const unitSystem: UnitSystem = (preferences?.unit_system as UnitSystem) || 'metric'
  const wLabel = weightUnitLabel(unitSystem)

  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [setsByEx, setSetsByEx] = useState<Map<string, EditableSet[]>>(new Map())
  const [aiAnalysisOpen, setAiAnalysisOpen] = useState(false)

  const detailQuery = useQuery({
    queryKey: ['workout-detail', user?.id, workoutId],
    enabled: !!user?.id && !!workoutId,
    queryFn: async () => {
      const [wRes, exRes, sRes, prRes] = await Promise.all([
        supabase.from('workouts').select('*').eq('id', workoutId!).eq('user_id', user!.id).single(),
        supabase.from('workout_exercises').select('*').eq('workout_id', workoutId!).eq('user_id', user!.id).order('sort_order'),
        supabase.from('workout_sets').select('*').eq('workout_id', workoutId!).eq('user_id', user!.id).order('set_number'),
        supabase.from('personal_records').select('*').eq('workout_id', workoutId!).eq('user_id', user!.id),
      ])
      if (wRes.error) throw wRes.error
      if (exRes.error) throw exRes.error
      if (sRes.error) throw sRes.error
      return {
        workout: wRes.data,
        exercises: exRes.data,
        sets: sRes.data,
        prs: prRes.data ?? [],
      }
    },
  })

  const enterEditMode = () => {
    if (!detailQuery.data) return
    setTitle(detailQuery.data.workout.title)
    setNotes(detailQuery.data.workout.notes)
    const map = new Map<string, EditableSet[]>()
    for (const ex of detailQuery.data.exercises) {
      map.set(
        ex.id,
        detailQuery.data.sets
          .filter((s) => s.workout_exercise_id === ex.id)
          .map((s) => ({
            id: s.id,
            workout_exercise_id: s.workout_exercise_id,
            set_number: s.set_number,
            set_type: s.set_type as SetType,
            weight_kg: Number(s.weight_kg),
            reps: s.reps,
            rpe: s.rpe !== null ? Number(s.rpe) : null,
            rir: s.rir,
            is_completed: s.is_completed,
          }))
      )
    }
    setSetsByEx(map)
    setEditing(true)
  }

  const saveEditMutation = useMutation({
    mutationFn: async () => {
      if (!detailQuery.data || !user?.id) return
      const w = detailQuery.data.workout

      await supabase
        .from('workouts')
        .update({ title: title.trim() || w.title, notes: notes.trim() })
        .eq('id', w.id)
        .eq('user_id', user.id)

      const existingSetIds = new Set(detailQuery.data.sets.map((s) => s.id))
      const currentSets = Array.from(setsByEx.values()).flat()
      const currentSetIds = new Set(currentSets.map((s) => s.id))

      const removedIds = Array.from(existingSetIds).filter((id) => !currentSetIds.has(id))
      if (removedIds.length > 0) {
        await supabase.from('workout_sets').delete().in('id', removedIds).eq('user_id', user.id)
      }

      if (currentSets.length > 0) {
        const { error: upsertErr } = await supabase.from('workout_sets').upsert(
          currentSets.map((s) => ({
            id: s.id,
            user_id: user.id,
            workout_id: w.id,
            workout_exercise_id: s.workout_exercise_id,
            set_number: s.set_number,
            set_type: s.set_type,
            weight_kg: s.weight_kg,
            reps: s.reps,
            rpe: s.rpe,
            rir: s.rir,
            is_completed: s.is_completed,
          })),
          { onConflict: 'id' }
        )
        if (upsertErr) throw upsertErr
      }

      const { error: rpcErr } = await supabase.rpc('complete_workout_with_prs', {
        p_workout_id: w.id,
        p_duration_seconds: w.duration_seconds,
        p_notes: notes.trim(),
      })
      if (rpcErr) throw rpcErr
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workout-detail', user?.id, workoutId] })
      qc.invalidateQueries({ queryKey: ['workouts-list', user?.id] })
      qc.invalidateQueries({ queryKey: ['personal-records', user?.id] })
      qc.invalidateQueries({ queryKey: ['analytics-data', user?.id] })
      toast.success('Workout updated and PRs reconciled')
      setEditing(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (detailQuery.isLoading) return <PageSkeleton cards={3} />
  if (detailQuery.isError || !detailQuery.data) {
    return <ErrorState onRetry={() => detailQuery.refetch()} />
  }

  const { workout, exercises, sets, prs } = detailQuery.data

  const getSetsForEx = (exId: string): (Tables<'workout_sets'> | EditableSet)[] =>
    editing ? (setsByEx.get(exId) ?? []) : sets.filter((s) => s.workout_exercise_id === exId)

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate('/workouts')}>
          <ArrowLeft className="h-4 w-4" /> Back to Workouts
        </Button>
      </div>

      <PageHeader
        title={editing ? 'Editing Workout' : workout.title}
        description={`${workout.workout_date} · ${formatDurationHuman(workout.duration_seconds)} · ${workout.total_working_sets} working sets · ${formatVolume(Number(workout.total_volume_kg), unitSystem)}`}
        actions={
          editing ? (
            <>
              <Button variant="outline" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button variant="lime" onClick={() => saveEditMutation.mutate()} disabled={saveEditMutation.isPending}>
                <Save className="h-4 w-4" /> {saveEditMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => setAiAnalysisOpen(true)}>
                <Sparkles className="h-4 w-4 text-[#4B720B] dark:text-[#C5F36A]" /> AI Analyze Session
              </Button>
              <Button variant="outline" onClick={enterEditMode}>
                <Edit3 className="h-4 w-4" /> Edit Workout
              </Button>
            </div>
          )
        }
      />

      {editing && (
        <Card>
          <CardContent className="p-4 space-y-3">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Workout title" />
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes..." />
          </CardContent>
        </Card>
      )}

      {!editing && workout.notes && (
        <Card>
          <CardContent className="p-4 text-sm text-muted-foreground">{workout.notes}</CardContent>
        </Card>
      )}

      {prs.length > 0 && (
        <Card className="border-[#C5F36A]/35 bg-[#C5F36A]/8">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#C5F36A]" /> Personal Records Achieved in This Session
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {prs.map((pr) => (
              <Badge key={pr.id} variant="lime">
                {pr.exercise_name_snapshot} · {pr.record_type.replace(/_/g, ' ')}:{' '}
                {pr.record_type === 'best_reps_at_weight'
                  ? `${pr.value} reps @ ${kgToDisplay(Number(pr.weight_kg), unitSystem)}${wLabel}`
                  : `${kgToDisplay(Number(pr.value), unitSystem)} ${wLabel}`}
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="space-y-4">
        {exercises.map((ex, idx) => {
          const exSets = getSetsForEx(ex.id)
          const exVol = calculateWorkingVolume(
            exSets.map((s) => ({
              set_type: s.set_type as SetType,
              weight_kg: Number(s.weight_kg),
              reps: s.reps,
              is_completed: s.is_completed,
            }))
          )
          return (
            <Card key={ex.id}>
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">
                    {idx + 1}. {ex.exercise_name_snapshot}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">{ex.primary_muscle_snapshot}</p>
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">
                  Volume: {formatVolume(exVol, unitSystem)}
                </span>
              </CardHeader>
              <CardContent className="space-y-2">
                {exSets.map((s) => (
                  <div
                    key={s.id}
                    className="grid grid-cols-12 gap-2 items-center rounded-xl border border-border px-3 py-2 text-sm"
                  >
                    <div className="col-span-3 sm:col-span-2">
                      {editing ? (
                        <Select
                          value={s.set_type}
                          onValueChange={(val) =>
                            setSetsByEx((prev) => {
                              const copy = new Map(prev)
                              copy.set(
                                ex.id,
                                (copy.get(ex.id) ?? []).map((x) =>
                                  x.id === s.id ? { ...x, set_type: val as SetType } : x
                                )
                              )
                              return copy
                            })
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="working">#{s.set_number}</SelectItem>
                            <SelectItem value="warmup">Warmup</SelectItem>
                            <SelectItem value="dropset">Drop</SelectItem>
                            <SelectItem value="failure">Fail</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <Badge variant={s.set_type === 'warmup' ? 'outline' : 'secondary'}>
                          {s.set_type === 'warmup' ? 'Warmup' : `Set ${s.set_number}`}
                        </Badge>
                      )}
                    </div>

                    <div className="col-span-4 sm:col-span-3 tabular-nums">
                      {editing ? (
                        <Input
                          type="number"
                          step="0.5"
                          className="h-8"
                          value={roundTo(kgToDisplay(Number(s.weight_kg), unitSystem), 1)}
                          onChange={(e) => {
                            const kg = displayToKg(Number(e.target.value) || 0, unitSystem)
                            setSetsByEx((prev) => {
                              const copy = new Map(prev)
                              copy.set(
                                ex.id,
                                (copy.get(ex.id) ?? []).map((x) => (x.id === s.id ? { ...x, weight_kg: kg } : x))
                              )
                              return copy
                            })
                          }}
                        />
                      ) : (
                        `${kgToDisplay(Number(s.weight_kg), unitSystem)} ${wLabel}`
                      )}
                    </div>

                    <div className="col-span-3 sm:col-span-3 tabular-nums">
                      {editing ? (
                        <Input
                          type="number"
                          className="h-8"
                          value={s.reps}
                          onChange={(e) => {
                            const reps = parseInt(e.target.value || '0', 10) || 0
                            setSetsByEx((prev) => {
                              const copy = new Map(prev)
                              copy.set(
                                ex.id,
                                (copy.get(ex.id) ?? []).map((x) => (x.id === s.id ? { ...x, reps } : x))
                              )
                              return copy
                            })
                          }}
                        />
                      ) : (
                        `${s.reps} reps`
                      )}
                    </div>

                    <div className="col-span-2 sm:col-span-4 flex items-center justify-end gap-2 text-xs text-muted-foreground">
                      {!editing && (
                        <span>
                          {s.rir !== null ? `RIR ${s.rir}` : ''} {s.rpe !== null ? `RPE ${s.rpe}` : ''}
                        </span>
                      )}
                      {editing && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          onClick={() =>
                            setSetsByEx((prev) => {
                              const copy = new Map(prev)
                              copy.set(
                                ex.id,
                                (copy.get(ex.id) ?? [])
                                  .filter((x) => x.id !== s.id)
                                  .map((x, i) => ({ ...x, set_number: i + 1 }))
                              )
                              return copy
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}

                {editing && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setSetsByEx((prev) => {
                        const copy = new Map(prev)
                        const list = copy.get(ex.id) ?? []
                        const last = list[list.length - 1]
                        copy.set(ex.id, [
                          ...list,
                          {
                            id: crypto.randomUUID(),
                            workout_exercise_id: ex.id,
                            set_number: list.length + 1,
                            set_type: 'working',
                            weight_kg: last ? last.weight_kg : 0,
                            reps: last ? last.reps : 8,
                            rpe: null,
                            rir: null,
                            is_completed: true,
                          },
                        ])
                        return copy
                      })
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Set
                  </Button>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      <AiWorkoutAnalysisDialog
        open={aiAnalysisOpen}
        onOpenChange={setAiAnalysisOpen}
        workoutId={workout.id}
        workoutTitle={workout.title}
      />
    </div>
  )
}
