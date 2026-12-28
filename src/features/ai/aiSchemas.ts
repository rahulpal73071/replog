import { z } from 'zod'

export const AI_RESPONSE_STYLES = [
  { value: 'concise', label: 'Concise', description: 'Crisp bullet points, minimal prose' },
  { value: 'balanced', label: 'Balanced', description: 'Clear, practical, evidence-based guidance' },
  { value: 'detailed', label: 'Detailed', description: 'Deep biomechanical & nutritional breakdown' },
  { value: 'strict_coach', label: 'Strict Coach', description: 'Direct accountability & disciplined focus' },
] as const

export type AiResponseStyle = (typeof AI_RESPONSE_STYLES)[number]['value']

export const FITNESS_GOAL_OPTIONS = [
  { value: 'fat_loss', label: 'Fat Loss / Cutting' },
  { value: 'muscle_gain', label: 'Muscle Gain / Hypertrophy' },
  { value: 'strength', label: 'Strength Performance' },
  { value: 'recomposition', label: 'Body Recomposition' },
  { value: 'maintenance', label: 'Maintenance & General Health' },
] as const

export type FitnessGoalValue = (typeof FITNESS_GOAL_OPTIONS)[number]['value']

export const FALLBACK_GEMINI_MODELS = [
  { id: 'gemini-flash-lite-latest', displayName: 'Gemini Flash-Lite Latest', description: 'Reliable, low-latency structured JSON (recommended default)' },
  { id: 'gemini-3.1-flash-lite', displayName: 'Gemini 3.1 Flash-Lite', description: 'Fast lightweight structured coaching' },
  { id: 'gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash-Lite', description: 'Latest-gen lightweight Flash-Lite model' },
  { id: 'gemini-flash-latest', displayName: 'Gemini Flash Latest', description: 'Balanced reasoning & comprehensive analysis' },
] as const

export const COACH_STARTER_PROMPTS = [
  'Analyze my current progress.',
  'Am I following progressive overload?',
  'Analyze my weekly nutrition.',
  'Review my workout split.',
  'What should I improve next week?',
  'Why has my weight stopped decreasing?',
  'Analyze my strength progression.',
  'Suggest my next workout.',
] as const

export const SuggestedPlanExerciseSchema = z.object({
  exerciseName: z.string().min(1),
  primaryMuscle: z.string().min(1),
  targetSets: z.coerce.number().int().min(1).max(20),
  targetRepsMin: z.coerce.number().int().min(1).max(100),
  targetRepsMax: z.coerce.number().int().min(1).max(100),
  restSeconds: z.coerce.number().int().min(10).max(600),
  notes: z.string().catch(''),
})

export const SuggestedPlanSchema = z.object({
  name: z.string().min(1),
  description: z.string().catch(''),
  estimatedDurationMin: z.coerce.number().int().min(5).max(300).catch(55),
  exercises: z.array(SuggestedPlanExerciseSchema).min(1),
})

export const CoachResponseSchema = z.object({
  answer: z.string().min(1),
  keyTakeaways: z.array(z.string()).catch([]),
  suggestedPlan: SuggestedPlanSchema.nullable().optional().default(null),
})

export const WorkoutAnalysisSchema = z.object({
  summary: z.string().min(1),
  sessionComparison: z.string().min(1),
  stalledExercises: z.array(z.string()).catch([]),
  volumeAssessment: z.string().min(1),
  muscleVolumeGaps: z.array(z.string()).catch([]),
  substitutions: z
    .array(
      z.object({
        currentExercise: z.string(),
        suggestedAlternative: z.string(),
        reason: z.string(),
      })
    )
    .catch([]),
  nextSessionTargets: z
    .array(
      z.object({
        exercise: z.string(),
        target: z.string(),
      })
    )
    .catch([]),
  suggestedPlan: SuggestedPlanSchema.nullable().optional().default(null),
})

export const NutritionAnalysisSchema = z.object({
  dailyAssessment: z.string().min(1),
  proteinAssessment: z.string().min(1),
  macroBalance: z.string().min(1),
  loggingConsistency: z.string().min(1),
  indianHighProteinSuggestions: z.array(z.string()).catch([]),
  remainingMacroMeals: z.array(z.string()).catch([]),
})

export const NlFoodItemSchema = z.object({
  name: z.string().min(1),
  quantity: z.coerce.number().positive(),
  serving_size: z.coerce.number().nonnegative(),
  serving_unit: z.string().min(1),
  calories: z.coerce.number().nonnegative(),
  protein_g: z.coerce.number().nonnegative(),
  carbs_g: z.coerce.number().nonnegative(),
  fats_g: z.coerce.number().nonnegative(),
  fiber_g: z.coerce.number().nonnegative().catch(0),
  meal_category: z.string().min(1).catch('Lunch'),
  confidence_note: z.string().catch('AI estimate — verify against nutrition label when exact tracking matters.'),
})

export const NlFoodResultSchema = z.object({
  items: z.array(NlFoodItemSchema).min(1),
  estimate_disclaimer: z
    .string()
    .catch('Nutritional values are AI estimates based on standard portions and differ from verified database entries.'),
})

export const NlWorkoutSetSchema = z.object({
  set_type: z.enum(['working', 'warmup', 'dropset', 'failure']).catch('working'),
  weight_kg: z.coerce.number().nonnegative(),
  reps: z.coerce.number().int().nonnegative(),
  rpe: z.coerce.number().nullable().optional().default(null),
  rir: z.coerce.number().int().nullable().optional().default(null),
})

