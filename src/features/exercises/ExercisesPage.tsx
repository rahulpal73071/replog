import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRightLeft, Dumbbell, Plus, Search, Star, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import {
  fetchExercisesWithSettings,
  MUSCLE_CATEGORIES,
  upsertUserExerciseSettings,
  type ExerciseWithUserSettings,
} from '@/features/exercises/exerciseService'
import { ExercisePickerDialog } from '@/features/exercises/ExercisePickerDialog'
import { ConfirmDialog, EmptyState, ErrorState, PageHeader, PageSkeleton } from '@/components/shared/StateViews'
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

const EQUIPMENT_OPTIONS = ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Kettlebell', 'Cardio Machine', 'Other']
const EXERCISE_TYPES = [
  { value: 'strength', label: 'Strength (Weight + Reps)' },
  { value: 'bodyweight', label: 'Bodyweight' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'timed', label: 'Timed Hold' },
]

export function ExercisesPage() {
  const { user } = useAuth()
  const qc = useQueryClient()

  const [search, setSearch] = useState('')
  const [muscleFilter, setMuscleFilter] = useState<string>('ALL')
  const [onlyFavorites, setOnlyFavorites] = useState(false)
  const [onlyCustom, setOnlyCustom] = useState(false)

  const [selectedEx, setSelectedEx] = useState<ExerciseWithUserSettings | null>(null)
  const [personalNotesDraft, setPersonalNotesDraft] = useState('')
  const [subPickerOpen, setSubPickerOpen] = useState(false)

  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPrimaryMuscle, setNewPrimaryMuscle] = useState<string>('Chest')
  const [newSecondary, setNewSecondary] = useState('')
  const [newEquipment, setNewEquipment] = useState('Barbell')
  const [newType, setNewType] = useState('strength')
  const [newIsCompound, setNewIsCompound] = useState(true)
  const [newInstructions, setNewInstructions] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const exercisesQuery = useQuery({
    queryKey: ['exercises-with-settings', user?.id],
    enabled: !!user?.id,
    queryFn: () => fetchExercisesWithSettings(user!.id),
  })

  const exercises = exercisesQuery.data ?? []
  const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return exercises.filter((ex) => {
      if (muscleFilter !== 'ALL' && ex.primary_muscle !== muscleFilter) return false
      if (onlyFavorites && !ex.is_favorite) return false
      if (onlyCustom && !ex.user_id) return false
      if (!q) return true
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.primary_muscle.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q) ||
        ex.secondary_muscles.some((m) => m.toLowerCase().includes(q))
      )
    })
  }, [exercises, search, muscleFilter, onlyFavorites, onlyCustom])

  const toggleFavoriteMutation = useMutation({
    mutationFn: async (ex: ExerciseWithUserSettings) =>
      upsertUserExerciseSettings({
        userId: user!.id,
        exerciseId: ex.id,
        isFavorite: !ex.is_favorite,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['exercises-with-settings', user?.id] })
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const saveNotesMutation = useMutation({
    mutationFn: async ({ exId, notes }: { exId: string; notes: string }) =>
      upsertUserExerciseSettings({
        userId: user!.id,
        exerciseId: exId,
        personalNotes: notes,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['exercises-with-settings', user?.id] })
      toast.success('Personal notes saved')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const addSubstitutionMutation = useMutation({
    mutationFn: async ({ ex, subId }: { ex: ExerciseWithUserSettings; subId: string }) => {
      const next = Array.from(new Set([...ex.substitute_exercise_ids, subId]))
      await upsertUserExerciseSettings({
        userId: user!.id,
        exerciseId: ex.id,
        substituteExerciseIds: next,
      })
      return next
    },
    onSuccess: (next) => {
      qc.invalidateQueries({ queryKey: ['exercises-with-settings', user?.id] })
      setSelectedEx((prev) => (prev ? { ...prev, substitute_exercise_ids: next } : null))
      toast.success('Substitution added')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const removeSubstitution = async (ex: ExerciseWithUserSettings, subId: string) => {
    const next = ex.substitute_exercise_ids.filter((id) => id !== subId)
    await upsertUserExerciseSettings({
      userId: user!.id,
      exerciseId: ex.id,
      substituteExerciseIds: next,
    })
    qc.invalidateQueries({ queryKey: ['exercises-with-settings', user?.id] })
    setSelectedEx((prev) => (prev ? { ...prev, substitute_exercise_ids: next } : null))
  }

  const createExerciseMutation = useMutation({
    mutationFn: async () => {
      if (!newName.trim() || newName.trim().length < 2) {
        throw new Error('Exercise name must be at least 2 characters')
      }
      const secondary = newSecondary
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

      const { error } = await supabase.from('exercises').insert({
        user_id: user!.id,
        name: newName.trim(),
        primary_muscle: newPrimaryMuscle,
        secondary_muscles: secondary,
        equipment: newEquipment,
        exercise_type: newType,
        is_compound: newIsCompound,
        instructions: newInstructions.trim(),
      })
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['exercises-with-settings', user?.id] })
      toast.success('Custom exercise created')
      setCreateOpen(false)
      setNewName('')
      setNewSecondary('')
      setNewInstructions('')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteCustomMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('exercises').delete().eq('id', id).eq('user_id', user!.id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['exercises-with-settings', user?.id] })
      toast.success('Custom exercise deleted')
      setDeleteId(null)
      setSelectedEx(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (exercisesQuery.isLoading) return <PageSkeleton cards={4} />
  if (exercisesQuery.isError) return <ErrorState onRetry={() => exercisesQuery.refetch()} />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exercise Library"
        description={`${exercises.length} exercises across 12 muscle categories. Star favorites, save personal cues, and map substitutions.`}
        actions={
          <Button variant="lime" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Custom Exercise
          </Button>
        }
      />

      {/* Search & Filters */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by exercise name, muscle, or equipment..."
                className="pl-9"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant={onlyFavorites ? 'lime' : 'outline'}
                size="sm"
                onClick={() => setOnlyFavorites((v) => !v)}
              >
                <Star className="h-4 w-4" /> Favorites
              </Button>
              <Button
                variant={onlyCustom ? 'lime' : 'outline'}
                size="sm"
                onClick={() => setOnlyCustom((v) => !v)}
              >
                Custom Only
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant={muscleFilter === 'ALL' ? 'lime' : 'secondary'}
              onClick={() => setMuscleFilter('ALL')}
            >
              All ({exercises.length})
            </Button>
            {MUSCLE_CATEGORIES.map((m) => (
              <Button
                key={m}
                size="sm"
                variant={muscleFilter === m ? 'lime' : 'secondary'}
                onClick={() => setMuscleFilter(m)}
              >
                {m}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Exercise Cards Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Dumbbell className="h-6 w-6" />}
          title="No exercises match your filters"
          description="Clear search or muscle filters, or create your own custom exercise."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((ex) => (
            <Card
              key={ex.id}
              className="hover:border-foreground/20 transition-colors cursor-pointer"
              onClick={() => {
                setSelectedEx(ex)
                setPersonalNotesDraft(ex.personal_notes)
              }}
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-sm font-semibold leading-snug">{ex.name}</CardTitle>
                    <CardDescription className="mt-1">
                      {ex.primary_muscle} · {ex.equipment}
                    </CardDescription>
                  </div>
                  <button
                    type="button"
                    aria-label="Toggle favorite"
                    className="p-1 rounded-lg hover:bg-secondary cursor-pointer shrink-0"
                    onClick={(e) => {
                      e.stopPropagation()
                      toggleFavoriteMutation.mutate(ex)
                    }}
                  >
                    <Star
                      className={`h-4 w-4 ${
                        ex.is_favorite ? 'fill-[#C5F36A] text-[#C5F36A]' : 'text-muted-foreground'
                      }`}
                    />
                  </button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={ex.is_compound ? 'lime' : 'blue'} className="text-[10px]">
                    {ex.is_compound ? 'Compound' : 'Isolation'}
                  </Badge>
                  <Badge variant="outline" className="text-[10px] capitalize">
                    {ex.exercise_type}
                  </Badge>
                  {ex.user_id && (
                    <Badge variant="secondary" className="text-[10px]">
                      Custom
                    </Badge>
                  )}
                </div>
                {ex.instructions && (
                  <p className="text-xs text-muted-foreground line-clamp-2">{ex.instructions}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Exercise Detail Dialog */}
      <Dialog open={!!selectedEx} onOpenChange={(o) => !o && setSelectedEx(null)}>
        <DialogContent className="max-w-xl">
          {selectedEx && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between pr-8">
                  <DialogTitle>{selectedEx.name}</DialogTitle>
                  {selectedEx.user_id && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive h-8 w-8"
                      onClick={() => setDeleteId(selectedEx.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <DialogDescription>
                  Primary: {selectedEx.primary_muscle}
                  {selectedEx.secondary_muscles.length > 0 &&
                    ` · Secondary: ${selectedEx.secondary_muscles.join(', ')}`}
                  {` · ${selectedEx.equipment}`}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={selectedEx.is_compound ? 'lime' : 'blue'}>
                    {selectedEx.is_compound ? 'Compound' : 'Isolation'}
                  </Badge>
                  <Badge variant="outline" className="capitalize">
                    {selectedEx.exercise_type}
                  </Badge>
                </div>

                {selectedEx.instructions && (
                  <div className="rounded-xl bg-secondary/40 p-3 text-sm text-foreground/90">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                      Form & Execution
                    </p>
                    {selectedEx.instructions}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>Personal Notes & Cues</Label>
                  <Textarea
                    value={personalNotesDraft}
                    onChange={(e) => setPersonalNotesDraft(e.target.value)}
                    placeholder="Seat height, grip width, cue notes..."
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={saveNotesMutation.isPending}
                    onClick={() =>
                      saveNotesMutation.mutate({ exId: selectedEx.id, notes: personalNotesDraft })
                    }
                  >
                    Save Notes
                  </Button>
                </div>

                <div className="space-y-2 pt-2 border-t border-border">
                  <div className="flex items-center justify-between">
                    <Label>Preferred Substitutions</Label>
                    <Button size="sm" variant="outline" onClick={() => setSubPickerOpen(true)}>
                      <ArrowRightLeft className="h-3.5 w-3.5" /> Add Substitution
                    </Button>
                  </div>
                  {selectedEx.substitute_exercise_ids.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No substitutions saved yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {selectedEx.substitute_exercise_ids.map((subId) => {
                        const sub = exerciseMap.get(subId)
                        return (
                          <Badge key={subId} variant="secondary" className="gap-1.5 py-1">
                            <span>{sub?.name ?? 'Exercise'}</span>
                            <button
                              type="button"
                              className="text-muted-foreground hover:text-destructive cursor-pointer"
                              onClick={() => void removeSubstitution(selectedEx, subId)}
                            >
                              ×
                            </button>
                          </Badge>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ExercisePickerDialog
        open={subPickerOpen}
        onOpenChange={setSubPickerOpen}
        title="Pick Substitute Exercise"
        preferredMuscle={selectedEx?.primary_muscle}
        onSelect={(picked) => {
          if (selectedEx) {
            addSubstitutionMutation.mutate({ ex: selectedEx, subId: picked.id })
          }
        }}
      />

      {/* Create Custom Exercise Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Custom Exercise</DialogTitle>
            <DialogDescription>Private to your account across planners, trackers, and PRs.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Exercise Name</Label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Neutral-Grip Chest Press Machine"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Primary Muscle</Label>
                <Select value={newPrimaryMuscle} onValueChange={setNewPrimaryMuscle}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MUSCLE_CATEGORIES.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Equipment</Label>
                <Select value={newEquipment} onValueChange={setNewEquipment}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EQUIPMENT_OPTIONS.map((eq) => (
                      <SelectItem key={eq} value={eq}>
                        {eq}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Exercise Type</Label>
                <Select value={newType} onValueChange={setNewType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXERCISE_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Secondary Muscles (comma-sep)</Label>
                <Input
                  value={newSecondary}
                  onChange={(e) => setNewSecondary(e.target.value)}
                  placeholder="Triceps, Shoulders"
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="text-sm font-medium">Compound Movement</p>
                <p className="text-xs text-muted-foreground">Multi-joint lift vs single-joint isolation</p>
              </div>
              <Switch checked={newIsCompound} onCheckedChange={setNewIsCompound} />
            </div>
            <div className="space-y-1.5">
              <Label>Instructions (optional)</Label>
              <Textarea
                value={newInstructions}
                onChange={(e) => setNewInstructions(e.target.value)}
                placeholder="Setup and execution cues..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="lime" onClick={() => createExerciseMutation.mutate()} disabled={createExerciseMutation.isPending}>
              {createExerciseMutation.isPending ? 'Saving...' : 'Create Exercise'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && setDeleteId(null)}
        title="Delete custom exercise?"
        description="Past logged workouts retain their exercise name snapshot, while this exercise is removed from your library."
        confirmLabel="Delete Exercise"
        destructive
        loading={deleteCustomMutation.isPending}
        onConfirm={() => {
          if (deleteId) deleteCustomMutation.mutate(deleteId)
        }}
      />
    </div>
  )
}
