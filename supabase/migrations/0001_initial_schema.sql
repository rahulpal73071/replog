-- REPLOG Initial Relational Schema
-- Enforces strict per-user isolation via Row Level Security (RLS),
-- composite tenant foreign keys, immutable historical workout snapshots,
-- separated global seed data, and canonical metric storage (kg, cm, ml).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helper triggers: updated_at & role protection
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. Profiles, Preferences & Goals
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null default '',
  avatar_url text,
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    if current_user = 'authenticated' then
      raise exception 'Profile role cannot be modified directly.';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.prevent_profile_role_escalation();

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create table public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  unit_system text not null default 'metric' check (unit_system in ('metric', 'imperial')),
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  default_rest_seconds integer not null default 90 check (default_rest_seconds between 10 and 600),
  auto_start_rest_timer boolean not null default true,
  show_progression_hints boolean not null default true,
  dashboard_widgets jsonb not null default '[
    {"id": "today_workout", "visible": true, "order": 0},
    {"id": "calories_macros", "visible": true, "order": 1},
    {"id": "hydration_steps", "visible": true, "order": 2},
    {"id": "bodyweight", "visible": true, "order": 3},
    {"id": "weekly_consistency", "visible": true, "order": 4},
    {"id": "strength_progression", "visible": true, "order": 5},
    {"id": "recent_prs", "visible": true, "order": 6},
    {"id": "recent_activity", "visible": true, "order": 7}
  ]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger user_preferences_updated_at
  before update on public.user_preferences
  for each row execute function public.set_updated_at();

alter table public.user_preferences enable row level security;

create policy "Users manage own preferences"
  on public.user_preferences for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.user_goals (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  calories_target integer not null default 2400 check (calories_target between 800 and 10000),
  protein_g_target numeric(6,1) not null default 160 check (protein_g_target between 20 and 600),
  carbs_g_target numeric(6,1) not null default 250 check (carbs_g_target between 0 and 1200),
  fats_g_target numeric(6,1) not null default 75 check (fats_g_target between 10 and 400),
  fiber_g_target numeric(6,1) not null default 32 check (fiber_g_target between 0 and 200),
  water_ml_target integer not null default 3000 check (water_ml_target between 500 and 12000),
  steps_target integer not null default 8000 check (steps_target between 500 and 50000),
  target_bodyweight_kg numeric(6,2) check (target_bodyweight_kg is null or target_bodyweight_kg between 25 and 350),
  weekly_workout_target integer not null default 4 check (weekly_workout_target between 1 and 14),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger user_goals_updated_at
  before update on public.user_goals
  for each row execute function public.set_updated_at();

alter table public.user_goals enable row level security;

create policy "Users manage own goals"
  on public.user_goals for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 2. Exercises & User Exercise Settings (Separated Seed vs User Data)
-- ---------------------------------------------------------------------------
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  primary_muscle text not null check (primary_muscle in (
    'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps',
    'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Abs', 'Forearms', 'Cardio'
  )),
  secondary_muscles text[] not null default '{}',
  equipment text not null default 'Barbell',
  exercise_type text not null default 'strength' check (exercise_type in ('strength', 'bodyweight', 'cardio', 'timed')),
  is_compound boolean not null default true,
  instructions text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index exercises_user_id_idx on public.exercises (user_id);
create index exercises_primary_muscle_idx on public.exercises (primary_muscle);
create unique index exercises_global_name_unique on public.exercises (lower(name)) where user_id is null;
create unique index exercises_user_name_unique on public.exercises (user_id, lower(name)) where user_id is not null;

create trigger exercises_updated_at
  before update on public.exercises
  for each row execute function public.set_updated_at();

alter table public.exercises enable row level security;

create policy "Read global and own exercises"
  on public.exercises for select
  to authenticated
  using (user_id is null or (select auth.uid()) = user_id);

create policy "Insert own exercises"
  on public.exercises for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Update own exercises"
  on public.exercises for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Delete own exercises"
  on public.exercises for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create table public.user_exercise_settings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  is_favorite boolean not null default false,
  personal_notes text not null default '',
  substitute_exercise_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

create index user_exercise_settings_exercise_idx on public.user_exercise_settings (exercise_id);

create trigger user_exercise_settings_updated_at
  before update on public.user_exercise_settings
  for each row execute function public.set_updated_at();

alter table public.user_exercise_settings enable row level security;

create policy "Users manage own exercise settings"
  on public.user_exercise_settings for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Splits, Workout Templates & Weekly Schedules
-- ---------------------------------------------------------------------------
create table public.workout_splits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 1),
  split_type text not null default 'custom' check (split_type in ('ppl', 'upper_lower', 'arnold', 'bro', 'custom')),
  description text not null default '',
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index workout_splits_user_idx on public.workout_splits (user_id);

