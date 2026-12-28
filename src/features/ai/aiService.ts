import type { z } from 'zod'
import { supabase } from '@/lib/supabase'
import {
  AiProxyError,
  CoachResponseSchema,
  getAiErrorHint,
  NlFoodResultSchema,
  NlWorkoutResultSchema,
  NutritionAnalysisSchema,
  WeeklyReportSchema,
  WorkoutAnalysisSchema,
  type CoachResponse,
  type NlFoodItem,
  type NlFoodResult,
  type NlWorkoutResult,
  type NutritionAnalysis,
  type SuggestedPlan,
  type WeeklyReport,
  type WorkoutAnalysis,
} from './aiSchemas'
import type { Json, Tables } from '@/types/database'

export type UserAiSettings = Tables<'user_ai_settings'>
export type AiCoachMessageRow = Tables<'ai_coach_messages'>
export type AiWeeklyReportRow = Tables<'ai_weekly_reports'>

export interface GeminiModelOption {
  id: string
  displayName: string
  description: string
}

export interface AiStatusResponse {
  secretConfigured: boolean
  settings: UserAiSettings | null
}

async function extractFunctionError(err: unknown): Promise<AiProxyError> {
  if (err instanceof AiProxyError) return err

  const errObj = err as {
    name?: string
    message?: string
    context?: unknown
  } | null

  // Supabase FunctionsHttpError carries the raw Fetch Response in `context`
  if (errObj?.context && typeof (errObj.context as Response).clone === 'function') {
    const resp = errObj.context as Response
    try {
      const payload = (await resp.clone().json()) as {
        error?: { code?: string; message?: string }
      }
      if (payload?.error?.message) {
        const code = payload.error.code || 'AI_ERROR'
        return new AiProxyError(code, payload.error.message, getAiErrorHint(code))
      }
    } catch {
      try {
        const text = await resp.clone().text()
        if (text) {
          return new AiProxyError('AI_ERROR', text, getAiErrorHint('AI_ERROR'))
        }
      } catch {
        // fall through to generic mapping
      }
    }
  }

  if (errObj?.name === 'FunctionsFetchError') {
    return new AiProxyError(
      'NETWORK_ERROR',
      'Unable to reach the AI Edge Function. Check your network connection.',
      getAiErrorHint('NETWORK_ERROR')
    )
  }

  const msg = errObj?.message || 'AI request failed.'
  return new AiProxyError('AI_ERROR', msg, getAiErrorHint('AI_ERROR'))
}

async function invokeGeminiProxyRaw<T = Record<string, unknown>>(
  body: Record<string, unknown>
): Promise<T> {
  const { data, error } = await supabase.functions.invoke('gemini-proxy', { body })

  if (error) {
    throw await extractFunctionError(error)
  }

  const maybeError = (data as { error?: { code?: string; message?: string } } | null)?.error
  if (maybeError?.message) {
    const code = maybeError.code || 'AI_ERROR'
    throw new AiProxyError(code, maybeError.message, getAiErrorHint(code))
  }

  return data as T
}

function validateStructuredPayload<TSchema extends z.ZodType>(
  schema: TSchema,
  raw: unknown
): z.infer<TSchema> {
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    throw new AiProxyError(
      'INVALID_AI_RESPONSE',
      'Gemini returned an unexpected JSON structure that failed schema validation.',
      getAiErrorHint('INVALID_AI_RESPONSE')
    )
  }
  return parsed.data
}

export async function getAiStatus(): Promise<AiStatusResponse> {
  return invokeGeminiProxyRaw<AiStatusResponse>({ action: 'get_status' })
}

export async function saveGeminiApiKey(apiKey: string): Promise<{ settings: UserAiSettings }> {
  const cleaned = apiKey.trim()
  if (cleaned.length < 20 || /\s/.test(cleaned)) {
    throw new AiProxyError(
      'INVALID_API_KEY',
      'Enter a valid Gemini API key (at least 20 characters with no whitespace).'
    )
  }
  return invokeGeminiProxyRaw<{ settings: UserAiSettings }>({
    action: 'save_key',
    apiKey: cleaned,
  })
}

export async function removeGeminiApiKey(): Promise<{ settings: UserAiSettings }> {
  return invokeGeminiProxyRaw<{ settings: UserAiSettings }>({ action: 'remove_key' })
}

export async function listGeminiModels(): Promise<{ models: GeminiModelOption[] }> {
  return invokeGeminiProxyRaw<{ models: GeminiModelOption[] }>({ action: 'list_models' })
}

