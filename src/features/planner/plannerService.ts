import { format, startOfISOWeek } from 'date-fns'
import { supabase } from '@/lib/supabase'
import type { Tables } from '@/types/database'

export type SplitType = 'ppl' | 'upper_lower' | 'arnold' | 'bro' | 'custom'

export const SPLIT_TYPE_LABELS: Record<SplitType, string> = {
  ppl: 'Push / Pull / Legs (PPL)',
  upper_lower: 'Upper / Lower',
  arnold: 'Arnold Split',
  bro: 'Bro Split',
  custom: 'Custom Split',
}

export const WEEKDAYS = [
  { dayOfWeek: 0, label: 'Monday', short: 'Mon' },
  { dayOfWeek: 1, label: 'Tuesday', short: 'Tue' },
  { dayOfWeek: 2, label: 'Wednesday', short: 'Wed' },
  { dayOfWeek: 3, label: 'Thursday', short: 'Thu' },
  { dayOfWeek: 4, label: 'Friday', short: 'Fri' },
  { dayOfWeek: 5, label: 'Saturday', short: 'Sat' },
  { dayOfWeek: 6, label: 'Sunday', short: 'Sun' },
] as const

export interface TemplateExerciseJoined extends Tables<'workout_template_exercises'> {
  exercises: Pick<Tables<'exercises'>, 'id' | 'name' | 'primary_muscle' | 'equipment' | 'is_compound'> | null
}

export interface WorkoutTemplateWithExercises extends Tables<'workout_templates'> {
  workout_template_exercises: TemplateExerciseJoined[]
}

export function getMondayIso(date: Date): string {
  return format(startOfISOWeek(date), 'yyyy-MM-dd')
}

