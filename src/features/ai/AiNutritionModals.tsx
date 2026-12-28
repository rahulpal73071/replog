import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  RefreshCw,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { AiProxyError, type NlFoodItem, type NutritionAnalysis } from './aiSchemas'
import {
  parseNaturalLanguageFood,
  runNutritionAnalysis,
  saveConfirmedNlFoodItems,
} from './aiService'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'

export function AiNutritionAnalysisDialog({
  open,
  onOpenChange,
  logDate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  logDate?: string
}) {
  const [analysis, setAnalysis] = useState<NutritionAnalysis | null>(null)
  const [modelUsed, setModelUsed] = useState('')
  const [errInfo, setErrInfo] = useState<{ code: string; message: string; hint: string } | null>(null)

  const analyzeMutation = useMutation({
    mutationFn: () => runNutritionAnalysis(logDate),
    onSuccess: (res) => {
      setErrInfo(null)
      setAnalysis(res.data)
      setModelUsed(res.modelId)
    },
    onError: (err: unknown) => {
      if (err instanceof AiProxyError) {
        setErrInfo({ code: err.code, message: err.message, hint: err.hint })
      } else {
        setErrInfo({
          code: 'AI_ERROR',
          message: (err as Error)?.message ?? 'Nutrition analysis failed.',
          hint: 'Check AI Settings and retry.',
        })
      }
    },
  })

  useEffect(() => {
    if (open) {
      setAnalysis(null)
      setErrInfo(null)
      analyzeMutation.mutate()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, logDate])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#4B720B] dark:text-[#C5F36A]" />
            AI Diet & Macro Intelligence
          </DialogTitle>
          <DialogDescription>
            Analyzes your daily & weekly calories, protein adherence, macro ratios, logging
            consistency, and tailored high-protein Indian food suggestions.
          </DialogDescription>
        </DialogHeader>

        {analyzeMutation.isPending && (
          <div className="space-y-3 py-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Sparkles className="h-4 w-4 animate-pulse text-[#C5F36A]" />
              Reviewing 14 days of food logs and your remaining daily macros...
            </div>
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        )}

        {errInfo && !analyzeMutation.isPending && (
          <Card className="border-destructive/40 bg-destructive/10">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <AlertTriangle className="h-4 w-4 text-destructive" />
                <span>{errInfo.message}</span>
                <Badge variant="outline" className="text-[10px]">
                  {errInfo.code}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">{errInfo.hint}</p>
              <div className="flex gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={() => analyzeMutation.mutate()}>
                  <RefreshCw className="h-3.5 w-3.5" /> Retry
                </Button>
                <Button size="sm" variant="lime" asChild>
                  <Link to="/ai-settings" onClick={() => onOpenChange(false)}>
                    Open AI Settings
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {analysis && !analyzeMutation.isPending && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                Target date: {logDate ?? 'Today'}
              </span>
              {modelUsed && (
                <Badge variant="outline" className="font-mono text-[10px]">
                  {modelUsed}
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-secondary/35 p-3.5 space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Daily & Weekly Calorie Assessment
                </p>
                <p className="text-sm leading-relaxed">{analysis.dailyAssessment}</p>
              </div>

              <div className="rounded-xl border border-border bg-secondary/35 p-3.5 space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4B720B] dark:text-[#C5F36A]">
                  Protein Intake Analysis
                </p>
                <p className="text-sm leading-relaxed">{analysis.proteinAssessment}</p>
              </div>

              <div className="rounded-xl border border-border bg-card p-3.5 space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Macro Distribution
                </p>
                <p className="text-sm leading-relaxed">{analysis.macroBalance}</p>
              </div>

              <div className="rounded-xl border border-border bg-card p-3.5 space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-500">
                  Logging Consistency Check
                </p>
                <p className="text-sm leading-relaxed">{analysis.loggingConsistency}</p>
              </div>
            </div>

            {analysis.remainingMacroMeals.length > 0 && (
              <div className="rounded-xl border border-[#C5F36A]/35 bg-[#C5F36A]/5 p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4B720B] dark:text-[#C5F36A] flex items-center gap-1.5">
                  <Utensils className="h-4 w-4" />
                  Meal Suggestions for Remaining Macros
                </p>
                <ul className="list-disc pl-4 space-y-1 text-sm">
                  {analysis.remainingMacroMeals.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              </div>
            )}

            {analysis.indianHighProteinSuggestions.length > 0 && (
              <div className="rounded-xl border border-[#5E9BFF]/35 bg-[#5E9BFF]/5 p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5E9BFF]">
                  High-Protein Indian Food Ideas
                </p>
                <ul className="list-disc pl-4 space-y-1 text-sm">
                  {analysis.indianHighProteinSuggestions.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          {analysis && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => analyzeMutation.mutate()}
              disabled={analyzeMutation.isPending}
            >
              <RefreshCw className="h-4 w-4" /> Regenerate
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface EditableFoodPreviewItem extends NlFoodItem {
  selected: boolean
}

export function NlFoodLogDialog({
  open,
  onOpenChange,
  logDate,
  defaultCategory = 'Lunch',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  logDate: string
  defaultCategory?: string
}) {
  const { user } = useAuth()
  const qc = useQueryClient()

  const [rawText, setRawText] = useState('')
  const [mealCategory, setMealCategory] = useState(defaultCategory)
  const [items, setItems] = useState<EditableFoodPreviewItem[]>([])
  const [disclaimer, setDisclaimer] = useState('')
  const [hasPreview, setHasPreview] = useState(false)
  const [errInfo, setErrInfo] = useState<{ code: string; message: string; hint: string } | null>(null)

  useEffect(() => {
    if (open) {
      setMealCategory(defaultCategory)
      setErrInfo(null)
    }
  }, [open, defaultCategory])

  const parseMutation = useMutation({
    mutationFn: () => parseNaturalLanguageFood(rawText.trim(), mealCategory),
    onSuccess: (res) => {
      setErrInfo(null)
      setDisclaimer(res.data.estimate_disclaimer)
      setItems(res.data.items.map((item) => ({ ...item, selected: true })))
      setHasPreview(true)
    },
    onError: (err: unknown) => {
      if (err instanceof AiProxyError) {
        setErrInfo({ code: err.code, message: err.message, hint: err.hint })
      } else {
        setErrInfo({
          code: 'AI_ERROR',
          message: (err as Error)?.message ?? 'Could not estimate food entry.',
          hint: 'Verify AI Settings or describe items clearly.',
        })
      }
    },
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Sign in required')
      const chosen = items.filter((item) => item.selected)
      return saveConfirmedNlFoodItems({
        userId: user.id,
        logDate,
        items: chosen,
      })
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['nutrition-day', user?.id, logDate] })
      qc.invalidateQueries({ queryKey: ['overview-data', user?.id] })
      qc.invalidateQueries({ queryKey: ['calendar-data', user?.id] })
      qc.invalidateQueries({ queryKey: ['analytics-data', user?.id] })
      toast.success(`Logged ${res.insertedCount} AI-estimated item(s) for ${logDate}`)
      setRawText('')
      setHasPreview(false)
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const selectedItems = items.filter((i) => i.selected)
  const totals = selectedItems.reduce(
    (acc, item) => ({
      calories: acc.calories + Number(item.calories || 0),
      protein: acc.protein + Number(item.protein_g || 0),
      carbs: acc.carbs + Number(item.carbs_g || 0),
      fats: acc.fats + Number(item.fats_g || 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fats: 0 }
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#4B720B] dark:text-[#C5F36A]" />
            Quick AI Food Estimator ({logDate})
          </DialogTitle>
          <DialogDescription>
            Describe what you ate naturally. Gemini estimates macros and lets you adjust every
            number before logging.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-3 space-y-1.5">
              <Label htmlFor="nl-food-input">What did you eat?</Label>
              <Textarea
                id="nl-food-input"
                rows={3}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="I ate 3 boiled eggs, 2 rotis and 200 ml milk."
              />
            </div>

            <div className="space-y-2">
              <div className="space-y-1.5">
                <Label>Default Meal</Label>
                <Select value={mealCategory} onValueChange={setMealCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Breakfast">Breakfast</SelectItem>
                    <SelectItem value="Lunch">Lunch</SelectItem>
                    <SelectItem value="Dinner">Dinner</SelectItem>
                    <SelectItem value="Snacks">Snacks</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="lime"
                className="w-full"
                disabled={!rawText.trim() || parseMutation.isPending}
                onClick={() => parseMutation.mutate()}
              >
                <Sparkles className="h-4 w-4" />
                {parseMutation.isPending ? 'Estimating...' : 'Estimate Nutrition'}
              </Button>
            </div>
          </div>

          {errInfo && (
            <Card className="border-destructive/40 bg-destructive/10">
              <CardContent className="p-3 text-xs space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-destructive" />
                  {errInfo.message}
                </div>
                <p className="text-muted-foreground">{errInfo.hint}</p>
              </CardContent>
            </Card>
          )}

          {hasPreview && (
            <div className="space-y-3 pt-2 border-t border-border">
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                <Info className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-foreground">
                    AI Nutrition Estimate — Distinct from Verified Food Database Values
                  </p>
                  <p className="text-muted-foreground">
                    {disclaimer} Logged items are saved with an explicit{' '}
                    <strong>(AI Estimate)</strong> marker for transparency.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl border p-3 space-y-2.5 ${
                      item.selected ? 'border-border bg-card' : 'border-border/50 bg-secondary/20 opacity-60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          checked={item.selected}
                          onCheckedChange={(checked) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, selected: !!checked } : row
                              )
                            )
                          }
                        />
                        <Input
                          value={item.name}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, name: e.target.value } : row
                              )
                            )
                          }
                          className="h-8 w-52 font-medium text-sm"
                        />
                        <Badge variant="outline" className="text-[10px]">
                          AI Estimate
                        </Badge>
                      </div>

                      <div className="flex items-center gap-2">
                        <Select
                          value={item.meal_category}
                          onValueChange={(val) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, meal_category: val } : row
                              )
                            )
                          }
                        >
                          <SelectTrigger className="h-8 w-32 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Breakfast">Breakfast</SelectItem>
                            <SelectItem value="Lunch">Lunch</SelectItem>
                            <SelectItem value="Dinner">Dinner</SelectItem>
                            <SelectItem value="Snacks">Snacks</SelectItem>
                          </SelectContent>
                        </Select>

                        <button
                          type="button"
                          aria-label="Remove food item"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                      <div>
                        <Label className="text-[10px] text-muted-foreground">
                          Portion ({item.serving_size} {item.serving_unit} ×)
                        </Label>
                        <Input
                          type="number"
                          step="0.25"
                          className="h-8 text-xs"
                          value={item.quantity}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, quantity: Math.max(0.1, Number(e.target.value) || 1) }
                                  : row
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Calories</Label>
                        <Input
                          type="number"
                          className="h-8 text-xs"
                          value={item.calories}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, calories: Math.max(0, Number(e.target.value) || 0) }
                                  : row
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Protein (g)</Label>
                        <Input
                          type="number"
                          step="0.5"
                          className="h-8 text-xs"
                          value={item.protein_g}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, protein_g: Math.max(0, Number(e.target.value) || 0) }
                                  : row
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Carbs (g)</Label>
                        <Input
                          type="number"
                          step="0.5"
                          className="h-8 text-xs"
                          value={item.carbs_g}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, carbs_g: Math.max(0, Number(e.target.value) || 0) }
                                  : row
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Fats (g)</Label>
                        <Input
                          type="number"
                          step="0.5"
                          className="h-8 text-xs"
                          value={item.fats_g}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, fats_g: Math.max(0, Number(e.target.value) || 0) }
                                  : row
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Fiber (g)</Label>
                        <Input
                          type="number"
                          step="0.5"
                          className="h-8 text-xs"
                          value={item.fiber_g}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, fiber_g: Math.max(0, Number(e.target.value) || 0) }
                                  : row
                              )
                            )
                          }
                        />
                      </div>
                    </div>

                    {item.confidence_note && (
                      <p className="text-[11px] text-muted-foreground">{item.confidence_note}</p>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary/40 px-4 py-2.5 text-xs font-medium">
                <span>Selected Totals ({selectedItems.length} items)</span>
                <span className="tabular-nums">
                  {Math.round(totals.calories)} kcal · P {totals.protein.toFixed(1)}g · C{' '}
                  {totals.carbs.toFixed(1)}g · F {totals.fats.toFixed(1)}g
                </span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {hasPreview && (
            <Button
              variant="lime"
              disabled={selectedItems.length === 0 || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              <CheckCircle2 className="h-4 w-4" />
              {saveMutation.isPending ? 'Logging Items...' : 'Confirm & Log Estimated Items'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
