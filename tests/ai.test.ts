import { describe, expect, it } from 'vitest'
import {
  AiProxyError,
  CoachResponseSchema,
  getAiErrorHint,
  NlFoodResultSchema,
  NlWorkoutResultSchema,
  NutritionAnalysisSchema,
  WeeklyReportSchema,
  WeeklyStatsSnapshotSchema,
  WorkoutAnalysisSchema,
} from '../src/features/ai/aiSchemas'
import {
  findBestCatalogMatch,
  formatAiEstimatedFoodName,
  normalizeMuscleSlug,
} from '../src/features/ai/aiService'

describe('REPLOG AI Zod Schemas & Validation', () => {
  it('validates CoachResponse with optional suggestedPlan', () => {
    const valid = CoachResponseSchema.parse({
      answer: 'Your bench press 1RM climbed 5 kg over the past 3 weeks.',
      keyTakeaways: ['Keep bench volume steady', 'Add 2.5 kg next chest day'],
      suggestedPlan: {
        name: 'Upper Push Focus',
        description: 'Strength + hypertrophy upper press day',
        estimatedDurationMin: 55,
        exercises: [
          {
            exerciseName: 'Barbell Bench Press',
            primaryMuscle: 'chest',
            targetSets: 4,
            targetRepsMin: 6,
            targetRepsMax: 8,
            restSeconds: 150,
            notes: 'Control eccentric',
          },
        ],
      },
    })

    expect(valid.answer).toContain('1RM')
    expect(valid.suggestedPlan?.exercises).toHaveLength(1)
  })

  it('rejects malformed CoachResponse missing required answer', () => {
    const res = CoachResponseSchema.safeParse({
      keyTakeaways: ['only takeaway'],
    })
    expect(res.success).toBe(false)
  })

  it('validates WorkoutAnalysis including substitutions and targets', () => {
    const parsed = WorkoutAnalysisSchema.parse({
      summary: 'Strong upper-body stimulus with slight shoulder lag.',
      sessionComparison: 'Total volume +420 kg vs last Thursday.',
      stalledExercises: ['Overhead Press'],
      volumeAssessment: '14 working sets for chest is productive.',
      muscleVolumeGaps: ['calves', 'rear delts'],
      substitutions: [
        {
          currentExercise: 'Dumbbell Lateral Raise',
          suggestedAlternative: 'Cable Lateral Raise',
          reason: 'Better tension curve at lengthened range',
        },
      ],
      nextSessionTargets: [
        { exercise: 'Barbell Bench Press', target: '82.5 kg × 3×6-8' },
      ],
      suggestedPlan: null,
    })

    expect(parsed.stalledExercises).toEqual(['Overhead Press'])
    expect(parsed.substitutions[0].suggestedAlternative).toBe('Cable Lateral Raise')
  })

  it('validates NutritionAnalysis and Indian food recommendations', () => {
    const parsed = NutritionAnalysisSchema.parse({
      dailyAssessment: 'Calories are 180 kcal under your fat-loss target.',
      proteinAssessment: 'Protein averaged 142g vs 160g goal (89%).',
      macroBalance: 'Fats at 28%, carbs at 45%.',
      loggingConsistency: 'Logged 12 of last 14 days.',
      indianHighProteinSuggestions: ['150g grilled paneer bhurji', '50g boiled soya chunks'],
      remainingMacroMeals: ['1 scoop whey + 200 ml skimmed milk (~29g protein)'],
    })

    expect(parsed.indianHighProteinSuggestions).toHaveLength(2)
  })

  it('validates natural-language food parsing result', () => {
    const parsed = NlFoodResultSchema.parse({
      items: [
        {
          name: 'Boiled Eggs',
          quantity: 3,
          serving_size: 50,
          serving_unit: 'g',
          calories: 215,
          protein_g: 18.9,
          carbs_g: 1.5,
          fats_g: 14.5,
          fiber_g: 0,
          meal_category: 'Breakfast',
          confidence_note: 'Standard large eggs estimate',
        },
        {
          name: 'Whole Wheat Roti',
          quantity: 2,
          serving_size: 40,
          serving_unit: 'g',
          calories: 210,
          protein_g: 6.4,
          carbs_g: 42,
          fats_g: 1.2,
          fiber_g: 5.2,
          meal_category: 'Lunch',
          confidence_note: 'Medium homemade phulka without ghee',
        },
      ],
      estimate_disclaimer: 'AI estimated values only.',
    })

    expect(parsed.items).toHaveLength(2)
    expect(parsed.items[0].protein_g).toBe(18.9)
  })

  it('validates natural-language workout parsing and rejects empty exercise lists', () => {
    const valid = NlWorkoutResultSchema.parse({
      title: 'Chest & Incline Press',
      notes: 'Parsed from text',
      exercises: [
        {
          matched_exercise_id: null,
          exercise_name: 'Barbell Bench Press',
          primary_muscle: 'chest',
          sets: [
            { set_type: 'working', weight_kg: 50, reps: 10, rpe: 8, rir: null },
            { set_type: 'working', weight_kg: 50, reps: 10, rpe: null, rir: 2 },
          ],
        },
      ],
      warnings: [],
    })

    expect(valid.exercises[0].sets).toHaveLength(2)
    expect(NlWorkoutResultSchema.safeParse({ title: 'Empty', notes: '', exercises: [], warnings: [] }).success).toBe(false)
  })

  it('validates WeeklyReport & WeeklyStatsSnapshot', () => {
    const report = WeeklyReportSchema.parse({
      headline: 'Consistent 4-session week with a Bench PR',
      bodyweightTrendSummary: 'Bodyweight steady at 75.2 kg (-0.3 kg over 7d).',
      nutritionSummary: 'Averaged 2,210 kcal and 154g protein across 6 logged days.',
      trainingSummary: 'Completed 4 workouts totaling 18,400 kg.',
      biggestImprovement: 'Barbell Bench Press e1RM reached 102 kg.',
      areasNeedingAttention: ['Hamstring set volume was only 4 sets'],
      nextWeekFocus: ['Hit 160g protein on weekends', 'Add Romanian Deadlifts'],
    })

    const snap = WeeklyStatsSnapshotSchema.parse({
      workouts_completed: 4,
      weekly_workout_target: 4,
      adherence_pct: 100,
      total_volume_kg: 18400,
      muscle_sets_7d: { chest: 12, back: 14 },
      avg_daily_calories: 2210,
      avg_daily_protein_g: 154,
      nutrition_days_logged: 6,
      new_prs_count: 1,
      new_prs: [{ exercise: 'Barbell Bench Press', type: 'estimated_1rm', value: 102 }],
      latest_weight_kg: 75.2,
      weight_delta_recent_kg: -0.3,
    })

    expect(report.nextWeekFocus).toHaveLength(2)
    expect(snap.adherence_pct).toBe(100)
  })
})