export async function testGeminiConnection(modelId?: string): Promise<{
  ok: boolean
  settings: UserAiSettings
}> {
  return invokeGeminiProxyRaw<{ ok: boolean; settings: UserAiSettings }>({
    action: 'test_connection',
    ...(modelId ? { modelId } : {}),
  })
}

export async function updateAiPreferences(
  userId: string,
  updates: {
    ai_enabled?: boolean
    model_id?: string
    temperature?: number
    max_output_tokens?: number
    response_style?: string
    custom_instructions?: string
  }
): Promise<UserAiSettings> {
  const { data, error } = await supabase
    .from('user_ai_settings')
    .upsert(
      {
        user_id: userId,
        ...updates,
      },
      { onConflict: 'user_id' }
    )
    .select('*')
    .single()

  if (error) throw error
  return data
}

export async function listCoachMessages(userId: string): Promise<AiCoachMessageRow[]> {
  const { data, error } = await supabase
    .from('ai_coach_messages')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(100)

  if (error) throw error
  return data ?? []
}

export async function clearCoachHistory(userId: string): Promise<void> {
  const { error } = await supabase.from('ai_coach_messages').delete().eq('user_id', userId)
  if (error) throw error
}

export async function sendCoachMessage(params: {
  userId: string
  message: string
  history: Array<{ role: 'user' | 'assistant'; content: string }>
}): Promise<{
  parsed: CoachResponse
  modelId: string
}> {
  const res = await invokeGeminiProxyRaw<{ data: unknown; modelId: string }>({
    action: 'coach_chat',
    message: params.message,
    history: params.history.slice(-8),
  })

  const parsed = validateStructuredPayload(CoachResponseSchema, res.data)

  // Save user prompt and verified assistant answer after Gemini succeeds
  const { error: msgErr } = await supabase.from('ai_coach_messages').insert([
    {
      user_id: params.userId,
      role: 'user',
      content: params.message,
      model_id: res.modelId || '',
      structured_payload: null,
    },
    {
      user_id: params.userId,
      role: 'assistant',
      content: parsed.answer,
      model_id: res.modelId || '',
      structured_payload: parsed as unknown as Json,
    },
  ])
  if (msgErr) throw msgErr

  return { parsed, modelId: res.modelId }
}

export async function runWorkoutAnalysis(workoutId?: string): Promise<{
  data: WorkoutAnalysis
  modelId: string
}> {
  const res = await invokeGeminiProxyRaw<{ data: unknown; modelId: string }>({
    action: 'workout_analysis',
    ...(workoutId ? { workoutId } : {}),
  })
  return {
    data: validateStructuredPayload(WorkoutAnalysisSchema, res.data),
    modelId: res.modelId,
  }
}

export async function runNutritionAnalysis(logDate?: string): Promise<{
  data: NutritionAnalysis
  modelId: string
}> {
  const res = await invokeGeminiProxyRaw<{ data: unknown; modelId: string }>({
    action: 'nutrition_analysis',
    ...(logDate ? { logDate } : {}),
  })
  return {
    data: validateStructuredPayload(NutritionAnalysisSchema, res.data),
    modelId: res.modelId,
  }
}

export async function parseNaturalLanguageFood(
  text: string,
  defaultCategory = 'Lunch'
): Promise<{
  data: NlFoodResult
  modelId: string
}> {
  const res = await invokeGeminiProxyRaw<{ data: unknown; modelId: string }>({
    action: 'nl_food',
    text,
    defaultCategory,
  })
  return {
    data: validateStructuredPayload(NlFoodResultSchema, res.data),
    modelId: res.modelId,
  }
}

export async function parseNaturalLanguageWorkout(text: string): Promise<{
  data: NlWorkoutResult
  modelId: string
}> {
  const res = await invokeGeminiProxyRaw<{ data: unknown; modelId: string }>({
    action: 'nl_workout',
    text,
  })
  return {
    data: validateStructuredPayload(NlWorkoutResultSchema, res.data),
    modelId: res.modelId,
  }
}

export async function generateWeeklyReport(): Promise<{
  data: WeeklyReport
  report: AiWeeklyReportRow
  modelId: string
}> {
  const res = await invokeGeminiProxyRaw<{
    data: unknown
    report: AiWeeklyReportRow
    modelId: string
  }>({
    action: 'weekly_report',
  })
  return {
    data: validateStructuredPayload(WeeklyReportSchema, res.data),
    report: res.report,
    modelId: res.modelId,
  }
}

export async function listWeeklyReports(userId: string): Promise<AiWeeklyReportRow[]> {
  const { data, error } = await supabase
    .from('ai_weekly_reports')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(12)

  if (error) throw error
  return data ?? []
}