export const NlWorkoutExerciseSchema = z.object({
  matched_exercise_id: z.string().nullable().optional().default(null),
  exercise_name: z.string().min(1),
  primary_muscle: z.string().min(1).catch('chest'),
  sets: z.array(NlWorkoutSetSchema).min(1),
})

export const NlWorkoutResultSchema = z.object({
  title: z.string().min(1).catch('Quick Workout'),
  notes: z.string().catch(''),
  exercises: z.array(NlWorkoutExerciseSchema).min(1),
  warnings: z.array(z.string()).catch([]),
})

export const WeeklyReportSchema = z.object({
  headline: z.string().min(1),
  bodyweightTrendSummary: z.string().min(1),
  nutritionSummary: z.string().min(1),
  trainingSummary: z.string().min(1),
  biggestImprovement: z.string().min(1),
  areasNeedingAttention: z.array(z.string()).catch([]),
  nextWeekFocus: z.array(z.string()).catch([]),
})

export const WeeklyStatsSnapshotSchema = z.object({
  workouts_completed: z.coerce.number().catch(0),
  weekly_workout_target: z.coerce.number().catch(4),
  adherence_pct: z.coerce.number().catch(0),
  total_volume_kg: z.coerce.number().catch(0),
  muscle_sets_7d: z.record(z.string(), z.coerce.number()).catch({}),
  avg_daily_calories: z.coerce.number().nullable().catch(null),
  avg_daily_protein_g: z.coerce.number().nullable().catch(null),
  nutrition_days_logged: z.coerce.number().catch(0),
  new_prs_count: z.coerce.number().catch(0),
  new_prs: z
    .array(
      z.object({
        exercise: z.string(),
        type: z.string(),
        value: z.coerce.number(),
      })
    )
    .catch([]),
  latest_weight_kg: z.coerce.number().nullable().catch(null),
  weight_delta_recent_kg: z.coerce.number().nullable().catch(null),
})

export type SuggestedPlanExercise = z.infer<typeof SuggestedPlanExerciseSchema>
export type SuggestedPlan = z.infer<typeof SuggestedPlanSchema>
export type CoachResponse = z.infer<typeof CoachResponseSchema>
export type WorkoutAnalysis = z.infer<typeof WorkoutAnalysisSchema>
export type NutritionAnalysis = z.infer<typeof NutritionAnalysisSchema>
export type NlFoodItem = z.infer<typeof NlFoodItemSchema>
export type NlFoodResult = z.infer<typeof NlFoodResultSchema>
export type NlWorkoutSet = z.infer<typeof NlWorkoutSetSchema>
export type NlWorkoutExercise = z.infer<typeof NlWorkoutExerciseSchema>
export type NlWorkoutResult = z.infer<typeof NlWorkoutResultSchema>
export type WeeklyReport = z.infer<typeof WeeklyReportSchema>
export type WeeklyStatsSnapshot = z.infer<typeof WeeklyStatsSnapshotSchema>

export type AiErrorCode =
  | 'INVALID_API_KEY'
  | 'NO_API_KEY'
  | 'MISSING_ENCRYPTION_SECRET'
  | 'DECRYPT_FAILED'
  | 'RATE_LIMIT'
  | 'DAILY_QUOTA_EXCEEDED'
  | 'INSUFFICIENT_QUOTA'
  | 'MODEL_UNAVAILABLE'
  | 'NETWORK_ERROR'
  | 'INVALID_AI_RESPONSE'
  | 'AI_DISABLED'
  | 'UNAUTHORIZED'
  | 'GEMINI_UPSTREAM_ERROR'
  | 'AI_ERROR'

export class AiProxyError extends Error {
  readonly code: AiErrorCode | string
  readonly hint: string

  constructor(code: AiErrorCode | string, message: string, hint?: string) {
    super(message)
    this.name = 'AiProxyError'
    this.code = code
    this.hint = hint ?? getAiErrorHint(code)
  }
}

export function getAiErrorHint(code: string): string {
  switch (code) {
    case 'INVALID_API_KEY':
      return 'Open AI Settings and verify or replace your Gemini API key.'
    case 'NO_API_KEY':
      return 'Configure your personal Gemini API key in AI Settings to enable this feature.'
    case 'MISSING_ENCRYPTION_SECRET':
      return 'Server encryption secret (GEMINI_KEY_ENCRYPTION_SECRET) must be added in Supabase Edge Function Secrets before keys can be stored.'
    case 'DECRYPT_FAILED':
      return 'Your saved key could not be decrypted. Remove and re-save it in AI Settings.'
    case 'RATE_LIMIT':
      return 'Wait 15–30 seconds and retry your request.'
    case 'DAILY_QUOTA_EXCEEDED':
      return 'Daily safety request limit reached. Try again tomorrow.'
    case 'INSUFFICIENT_QUOTA':
      return 'Your Google Gemini key quota or billing allowance is exhausted.'
    case 'MODEL_UNAVAILABLE':
      return 'Switch to another model (such as gemini-flash-lite-latest) in AI Settings.'
    case 'NETWORK_ERROR':
      return 'Check your internet connection or try again shortly.'
    case 'INVALID_AI_RESPONSE':
      return 'Gemini returned a malformed structured response. Retry or pick a newer model in AI Settings.'
    case 'AI_DISABLED':
      return 'Turn on "Enable AI Assistant" in AI Settings to run AI features.'
    case 'UNAUTHORIZED':
      return 'Please sign in again to authenticate your AI request.'
    default:
      return 'Check AI Settings or try running Test Connection.'
  }
}