describe('AI Error Handling & Transformation Helpers', () => {
  it('maps error codes to helpful remediation hints', () => {
    const codes = [
      'INVALID_API_KEY',
      'NO_API_KEY',
      'MISSING_ENCRYPTION_SECRET',
      'DECRYPT_FAILED',
      'RATE_LIMIT',
      'DAILY_QUOTA_EXCEEDED',
      'INSUFFICIENT_QUOTA',
      'MODEL_UNAVAILABLE',
      'NETWORK_ERROR',
      'INVALID_AI_RESPONSE',
      'AI_DISABLED',
      'UNAUTHORIZED',
    ]

    for (const code of codes) {
      const err = new AiProxyError(code, `Test error for ${code}`)
      expect(err.code).toBe(code)
      expect(err.hint.length).toBeGreaterThan(15)
      expect(getAiErrorHint(code)).toBe(err.hint)
    }
  })

  it('clearly tags AI-estimated food entries and prevents duplicate suffixing', () => {
    expect(formatAiEstimatedFoodName('Boiled Eggs')).toBe('Boiled Eggs (AI Estimate)')
    expect(formatAiEstimatedFoodName('Boiled Eggs (AI Estimate)')).toBe('Boiled Eggs (AI Estimate)')
  })

  it('matches catalog exercises accurately and normalizes muscle slugs', () => {
    const catalog = [
      { id: 'ex-1', name: 'Barbell Bench Press', primary_muscle: 'chest' },
      { id: 'ex-2', name: 'Incline Dumbbell Press', primary_muscle: 'chest' },
      { id: 'ex-3', name: 'Lat Pulldown', primary_muscle: 'back' },
    ]

    expect(findBestCatalogMatch('barbell bench press', catalog)?.id).toBe('ex-1')
    expect(findBestCatalogMatch('Incline Dumbbell', catalog)?.id).toBe('ex-2')
    expect(findBestCatalogMatch('Unknown Martian Fly', catalog)).toBeNull()

    expect(normalizeMuscleSlug('Pectorals')).toBe('chest')
    expect(normalizeMuscleSlug('Lats / Upper Back')).toBe('back')
    expect(normalizeMuscleSlug('Core')).toBe('abs')
    expect(normalizeMuscleSlug('biceps')).toBe('biceps')
  })
})

describe('Server Encryption & Masking Contract (Web Crypto AES-256-GCM)', () => {
  async function testRoundTrip(plaintext: string, secret: string) {
    const enc = new TextEncoder()
    const dec = new TextDecoder()
    const digest = await crypto.subtle.digest('SHA-256', enc.encode(secret))
    const key = await crypto.subtle.importKey('raw', digest, { name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ])
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plaintext))
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct)
    return { ctBytes: new Uint8Array(ct), decryptedText: dec.decode(decrypted) }
  }

  it('encrypts with random IVs and decrypts back identically while masking output', async () => {
    const apiKey = 'AIzaSyTestFakeKeyReplogSecurityCheck9988'
    const secret = 'replog-super-secret-32-char-passphrase!!'

    const run1 = await testRoundTrip(apiKey, secret)
    const run2 = await testRoundTrip(apiKey, secret)

    const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))

    expect(run1.decryptedText).toBe(apiKey)
    expect(run2.decryptedText).toBe(apiKey)
    expect(toB64(run1.ctBytes)).not.toBe(toB64(run2.ctBytes))

    const masked = `${apiKey.slice(0, 4)}••••••••${apiKey.slice(-4)}`
    expect(masked).toBe('AIza••••••••9988')
    expect(masked).not.toContain('TestFakeKey')
  })
})
