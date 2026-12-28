import type { SupabaseClient } from "@supabase/supabase-js";

function isoDateDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

export async function buildCompactFitnessContext(
  userClient: SupabaseClient,
  userId: string,
  options: { includeExerciseCatalog?: boolean; focusWorkoutId?: string } = {},
) {
  const todayIso = isoDateDaysAgo(0);
  const fourteenDaysAgo = isoDateDaysAgo(14);
  const thirtyDaysAgo = isoDateDaysAgo(30);

  const [
    profileRes,
    prefRes,
    goalsRes,
    bodyRes,
    foodRes,
    waterRes,
    stepsRes,
    splitsRes,
    templatesRes,
    workoutsRes,
    prsRes,
  ] = await Promise.all([
    userClient.from("profiles").select("display_name").eq("id", userId).maybeSingle(),
    userClient.from("user_preferences").select("unit_system").eq("user_id", userId).maybeSingle(),
    userClient.from("user_goals").select("*").eq("user_id", userId).maybeSingle(),
    userClient
      .from("body_metrics")
      .select("log_date, weight_kg, waist_cm, body_fat_pct")
      .eq("user_id", userId)
      .order("log_date", { ascending: false })
      .limit(14),
    userClient
      .from("food_logs")
      .select("log_date, meal_category, food_name_snapshot, quantity, serving_size, serving_unit, calories, protein_g, carbs_g, fats_g, fiber_g")
      .eq("user_id", userId)
      .gte("log_date", fourteenDaysAgo)
      .order("log_date", { ascending: false })
      .limit(150),
    userClient
      .from("water_logs")
      .select("amount_ml")
      .eq("user_id", userId)
      .eq("log_date", todayIso),
    userClient
      .from("daily_activity_logs")
      .select("steps")
      .eq("user_id", userId)
      .eq("log_date", todayIso)
      .maybeSingle(),
    userClient
      .from("workout_splits")
      .select("id, name, split_type, is_active")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(5),
    userClient
      .from("workout_templates")
      .select("id, name, workout_template_exercises(target_sets, target_reps_min, target_reps_max, exercises(name, primary_muscle))")
      .eq("user_id", userId)
      .eq("is_archived", false)
      .limit(10),
    userClient
      .from("workouts")
      .select("id, title, workout_date, status, duration_seconds, total_volume_kg, total_working_sets, notes")
      .eq("user_id", userId)
      .eq("status", "completed")
      .gte("workout_date", thirtyDaysAgo)
      .order("workout_date", { ascending: false })
      .limit(12),
    userClient
      .from("personal_records")
      .select("exercise_name_snapshot, primary_muscle_snapshot, record_type, weight_kg, reps, value, achieved_at, is_current")
      .eq("user_id", userId)
      .order("achieved_at", { ascending: false })
      .limit(30),
  ]);

  const workouts = workoutsRes.data ?? [];
  const targetWorkoutIds = options.focusWorkoutId
    ? Array.from(new Set([options.focusWorkoutId, ...workouts.slice(0, 6).map((w) => w.id)]))
    : workouts.slice(0, 8).map((w) => w.id);

  let workoutDetails: Array<Record<string, unknown>> = [];
  if (targetWorkoutIds.length > 0) {
    const [exRes, setRes] = await Promise.all([
      userClient
        .from("workout_exercises")
        .select("id, workout_id, exercise_id, exercise_name_snapshot, primary_muscle_snapshot")
        .eq("user_id", userId)
        .in("workout_id", targetWorkoutIds)
        .order("sort_order", { ascending: true }),
      userClient
        .from("workout_sets")
        .select("workout_exercise_id, workout_id, set_number, set_type, weight_kg, reps, rpe, rir, is_completed")
        .eq("user_id", userId)
        .in("workout_id", targetWorkoutIds)
        .eq("is_completed", true)
        .order("set_number", { ascending: true }),
    ]);

    const setsByEx = new Map<string, Array<Record<string, unknown>>>();
    for (const s of setRes.data ?? []) {
      const list = setsByEx.get(s.workout_exercise_id) ?? [];
      list.push({
        set: s.set_number,
        type: s.set_type,
        weight_kg: s.weight_kg,
        reps: s.reps,
        rpe: s.rpe,
        rir: s.rir,
      });
      setsByEx.set(s.workout_exercise_id, list);
    }

    const exByWorkout = new Map<string, Array<Record<string, unknown>>>();
    for (const we of exRes.data ?? []) {
      const list = exByWorkout.get(we.workout_id) ?? [];
      list.push({
        exercise: we.exercise_name_snapshot,
        muscle: we.primary_muscle_snapshot,
        sets: setsByEx.get(we.id) ?? [],
      });
      exByWorkout.set(we.workout_id, list);
    }

    workoutDetails = workouts
      .filter((w) => targetWorkoutIds.includes(w.id))
      .map((w) => ({
        id: w.id,
        date: w.workout_date,
        title: w.title,
        volume_kg: w.total_volume_kg,
        working_sets: w.total_working_sets,
        duration_min: Math.round((w.duration_seconds || 0) / 60),
        notes: w.notes,
        exercises: exByWorkout.get(w.id) ?? [],
      }));
  }

  // Aggregate daily nutrition totals (compact summary for Gemini)
  const foodByDay = new Map<
    string,
    { date: string; calories: number; protein_g: number; carbs_g: number; fats_g: number; fiber_g: number; entries: number }
  >();
  for (const f of foodRes.data ?? []) {
    const cur = foodByDay.get(f.log_date) ?? {
      date: f.log_date,
      calories: 0,
      protein_g: 0,
      carbs_g: 0,
      fats_g: 0,
      fiber_g: 0,
      entries: 0,
    };
    cur.calories += Number(f.calories || 0);
    cur.protein_g += Number(f.protein_g || 0);
    cur.carbs_g += Number(f.carbs_g || 0);
    cur.fats_g += Number(f.fats_g || 0);
    cur.fiber_g += Number(f.fiber_g || 0);
    cur.entries += 1;
    foodByDay.set(f.log_date, cur);
  }

  const todayFoods = (foodRes.data ?? [])
    .filter((f) => f.log_date === todayIso)
    .map((f) => ({
      meal: f.meal_category,
      name: f.food_name_snapshot,
      qty: f.quantity,
      calories: f.calories,
      protein_g: f.protein_g,
      carbs_g: f.carbs_g,
      fats_g: f.fats_g,
    }));

  // Compute sets per muscle group over recent 7 days
  const sevenDaysAgo = isoDateDaysAgo(7);
  const recent7Workouts = workoutDetails.filter((w) => String(w.date) >= sevenDaysAgo);
  const muscleSets7d: Record<string, number> = {};
  for (const w of recent7Workouts) {
    for (const ex of (w.exercises as Array<{ muscle: string; sets: Array<{ type: string }> }>)) {
      const workingCount = ex.sets.filter((s) => s.type !== "warmup").length;
      muscleSets7d[ex.muscle] = (muscleSets7d[ex.muscle] ?? 0) + workingCount;
    }
  }

  const nutritionDays7d = Array.from(foodByDay.values()).filter((d) => d.date >= sevenDaysAgo);
  const avgCalories7d = nutritionDays7d.length
    ? Math.round(nutritionDays7d.reduce((s, d) => s + d.calories, 0) / nutritionDays7d.length)
    : null;
  const avgProtein7d = nutritionDays7d.length
    ? Math.round((nutritionDays7d.reduce((s, d) => s + d.protein_g, 0) / nutritionDays7d.length) * 10) / 10
    : null;

  const totalVolume7d = recent7Workouts.reduce((s, w) => s + Number(w.volume_kg || 0), 0);
  const weeklyTarget = goalsRes.data?.weekly_workout_target ?? 4;
  const adherencePct7d = weeklyTarget > 0
    ? Math.min(100, Math.round((recent7Workouts.length / weeklyTarget) * 100))
    : 0;

  const bodyWeights = (bodyRes.data ?? []).filter((b) => b.weight_kg !== null);
  const latestWeightKg = bodyWeights[0]?.weight_kg ? Number(bodyWeights[0].weight_kg) : null;
  const oldestRecentWeightKg = bodyWeights.length > 1
    ? Number(bodyWeights[bodyWeights.length - 1].weight_kg)
    : null;
  const weightDeltaKg =
    latestWeightKg !== null && oldestRecentWeightKg !== null
      ? Math.round((latestWeightKg - oldestRecentWeightKg) * 100) / 100
      : null;

  const recentPrs7d = (prsRes.data ?? []).filter(
    (p) => String(p.achieved_at).slice(0, 10) >= sevenDaysAgo,
  );

  let exerciseCatalog: Array<{ id: string; name: string; primary_muscle: string; equipment: string }> | undefined;
  if (options.includeExerciseCatalog) {
    const { data: exCat } = await userClient
      .from("exercises")
      .select("id, name, primary_muscle, equipment")
      .order("name", { ascending: true })
      .limit(200);
    exerciseCatalog = exCat ?? [];
  }

  const todayWaterMl = (waterRes.data ?? []).reduce((s, w) => s + Number(w.amount_ml || 0), 0);

  return {
    today: todayIso,
    athlete: {
      name: profileRes.data?.display_name ?? "Athlete",
      unit_system: prefRes.data?.unit_system ?? "metric",
      height_cm: goalsRes.data?.height_cm ?? null,
      fitness_goal: goalsRes.data?.fitness_goal ?? "recomposition",
      current_bodyweight_kg: latestWeightKg,
      target_bodyweight_kg: goalsRes.data?.target_bodyweight_kg ?? null,
    },
    targets: {
      calories: goalsRes.data?.calories_target ?? 2400,
      protein_g: goalsRes.data?.protein_g_target ?? 160,
      carbs_g: goalsRes.data?.carbs_g_target ?? 250,
      fats_g: goalsRes.data?.fats_g_target ?? 75,
      fiber_g: goalsRes.data?.fiber_g_target ?? 32,
      water_ml: goalsRes.data?.water_ml_target ?? 3000,
      steps: goalsRes.data?.steps_target ?? 8000,
      weekly_workouts: weeklyTarget,
    },
    today_snapshot: {
      water_ml: todayWaterMl,
      steps: stepsRes.data?.steps ?? 0,
      foods: todayFoods,
      day_totals: foodByDay.get(todayIso) ?? null,
    },
    stats_7d: {
      workouts_completed: recent7Workouts.length,
      weekly_workout_target: weeklyTarget,
      adherence_pct: adherencePct7d,
      total_volume_kg: Math.round(totalVolume7d),
      muscle_sets_7d: muscleSets7d,
      avg_daily_calories: avgCalories7d,
      avg_daily_protein_g: avgProtein7d,
      nutrition_days_logged: nutritionDays7d.length,
      new_prs_count: recentPrs7d.length,
      new_prs: recentPrs7d.map((p) => ({
        exercise: p.exercise_name_snapshot,
        type: p.record_type,
        value: p.value,
      })),
      latest_weight_kg: latestWeightKg,
      weight_delta_recent_kg: weightDeltaKg,
    },
    body_metrics_history: bodyRes.data ?? [],
    nutrition_daily_14d: Array.from(foodByDay.values()),
    splits: splitsRes.data ?? [],
    templates: templatesRes.data ?? [],
    recent_workouts: workoutDetails,
    personal_records: (prsRes.data ?? []).slice(0, 20),
    exercise_catalog: exerciseCatalog,
  };
}
