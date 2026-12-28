import { useEffect, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bot,
  Download,
  Lock,
  Shield,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import { subDays } from 'date-fns'
import { useAuth } from '@/features/auth/AuthProvider'
import { useTheme, type ThemeMode } from '@/features/theme/ThemeProvider'
import { supabase } from '@/lib/supabase'
import { toIsoDate } from '@/lib/utils'
import {
  cmToDisplay,
  displayToCm,
  displayToKg,
  kgToDisplay,
  lengthUnitLabel,
  mlToDisplay,
  displayToMl,
  waterUnitLabel,
  weightUnitLabel,
  type UnitSystem,
} from '@/lib/fitness/units'
import { FITNESS_GOAL_OPTIONS } from '@/features/ai/aiSchemas'
import { downloadTextFile, parseCsv, serializeToCsv } from '@/lib/fitness/csv'
import { ConfirmDialog, PageHeader } from '@/components/shared/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export function SettingsPage() {
  const { user, profile, preferences, goals, refreshProfileData, signOut } = useAuth()
  const { theme, setTheme } = useTheme()
  const qc = useQueryClient()

  // Profile
  const [displayName, setDisplayName] = useState('')
  const [newPassword, setNewPassword] = useState('')

  // Preferences
  const [unitSystem, setUnitSystem] = useState<UnitSystem>('metric')
  const [defaultRest, setDefaultRest] = useState('90')
  const [autoRest, setAutoRest] = useState(true)
  const [progHints, setProgHints] = useState(true)

  // Goals
  const [caloriesTarget, setCaloriesTarget] = useState('2400')
  const [proteinTarget, setProteinTarget] = useState('160')
  const [carbsTarget, setCarbsTarget] = useState('250')
  const [fatsTarget, setFatsTarget] = useState('75')
  const [fiberTarget, setFiberTarget] = useState('32')
  const [waterTarget, setWaterTarget] = useState('3000')
  const [stepsTarget, setStepsTarget] = useState('8000')
  const [targetWeight, setTargetWeight] = useState('')
  const [weeklyWorkoutTarget, setWeeklyWorkoutTarget] = useState('4')
  const [heightInput, setHeightInput] = useState('')
  const [fitnessGoal, setFitnessGoal] = useState('recomposition')

  const [demoSeedConfirm, setDemoSeedConfirm] = useState(false)
  const [seedingDemo, setSeedingDemo] = useState(false)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    if (profile) setDisplayName(profile.display_name)
  }, [profile])

  useEffect(() => {
    if (preferences) {
      const u = (preferences.unit_system as UnitSystem) || 'metric'
      setUnitSystem(u)
      setDefaultRest(String(preferences.default_rest_seconds))
      setAutoRest(preferences.auto_start_rest_timer)
      setProgHints(preferences.show_progression_hints)
    }
  }, [preferences])

  useEffect(() => {
    if (goals) {
      const u = (preferences?.unit_system as UnitSystem) || 'metric'
      setCaloriesTarget(String(goals.calories_target))
      setProteinTarget(String(goals.protein_g_target))
      setCarbsTarget(String(goals.carbs_g_target))
      setFatsTarget(String(goals.fats_g_target))
      setFiberTarget(String(goals.fiber_g_target))
      setWaterTarget(String(mlToDisplay(goals.water_ml_target, u)))
      setStepsTarget(String(goals.steps_target))
      setTargetWeight(
        goals.target_bodyweight_kg ? String(kgToDisplay(Number(goals.target_bodyweight_kg), u)) : ''
      )
      setWeeklyWorkoutTarget(String(goals.weekly_workout_target))
      setHeightInput(goals.height_cm ? String(cmToDisplay(Number(goals.height_cm), u)) : '')
      setFitnessGoal(goals.fitness_goal || 'recomposition')
    }
  }, [goals, preferences?.unit_system])

  // Household members visible only to 'owner' via RLS policy
  const householdQuery = useQuery({
    queryKey: ['household-members', user?.id, profile?.role],
    enabled: !!user?.id && profile?.role === 'owner',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, email, role, created_at')
        .order('created_at', { ascending: true })
      if (error) throw error
      return data
    },
  })

  const saveProfileMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('profiles')
        .update({ display_name: displayName.trim() })
        .eq('id', user!.id)
      if (error) throw error
    },
    onSuccess: async () => {
      await refreshProfileData()
      toast.success('Profile saved')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const savePreferencesMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('user_preferences')
        .update({
          unit_system: unitSystem,
          theme,
          default_rest_seconds: Math.min(600, Math.max(10, Number(defaultRest) || 90)),
          auto_start_rest_timer: autoRest,
          show_progression_hints: progHints,
        })
        .eq('user_id', user!.id)
      if (error) throw error
    },
    onSuccess: async () => {
      await refreshProfileData()
      toast.success('Preferences saved')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const saveGoalsMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('user_goals')
        .update({
          calories_target: Math.max(800, Number(caloriesTarget) || 2400),
          protein_g_target: Math.max(20, Number(proteinTarget) || 160),
          carbs_g_target: Math.max(0, Number(carbsTarget) || 250),
          fats_g_target: Math.max(10, Number(fatsTarget) || 75),
          fiber_g_target: Math.max(0, Number(fiberTarget) || 32),
          water_ml_target: Math.max(500, displayToMl(Number(waterTarget) || 3000, unitSystem)),
          steps_target: Math.max(500, Number(stepsTarget) || 8000),
          target_bodyweight_kg: targetWeight.trim()
            ? displayToKg(Number(targetWeight), unitSystem)
            : null,
          weekly_workout_target: Math.min(14, Math.max(1, Number(weeklyWorkoutTarget) || 4)),
          height_cm: heightInput.trim()
            ? displayToCm(Number(heightInput), unitSystem)
            : null,
          fitness_goal: fitnessGoal,
        })
        .eq('user_id', user!.id)
      if (error) throw error
    },
    onSuccess: async () => {
      await refreshProfileData()
      qc.invalidateQueries({ queryKey: ['overview-data', user?.id] })
      toast.success('Nutrition & training goals saved')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const handlePasswordUpdate = async () => {
    if (newPassword.length < 8) {
      toast.error('Password must be at least 8 characters')
      return
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) toast.error(error.message)
    else {
      toast.success('Password updated')
      setNewPassword('')
    }
  }

  // CSV Exports
  const exportWorkoutsCsv = async () => {
    setExporting(true)
    try {
      const { data, error } = await supabase
        .from('workouts')
        .select('*')
        .eq('user_id', user!.id)
        .order('workout_date', { ascending: false })
      if (error) throw error
      const csv = serializeToCsv(data ?? [], [
        { key: 'workout_date', header: 'date' },
        { key: 'title', header: 'title' },
        { key: 'status', header: 'status' },
        { key: 'duration_seconds', header: 'duration_seconds' },
        { key: 'total_working_sets', header: 'working_sets' },
        { key: 'total_volume_kg', header: 'total_volume_kg' },
        { key: 'notes', header: 'notes' },
      ])
      downloadTextFile(`replog-workouts-${toIsoDate(new Date())}.csv`, csv)
      toast.success('Workouts CSV exported')
    } finally {
      setExporting(false)
    }
  }

  const exportExerciseHistoryCsv = async () => {
    setExporting(true)
    try {
      const { data, error } = await supabase
        .from('workout_sets')
        .select('set_number, set_type, weight_kg, reps, rpe, rir, is_completed, workout_exercises!inner(exercise_name_snapshot, primary_muscle_snapshot), workouts!inner(workout_date, title)')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
      if (error) throw error

      const flat = (data as unknown as Array<{
        set_number: number
        set_type: string
        weight_kg: number
        reps: number
        rpe: number | null
        rir: number | null
        is_completed: boolean
        workout_exercises: { exercise_name_snapshot: string; primary_muscle_snapshot: string }
        workouts: { workout_date: string; title: string }
      }>).map((r) => ({
        date: r.workouts.workout_date,
        workout_title: r.workouts.title,
        exercise: r.workout_exercises.exercise_name_snapshot,
        muscle: r.workout_exercises.primary_muscle_snapshot,
        set_number: r.set_number,
        set_type: r.set_type,
        weight_kg: r.weight_kg,
        reps: r.reps,
        rpe: r.rpe,
        rir: r.rir,
        completed: r.is_completed,
      }))

      const csv = serializeToCsv(flat, [
        { key: 'date', header: 'date' },
        { key: 'workout_title', header: 'workout_title' },
        { key: 'exercise', header: 'exercise' },
        { key: 'muscle', header: 'muscle' },
        { key: 'set_number', header: 'set_number' },
        { key: 'set_type', header: 'set_type' },
        { key: 'weight_kg', header: 'weight_kg' },
        { key: 'reps', header: 'reps' },
        { key: 'rpe', header: 'rpe' },
        { key: 'rir', header: 'rir' },
        { key: 'completed', header: 'completed' },
      ])
      downloadTextFile(`replog-exercise-history-${toIsoDate(new Date())}.csv`, csv)
      toast.success('Exercise history CSV exported')
    } finally {
      setExporting(false)
    }
  }

  const exportFoodLogsCsv = async () => {
    setExporting(true)
    try {
      const { data, error } = await supabase
        .from('food_logs')
        .select('*')
        .eq('user_id', user!.id)
        .order('log_date', { ascending: false })
      if (error) throw error
      const csv = serializeToCsv(data ?? [], [
        { key: 'log_date', header: 'date' },
        { key: 'meal_category', header: 'meal_category' },
        { key: 'food_name_snapshot', header: 'food_name' },
        { key: 'quantity', header: 'servings' },
        { key: 'serving_size', header: 'serving_size' },
        { key: 'serving_unit', header: 'serving_unit' },
        { key: 'calories', header: 'calories' },
        { key: 'protein_g', header: 'protein_g' },
        { key: 'carbs_g', header: 'carbs_g' },
        { key: 'fats_g', header: 'fats_g' },
        { key: 'fiber_g', header: 'fiber_g' },
      ])
      downloadTextFile(`replog-food-logs-${toIsoDate(new Date())}.csv`, csv)
      toast.success('Food logs CSV exported')
    } finally {
      setExporting(false)
    }
  }

  const exportBodyMetricsCsv = async () => {
    setExporting(true)
    try {
      const { data, error } = await supabase
        .from('body_metrics')
        .select('*')
        .eq('user_id', user!.id)
        .order('log_date', { ascending: false })
      if (error) throw error
      const csv = serializeToCsv(data ?? [], [
        { key: 'log_date', header: 'date' },
        { key: 'weight_kg', header: 'weight_kg' },
        { key: 'waist_cm', header: 'waist_cm' },
        { key: 'chest_cm', header: 'chest_cm' },
        { key: 'arms_cm', header: 'arms_cm' },
        { key: 'thighs_cm', header: 'thighs_cm' },
        { key: 'hips_cm', header: 'hips_cm' },
        { key: 'neck_cm', header: 'neck_cm' },
        { key: 'body_fat_pct', header: 'body_fat_pct' },
        { key: 'notes', header: 'notes' },
      ])
      downloadTextFile(`replog-body-metrics-${toIsoDate(new Date())}.csv`, csv)
      toast.success('Body metrics CSV exported')
    } finally {
      setExporting(false)
    }
  }

  const exportFullBackupJson = async () => {
    setExporting(true)
    try {
      const uid = user!.id
      const [
        pref,
        goal,
        splits,
        tpls,
        tplEx,
        sched,
        workouts,
        wEx,
        wSets,
        prs,
        customEx,
        customFoods,
        foodLogs,
        waterLogs,
        activityLogs,
        bodyMetrics,
      ] = await Promise.all([
        supabase.from('user_preferences').select('*').eq('user_id', uid),
        supabase.from('user_goals').select('*').eq('user_id', uid),
        supabase.from('workout_splits').select('*').eq('user_id', uid),
        supabase.from('workout_templates').select('*').eq('user_id', uid),
        supabase.from('workout_template_exercises').select('*').eq('user_id', uid),
        supabase.from('weekly_schedules').select('*').eq('user_id', uid),
        supabase.from('workouts').select('*').eq('user_id', uid),
        supabase.from('workout_exercises').select('*').eq('user_id', uid),
        supabase.from('workout_sets').select('*').eq('user_id', uid),
        supabase.from('personal_records').select('*').eq('user_id', uid),
        supabase.from('exercises').select('*').eq('user_id', uid),
        supabase.from('foods').select('*').eq('user_id', uid),
        supabase.from('food_logs').select('*').eq('user_id', uid),
        supabase.from('water_logs').select('*').eq('user_id', uid),
        supabase.from('daily_activity_logs').select('*').eq('user_id', uid),
        supabase.from('body_metrics').select('*').eq('user_id', uid),
      ])

      const bundle = {
        exported_at: new Date().toISOString(),
        schema_version: 'replog-v1',
        user_id: uid,
        data: {
          user_preferences: pref.data ?? [],
          user_goals: goal.data ?? [],
          workout_splits: splits.data ?? [],
          workout_templates: tpls.data ?? [],
          workout_template_exercises: tplEx.data ?? [],
          weekly_schedules: sched.data ?? [],
          workouts: workouts.data ?? [],
          workout_exercises: wEx.data ?? [],
          workout_sets: wSets.data ?? [],
          personal_records: prs.data ?? [],
          custom_exercises: customEx.data ?? [],
          custom_foods: customFoods.data ?? [],
          food_logs: foodLogs.data ?? [],
          water_logs: waterLogs.data ?? [],
          daily_activity_logs: activityLogs.data ?? [],
          body_metrics: bodyMetrics.data ?? [],
        },
      }
      downloadTextFile(
        `replog-full-backup-${toIsoDate(new Date())}.json`,
        JSON.stringify(bundle, null, 2),
        'application/json;charset=utf-8;'
      )
      toast.success('Full database backup exported')
    } finally {
      setExporting(false)
    }
  }

  const handleImportBodyCsv = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !user?.id) return
    try {
      const text = await file.text()
      const rows = parseCsv(text)
      const payloads = rows
        .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date || r.log_date || ''))
        .map((r) => ({
          user_id: user.id,
          log_date: (r.date || r.log_date).trim(),
          weight_kg: r.weight_kg ? Number(r.weight_kg) : null,
          waist_cm: r.waist_cm ? Number(r.waist_cm) : null,
          chest_cm: r.chest_cm ? Number(r.chest_cm) : null,
          arms_cm: r.arms_cm ? Number(r.arms_cm) : null,
          thighs_cm: r.thighs_cm ? Number(r.thighs_cm) : null,
          hips_cm: r.hips_cm ? Number(r.hips_cm) : null,
          neck_cm: r.neck_cm ? Number(r.neck_cm) : null,
          body_fat_pct: r.body_fat_pct ? Number(r.body_fat_pct) : null,
          notes: r.notes || '',
        }))

      if (payloads.length === 0) {
        toast.error('No valid dated rows found in CSV (requires date column YYYY-MM-DD)')
        return
      }
      const { error } = await supabase
        .from('body_metrics')
        .upsert(payloads, { onConflict: 'user_id,log_date' })
      if (error) throw error
      qc.invalidateQueries({ queryKey: ['body-metrics', user.id] })
      toast.success(`Imported ${payloads.length} body metric row(s)`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed')
    } finally {
      e.target.value = ''
    }
  }

  const handleLoadExplicitDemoData = async () => {
    if (!user?.id) return
    setSeedingDemo(true)
    try {
      const today = new Date()
      const { data: exList } = await supabase
        .from('exercises')
        .select('id, name, primary_muscle')
        .in('name', [
          'Barbell Bench Press',
          'Barbell Back Squat',
          'Barbell Deadlift',
          'Overhead Barbell Press',
          'Pull-Up',
        ])

      const byName = new Map((exList ?? []).map((e) => [e.name, e]))
      const bench = byName.get('Barbell Bench Press')
      const squat = byName.get('Barbell Back Squat')

      if (bench && squat) {
        for (const offset of [10, 6, 3]) {
          const wDate = toIsoDate(subDays(today, offset))
          const wId = crypto.randomUUID()
          const weId = crypto.randomUUID()
          const weightKg = offset === 10 ? 75 : offset === 6 ? 77.5 : 80
          await supabase.from('workouts').insert({
            id: wId,
            user_id: user.id,
            title: `Demo Strength Session (${wDate})`,
            workout_date: wDate,
            status: 'in_progress',
            started_at: new Date(subDays(today, offset)).toISOString(),
          })
          await supabase.from('workout_exercises').insert({
            id: weId,
            user_id: user.id,
            workout_id: wId,
            exercise_id: bench.id,
            exercise_name_snapshot: bench.name,
            primary_muscle_snapshot: bench.primary_muscle,
            sort_order: 0,
            target_sets: 3,
            target_reps_min: 6,
            target_reps_max: 8,
          })
          await supabase.from('workout_sets').insert([
            { user_id: user.id, workout_id: wId, workout_exercise_id: weId, set_number: 1, set_type: 'warmup', weight_kg: 50, reps: 8, is_completed: true },
            { user_id: user.id, workout_id: wId, workout_exercise_id: weId, set_number: 2, set_type: 'working', weight_kg: weightKg, reps: 8, is_completed: true },
            { user_id: user.id, workout_id: wId, workout_exercise_id: weId, set_number: 3, set_type: 'working', weight_kg: weightKg, reps: 8, is_completed: true },
          ])
          await supabase.rpc('complete_workout_with_prs', {
            p_workout_id: wId,
            p_duration_seconds: 2700,
            p_notes: 'Explicitly seeded demo workout',
          })
        }
      }

      // Seed 7 days of bodyweight check-ins
      const weightRows = Array.from({ length: 7 }).map((_, i) => ({
        user_id: user.id,
        log_date: toIsoDate(subDays(today, 6 - i)),
        weight_kg: Number((76.4 - i * 0.1).toFixed(1)),
        notes: 'Demo check-in',
      }))
      await supabase.from('body_metrics').upsert(weightRows, { onConflict: 'user_id,log_date' })

      qc.invalidateQueries()
      toast.success('Demo sample records added (clearly tagged as Demo)')
      setDemoSeedConfirm(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Demo seed failed')
    } finally {
      setSeedingDemo(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage profile, units, training/nutrition targets, theme, household roster, CSV exports, and backups."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile & Account */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#C5F36A]" /> Profile & Account
            </CardTitle>
            <CardDescription>
              Role:{' '}
              <Badge variant={profile?.role === 'owner' ? 'lime' : 'secondary'} className="uppercase ml-1">
                {profile?.role || 'member'}
              </Badge>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input value={profile?.email || user?.email || ''} disabled />
            </div>
            <div className="space-y-1.5">
              <Label>Display Name</Label>
              <div className="flex gap-2">
                <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
                <Button variant="lime" onClick={() => saveProfileMutation.mutate()} disabled={saveProfileMutation.isPending}>
                  Save
                </Button>
              </div>
            </div>

            <div className="pt-3 border-t border-border space-y-2">
              <Label>Update Password</Label>
              <div className="flex gap-2">
                <Input
                  type="password"
                  placeholder="New password (min 8 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <Button variant="outline" onClick={handlePasswordUpdate}>
                  <Lock className="h-4 w-4" /> Update
                </Button>
              </div>
            </div>

            <div className="pt-2">
              <Button variant="outline" onClick={signOut}>
                Sign out of REPLOG
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Preferences & Theme */}
        <Card>
          <CardHeader>
            <CardTitle>Units, Theme & Workout Preferences</CardTitle>
            <CardDescription>Saved to your user preferences in Supabase</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Unit System</Label>
                <Select value={unitSystem} onValueChange={(v) => setUnitSystem(v as UnitSystem)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="metric">Metric (kg, cm, ml)</SelectItem>
                    <SelectItem value="imperial">Imperial (lb, in, fl oz)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Theme</Label>
                <Select value={theme} onValueChange={(v) => setTheme(v as ThemeMode)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dark">Dark (Default)</SelectItem>
                    <SelectItem value="light">Light</SelectItem>
                    <SelectItem value="system">System</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Default Rest Timer (seconds)</Label>
              <Input type="number" min={10} max={600} value={defaultRest} onChange={(e) => setDefaultRest(e.target.value)} />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="text-sm font-medium">Auto-start rest timer</p>
                <p className="text-xs text-muted-foreground">Start countdown when checking off a working set</p>
              </div>
              <Switch checked={autoRest} onCheckedChange={setAutoRest} />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="text-sm font-medium">Progressive overload hints</p>
                <p className="text-xs text-muted-foreground">Show optional progression tips from previous session</p>
              </div>
              <Switch checked={progHints} onCheckedChange={setProgHints} />
            </div>

            <Button variant="lime" onClick={() => savePreferencesMutation.mutate()} disabled={savePreferencesMutation.isPending}>
              Save Preferences
            </Button>
          </CardContent>
        </Card>

        {/* Daily Targets */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Daily Nutrition & Training Targets</CardTitle>
            <CardDescription>Drives Overview budgets, macro rings, and adherence analytics</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
              <div><Label>Calories (kcal)</Label><Input type="number" value={caloriesTarget} onChange={(e) => setCaloriesTarget(e.target.value)} /></div>
              <div><Label>Protein (g)</Label><Input type="number" value={proteinTarget} onChange={(e) => setProteinTarget(e.target.value)} /></div>
              <div><Label>Carbs (g)</Label><Input type="number" value={carbsTarget} onChange={(e) => setCarbsTarget(e.target.value)} /></div>
              <div><Label>Fats (g)</Label><Input type="number" value={fatsTarget} onChange={(e) => setFatsTarget(e.target.value)} /></div>
              <div><Label>Fiber (g)</Label><Input type="number" value={fiberTarget} onChange={(e) => setFiberTarget(e.target.value)} /></div>
              <div><Label>Water ({waterUnitLabel(unitSystem)})</Label><Input type="number" value={waterTarget} onChange={(e) => setWaterTarget(e.target.value)} /></div>
              <div><Label>Daily Steps</Label><Input type="number" value={stepsTarget} onChange={(e) => setStepsTarget(e.target.value)} /></div>
              <div><Label>Goal Weight ({weightUnitLabel(unitSystem)})</Label><Input type="number" step="0.1" value={targetWeight} onChange={(e) => setTargetWeight(e.target.value)} /></div>
              <div><Label>Height ({lengthUnitLabel(unitSystem)})</Label><Input type="number" step="0.5" placeholder={unitSystem === 'imperial' ? '70' : '176'} value={heightInput} onChange={(e) => setHeightInput(e.target.value)} /></div>
              <div><Label>Workouts / Week</Label><Input type="number" min={1} max={14} value={weeklyWorkoutTarget} onChange={(e) => setWeeklyWorkoutTarget(e.target.value)} /></div>
              <div className="col-span-2">
                <Label>Primary Fitness Goal</Label>
                <Select value={fitnessGoal} onValueChange={setFitnessGoal}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FITNESS_GOAL_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button variant="lime" onClick={() => saveGoalsMutation.mutate()} disabled={saveGoalsMutation.isPending}>
              Save Targets
            </Button>
          </CardContent>
        </Card>

        {/* Gemini AI Intelligence Shortcut */}
        <Card className="lg:col-span-2 border-[#C5F36A]/25">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-[#4B720B] dark:text-[#C5F36A]" />
                REPLOG AI & Gemini Configuration
              </CardTitle>
              <CardDescription>
                Manage your encrypted personal Gemini API key, model selection, temperature, and coaching tone.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/ai-coach">
                  <Sparkles className="h-4 w-4 text-[#4B720B] dark:text-[#C5F36A]" /> Open AI Coach
                </Link>
              </Button>
              <Button variant="lime" size="sm" asChild>
                <Link to="/ai-settings">Configure Gemini AI</Link>
              </Button>
            </div>
          </CardHeader>
        </Card>

        {/* Data Export, Import & Backups */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Data Exports, Import & Database Backup</CardTitle>
            <CardDescription>Own your data: export clean CSVs or a full JSON backup anytime.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={exporting} onClick={exportWorkoutsCsv}>
                <Download className="h-4 w-4" /> Workouts CSV
              </Button>
              <Button variant="outline" size="sm" disabled={exporting} onClick={exportExerciseHistoryCsv}>
                <Download className="h-4 w-4" /> Exercise History CSV
              </Button>
              <Button variant="outline" size="sm" disabled={exporting} onClick={exportFoodLogsCsv}>
                <Download className="h-4 w-4" /> Food Logs CSV
              </Button>
              <Button variant="outline" size="sm" disabled={exporting} onClick={exportBodyMetricsCsv}>
                <Download className="h-4 w-4" /> Body Metrics CSV
              </Button>
              <Button variant="lime" size="sm" disabled={exporting} onClick={exportFullBackupJson}>
                <Download className="h-4 w-4" /> Full Backup (JSON)
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 rounded-xl border border-border bg-secondary/50 px-3.5 h-9 text-xs font-medium cursor-pointer hover:bg-secondary">
                  <Upload className="h-4 w-4" /> Import Body Metrics CSV
                  <input type="file" accept=".csv" className="hidden" onChange={handleImportBodyCsv} />
                </label>
              </div>

              <Button variant="ghost" size="sm" onClick={() => setDemoSeedConfirm(true)}>
                <Sparkles className="h-4 w-4 text-[#C5F36A]" /> Load Explicitly Labelled Demo Data
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Owner Household Directory */}
        {profile?.role === 'owner' && (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#C5F36A]" /> Household Members (Owner View)
              </CardTitle>
              <CardDescription>
                Shows registered accounts (1–5 household users). Fitness records remain strictly isolated per user via RLS.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {(householdQuery.data ?? []).map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-xl border border-border px-3.5 py-2 text-sm">
                  <div>
                    <span className="font-medium">{m.display_name || m.email}</span>
                    <span className="text-xs text-muted-foreground ml-2">{m.email}</span>
                  </div>
                  <Badge variant={m.role === 'owner' ? 'lime' : 'secondary'} className="uppercase text-[10px]">
                    {m.role}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={demoSeedConfirm}
        onOpenChange={setDemoSeedConfirm}
        title="Load sample demo data?"
        description="This inserts 3 sample strength workouts and 7 bodyweight check-ins labelled as Demo data into your account so you can inspect charts immediately."
        confirmLabel="Insert Sample Demo Data"
        loading={seedingDemo}
        onConfirm={handleLoadExplicitDemoData}
      />
    </div>
  )
}
