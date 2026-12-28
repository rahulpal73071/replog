import { supabase } from '@/lib/supabase'
import type { Tables } from '@/types/database'

export interface FoodWithSettings extends Tables<'foods'> {
  is_favorite: boolean
  is_saved: boolean
  last_used_at: string | null
}

export async function fetchFoodsWithSettings(userId: string): Promise<FoodWithSettings[]> {
  const [fRes, sRes] = await Promise.all([
    supabase.from('foods').select('*').order('name', { ascending: true }),
    supabase.from('user_food_settings').select('*').eq('user_id', userId),
  ])
  if (fRes.error) throw fRes.error
  if (sRes.error) throw sRes.error

  const sMap = new Map(sRes.data.map((s) => [s.food_id, s]))

  return fRes.data.map((f) => {
    const s = sMap.get(f.id)
    return {
      ...f,
      is_favorite: s?.is_favorite ?? false,
      is_saved: s?.is_saved ?? false,
      last_used_at: s?.last_used_at ?? null,
    }
  })
}

export async function upsertFoodSettings(params: {
  userId: string
  foodId: string
  isFavorite?: boolean
  isSaved?: boolean
  lastUsedAt?: string | null
}) {
  const { data: existing } = await supabase
    .from('user_food_settings')
    .select('*')
    .eq('user_id', params.userId)
    .eq('food_id', params.foodId)
    .maybeSingle()

  const { error } = await supabase.from('user_food_settings').upsert(
    {
      user_id: params.userId,
      food_id: params.foodId,
      is_favorite: params.isFavorite ?? existing?.is_favorite ?? false,
      is_saved: params.isSaved ?? existing?.is_saved ?? false,
      last_used_at: params.lastUsedAt !== undefined ? params.lastUsedAt : (existing?.last_used_at ?? null),
    },
    { onConflict: 'user_id,food_id' }
  )
  if (error) throw error
}