create trigger workout_splits_updated_at
  before update on public.workout_splits
  for each row execute function public.set_updated_at();

alter table public.workout_splits enable row level security;

create policy "Users manage own splits"
  on public.workout_splits for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  split_id uuid,
  name text not null check (char_length(trim(name)) >= 1),
  description text not null default '',
  estimated_duration_min integer not null default 60 check (estimated_duration_min between 5 and 300),
  notes text not null default '',
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (split_id, user_id) references public.workout_splits(id, user_id) on delete set null (split_id)
);

create index workout_templates_user_idx on public.workout_templates (user_id);
create index workout_templates_split_idx on public.workout_templates (split_id);

create trigger workout_templates_updated_at
  before update on public.workout_templates
  for each row execute function public.set_updated_at();

alter table public.workout_templates enable row level security;

create policy "Users manage own workout templates"
  on public.workout_templates for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.workout_template_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  template_id uuid not null,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  sort_order integer not null default 0,
  target_sets integer not null default 3 check (target_sets between 1 and 20),
  target_reps_min integer not null default 8 check (target_reps_min between 1 and 200),
  target_reps_max integer not null default 12 check (target_reps_max >= target_reps_min and target_reps_max <= 200),
  target_weight_kg numeric(8,2) check (target_weight_kg is null or target_weight_kg >= 0),
  rest_seconds integer not null default 90 check (rest_seconds between 0 and 600),
  target_rpe numeric(3,1) check (target_rpe is null or target_rpe between 1 and 10),
  target_rir integer check (target_rir is null or target_rir between 0 and 10),
  notes text not null default '',
  created_at timestamptz not null default now(),
  foreign key (template_id, user_id) references public.workout_templates(id, user_id) on delete cascade
);

create index workout_template_exercises_user_idx on public.workout_template_exercises (user_id);
create index workout_template_exercises_template_idx on public.workout_template_exercises (template_id, sort_order);
create index workout_template_exercises_exercise_idx on public.workout_template_exercises (exercise_id);

alter table public.workout_template_exercises enable row level security;

create policy "Users manage own template exercises"
  on public.workout_template_exercises for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );

create table public.weekly_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  split_id uuid,
  week_start_date date not null,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  template_id uuid,
  is_rest_day boolean not null default false,
  custom_title text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start_date, day_of_week),
  unique (id, user_id),
  foreign key (split_id, user_id) references public.workout_splits(id, user_id) on delete set null (split_id),
  foreign key (template_id, user_id) references public.workout_templates(id, user_id) on delete set null (template_id)
);

create index weekly_schedules_user_week_idx on public.weekly_schedules (user_id, week_start_date);
create index weekly_schedules_template_idx on public.weekly_schedules (template_id);
create index weekly_schedules_split_idx on public.weekly_schedules (split_id);

create trigger weekly_schedules_updated_at
  before update on public.weekly_schedules
  for each row execute function public.set_updated_at();

alter table public.weekly_schedules enable row level security;

create policy "Users manage own weekly schedules"
  on public.weekly_schedules for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 4. Logged Workouts, Exercises, Sets & Personal Records
-- ---------------------------------------------------------------------------
create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  template_id uuid,
  schedule_id uuid,
  title text not null check (char_length(trim(title)) >= 1),
  workout_date date not null default current_date,
  status text not null default 'in_progress' check (status in ('in_progress', 'paused', 'completed', 'discarded')),
  started_at timestamptz not null default now(),
  paused_at timestamptz,
  accumulated_paused_seconds integer not null default 0 check (accumulated_paused_seconds >= 0),
  completed_at timestamptz,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  total_volume_kg numeric(12,2) not null default 0 check (total_volume_kg >= 0),
  total_working_sets integer not null default 0 check (total_working_sets >= 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (template_id, user_id) references public.workout_templates(id, user_id) on delete set null (template_id),
  foreign key (schedule_id, user_id) references public.weekly_schedules(id, user_id) on delete set null (schedule_id)
);