export function normalizeMuscleSlug(raw: string): string {
  const clean = raw.toLowerCase().trim()
  const known = [
    'chest',
    'back',
    'shoulders',
    'biceps',
    'triceps',
    'quads',
    'hamstrings',
    'glutes',
    'calves',
    'abs',
    'forearms',
    'cardio',
  ]
  if (known.includes(clean)) return clean
  if (clean.includes('pec')) return 'chest'
  if (clean.includes('lat') || clean.includes('row')) return 'back'
  if (clean.includes('delt')) return 'shoulders'
  if (clean.includes('quad') || clean.includes('leg')) return 'quads'
  if (clean.includes('ham')) return 'hamstrings'
  if (clean.includes('glute')) return 'glutes'
  if (clean.includes('core') || clean.includes('ab')) return 'abs'
  return 'chest'
}

export function findBestCatalogMatch(
  exerciseName: string,
  catalog: Array<Pick<Tables<'exercises'>, 'id' | 'name' | 'primary_muscle'>>
): Pick<Tables<'exercises'>, 'id' | 'name' | 'primary_muscle'> | null {
  const target = exerciseName.toLowerCase().trim()
  if (!target) return null

  const exact = catalog.find((e) => e.name.toLowerCase() === target)
  if (exact) return exact

  const includes = catalog.find(
    (e) => e.name.toLowerCase().includes(target) || target.includes(e.name.toLowerCase())
  )
  return includes ?? null
}

/**
 * Applies a confirmed AI-suggested workout plan strictly as a NEW workout template.
 * Never overwrites any existing user workout templates or splits.
 */
export async function applySuggestedPlanAsTemplate(params: {
  userId: string
  plan: SuggestedPlan
  exerciseOverrides: Array<{
    exerciseName: string
    primaryMuscle: string
    selectedExerciseId: string | null
    createIfMissing: boolean
    targetSets: number
    targetRepsMin: number
    targetRepsMax: number
    restSeconds: number
    notes: string
  }>
}): Promise<{ templateId: string; templateName: string; createdExercisesCount: number }> {
  const { data: template, error: tplErr } = await supabase
    .from('workout_templates')
    .insert({
      user_id: params.userId,
      name: params.plan.name.trim() || 'AI Suggested Workout',
      description: params.plan.description,
      estimated_duration_min: params.plan.estimatedDurationMin,
      notes: 'Created from AI Coach / Analysis suggestion after user confirmation.',
    })
    .select('id, name')
    .single()

  if (tplErr || !template) throw tplErr ?? new Error('Failed to create workout template.')

  let createdExercisesCount = 0
  const templateExercises: Array<{
    user_id: string
    template_id: string
    exercise_id: string
    sort_order: number
    target_sets: number
    target_reps_min: number
    target_reps_max: number
    rest_seconds: number
    notes: string
  }> = []

  for (let i = 0; i < params.exerciseOverrides.length; i++) {
    const item = params.exerciseOverrides[i]
    let exerciseId = item.selectedExerciseId

    if (!exerciseId && item.createIfMissing) {
      const { data: createdEx, error: exErr } = await supabase
        .from('exercises')
        .insert({
          user_id: params.userId,
          name: item.exerciseName.trim(),
          primary_muscle: normalizeMuscleSlug(item.primaryMuscle),
          equipment: 'other',
          exercise_type: 'strength',
          is_compound: true,
          instructions: 'Added while confirming AI workout suggestion.',
        })
        .select('id')
        .single()
      if (exErr || !createdEx) throw exErr ?? new Error(`Failed to create exercise "${item.exerciseName}".`)
      exerciseId = createdEx.id
      createdExercisesCount++
    }

    if (!exerciseId) {
      throw new Error(`Select an existing exercise or opt to create "${item.exerciseName}".`)
    }

    templateExercises.push({
      user_id: params.userId,
      template_id: template.id,
      exercise_id: exerciseId,
      sort_order: i + 1,
      target_sets: item.targetSets,
      target_reps_min: Math.min(item.targetRepsMin, item.targetRepsMax),
      target_reps_max: Math.max(item.targetRepsMin, item.targetRepsMax),
      rest_seconds: item.restSeconds,
      notes: item.notes,
    })
  }

  if (templateExercises.length > 0) {
    const { error: wteErr } = await supabase
      .from('workout_template_exercises')
      .insert(templateExercises)
    if (wteErr) throw wteErr
  }

  return {
    templateId: template.id,
    templateName: template.name,
    createdExercisesCount,
  }
}

export function formatAiEstimatedFoodName(rawName: string): string {
  const trimmed = rawName.trim()
  return /\(AI Estimate\)$/i.test(trimmed) ? trimmed : `${trimmed} (AI Estimate)`
}

