import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, Star, ArrowRightLeft } from 'lucide-react'
import { useAuth } from '@/features/auth/AuthProvider'
import {
  fetchExercisesWithSettings,
  MUSCLE_CATEGORIES,
  type ExerciseWithUserSettings,
} from '@/features/exercises/exerciseService'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

export function ExercisePickerDialog({
  open,
  onOpenChange,
  onSelect,
  title = 'Select Exercise',
  description = 'Search by name, muscle group, or equipment.',
  preferredSubstituteIds = [],
  preferredMuscle,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (exercise: ExerciseWithUserSettings) => void
  title?: string
  description?: string
  preferredSubstituteIds?: string[]
  preferredMuscle?: string
}) {
  const { user } = useAuth()
  const [search, setSearch] = useState('')
  const [muscleFilter, setMuscleFilter] = useState<string>('ALL')

  const { data: exercises = [], isLoading } = useQuery({
    queryKey: ['exercises-with-settings', user?.id],
    enabled: !!user?.id && open,
    queryFn: () => fetchExercisesWithSettings(user!.id),
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = exercises.filter((ex) => {
      if (muscleFilter !== 'ALL' && ex.primary_muscle !== muscleFilter) return false
      if (!q) return true
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.primary_muscle.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q)
      )
    })

    return list.sort((a, b) => {
      const aSub = preferredSubstituteIds.includes(a.id) ? 1 : 0
      const bSub = preferredSubstituteIds.includes(b.id) ? 1 : 0
      if (aSub !== bSub) return bSub - aSub
      const aSameMuscle = preferredMuscle && a.primary_muscle === preferredMuscle ? 1 : 0
      const bSameMuscle = preferredMuscle && b.primary_muscle === preferredMuscle ? 1 : 0
      if (aSameMuscle !== bSameMuscle) return bSameMuscle - aSameMuscle
      if (a.is_favorite !== b.is_favorite) return a.is_favorite ? -1 : 1
      return a.name.localeCompare(b.name)
    })
  }, [exercises, search, muscleFilter, preferredSubstituteIds, preferredMuscle])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Barbell Bench Press, Dumbbell, Chest..."
              className="pl-9"
              autoFocus
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={muscleFilter === 'ALL' ? 'lime' : 'secondary'}
              onClick={() => setMuscleFilter('ALL')}
            >
              All
            </Button>
            {MUSCLE_CATEGORIES.map((m) => (
              <Button
                key={m}
                type="button"
                size="sm"
                variant={muscleFilter === m ? 'lime' : 'secondary'}
                onClick={() => setMuscleFilter(m)}
              >
                {m}
              </Button>
            ))}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-border rounded-xl border border-border">
            {isLoading ? (
              <div className="p-6 text-center text-sm text-muted-foreground">Loading exercise library...</div>
            ) : filtered.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                No matching exercises found. You can also create custom exercises in the Exercises tab.
              </div>
            ) : (
              filtered.map((ex) => {
                const isSuggestedSub = preferredSubstituteIds.includes(ex.id)
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      onSelect(ex)
                      onOpenChange(false)
                    }}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-secondary/60 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm text-foreground">{ex.name}</span>
                        {ex.is_favorite && (
                          <Star className="h-3.5 w-3.5 fill-[#C5F36A] text-[#C5F36A]" />
                        )}
                        {isSuggestedSub && (
                          <Badge variant="lime" className="text-[10px]">
                            <ArrowRightLeft className="h-3 w-3" /> Saved Sub
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {ex.primary_muscle} · {ex.equipment} · {ex.is_compound ? 'Compound' : 'Isolation'}
                      </div>
                    </div>
                    <Badge variant="outline" className="shrink-0">
                      Add
                    </Badge>
                  </button>
                )
              })
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