create index workouts_user_date_idx on public.workouts (user_id, workout_date desc);
create index workouts_user_status_idx on public.workouts (user_id, status);
create index workouts_template_idx on public.workouts (template_id);
create index workouts_schedule_idx on public.workouts (schedule_id);

create trigger workouts_updated_at
  before update on public.workouts
  for each row execute function public.set_updated_at();

alter table public.workouts enable row level security;

create policy "Users manage own workouts"
  on public.workouts for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  workout_id uuid not null,
  exercise_id uuid references public.exercises(id) on delete set null,
  exercise_name_snapshot text not null,
  primary_muscle_snapshot text not null default 'Chest',
  substituted_from_exercise_id uuid references public.exercises(id) on delete set null,
  sort_order integer not null default 0,
  target_sets integer not null default 3,
  target_reps_min integer not null default 8,
  target_reps_max integer not null default 12,
  target_weight_kg numeric(8,2),
  rest_seconds integer not null default 90,
  target_rpe numeric(3,1),
  target_rir integer,
  notes text not null default '',
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (workout_id, user_id) references public.workouts(id, user_id) on delete cascade
);

create index workout_exercises_user_idx on public.workout_exercises (user_id);
create index workout_exercises_workout_idx on public.workout_exercises (workout_id, sort_order);
create index workout_exercises_exercise_idx on public.workout_exercises (exercise_id);
create index workout_exercises_sub_idx on public.workout_exercises (substituted_from_exercise_id);

alter table public.workout_exercises enable row level security;

create policy "Users manage own workout exercises"
  on public.workout_exercises for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  workout_id uuid not null,
  workout_exercise_id uuid not null,
  set_number integer not null check (set_number >= 1),
  set_type text not null default 'working' check (set_type in ('warmup', 'working', 'dropset', 'failure')),
  weight_kg numeric(8,2) not null default 0 check (weight_kg >= 0),
  reps integer not null default 0 check (reps >= 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  rpe numeric(3,1) check (rpe is null or rpe between 1 and 10),
  rir integer check (rir is null or rir between 0 and 10),
  is_completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (workout_id, user_id) references public.workouts(id, user_id) on delete cascade,
  foreign key (workout_exercise_id, user_id) references public.workout_exercises(id, user_id) on delete cascade
);

create index workout_sets_user_idx on public.workout_sets (user_id);
create index workout_sets_workout_idx on public.workout_sets (workout_id);
create index workout_sets_exercise_idx on public.workout_sets (workout_exercise_id, set_number);

alter table public.workout_sets enable row level security;

create policy "Users manage own workout sets"
  on public.workout_sets for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.personal_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid references public.exercises(id) on delete set null,
  exercise_name_snapshot text not null,
  primary_muscle_snapshot text not null default 'Chest',
  workout_id uuid not null,
  workout_set_id uuid,
  record_type text not null check (record_type in ('heaviest_weight', 'best_reps_at_weight', 'estimated_1rm', 'best_volume')),
  weight_kg numeric(8,2) not null default 0,
  reps integer not null default 0,
  weight_bucket_kg numeric(8,2),
  value numeric(12,2) not null,
  achieved_at timestamptz not null default now(),
  is_current boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (workout_id, user_id) references public.workouts(id, user_id) on delete cascade,
  foreign key (workout_set_id, user_id) references public.workout_sets(id, user_id) on delete cascade
);

create index personal_records_user_ex_type_idx on public.personal_records (user_id, exercise_id, record_type, achieved_at desc);
create index personal_records_workout_idx on public.personal_records (workout_id);
create index personal_records_set_idx on public.personal_records (workout_set_id);

alter table public.personal_records enable row level security;

create policy "Users manage own personal records"
  on public.personal_records for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 5. Foods, Meals, Nutrition Logs, Water & Daily Activity
