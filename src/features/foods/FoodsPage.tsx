import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bookmark, Info, Plus, Search, Star, Trash2, Utensils } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { toIsoDate } from '@/lib/utils'
import { scaleFoodNutrition } from '@/lib/fitness/nutrition'
import {
  fetchFoodsWithSettings,
  upsertFoodSettings,
  type FoodWithSettings,
} from '@/features/foods/foodService'
import { ConfirmDialog, EmptyState, ErrorState, PageHeader, PageSkeleton } from '@/components/shared/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

const FOOD_CATEGORIES = [
  'Grains & Breads',
  'Indian Meals',
  'Dal & Legumes',
  'Dairy & Protein',
  'Protein',
  'Eggs & Meat',
  'Fruits',
  'Vegetables',
  'Fats & Nuts',
  'Snacks',
  'Supplements',
  'Beverages',
  'General',
]

export function FoodsPage() {
  const { user } = useAuth()
  const qc = useQueryClient()

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [onlyFavorites, setOnlyFavorites] = useState(false)
  const [onlySaved, setOnlySaved] = useState(false)

  // Create custom food dialog
  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [brand, setBrand] = useState('')
  const [category, setCategory] = useState('General')
  const [servingSize, setServingSize] = useState('100')
  const [servingUnit, setServingUnit] = useState('g')
  const [calories, setCalories] = useState('0')
  const [protein, setProtein] = useState('0')
  const [carbs, setCarbs] = useState('0')
  const [fats, setFats] = useState('0')
  const [fiber, setFiber] = useState('0')
  const [deleteId, setDeleteId] = useState<string | null>(null)

  // Quick log to today dialog
  const [quickLogFood, setQuickLogFood] = useState<FoodWithSettings | null>(null)
  const [quickQty, setQuickQty] = useState('1')
  const [quickCategory, setQuickCategory] = useState('Lunch')

  const foodsQuery = useQuery({
    queryKey: ['foods-with-settings', user?.id],
    enabled: !!user?.id,
    queryFn: () => fetchFoodsWithSettings(user!.id),
  })

  const categoriesQuery = useQuery({
    queryKey: ['meal-categories', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('meal_categories')
        .select('*')
        .eq('user_id', user!.id)
        .order('sort_order')
      if (error) throw error
      return data
    },
  })

  const foods = foodsQuery.data ?? []

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return foods.filter((f) => {
      if (categoryFilter !== 'ALL' && f.category !== categoryFilter) return false
      if (onlyFavorites && !f.is_favorite) return false
      if (onlySaved && !f.is_saved) return false
      if (!q) return true
      return (
        f.name.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.brand.toLowerCase().includes(q)
      )
    })
  }, [foods, search, categoryFilter, onlyFavorites, onlySaved])

  const createFoodMutation = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error('Food name is required')
      const { error } = await supabase.from('foods').insert({
        user_id: user!.id,
        name: name.trim(),
        brand: brand.trim(),
        category,
        serving_size: Math.max(0.1, Number(servingSize) || 100),
        serving_unit: servingUnit.trim() || 'g',
        calories: Math.max(0, Number(calories) || 0),
        protein_g: Math.max(0, Number(protein) || 0),
        carbs_g: Math.max(0, Number(carbs) || 0),
        fats_g: Math.max(0, Number(fats) || 0),
        fiber_g: Math.max(0, Number(fiber) || 0),
        source_note: 'User-entered custom food value',
      })
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['foods-with-settings', user?.id] })
      toast.success('Custom food added to your database')
      setCreateOpen(false)
      setName('')
      setBrand('')
      setCalories('0')
      setProtein('0')
      setCarbs('0')
      setFats('0')
      setFiber('0')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const quickLogMutation = useMutation({
    mutationFn: async () => {
      if (!quickLogFood || !user?.id) return
      const qty = Math.max(0.1, Number(quickQty) || 1)
      const scaled = scaleFoodNutrition(
        {
          serving_size: Number(quickLogFood.serving_size),
          calories: Number(quickLogFood.calories),
          protein_g: Number(quickLogFood.protein_g),
          carbs_g: Number(quickLogFood.carbs_g),
          fats_g: Number(quickLogFood.fats_g),
          fiber_g: Number(quickLogFood.fiber_g),
        },
        qty
      )
      const { error } = await supabase.from('food_logs').insert({
        user_id: user.id,
        log_date: toIsoDate(new Date()),
        meal_category: quickCategory,
        food_id: quickLogFood.id,
        food_name_snapshot: quickLogFood.name,
        quantity: qty,
        serving_size: Number(quickLogFood.serving_size),
        serving_unit: quickLogFood.serving_unit,
        ...scaled,
      })
      if (error) throw error
      await upsertFoodSettings({
        userId: user.id,
        foodId: quickLogFood.id,
        lastUsedAt: new Date().toISOString(),
      })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['nutrition-day', user?.id] })
      qc.invalidateQueries({ queryKey: ['overview-data', user?.id] })
      toast.success(`Logged ${quickLogFood?.name} to ${quickCategory}`)
      setQuickLogFood(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteFoodMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('foods').delete().eq('id', id).eq('user_id', user!.id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['foods-with-settings', user?.id] })
      toast.success('Custom food deleted')
      setDeleteId(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (foodsQuery.isLoading) return <PageSkeleton cards={4} />
  if (foodsQuery.isError) return <ErrorState onRetry={() => foodsQuery.refetch()} />

  const quickScaled = quickLogFood
    ? scaleFoodNutrition(
        {
          serving_size: Number(quickLogFood.serving_size),
          calories: Number(quickLogFood.calories),
          protein_g: Number(quickLogFood.protein_g),
          carbs_g: Number(quickLogFood.carbs_g),
          fats_g: Number(quickLogFood.fats_g),
          fiber_g: Number(quickLogFood.fiber_g),
        },
        Math.max(0, Number(quickQty) || 0)
      )
    : null

  return (
    <div className="space-y-6">
      <PageHeader
        title="Food Database"
        description="Searchable Indian & fitness staples with clearly identified reference values, plus your custom foods."
        actions={
          <Button variant="lime" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Custom Food
          </Button>
        }
      />

      <div className="flex items-start gap-2 rounded-xl border border-[#5E9BFF]/30 bg-[#5E9BFF]/10 px-4 py-3 text-xs text-foreground">
        <Info className="h-4 w-4 text-[#5E9BFF] shrink-0 mt-0.5" />
        <span>
          Built-in foods display general reference nutrition estimates (IFCT/USDA-style averages). Check packaged food labels and create custom foods for exact brand macros.
        </span>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Roti, Dal, Paneer, Soya chunks, Whey, Chicken..."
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
                variant={onlySaved ? 'lime' : 'outline'}
                size="sm"
                onClick={() => setOnlySaved((v) => !v)}
              >
                <Bookmark className="h-4 w-4" /> Saved
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant={categoryFilter === 'ALL' ? 'lime' : 'secondary'}
              onClick={() => setCategoryFilter('ALL')}
            >
              All ({foods.length})
            </Button>
            {FOOD_CATEGORIES.filter((c) => foods.some((f) => f.category === c)).map((c) => (
              <Button
                key={c}
                size="sm"
                variant={categoryFilter === c ? 'lime' : 'secondary'}
                onClick={() => setCategoryFilter(c)}
              >
                {c}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Utensils className="h-6 w-6" />}
          title="No foods found"
          description="Try clearing search filters or add your own custom food item."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((food) => (
            <Card key={food.id} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-sm font-semibold leading-snug">{food.name}</CardTitle>
                    <CardDescription className="mt-1">
                      {food.serving_size} {food.serving_unit} · {food.category}
                      {food.user_id ? ' · Custom' : ''}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      className="p-1 rounded-lg hover:bg-secondary cursor-pointer"
                      aria-label="Favorite food"
                      onClick={async () => {
                        await upsertFoodSettings({
                          userId: user!.id,
                          foodId: food.id,
                          isFavorite: !food.is_favorite,
                        })
                        qc.invalidateQueries({ queryKey: ['foods-with-settings', user?.id] })
                      }}
                    >
                      <Star
                        className={`h-4 w-4 ${
                          food.is_favorite ? 'fill-[#C5F36A] text-[#C5F36A]' : 'text-muted-foreground'
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      className="p-1 rounded-lg hover:bg-secondary cursor-pointer"
                      aria-label="Save food"
                      onClick={async () => {
                        await upsertFoodSettings({
                          userId: user!.id,
                          foodId: food.id,
                          isSaved: !food.is_saved,
                        })
                        qc.invalidateQueries({ queryKey: ['foods-with-settings', user?.id] })
                      }}
                    >
                      <Bookmark
                        className={`h-4 w-4 ${
                          food.is_saved ? 'fill-[#5E9BFF] text-[#5E9BFF]' : 'text-muted-foreground'
                        }`}
                      />
                    </button>
                    {food.user_id && (
                      <button
                        type="button"
                        className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-destructive cursor-pointer"
                        aria-label="Delete custom food"
                        onClick={() => setDeleteId(food.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-secondary/50 p-2.5 text-center tabular-nums">
                  <div>
                    <span className="text-[10px] text-muted-foreground block">Cal</span>
                    <span className="text-sm font-bold">{food.calories}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground block">Prot</span>
                    <span className="text-sm font-semibold text-[#4B720B] dark:text-[#C5F36A]">{food.protein_g}g</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground block">Carbs</span>
                    <span className="text-sm font-semibold text-[#2563EB] dark:text-[#5E9BFF]">{food.carbs_g}g</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground block">Fats</span>
                    <span className="text-sm font-semibold">{food.fats_g}g</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline" className="text-[10px] truncate max-w-[180px]" title={food.source_note}>
                    {food.user_id ? 'User custom' : 'Reference est.'}
                  </Badge>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs"
                    onClick={() => {
                      setQuickLogFood(food)
                      setQuickQty('1')
                    }}
                  >
                    + Log Today
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Custom Food Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Custom Food</DialogTitle>
            <DialogDescription>Add a packaged product or homemade recipe to your personal database.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Food Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Amul Protein Lassi" />
              </div>
              <div className="space-y-1.5">
                <Label>Brand / Note</Label>
                <Input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Optional" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FOOD_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Serving Size</Label>
                <Input type="number" step="0.1" value={servingSize} onChange={(e) => setServingSize(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Unit</Label>
                <Input value={servingUnit} onChange={(e) => setServingUnit(e.target.value)} placeholder="g, ml, scoop" />
              </div>
            </div>
            <div className="grid grid-cols-5 gap-2">
              <div className="space-y-1">
                <Label className="text-[11px]">Calories</Label>
                <Input type="number" step="0.1" value={calories} onChange={(e) => setCalories(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Protein (g)</Label>
                <Input type="number" step="0.1" value={protein} onChange={(e) => setProtein(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Carbs (g)</Label>
                <Input type="number" step="0.1" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Fats (g)</Label>
                <Input type="number" step="0.1" value={fats} onChange={(e) => setFats(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Fiber (g)</Label>
                <Input type="number" step="0.1" value={fiber} onChange={(e) => setFiber(e.target.value)} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="lime" onClick={() => createFoodMutation.mutate()} disabled={createFoodMutation.isPending}>
              {createFoodMutation.isPending ? 'Saving...' : 'Save Food'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Quick Log Dialog */}
      <Dialog open={!!quickLogFood} onOpenChange={(o) => !o && setQuickLogFood(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log {quickLogFood?.name}</DialogTitle>
            <DialogDescription>
              Base serving: {quickLogFood?.serving_size} {quickLogFood?.serving_unit}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Servings Multiplier</Label>
                <Input
                  type="number"
                  step="0.25"
                  min={0.1}
                  value={quickQty}
                  onChange={(e) => setQuickQty(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Meal Category</Label>
                <Select value={quickCategory} onValueChange={setQuickCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(categoriesQuery.data?.map((c) => c.name) ?? ['Breakfast', 'Lunch', 'Dinner', 'Snacks']).map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {quickScaled && (
              <div className="rounded-xl bg-secondary/50 p-3 grid grid-cols-5 text-center text-xs tabular-nums">
                <div><span className="text-muted-foreground block">Cal</span><b>{quickScaled.calories}</b></div>
                <div><span className="text-muted-foreground block">Prot</span><b>{quickScaled.protein_g}g</b></div>
                <div><span className="text-muted-foreground block">Carbs</span><b>{quickScaled.carbs_g}g</b></div>
                <div><span className="text-muted-foreground block">Fats</span><b>{quickScaled.fats_g}g</b></div>
                <div><span className="text-muted-foreground block">Fiber</span><b>{quickScaled.fiber_g}g</b></div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setQuickLogFood(null)}>Cancel</Button>
            <Button variant="lime" onClick={() => quickLogMutation.mutate()} disabled={quickLogMutation.isPending}>
              Log Food
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && setDeleteId(null)}
        title="Delete custom food?"
        description="Past food logs retain their historical macro snapshot, while this food item is removed from your database."
        confirmLabel="Delete Food"
        destructive
        loading={deleteFoodMutation.isPending}
        onConfirm={() => {
          if (deleteId) deleteFoodMutation.mutate(deleteId)
        }}
      />
    </div>
  )
}
