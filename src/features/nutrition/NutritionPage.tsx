import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, format, parseISO, subDays } from 'date-fns'
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Droplets,
  Edit3,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react'
import { AiNutritionAnalysisDialog, NlFoodLogDialog } from '@/features/ai/AiNutritionModals'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { toIsoDate } from '@/lib/utils'
import { mlToDisplay, waterUnitLabel, type UnitSystem } from '@/lib/fitness/units'
import { scaleFoodNutrition, sumDailyMacros } from '@/lib/fitness/nutrition'
import { fetchFoodsWithSettings, upsertFoodSettings, type FoodWithSettings } from '@/features/foods/foodService'
import { ConfirmDialog, ErrorState, PageHeader, PageSkeleton } from '@/components/shared/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { Tables } from '@/types/database'

interface ReusableMealJoined extends Tables<'meals'> {
  meal_items: Array<Tables<'meal_items'> & { foods: Tables<'foods'> | null }>
}

export function NutritionPage() {
  const { user, goals, preferences } = useAuth()
  const qc = useQueryClient()
  const unitSystem: UnitSystem = (preferences?.unit_system as UnitSystem) || 'metric'

  const [selectedDate, setSelectedDate] = useState<string>(() => toIsoDate(new Date()))

  // Log food modal
  const [logDialogOpen, setLogDialogOpen] = useState(false)
  const [logMode, setLogMode] = useState<'database' | 'manual' | 'meal'>('database')
  const [targetCategory, setTargetCategory] = useState('Breakfast')
  const [foodSearch, setFoodSearch] = useState('')
  const [pickedFood, setPickedFood] = useState<FoodWithSettings | null>(null)
  const [servingsQty, setServingsQty] = useState('1')

  // Manual entry fields
  const [manualName, setManualName] = useState('')
  const [manualCal, setManualCal] = useState('')
  const [manualProt, setManualProt] = useState('')
  const [manualCarbs, setManualCarbs] = useState('')
  const [manualFats, setManualFats] = useState('')
  const [manualFiber, setManualFiber] = useState('0')

  // Edit food log entry
  const [editingLog, setEditingLog] = useState<Tables<'food_logs'> | null>(null)
  const [editQty, setEditQty] = useState('1')

  // Custom meal category & reusable meal builder
  const [newCatOpen, setNewCatOpen] = useState(false)
  const [newCatName, setNewCatName] = useState('')
  const [createMealOpen, setCreateMealOpen] = useState(false)
  const [mealName, setMealName] = useState('')
  const [mealDefaultCat, setMealDefaultCat] = useState('Lunch')
  const [mealDraftItems, setMealDraftItems] = useState<Array<{ food: FoodWithSettings; quantity: number }>>([])
  const [mealFoodSearch, setMealFoodSearch] = useState('')

  // Delete confirmation
  const [deleteLogId, setDeleteLogId] = useState<string | null>(null)
  const [customWaterMl, setCustomWaterMl] = useState('')
  const [aiAnalysisOpen, setAiAnalysisOpen] = useState(false)
  const [nlFoodOpen, setNlFoodOpen] = useState(false)

  const dayQuery = useQuery({
    queryKey: ['nutrition-day', user?.id, selectedDate],
    enabled: !!user?.id,
    queryFn: async () => {
      const [logsRes, waterRes, catRes, mealsRes] = await Promise.all([
        supabase
          .from('food_logs')
          .select('*')
          .eq('user_id', user!.id)
          .eq('log_date', selectedDate)
          .order('logged_at', { ascending: true }),
        supabase
          .from('water_logs')
          .select('*')
          .eq('user_id', user!.id)
          .eq('log_date', selectedDate)
          .order('logged_at', { ascending: false }),
        supabase
          .from('meal_categories')
          .select('*')
          .eq('user_id', user!.id)
          .order('sort_order', { ascending: true }),
        supabase
          .from('meals')
          .select('*, meal_items ( *, foods ( * ) )')
          .eq('user_id', user!.id)
          .order('created_at', { ascending: false }),
      ])
      if (logsRes.error) throw logsRes.error
      if (waterRes.error) throw waterRes.error
      if (catRes.error) throw catRes.error
      if (mealsRes.error) throw mealsRes.error

      return {
        foodLogs: logsRes.data,
        waterLogs: waterRes.data,
        categories: catRes.data,
        meals: mealsRes.data as unknown as ReusableMealJoined[],
      }
    },
  })

  const foodsQuery = useQuery({
    queryKey: ['foods-with-settings', user?.id],
    enabled: !!user?.id,
    queryFn: () => fetchFoodsWithSettings(user!.id),
  })

  const foods = foodsQuery.data ?? []
  const filteredFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase()
    const base = !q
      ? foods
      : foods.filter(
          (f) => f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q)
        )
    return [...base].sort((a, b) => (a.is_favorite === b.is_favorite ? 0 : a.is_favorite ? -1 : 1)).slice(0, 40)
  }, [foods, foodSearch])

  const filteredMealFoods = useMemo(() => {
    const q = mealFoodSearch.trim().toLowerCase()
    if (!q) return foods.slice(0, 20)
    return foods.filter((f) => f.name.toLowerCase().includes(q)).slice(0, 25)
  }, [foods, mealFoodSearch])

  const foodLogs = dayQuery.data?.foodLogs ?? []
  const waterLogs = dayQuery.data?.waterLogs ?? []
  const categories = useMemo(() => {
    const names = (dayQuery.data?.categories ?? []).map((c) => c.name)
    for (const log of foodLogs) {
      if (!names.includes(log.meal_category)) names.push(log.meal_category)
    }
    return names.length > 0 ? names : ['Breakfast', 'Lunch', 'Dinner', 'Snacks']
  }, [dayQuery.data?.categories, foodLogs])
  const reusableMeals = dayQuery.data?.meals ?? []

  const totals = useMemo(
    () =>
      sumDailyMacros(
        foodLogs.map((l) => ({
          log_date: l.log_date,
          calories: Number(l.calories),
          protein_g: Number(l.protein_g),
          carbs_g: Number(l.carbs_g),
          fats_g: Number(l.fats_g),
          fiber_g: Number(l.fiber_g),
        }))
      ),
    [foodLogs]
  )

  const totalWaterMl = useMemo(
    () => waterLogs.reduce((s, w) => s + w.amount_ml, 0),
    [waterLogs]
  )

  const calTarget = goals?.calories_target ?? 2400
  const protTarget = Number(goals?.protein_g_target ?? 160)
  const carbsTarget = Number(goals?.carbs_g_target ?? 250)
  const fatsTarget = Number(goals?.fats_g_target ?? 75)
  const fiberTarget = Number(goals?.fiber_g_target ?? 32)
  const waterTargetMl = goals?.water_ml_target ?? 3000
  const remainingCalories = calTarget - totals.calories

  const invalidateNutrition = () => {
    qc.invalidateQueries({ queryKey: ['nutrition-day', user?.id, selectedDate] })
    qc.invalidateQueries({ queryKey: ['overview-data', user?.id] })
    qc.invalidateQueries({ queryKey: ['analytics-data', user?.id] })
    qc.invalidateQueries({ queryKey: ['calendar-data', user?.id] })
  }

  const logDatabaseFoodMutation = useMutation({
    mutationFn: async () => {
      if (!pickedFood || !user?.id) throw new Error('Select a food item')
      const qty = Math.max(0.1, Number(servingsQty) || 1)
      const scaled = scaleFoodNutrition(
        {
          serving_size: Number(pickedFood.serving_size),
          calories: Number(pickedFood.calories),
          protein_g: Number(pickedFood.protein_g),
          carbs_g: Number(pickedFood.carbs_g),
          fats_g: Number(pickedFood.fats_g),
          fiber_g: Number(pickedFood.fiber_g),
        },
        qty
      )
      const { error } = await supabase.from('food_logs').insert({
        user_id: user.id,
        log_date: selectedDate,
        meal_category: targetCategory,
        food_id: pickedFood.id,
        food_name_snapshot: pickedFood.name,
        quantity: qty,
        serving_size: Number(pickedFood.serving_size),
        serving_unit: pickedFood.serving_unit,
        ...scaled,
      })
      if (error) throw error
      await upsertFoodSettings({
        userId: user.id,
        foodId: pickedFood.id,
        lastUsedAt: new Date().toISOString(),
      })
    },
    onSuccess: () => {
      invalidateNutrition()
      toast.success('Food logged')
      setLogDialogOpen(false)
      setPickedFood(null)
      setServingsQty('1')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const logManualMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id || !manualName.trim()) throw new Error('Enter a food name')
      const { error } = await supabase.from('food_logs').insert({
        user_id: user.id,
        log_date: selectedDate,
        meal_category: targetCategory,
        food_name_snapshot: manualName.trim(),
        quantity: 1,
        serving_size: 1,
        serving_unit: 'serving',
        calories: Math.max(0, Number(manualCal) || 0),
        protein_g: Math.max(0, Number(manualProt) || 0),
        carbs_g: Math.max(0, Number(manualCarbs) || 0),
        fats_g: Math.max(0, Number(manualFats) || 0),
        fiber_g: Math.max(0, Number(manualFiber) || 0),
      })
      if (error) throw error
    },
    onSuccess: () => {
      invalidateNutrition()
      toast.success('Manual entry logged')
      setLogDialogOpen(false)
      setManualName('')
      setManualCal('')
      setManualProt('')
      setManualCarbs('')
      setManualFats('')
      setManualFiber('0')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const logReusableMealMutation = useMutation({
    mutationFn: async (meal: ReusableMealJoined) => {
      if (!user?.id) return
      const rows = meal.meal_items
        .filter((i) => i.foods)
        .map((i) => {
          const f = i.foods!
          const scaled = scaleFoodNutrition(
            {
              serving_size: Number(f.serving_size),
              calories: Number(f.calories),
              protein_g: Number(f.protein_g),
              carbs_g: Number(f.carbs_g),
              fats_g: Number(f.fats_g),
              fiber_g: Number(f.fiber_g),
            },
            Number(i.quantity)
          )
          return {
            user_id: user.id,
            log_date: selectedDate,
            meal_category: targetCategory,
            food_id: f.id,
            meal_id: meal.id,
            food_name_snapshot: `${f.name} (${meal.name})`,
            quantity: Number(i.quantity),
            serving_size: Number(f.serving_size),
            serving_unit: f.serving_unit,
            ...scaled,
          }
        })
      if (rows.length === 0) throw new Error('Meal has no food items')
      const { error } = await supabase.from('food_logs').insert(rows)
      if (error) throw error
    },
    onSuccess: () => {
      invalidateNutrition()
      toast.success('Meal logged')
      setLogDialogOpen(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const duplicateYesterdayMutation = useMutation({
    mutationFn: async () => {
      const yesterday = toIsoDate(subDays(parseISO(selectedDate), 1))
      const { data, error } = await supabase.rpc('duplicate_food_log_day', {
        p_source_date: yesterday,
        p_target_date: selectedDate,
      })
      if (error) throw error
      return data
    },
    onSuccess: (count) => {
      invalidateNutrition()
      if (!count) {
        toast.info('No entries found on previous day to copy')
      } else {
        toast.success(`Copied ${count} food item(s) from previous day`)
      }
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const copyPreviousCategoryMealMutation = useMutation({
    mutationFn: async (categoryName: string) => {
      if (!user?.id) return 0
      const { data: prevLogs, error } = await supabase
        .from('food_logs')
        .select('*')
        .eq('user_id', user.id)
        .eq('meal_category', categoryName)
        .lt('log_date', selectedDate)
        .order('log_date', { ascending: false })
        .limit(25)

      if (error) throw error
      if (!prevLogs || prevLogs.length === 0) return 0
      const latestDate = prevLogs[0].log_date
      const sameDayItems = prevLogs.filter((l) => l.log_date === latestDate)
      const { error: insErr } = await supabase.from('food_logs').insert(
        sameDayItems.map((f) => ({
          user_id: user.id,
          log_date: selectedDate,
          meal_category: categoryName,
          food_id: f.food_id,
          meal_id: f.meal_id,
          food_name_snapshot: f.food_name_snapshot,
          quantity: f.quantity,
          serving_size: f.serving_size,
          serving_unit: f.serving_unit,
          calories: f.calories,
          protein_g: f.protein_g,
          carbs_g: f.carbs_g,
          fats_g: f.fats_g,
          fiber_g: f.fiber_g,
        }))
      )
      if (insErr) throw insErr
      return sameDayItems.length
    },
    onSuccess: (count) => {
      invalidateNutrition()
      if (!count) toast.info('No previous meal found for this category')
      else toast.success(`Copied ${count} item(s) from your previous meal`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const addWaterMutation = useMutation({
    mutationFn: async (amountMl: number) => {
      const { error } = await supabase.from('water_logs').insert({
        user_id: user!.id,
        log_date: selectedDate,
        amount_ml: Math.min(5000, Math.max(1, Math.round(amountMl))),
      })
      if (error) throw error
    },
    onSuccess: () => {
      invalidateNutrition()
      toast.success('Water logged')
      setCustomWaterMl('')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const updateLogQtyMutation = useMutation({
    mutationFn: async () => {
      if (!editingLog || !user?.id) return
      const nextQty = Math.max(0.1, Number(editQty) || 1)
      const ratio = nextQty / Math.max(0.01, Number(editingLog.quantity))
      const { error } = await supabase
        .from('food_logs')
        .update({
          quantity: nextQty,
          calories: Math.round(Number(editingLog.calories) * ratio * 10) / 10,
          protein_g: Math.round(Number(editingLog.protein_g) * ratio * 10) / 10,
          carbs_g: Math.round(Number(editingLog.carbs_g) * ratio * 10) / 10,
          fats_g: Math.round(Number(editingLog.fats_g) * ratio * 10) / 10,
          fiber_g: Math.round(Number(editingLog.fiber_g) * ratio * 10) / 10,
        })
        .eq('id', editingLog.id)
        .eq('user_id', user.id)
      if (error) throw error
    },
    onSuccess: () => {
      invalidateNutrition()
      toast.success('Serving updated')
      setEditingLog(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteFoodLogMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('food_logs').delete().eq('id', id).eq('user_id', user!.id)
      if (error) throw error
    },
    onSuccess: () => {
      invalidateNutrition()
      toast.success('Food entry deleted')
      setDeleteLogId(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const createCategoryMutation = useMutation({
    mutationFn: async () => {
      if (!newCatName.trim()) throw new Error('Enter category name')
      const { error } = await supabase.from('meal_categories').insert({
        user_id: user!.id,
        name: newCatName.trim(),
        sort_order: categories.length,
        is_default: false,
      })
      if (error) throw error
    },
    onSuccess: () => {
      invalidateNutrition()
      toast.success('Custom meal category added')
      setNewCatOpen(false)
      setNewCatName('')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const createReusableMealMutation = useMutation({
    mutationFn: async () => {
      if (!mealName.trim()) throw new Error('Enter meal name')
      if (mealDraftItems.length === 0) throw new Error('Add at least one food to the meal')
      const { data: meal, error } = await supabase
        .from('meals')
        .insert({
          user_id: user!.id,
          name: mealName.trim(),
          default_category: mealDefaultCat,
        })
        .select('id')
        .single()
      if (error) throw error

      const { error: itemErr } = await supabase.from('meal_items').insert(
        mealDraftItems.map((i, idx) => ({
          user_id: user!.id,
          meal_id: meal.id,
          food_id: i.food.id,
          quantity: i.quantity,
          sort_order: idx,
        }))
      )
      if (itemErr) throw itemErr
    },
    onSuccess: () => {
      invalidateNutrition()
      toast.success('Reusable meal saved')
      setCreateMealOpen(false)
      setMealName('')
      setMealDraftItems([])
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (dayQuery.isLoading) return <PageSkeleton cards={4} />
  if (dayQuery.isError) return <ErrorState onRetry={() => dayQuery.refetch()} />

  const pickedPreview = pickedFood
    ? scaleFoodNutrition(
        {
          serving_size: Number(pickedFood.serving_size),
          calories: Number(pickedFood.calories),
          protein_g: Number(pickedFood.protein_g),
          carbs_g: Number(pickedFood.carbs_g),
          fats_g: Number(pickedFood.fats_g),
          fiber_g: Number(pickedFood.fiber_g),
        },
        Math.max(0, Number(servingsQty) || 0)
      )
    : null

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nutrition Tracker"
        description="Precision calorie, macro, fiber, meal template, and hydration tracking."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setSelectedDate(toIsoDate(subDays(parseISO(selectedDate), 1)))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Input
              type="date"
              className="w-40"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            />
            <Button
              variant="outline"
              size="icon"
              onClick={() => setSelectedDate(toIsoDate(addDays(parseISO(selectedDate), 1)))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => duplicateYesterdayMutation.mutate()}
              disabled={duplicateYesterdayMutation.isPending}
            >
              <Copy className="h-3.5 w-3.5" /> Duplicate Previous Day
            </Button>
            <Button variant="outline" size="sm" onClick={() => setCreateMealOpen(true)}>
              <Utensils className="h-3.5 w-3.5" /> New Reusable Meal
            </Button>
            <Button variant="outline" size="sm" onClick={() => setNewCatOpen(true)}>
              + Meal Category
            </Button>
            <Button variant="outline" size="sm" onClick={() => setAiAnalysisOpen(true)}>
              <Sparkles className="h-3.5 w-3.5 text-[#5E9BFF]" /> AI Diet Analysis
            </Button>
            <Button variant="lime" size="sm" onClick={() => setNlFoodOpen(true)}>
              <Sparkles className="h-3.5 w-3.5" /> AI Quick Food
            </Button>
          </div>
        }
      />

      {/* Macro Summary & Hydration */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Daily Energy & Macros ({format(parseISO(selectedDate), 'EEE, MMM d')})</CardTitle>
                <CardDescription>
                  Target: {calTarget} kcal · Remaining:{' '}
                  <span className={remainingCalories >= 0 ? 'text-[#4B720B] dark:text-[#C5F36A] font-semibold' : 'text-destructive font-semibold'}>
                    {remainingCalories} kcal
                  </span>
                </CardDescription>
              </div>
              <div className="text-right tabular-nums">
                <span className="text-2xl font-bold">{totals.calories}</span>
                <span className="text-xs text-muted-foreground block">/ {calTarget} kcal</span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Progress value={(totals.calories / Math.max(1, calTarget)) * 100} />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Protein</span>
                  <span className="font-semibold tabular-nums">{totals.protein_g} / {protTarget}g</span>
                </div>
                <Progress value={(totals.protein_g / Math.max(1, protTarget)) * 100} />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Carbs</span>
                  <span className="font-semibold tabular-nums">{totals.carbs_g} / {carbsTarget}g</span>
                </div>
                <Progress value={(totals.carbs_g / Math.max(1, carbsTarget)) * 100} indicatorClassName="bg-[#5E9BFF]" />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Fats</span>
                  <span className="font-semibold tabular-nums">{totals.fats_g} / {fatsTarget}g</span>
                </div>
                <Progress value={(totals.fats_g / Math.max(1, fatsTarget)) * 100} indicatorClassName="bg-amber-400" />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Fiber</span>
                  <span className="font-semibold tabular-nums">{totals.fiber_g} / {fiberTarget}g</span>
                </div>
                <Progress value={(totals.fiber_g / Math.max(1, fiberTarget)) * 100} indicatorClassName="bg-emerald-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Water Intake Card */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Droplets className="h-4 w-4 text-[#5E9BFF]" /> Water Intake
              </CardTitle>
              <span className="text-sm font-bold tabular-nums">
                {mlToDisplay(totalWaterMl, unitSystem)} / {mlToDisplay(waterTargetMl, unitSystem)} {waterUnitLabel(unitSystem)}
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <Progress value={(totalWaterMl / Math.max(1, waterTargetMl)) * 100} indicatorClassName="bg-[#5E9BFF]" />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => addWaterMutation.mutate(250)}>
                +250 ml
              </Button>
              <Button size="sm" variant="secondary" onClick={() => addWaterMutation.mutate(500)}>
                +500 ml
              </Button>
              <Button size="sm" variant="secondary" onClick={() => addWaterMutation.mutate(1000)}>
                +1 L
              </Button>
            </div>
            <div className="flex gap-2">
              <Input
                type="number"
                min={50}
                max={5000}
                placeholder="Custom ml..."
                className="h-8 text-xs"
                value={customWaterMl}
                onChange={(e) => setCustomWaterMl(e.target.value)}
              />
              <Button
                size="sm"
                variant="outline"
                className="h-8"
                disabled={!customWaterMl}
                onClick={() => addWaterMutation.mutate(Number(customWaterMl))}
              >
                Add
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Meal Sections */}
      <div className="space-y-4">
        {categories.map((cat) => {
          const items = foodLogs.filter((l) => l.meal_category === cat)
          const catMacros = sumDailyMacros(
            items.map((l) => ({
              log_date: l.log_date,
              calories: Number(l.calories),
              protein_g: Number(l.protein_g),
              carbs_g: Number(l.carbs_g),
              fats_g: Number(l.fats_g),
              fiber_g: Number(l.fiber_g),
            }))
          )

          return (
            <Card key={cat}>
              <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <CardTitle className="text-base">{cat}</CardTitle>
                  <CardDescription className="tabular-nums">
                    {catMacros.calories} kcal · P {catMacros.protein_g}g · C {catMacros.carbs_g}g · F {catMacros.fats_g}g
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs"
                    onClick={() => copyPreviousCategoryMealMutation.mutate(cat)}
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy Previous
                  </Button>
                  <Button
                    variant="lime"
                    size="sm"
                    onClick={() => {
                      setTargetCategory(cat)
                      setLogMode('database')
                      setLogDialogOpen(true)
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Food
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {items.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">Nothing logged in {cat} yet.</p>
                ) : (
                  <div className="divide-y divide-border">
                    {items.map((entry) => (
                      <div key={entry.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-medium truncate">{entry.food_name_snapshot}</p>
                            {entry.food_id === null && entry.food_name_snapshot.includes('(AI Estimate)') && (
                              <Badge variant="outline" className="text-[10px]">
                                AI Estimate
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {entry.quantity} × {entry.serving_size} {entry.serving_unit} · P {entry.protein_g}g · C {entry.carbs_g}g · F {entry.fats_g}g
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge variant="secondary" className="tabular-nums">
                            {Math.round(Number(entry.calories))} kcal
                          </Badge>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => {
                              setEditingLog(entry)
                              setEditQty(String(entry.quantity))
                            }}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteLogId(entry.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Add Food / Manual / Reusable Meal Dialog */}
      <Dialog open={logDialogOpen} onOpenChange={setLogDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Log to {targetCategory}</DialogTitle>
            <DialogDescription>
              Search the food database, log a saved reusable meal, or enter macros directly.
            </DialogDescription>
          </DialogHeader>

          <div className="flex gap-2">
            <Button size="sm" variant={logMode === 'database' ? 'lime' : 'secondary'} onClick={() => setLogMode('database')}>
              Food Database
            </Button>
            <Button size="sm" variant={logMode === 'meal' ? 'lime' : 'secondary'} onClick={() => setLogMode('meal')}>
              Reusable Meals ({reusableMeals.length})
            </Button>
            <Button size="sm" variant={logMode === 'manual' ? 'lime' : 'secondary'} onClick={() => setLogMode('manual')}>
              Manual Entry
            </Button>
          </div>

          {logMode === 'database' && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  value={foodSearch}
                  onChange={(e) => setFoodSearch(e.target.value)}
                  placeholder="Search Roti, Dal, Paneer, Oats, Chicken, Banana..."
                  className="pl-9"
                  autoFocus
                />
              </div>

              <div className="max-h-56 overflow-y-auto divide-y divide-border rounded-xl border border-border">
                {filteredFoods.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPickedFood(f)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left text-sm cursor-pointer ${
                      pickedFood?.id === f.id ? 'bg-[#C5F36A]/15' : 'hover:bg-secondary/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-medium block truncate">{f.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {f.serving_size} {f.serving_unit} · P {f.protein_g}g · C {f.carbs_g}g · F {f.fats_g}g
                      </span>
                    </div>
                    <Badge variant="outline" className="tabular-nums shrink-0">{f.calories} kcal</Badge>
                  </button>
                ))}
              </div>

              {pickedFood && (
                <div className="rounded-xl border border-[#C5F36A]/35 bg-[#C5F36A]/8 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{pickedFood.name}</p>
                      <p className="text-[11px] text-muted-foreground">{pickedFood.source_note}</p>
                    </div>
                    <div className="w-28">
                      <Label className="text-[11px]">Servings</Label>
                      <Input
                        type="number"
                        step="0.25"
                        min={0.1}
                        className="h-8 mt-1"
                        value={servingsQty}
                        onChange={(e) => setServingsQty(e.target.value)}
                      />
                    </div>
                  </div>
                  {pickedPreview && (
                    <div className="grid grid-cols-5 text-center text-xs tabular-nums pt-2 border-t border-border">
                      <div><span className="text-muted-foreground block">Cal</span><b>{pickedPreview.calories}</b></div>
                      <div><span className="text-muted-foreground block">Prot</span><b>{pickedPreview.protein_g}g</b></div>
                      <div><span className="text-muted-foreground block">Carbs</span><b>{pickedPreview.carbs_g}g</b></div>
                      <div><span className="text-muted-foreground block">Fats</span><b>{pickedPreview.fats_g}g</b></div>
                      <div><span className="text-muted-foreground block">Fiber</span><b>{pickedPreview.fiber_g}g</b></div>
                    </div>
                  )}
                </div>
              )}

              <DialogFooter>
                <Button variant="outline" onClick={() => setLogDialogOpen(false)}>Cancel</Button>
                <Button
                  variant="lime"
                  disabled={!pickedFood || logDatabaseFoodMutation.isPending}
                  onClick={() => logDatabaseFoodMutation.mutate()}
                >
                  Log Food
                </Button>
              </DialogFooter>
            </div>
          )}

          {logMode === 'meal' && (
            <div className="space-y-3">
              {reusableMeals.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No reusable meals saved yet. Click &quot;New Reusable Meal&quot; on the Nutrition page to build one.
                </p>
              ) : (
                reusableMeals.map((meal) => (
                  <div key={meal.id} className="flex items-center justify-between rounded-xl border border-border p-3">
                    <div>
                      <p className="font-semibold text-sm">{meal.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {meal.meal_items.length} item(s)
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="lime"
                      onClick={() => logReusableMealMutation.mutate(meal)}
                      disabled={logReusableMealMutation.isPending}
                    >
                      Log Meal
                    </Button>
                  </div>
                ))
              )}
            </div>
          )}

          {logMode === 'manual' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>Food / Meal Name</Label>
                <Input value={manualName} onChange={(e) => setManualName(e.target.value)} placeholder="e.g., Home Thali Estimate" />
              </div>
              <div className="grid grid-cols-5 gap-2">
                <div><Label className="text-[11px]">Cal</Label><Input type="number" value={manualCal} onChange={(e) => setManualCal(e.target.value)} /></div>
                <div><Label className="text-[11px]">Prot (g)</Label><Input type="number" value={manualProt} onChange={(e) => setManualProt(e.target.value)} /></div>
                <div><Label className="text-[11px]">Carbs (g)</Label><Input type="number" value={manualCarbs} onChange={(e) => setManualCarbs(e.target.value)} /></div>
                <div><Label className="text-[11px]">Fats (g)</Label><Input type="number" value={manualFats} onChange={(e) => setManualFats(e.target.value)} /></div>
                <div><Label className="text-[11px]">Fiber (g)</Label><Input type="number" value={manualFiber} onChange={(e) => setManualFiber(e.target.value)} /></div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setLogDialogOpen(false)}>Cancel</Button>
                <Button variant="lime" onClick={() => logManualMutation.mutate()} disabled={logManualMutation.isPending}>
                  Save Entry
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Serving Quantity Dialog */}
      <Dialog open={!!editingLog} onOpenChange={(o) => !o && setEditingLog(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit Serving</DialogTitle>
            <DialogDescription>{editingLog?.food_name_snapshot}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Servings Multiplier</Label>
            <Input type="number" step="0.25" min={0.1} value={editQty} onChange={(e) => setEditQty(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingLog(null)}>Cancel</Button>
            <Button variant="lime" onClick={() => updateLogQtyMutation.mutate()}>Update</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Custom Meal Category */}
      <Dialog open={newCatOpen} onOpenChange={setNewCatOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>New Meal Category</DialogTitle>
            <DialogDescription>e.g., Pre-Workout, Post-Workout, Late Night</DialogDescription>
          </DialogHeader>
          <Input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="Pre-Workout" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewCatOpen(false)}>Cancel</Button>
            <Button variant="lime" onClick={() => createCategoryMutation.mutate()}>Add Category</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Reusable Meal Dialog */}
      <Dialog open={createMealOpen} onOpenChange={setCreateMealOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Create Reusable Meal</DialogTitle>
            <DialogDescription>Combine frequent foods into a 1-click meal template.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Meal Name</Label>
                <Input value={mealName} onChange={(e) => setMealName(e.target.value)} placeholder="Oats + Whey Shake" />
              </div>
              <div>
                <Label>Default Category</Label>
                <Select value={mealDefaultCat} onValueChange={setMealDefaultCat}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Input
              value={mealFoodSearch}
              onChange={(e) => setMealFoodSearch(e.target.value)}
              placeholder="Search foods to include..."
            />
            <div className="max-h-36 overflow-y-auto divide-y divide-border rounded-xl border border-border">
              {filteredMealFoods.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setMealDraftItems((prev) => [...prev, { food: f, quantity: 1 }])}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-secondary/60 cursor-pointer text-left"
                >
                  <span>{f.name}</span>
                  <span className="text-muted-foreground">+ Add</span>
                </button>
              ))}
            </div>

            {mealDraftItems.length > 0 && (
              <div className="space-y-2 rounded-xl bg-secondary/40 p-3">
                {mealDraftItems.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate flex-1">{item.food.name}</span>
                    <Input
                      type="number"
                      step="0.25"
                      min={0.1}
                      className="h-7 w-20"
                      value={item.quantity}
                      onChange={(e) =>
                        setMealDraftItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) || 1 } : x))
                        )
                      }
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      onClick={() => setMealDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateMealOpen(false)}>Cancel</Button>
            <Button variant="lime" onClick={() => createReusableMealMutation.mutate()}>Save Reusable Meal</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteLogId}
        onOpenChange={(o) => !o && setDeleteLogId(null)}
        title="Delete food entry?"
        description="This removes this item from the day's nutrition log."
        confirmLabel="Delete"
        destructive
        loading={deleteFoodLogMutation.isPending}
        onConfirm={() => {
          if (deleteLogId) deleteFoodLogMutation.mutate(deleteLogId)
        }}
      />

      <AiNutritionAnalysisDialog
        open={aiAnalysisOpen}
        onOpenChange={setAiAnalysisOpen}
        logDate={selectedDate}
      />
      <NlFoodLogDialog
        open={nlFoodOpen}
        onOpenChange={setNlFoodOpen}
        logDate={selectedDate}
        defaultCategory={categories[0] || 'Lunch'}
      />
    </div>
  )
}