-- ---------------------------------------------------------------------------
create table public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 1),
  brand text not null default '',
  category text not null default 'General',
  serving_size numeric(8,2) not null default 100 check (serving_size > 0),
  serving_unit text not null default 'g',
  calories numeric(8,2) not null default 0 check (calories >= 0),
  protein_g numeric(8,2) not null default 0 check (protein_g >= 0),
  carbs_g numeric(8,2) not null default 0 check (carbs_g >= 0),
  fats_g numeric(8,2) not null default 0 check (fats_g >= 0),
  fiber_g numeric(8,2) not null default 0 check (fiber_g >= 0),
  source_note text not null default 'Reference nutritional value (general estimate; verify against package label)',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index foods_user_idx on public.foods (user_id);
create index foods_category_idx on public.foods (category);
create unique index foods_global_name_unique on public.foods (lower(name), lower(serving_unit)) where user_id is null;

create trigger foods_updated_at
  before update on public.foods
  for each row execute function public.set_updated_at();

alter table public.foods enable row level security;

create policy "Read global and own foods"
  on public.foods for select
  to authenticated
  using (user_id is null or (select auth.uid()) = user_id);

create policy "Insert own foods"
  on public.foods for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Update own foods"
  on public.foods for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Delete own foods"
  on public.foods for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create table public.user_food_settings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  food_id uuid not null references public.foods(id) on delete cascade,
  is_favorite boolean not null default false,
  is_saved boolean not null default false,
  last_used_at timestamptz,
  primary key (user_id, food_id)
);

create index user_food_settings_food_idx on public.user_food_settings (food_id);

alter table public.user_food_settings enable row level security;

create policy "Users manage own food settings"
  on public.user_food_settings for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.foods f
      where f.id = food_id and (f.user_id is null or f.user_id = (select auth.uid()))
    )
  );

create table public.meal_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 1),
  sort_order integer not null default 0,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create index meal_categories_user_idx on public.meal_categories (user_id, sort_order);

alter table public.meal_categories enable row level security;

create policy "Users manage own meal categories"
  on public.meal_categories for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 1),
  default_category text not null default 'Lunch',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index meals_user_idx on public.meals (user_id);

create trigger meals_updated_at
  before update on public.meals
  for each row execute function public.set_updated_at();

alter table public.meals enable row level security;

create policy "Users manage own meals"
  on public.meals for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.meal_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  meal_id uuid not null,
  food_id uuid not null references public.foods(id) on delete cascade,
  quantity numeric(8,2) not null default 1 check (quantity > 0),
  sort_order integer not null default 0,
  foreign key (meal_id, user_id) references public.meals(id, user_id) on delete cascade
);

create index meal_items_user_idx on public.meal_items (user_id);
create index meal_items_meal_idx on public.meal_items (meal_id, sort_order);
create index meal_items_food_idx on public.meal_items (food_id);

alter table public.meal_items enable row level security;

create policy "Users manage own meal items"
  on public.meal_items for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.foods f
      where f.id = food_id and (f.user_id is null or f.user_id = (select auth.uid()))
    )
  );

create table public.food_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null default current_date,
  meal_category text not null default 'Lunch',
  food_id uuid references public.foods(id) on delete set null,
  meal_id uuid,
  food_name_snapshot text not null,
  quantity numeric(8,2) not null default 1 check (quantity > 0),
  serving_size numeric(8,2) not null default 100 check (serving_size > 0),
  serving_unit text not null default 'g',
  calories numeric(8,2) not null default 0 check (calories >= 0),
  protein_g numeric(8,2) not null default 0 check (protein_g >= 0),
  carbs_g numeric(8,2) not null default 0 check (carbs_g >= 0),
  fats_g numeric(8,2) not null default 0 check (fats_g >= 0),
  fiber_g numeric(8,2) not null default 0 check (fiber_g >= 0),
  logged_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (meal_id, user_id) references public.meals(id, user_id) on delete set null (meal_id)
);

create index food_logs_user_date_idx on public.food_logs (user_id, log_date desc);
create index food_logs_food_idx on public.food_logs (food_id);
create index food_logs_meal_idx on public.food_logs (meal_id);