/**
 * Inserts confirmed AI-estimated food items into food_logs, explicitly labeled as AI estimates
 * with food_id = null so they remain clearly distinguishable from verified database entries.
 */
export async function saveConfirmedNlFoodItems(params: {
  userId: string
  logDate: string
  items: NlFoodItem[]
}): Promise<{ insertedCount: number }> {
  if (params.items.length === 0) {
    throw new Error('Select at least one food item to log.')
  }

  const rows = params.items.map((item) => ({
    user_id: params.userId,
    log_date: params.logDate,
    meal_category: item.meal_category,
    food_id: null,
    meal_id: null,
    food_name_snapshot: formatAiEstimatedFoodName(item.name),
    quantity: item.quantity,
    serving_size: item.serving_size,
    serving_unit: item.serving_unit,
    calories: Math.round(item.calories),
    protein_g: Math.round(item.protein_g * 10) / 10,
    carbs_g: Math.round(item.carbs_g * 10) / 10,
    fats_g: Math.round(item.fats_g * 10) / 10,
    fiber_g: Math.round(item.fiber_g * 10) / 10,
  }))

  const { error } = await supabase.from('food_logs').insert(rows)
  if (error) throw error

  return { insertedCount: rows.length }
}

/**
 * Inserts a confirmed natural-language workout log into workouts, workout_exercises,
 * and workout_sets, then runs complete_workout_with_prs so volume and PRs update properly.
 */
export async function saveConfirmedNlWorkout(params: {
  userId: string
  workoutDate: string
  title: string
  notes: string
  exercises: Array<{
    exerciseId: string | null
    exerciseName: string
    primaryMuscle: string
    sets: Array<{
      set_type: 'working' | 'warmup' | 'dropset' | 'failure'
      weight_kg: number
      reps: number
      rpe: number | null
      rir: number | null
    }>
  }>
}): Promise<{
  workoutId: string
  newPRs: Tables<'personal_records'>[]
}> {
  if (params.exercises.length === 0) {
    throw new Error('Add at least one exercise before saving.')
  }

  const unmapped = params.exercises.find((e) => !e.exerciseId)
  if (unmapped) {
    throw new Error(
      `Map "${unmapped.exerciseName}" to an exercise in your library before saving so PR tracking works accurately.`
    )
  }

  const nowIso = new Date().toISOString()
  const { data: workout, error: wErr } = await supabase
    .from('workouts')
    .insert({
      user_id: params.userId,
      title: params.title.trim() || 'Logged Workout',
      workout_date: params.workoutDate,
      status: 'in_progress',
      started_at: nowIso,
      notes: params.notes,
    })
    .select('id')
    .single()

  if (wErr || !workout) throw wErr ?? new Error('Failed to create workout record.')

  for (let i = 0; i < params.exercises.length; i++) {
    const ex = params.exercises[i]
    const workingSets = ex.sets.filter((s) => s.set_type !== 'warmup')

    const { data: we, error: weErr } = await supabase
      .from('workout_exercises')
      .insert({
        user_id: params.userId,
        workout_id: workout.id,
        exercise_id: ex.exerciseId,
        exercise_name_snapshot: ex.exerciseName,
        primary_muscle_snapshot: normalizeMuscleSlug(ex.primaryMuscle),
        sort_order: i + 1,
        target_sets: Math.max(1, workingSets.length || ex.sets.length),
      })
      .select('id')
      .single()

    if (weErr || !we) throw weErr ?? new Error(`Failed to add "${ex.exerciseName}".`)

    const setRows = ex.sets.map((s, idx) => ({
      user_id: params.userId,
      workout_id: workout.id,
      workout_exercise_id: we.id,
      set_number: idx + 1,
      set_type: s.set_type,
      weight_kg: Math.max(0, Number(s.weight_kg) || 0),
      reps: Math.max(0, Math.round(Number(s.reps) || 0)),
      rpe: s.rpe,
      rir: s.rir,
      is_completed: true,
      completed_at: nowIso,
    }))

    if (setRows.length > 0) {
      const { error: wsErr } = await supabase.from('workout_sets').insert(setRows)
      if (wsErr) throw wsErr
    }
  }

  const estDurationSec = Math.max(
    900,
    params.exercises.reduce((sum, ex) => sum + ex.sets.length * 180, 0)
  )

  const { data: prs, error: prErr } = await supabase.rpc('complete_workout_with_prs', {
    p_workout_id: workout.id,
    p_duration_seconds: estDurationSec,
    p_notes: params.notes,
  })
  if (prErr) throw prErr

  return {
    workoutId: workout.id,
    newPRs: prs ?? [],
  }
}