export async function fetchSplits(userId: string) {
  const { data, error } = await supabase
    .from('workout_splits')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function fetchTemplatesWithExercises(userId: string): Promise<WorkoutTemplateWithExercises[]> {
  const { data, error } = await supabase
    .from('workout_templates')
    .select(`
      *,
      workout_template_exercises (
        *,
        exercises ( id, name, primary_muscle, equipment, is_compound )
      )
    `)
    .eq('user_id', userId)
    .eq('is_archived', false)
    .order('created_at', { ascending: false })

  if (error) throw error

  return (data as unknown as WorkoutTemplateWithExercises[]).map((tpl) => ({
    ...tpl,
    workout_template_exercises: [...(tpl.workout_template_exercises || [])].sort(
      (a, b) => a.sort_order - b.sort_order
    ),
  }))
}

export async function fetchWeekSchedule(userId: string, weekStartDate: string) {
  const { data, error } = await supabase
    .from('weekly_schedules')
    .select('*')
    .eq('user_id', userId)
    .eq('week_start_date', weekStartDate)
    .order('day_of_week', { ascending: true })
  if (error) throw error
  return data
}

export async function duplicateWeekSchedule(sourceWeekStart: string, targetWeekStart: string) {
  const { data, error } = await supabase.rpc('duplicate_week_schedule', {
    p_source_week: sourceWeekStart,
    p_target_week: targetWeekStart,
  })
  if (error) throw error
  return data
}

export const STARTER_SPLIT_PRESETS: Record<
  Exclude<SplitType, 'custom'>,
  { name: string; description: string; days: { name: string; muscles: string[]; exerciseNames: string[] }[] }
> = {
  ppl: {
    name: 'Push / Pull / Legs (6-Day)',
    description: 'Classic hypertrophy rotation hitting chest/shoulders/triceps, back/biceps, and legs twice weekly.',
    days: [
      {
        name: 'Push A (Chest & Shoulders)',
        muscles: ['Chest', 'Shoulders', 'Triceps'],
        exerciseNames: ['Barbell Bench Press', 'Incline Dumbbell Press', 'Seated Dumbbell Shoulder Press', 'Dumbbell Lateral Raise', 'Cable Tricep Pushdown (Rope)'],
      },
      {
        name: 'Pull A (Back & Biceps)',
        muscles: ['Back', 'Biceps'],
        exerciseNames: ['Barbell Bent-Over Row', 'Lat Pulldown', 'Seated Cable Row', 'Face Pull', 'EZ-Bar Curl', 'Hammer Curl'],
      },
      {
        name: 'Legs A (Quads & Hamstrings)',
        muscles: ['Quads', 'Hamstrings', 'Calves'],
        exerciseNames: ['Barbell Back Squat', 'Romanian Deadlift (Barbell)', '45-Degree Leg Press', 'Seated Leg Curl', 'Standing Calf Raise'],
      },
    ],
  },
  upper_lower: {
    name: 'Upper / Lower (4-Day)',
    description: 'Balanced 4-day strength & hypertrophy split with ample recovery days.',
    days: [
      {
        name: 'Upper Strength',
        muscles: ['Chest', 'Back', 'Shoulders'],
        exerciseNames: ['Barbell Bench Press', 'Barbell Bent-Over Row', 'Overhead Barbell Press', 'Lat Pulldown', 'EZ-Bar Curl', 'Overhead Cable Tricep Extension'],
      },
      {
        name: 'Lower Strength',
        muscles: ['Quads', 'Hamstrings', 'Calves'],
        exerciseNames: ['Barbell Back Squat', 'Romanian Deadlift (Barbell)', 'Bulgarian Split Squat', 'Lying Leg Curl', 'Standing Calf Raise', 'Hanging Leg Raise'],
      },
    ],
  },
  arnold: {
    name: 'Arnold Split',
    description: 'High-volume Chest/Back, Shoulders/Arms, and Legs rotation.',
    days: [
      {
        name: 'Chest & Back',
        muscles: ['Chest', 'Back'],
        exerciseNames: ['Barbell Bench Press', 'Pull-Up', 'Incline Dumbbell Press', 'Seated Cable Row', 'Cable Chest Fly'],
      },
      {
        name: 'Shoulders & Arms',
        muscles: ['Shoulders', 'Biceps', 'Triceps'],
        exerciseNames: ['Arnold Press', 'Dumbbell Lateral Raise', 'Barbell Bicep Curl', 'EZ-Bar Skull Crusher', 'Hammer Curl', 'Cable Tricep Pushdown (Rope)'],
      },
      {
        name: 'Legs & Abs',
        muscles: ['Quads', 'Hamstrings', 'Calves', 'Abs'],
        exerciseNames: ['Barbell Back Squat', 'Romanian Deadlift (Barbell)', 'Leg Extension Machine', 'Seated Leg Curl', 'Standing Calf Raise', 'Cable Rope Crunch'],
      },
    ],
  },
  bro: {
    name: '5-Day Classic Split',
    description: 'Dedicated daily focus for Chest, Back, Shoulders, Legs, and Arms.',
    days: [
      { name: 'Chest Day', muscles: ['Chest'], exerciseNames: ['Barbell Bench Press', 'Incline Dumbbell Press', 'Cable Chest Fly', 'Chest Dip'] },
      { name: 'Back Day', muscles: ['Back'], exerciseNames: ['Barbell Deadlift', 'Pull-Up', 'One-Arm Dumbbell Row', 'Seated Cable Row'] },
      { name: 'Shoulders Day', muscles: ['Shoulders'], exerciseNames: ['Overhead Barbell Press', 'Dumbbell Lateral Raise', 'Face Pull', 'Reverse Pec Deck Fly'] },
      { name: 'Legs Day', muscles: ['Quads', 'Hamstrings', 'Calves'], exerciseNames: ['Barbell Back Squat', 'Romanian Deadlift (Barbell)', '45-Degree Leg Press', 'Standing Calf Raise'] },
      { name: 'Arms Day', muscles: ['Biceps', 'Triceps'], exerciseNames: ['Close-Grip Bench Press', 'EZ-Bar Curl', 'Overhead Cable Tricep Extension', 'Incline Dumbbell Curl', 'Hammer Curl'] },
    ],
  },
}
