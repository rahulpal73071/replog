import { supabase } from '@/lib/supabase'
import type { Tables } from '@/types/database'

export const MUSCLE_CATEGORIES = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Quads',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Abs',
  'Forearms',
  'Cardio',
] as const

export type MuscleCategory = (typeof MUSCLE_CATEGORIES)[number]

export interface ExerciseWithUserSettings extends Tables<'exercises'> {
  is_favorite: boolean
  personal_notes: string
  substitute_exercise_ids: string[]
}

export async function fetchExercisesWithSettings(userId: string): Promise<ExerciseWithUserSettings[]> {
  const [exRes, settingsRes] = await Promise.all([
    supabase.from('exercises').select('*').order('name', { ascending: true }),
    supabase.from('user_exercise_settings').select('*').eq('user_id', userId),
  ])

  if (exRes.error) throw exRes.error
  if (settingsRes.error) throw settingsRes.error

  const settingsMap = new Map(settingsRes.data.map((s) => [s.exercise_id, s]))

  return exRes.data.map((ex) => {
    const s = settingsMap.get(ex.id)
    return {
      ...ex,
      is_favorite: s?.is_favorite ?? false,
      personal_notes: s?.personal_notes ?? '',
      substitute_exercise_ids: s?.substitute_exercise_ids ?? [],
    }
  })
}

export async function upsertUserExerciseSettings(params: {
  userId: string
  exerciseId: string
  isFavorite?: boolean
  personalNotes?: string
  substituteExerciseIds?: string[]
}) {
  const { data: existing } = await supabase
    .from('user_exercise_settings')
    .select('*')
    .eq('user_id', params.userId)
    .eq('exercise_id', params.exerciseId)
    .maybeSingle()

  const payload = {
    user_id: params.userId,
    exercise_id: params.exerciseId,
    is_favorite: params.isFavorite ?? existing?.is_favorite ?? false,
    personal_notes: params.personalNotes ?? existing?.personal_notes ?? '',
    substitute_exercise_ids: params.substituteExerciseIds ?? existing?.substitute_exercise_ids ?? [],
  }

  const { error } = await supabase
    .from('user_exercise_settings')
    .upsert(payload, { onConflict: 'user_id,exercise_id' })

  if (error) throw error
}