create trigger food_logs_updated_at
  before update on public.food_logs
  for each row execute function public.set_updated_at();

alter table public.food_logs enable row level security;

create policy "Users manage own food logs"
  on public.food_logs for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null default current_date,
  amount_ml integer not null check (amount_ml > 0 and amount_ml <= 5000),
  logged_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index water_logs_user_date_idx on public.water_logs (user_id, log_date desc);

alter table public.water_logs enable row level security;

create policy "Users manage own water logs"
  on public.water_logs for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.daily_activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null default current_date,
  steps integer not null default 0 check (steps >= 0 and steps <= 200000),
  notes text not null default '',
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create index daily_activity_logs_user_date_idx on public.daily_activity_logs (user_id, log_date desc);

create trigger daily_activity_logs_updated_at
  before update on public.daily_activity_logs
  for each row execute function public.set_updated_at();

alter table public.daily_activity_logs enable row level security;

create policy "Users manage own daily activity logs"
  on public.daily_activity_logs for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 6. Body Metrics, Custom Measurements & Private Progress Photos
-- ---------------------------------------------------------------------------
create table public.custom_metric_definitions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 1),
  unit text not null default 'cm',
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create index custom_metric_definitions_user_idx on public.custom_metric_definitions (user_id);

alter table public.custom_metric_definitions enable row level security;

create policy "Users manage own custom metric definitions"
  on public.custom_metric_definitions for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.body_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null default current_date,
  weight_kg numeric(6,2) check (weight_kg is null or weight_kg between 20 and 400),
  waist_cm numeric(6,2) check (waist_cm is null or waist_cm between 20 and 300),
  chest_cm numeric(6,2) check (chest_cm is null or chest_cm between 20 and 300),
  arms_cm numeric(6,2) check (arms_cm is null or arms_cm between 10 and 150),
  thighs_cm numeric(6,2) check (thighs_cm is null or thighs_cm between 15 and 200),
  hips_cm numeric(6,2) check (hips_cm is null or hips_cm between 20 and 300),
  neck_cm numeric(6,2) check (neck_cm is null or neck_cm between 15 and 120),
  body_fat_pct numeric(5,2) check (body_fat_pct is null or body_fat_pct between 2 and 75),
  custom_measurements jsonb not null default '{}'::jsonb,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create index body_metrics_user_date_idx on public.body_metrics (user_id, log_date desc);

create trigger body_metrics_updated_at
  before update on public.body_metrics
  for each row execute function public.set_updated_at();

alter table public.body_metrics enable row level security;

