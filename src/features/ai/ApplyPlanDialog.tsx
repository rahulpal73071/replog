import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Dumbbell, Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import {
  applySuggestedPlanAsTemplate,
  findBestCatalogMatch,
  normalizeMuscleSlug,
} from './aiService'
import type { SuggestedPlan } from './aiSchemas'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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

interface ExerciseMappingDraft {
  exerciseName: string
  primaryMuscle: string
  selectedExerciseId: string | null
  createIfMissing: boolean
  targetSets: number
  targetRepsMin: number
  targetRepsMax: number
  restSeconds: number
  notes: string
}

export function ApplyPlanDialog({
  open,
  onOpenChange,
  plan,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  plan: SuggestedPlan | null
}) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const navigate = useNavigate()

  const [templateName, setTemplateName] = useState('')
  const [rows, setRows] = useState<ExerciseMappingDraft[]>([])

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
    if (!open || !plan) return
    setTemplateName(plan.name)
    const catalog = catalogQuery.data ?? []
    setRows(
      plan.exercises.map((ex) => {
        const match = findBestCatalogMatch(ex.exerciseName, catalog)
        return {
          exerciseName: ex.exerciseName,
          primaryMuscle: normalizeMuscleSlug(ex.primaryMuscle),
          selectedExerciseId: match?.id ?? null,
          createIfMissing: !match,
          targetSets: ex.targetSets,
          targetRepsMin: ex.targetRepsMin,
          targetRepsMax: ex.targetRepsMax,
          restSeconds: ex.restSeconds,
          notes: ex.notes ?? '',
        }
      })
    )
  }, [open, plan, catalogQuery.data])

  const applyMutation = useMutation({
    mutationFn: async () => {
      if (!user || !plan) throw new Error('Missing user or plan details.')
      return applySuggestedPlanAsTemplate({
        userId: user.id,
        plan: {
          ...plan,
          name: templateName.trim() || plan.name,
        },
        exerciseOverrides: rows,
      })
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['workout-templates', user?.id] })
      qc.invalidateQueries({ queryKey: ['planner-data', user?.id] })
      qc.invalidateQueries({ queryKey: ['exercises', user?.id] })
      toast.success(
        `Saved template "${res.templateName}"${
          res.createdExercisesCount > 0
            ? ` (+${res.createdExercisesCount} custom exercise${res.createdExercisesCount > 1 ? 's' : ''})`
            : ''
        }`
      )
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (!plan) return null

  const catalog = catalogQuery.data ?? []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#4B720B] dark:text-[#C5F36A]" />
            Confirm AI Workout Template
          </DialogTitle>
          <DialogDescription>
            This saves the AI suggestion as a <strong>new</strong> workout template in your Planner.
            Existing templates and past workout logs are never overwritten.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label>New Template Name</Label>
              <Input
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="AI Suggested Template"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Est. Duration</Label>
              <div className="flex h-10 items-center rounded-xl border border-border bg-secondary/40 px-3 text-sm tabular-nums">
                {plan.estimatedDurationMin} min
              </div>
            </div>
          </div>

          {plan.description && (
            <p className="text-xs text-muted-foreground rounded-xl bg-secondary/40 px-3 py-2">
              {plan.description}
            </p>
          )}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label>Exercises & Catalog Mapping ({rows.length})</Label>
              <span className="text-xs text-muted-foreground">
                Verify matched exercises before creating template
              </span>
            </div>

            {rows.map((row, idx) => (
              <div
                key={`${row.exerciseName}-${idx}`}
                className="rounded-xl border border-border bg-card p-3 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Dumbbell className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">{row.exerciseName}</span>
                    <Badge variant="outline" className="capitalize">
                      {row.primaryMuscle}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    {row.targetSets} sets × {row.targetRepsMin}
                    {row.targetRepsMax !== row.targetRepsMin ? `-${row.targetRepsMax}` : ''} reps ·{' '}
                    {row.restSeconds}s rest
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                  <Select
                    value={row.selectedExerciseId ?? '__custom__'}
                    onValueChange={(val) => {
                      setRows((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? val === '__custom__'
                              ? { ...item, selectedExerciseId: null, createIfMissing: true }
                              : { ...item, selectedExerciseId: val, createIfMissing: false }
                            : item
                        )
                      )
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Choose catalog exercise" />
                    </SelectTrigger>
                    <SelectContent className="max-h-60">
                      <SelectItem value="__custom__">
                        + Create new custom exercise: "{row.exerciseName}"
                      </SelectItem>
                      {catalog.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} ({c.primary_muscle})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="flex items-center gap-1.5 text-xs">
                    {row.selectedExerciseId ? (
                      <span className="inline-flex items-center gap-1 text-[#4B720B] dark:text-[#C5F36A]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Matched to library exercise
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-500">
                        <Plus className="h-3.5 w-3.5" />
                        Will add "{row.exerciseName}" as custom exercise
                      </span>
                    )}
                  </div>
                </div>

                {row.notes && <p className="text-xs text-muted-foreground">{row.notes}</p>}
              </div>
            ))}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-[#5E9BFF]/30 bg-[#5E9BFF]/10 px-3 py-2.5 text-xs text-muted-foreground">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#5E9BFF] mt-0.5" />
            <span>
              You can edit targets, reorder sets, or assign this template to any weekday inside{' '}
              <strong>Workout Planner</strong> after saving.
            </span>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onOpenChange(false)
              navigate('/planner')
            }}
          >
            Open Workout Planner
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={applyMutation.isPending}>
              Cancel
            </Button>
            <Button
              variant="lime"
              onClick={() => applyMutation.mutate()}
              disabled={applyMutation.isPending || rows.length === 0}
            >
              {applyMutation.isPending ? 'Saving Template...' : 'Confirm & Save Template'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