create policy "Users manage own body metrics"
  on public.body_metrics for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null default current_date,
  storage_path text not null,
  pose text not null default 'front' check (pose in ('front', 'side', 'back', 'other')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index progress_photos_user_date_idx on public.progress_photos (user_id, log_date desc);

alter table public.progress_photos enable row level security;

create policy "Users manage own progress photos"
  on public.progress_photos for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 7. Automatic User Onboarding Trigger + Owner Household Inspection RPC
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_role text;
begin
  perform pg_advisory_xact_lock(hashtext('replog_first_owner_lock'));

  if not exists (select 1 from public.profiles where role = 'owner') then
    assigned_role := 'owner';
  else
    assigned_role := 'member';
  end if;

  insert into public.profiles (id, email, display_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(coalesce(new.email, 'athlete'), '@', 1)),
    assigned_role
  )
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.user_goals (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.meal_categories (user_id, name, sort_order, is_default)
  values
    (new.id, 'Breakfast', 0, true),
    (new.id, 'Lunch', 1, true),
    (new.id, 'Dinner', 2, true),
    (new.id, 'Snacks', 3, true)
  on conflict (user_id, name) do nothing;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.get_household_members()
returns table (
  id uuid,
  display_name text,
  role text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'owner'
  ) then
    raise exception 'Owner role required';
  end if;

  return query
  select p.id, p.display_name, p.role, p.created_at
  from public.profiles p
  order by p.created_at asc;
end;
$$;

revoke all on function public.get_household_members() from public, anon;
grant execute on function public.get_household_members() to authenticated;

-- Tighten schema/table grants explicitly
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Atomic Transactional RPCs (SECURITY INVOKER — full RLS enforcement)
-- ---------------------------------------------------------------------------
create or replace function public.complete_workout_with_prs(
  p_workout_id uuid,
  p_duration_seconds integer default null,
  p_notes text default null
)
returns setof public.personal_records
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_workout public.workouts%rowtype;
  v_completed_at timestamptz;
  v_total_volume numeric(12,2);
  v_total_working_sets integer;
  v_ex record;
  v_best_weight record;
  v_best_e1rm record;
  v_best_reps record;
  v_ex_volume numeric(12,2);
  v_prev_val numeric(12,2);
  v_new_pr public.personal_records%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_workout
  from public.workouts
  where id = p_workout_id and user_id = v_uid
  for update;

  if not found then
    raise exception 'Workout not found';
  end if;

  v_completed_at := coalesce(v_workout.completed_at, now());

  select
    coalesce(sum(ws.weight_kg * ws.reps), 0)::numeric(12,2),
    count(*)::integer
  into v_total_volume, v_total_working_sets
  from public.workout_sets ws
  where ws.workout_id = p_workout_id
    and ws.user_id = v_uid
    and ws.is_completed = true
    and ws.set_type <> 'warmup';

  update public.workouts
  set
    status = 'completed',
    completed_at = v_completed_at,
    paused_at = null,
    duration_seconds = coalesce(p_duration_seconds, greatest(duration_seconds, 0)),
    total_volume_kg = v_total_volume,
    total_working_sets = v_total_working_sets,
    notes = coalesce(p_notes, notes)
  where id = p_workout_id and user_id = v_uid;

  -- Clean up any PRs previously generated for this exact workout_id if re-completing after edit
  delete from public.personal_records
  where workout_id = p_workout_id and user_id = v_uid;

  -- Restore is_current on remaining highest record per (exercise_id, record_type, weight_bucket_kg) for exercises in this workout
  with affected_exercises as (
    select distinct exercise_id
    from public.workout_exercises
    where workout_id = p_workout_id and user_id = v_uid and exercise_id is not null
  ),
  ranked as (
    select
      pr.id,
      row_number() over (
        partition by pr.exercise_id, pr.record_type, coalesce(pr.weight_bucket_kg, -1)
        order by pr.value desc, pr.achieved_at desc
      ) as rn
    from public.personal_records pr
    join affected_exercises ae on ae.exercise_id = pr.exercise_id
    where pr.user_id = v_uid
  )
  update public.personal_records pr
  set is_current = (ranked.rn = 1)
  from ranked
  where pr.id = ranked.id and pr.is_current is distinct from (ranked.rn = 1);

  for v_ex in
    select we.id, we.exercise_id, we.exercise_name_snapshot, we.primary_muscle_snapshot
    from public.workout_exercises we
    where we.workout_id = p_workout_id and we.user_id = v_uid and we.exercise_id is not null
  loop
    -- 1. Heaviest Weight
    select ws.id as set_id, ws.weight_kg, ws.reps
    into v_best_weight
    from public.workout_sets ws
    where ws.workout_exercise_id = v_ex.id
      and ws.user_id = v_uid
      and ws.is_completed = true
      and ws.set_type <> 'warmup'
      and ws.weight_kg > 0
      and ws.reps > 0
    order by ws.weight_kg desc, ws.reps desc
    limit 1;

    if found then
      select coalesce(max(pr.value), 0) into v_prev_val
      from public.personal_records pr
      where pr.user_id = v_uid
        and pr.exercise_id = v_ex.exercise_id
        and pr.record_type = 'heaviest_weight'
        and pr.achieved_at <= v_completed_at;

      if v_best_weight.weight_kg > v_prev_val then
        update public.personal_records
        set is_current = false
        where user_id = v_uid and exercise_id = v_ex.exercise_id and record_type = 'heaviest_weight' and is_current = true;

        insert into public.personal_records (
          user_id, exercise_id, exercise_name_snapshot, primary_muscle_snapshot,
          workout_id, workout_set_id, record_type, weight_kg, reps, value, achieved_at, is_current
        ) values (
          v_uid, v_ex.exercise_id, v_ex.exercise_name_snapshot, v_ex.primary_muscle_snapshot,
          p_workout_id, v_best_weight.set_id, 'heaviest_weight', v_best_weight.weight_kg, v_best_weight.reps,
          v_best_weight.weight_kg, v_completed_at, true
        ) returning * into v_new_pr;
        return next v_new_pr;
      end if;
    end if;

    -- 2. Estimated 1RM (Epley: weight * (1 + reps / 30), or weight when reps = 1)
    select
      ws.id as set_id,
      ws.weight_kg,
      ws.reps,
      case when ws.reps = 1 then ws.weight_kg else round((ws.weight_kg * (1.0 + ws.reps::numeric / 30.0))::numeric, 2) end as e1rm
    into v_best_e1rm
    from public.workout_sets ws
    where ws.workout_exercise_id = v_ex.id
      and ws.user_id = v_uid
      and ws.is_completed = true
      and ws.set_type <> 'warmup'
      and ws.weight_kg > 0
      and ws.reps >= 1
    order by e1rm desc, ws.weight_kg desc
    limit 1;

    if found then
      select coalesce(max(pr.value), 0) into v_prev_val
      from public.personal_records pr
      where pr.user_id = v_uid
        and pr.exercise_id = v_ex.exercise_id
        and pr.record_type = 'estimated_1rm'
        and pr.achieved_at <= v_completed_at;

      if v_best_e1rm.e1rm > v_prev_val then
        update public.personal_records
        set is_current = false
        where user_id = v_uid and exercise_id = v_ex.exercise_id and record_type = 'estimated_1rm' and is_current = true;

        insert into public.personal_records (
          user_id, exercise_id, exercise_name_snapshot, primary_muscle_snapshot,
          workout_id, workout_set_id, record_type, weight_kg, reps, value, achieved_at, is_current
        ) values (
          v_uid, v_ex.exercise_id, v_ex.exercise_name_snapshot, v_ex.primary_muscle_snapshot,
          p_workout_id, v_best_e1rm.set_id, 'estimated_1rm', v_best_e1rm.weight_kg, v_best_e1rm.reps,
          v_best_e1rm.e1rm, v_completed_at, true
        ) returning * into v_new_pr;
        return next v_new_pr;
      end if;
    end if;

    -- 3. Best Reps at a Given Weight Bucket
    for v_best_reps in
      select distinct on (ws.weight_kg)
        ws.id as set_id,
        ws.weight_kg,
        ws.reps
      from public.workout_sets ws
      where ws.workout_exercise_id = v_ex.id
        and ws.user_id = v_uid
        and ws.is_completed = true
        and ws.set_type <> 'warmup'
        and ws.reps > 0
      order by ws.weight_kg, ws.reps desc
    loop
      select coalesce(max(pr.value), 0) into v_prev_val
      from public.personal_records pr
      where pr.user_id = v_uid
        and pr.exercise_id = v_ex.exercise_id
        and pr.record_type = 'best_reps_at_weight'
        and pr.weight_bucket_kg = v_best_reps.weight_kg
        and pr.achieved_at <= v_completed_at;

      if v_best_reps.reps > v_prev_val then
        update public.personal_records
        set is_current = false
        where user_id = v_uid
          and exercise_id = v_ex.exercise_id
          and record_type = 'best_reps_at_weight'
          and weight_bucket_kg = v_best_reps.weight_kg
          and is_current = true;

        insert into public.personal_records (
          user_id, exercise_id, exercise_name_snapshot, primary_muscle_snapshot,
          workout_id, workout_set_id, record_type, weight_kg, reps, weight_bucket_kg, value, achieved_at, is_current
        ) values (
          v_uid, v_ex.exercise_id, v_ex.exercise_name_snapshot, v_ex.primary_muscle_snapshot,
          p_workout_id, v_best_reps.set_id, 'best_reps_at_weight', v_best_reps.weight_kg, v_best_reps.reps,
          v_best_reps.weight_kg, v_best_reps.reps, v_completed_at, true
        ) returning * into v_new_pr;
        return next v_new_pr;
      end if;
    end loop;

    -- 4. Best Single-Session Exercise Volume
    select coalesce(sum(ws.weight_kg * ws.reps), 0)::numeric(12,2)
    into v_ex_volume
    from public.workout_sets ws
    where ws.workout_exercise_id = v_ex.id
      and ws.user_id = v_uid
      and ws.is_completed = true
      and ws.set_type <> 'warmup'
      and ws.weight_kg > 0
      and ws.reps > 0;

    if v_ex_volume > 0 then
      select coalesce(max(pr.value), 0) into v_prev_val
      from public.personal_records pr
      where pr.user_id = v_uid
        and pr.exercise_id = v_ex.exercise_id
        and pr.record_type = 'best_volume'
        and pr.achieved_at <= v_completed_at;

      if v_ex_volume > v_prev_val then
        update public.personal_records
        set is_current = false
        where user_id = v_uid and exercise_id = v_ex.exercise_id and record_type = 'best_volume' and is_current = true;

        insert into public.personal_records (
          user_id, exercise_id, exercise_name_snapshot, primary_muscle_snapshot,
          workout_id, workout_set_id, record_type, weight_kg, reps, value, achieved_at, is_current
        ) values (
          v_uid, v_ex.exercise_id, v_ex.exercise_name_snapshot, v_ex.primary_muscle_snapshot,
          p_workout_id, null, 'best_volume', 0, 0,
          v_ex_volume, v_completed_at, true
        ) returning * into v_new_pr;
        return next v_new_pr;
      end if;
    end if;
  end loop;

  return;
end;
$$;

grant execute on function public.complete_workout_with_prs(uuid, integer, text) to authenticated;

create or replace function public.duplicate_week_schedule(
  p_source_week date,
  p_target_week date
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  insert into public.weekly_schedules (
    user_id, split_id, week_start_date, day_of_week, template_id, is_rest_day, custom_title, notes
  )
  select
    v_uid, s.split_id, p_target_week, s.day_of_week, s.template_id, s.is_rest_day, s.custom_title, s.notes
  from public.weekly_schedules s
  where s.user_id = v_uid and s.week_start_date = p_source_week
  on conflict (user_id, week_start_date, day_of_week) do update set
    split_id = excluded.split_id,
    template_id = excluded.template_id,
    is_rest_day = excluded.is_rest_day,
    custom_title = excluded.custom_title,
    notes = excluded.notes;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

grant execute on function public.duplicate_week_schedule(date, date) to authenticated;

create or replace function public.duplicate_food_log_day(
  p_source_date date,
  p_target_date date
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  insert into public.food_logs (
    user_id, log_date, meal_category, food_id, meal_id, food_name_snapshot,
    quantity, serving_size, serving_unit, calories, protein_g, carbs_g, fats_g, fiber_g
  )
  select
    v_uid, p_target_date, f.meal_category, f.food_id, f.meal_id, f.food_name_snapshot,
    f.quantity, f.serving_size, f.serving_unit, f.calories, f.protein_g, f.carbs_g, f.fats_g, f.fiber_g
  from public.food_logs f
  where f.user_id = v_uid and f.log_date = p_source_date;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

grant execute on function public.duplicate_food_log_day(date, date) to authenticated;

create or replace function public.delete_workout_and_reconcile_prs(
  p_workout_id uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_affected_exercises uuid[];
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select array_agg(distinct we.exercise_id)
  into v_affected_exercises
  from public.workout_exercises we
  where we.workout_id = p_workout_id
    and we.user_id = v_uid
    and we.exercise_id is not null;

  delete from public.workouts
  where id = p_workout_id and user_id = v_uid;

  if v_affected_exercises is not null and array_length(v_affected_exercises, 1) > 0 then
    with ranked as (
      select
        pr.id,
        row_number() over (
          partition by pr.exercise_id, pr.record_type, coalesce(pr.weight_bucket_kg, -1)
          order by pr.value desc, pr.achieved_at desc
        ) as rn
      from public.personal_records pr
      where pr.user_id = v_uid
        and pr.exercise_id = any(v_affected_exercises)
    )
    update public.personal_records pr
    set is_current = (ranked.rn = 1)
    from ranked
    where pr.id = ranked.id and pr.is_current is distinct from (ranked.rn = 1);
  end if;
end;
$$;

grant execute on function public.delete_workout_and_reconcile_prs(uuid) to authenticated;

