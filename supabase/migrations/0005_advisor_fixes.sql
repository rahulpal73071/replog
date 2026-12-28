-- Resolve Security & Performance Advisor findings:
-- 1. Move owner check to non-exposed `private` schema (eliminates public SECURITY DEFINER lint)
-- 2. Add covering composite indexes for all composite tenant foreign keys

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.is_owner()
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'owner'
  );
$$;

revoke execute on function private.is_owner() from public, anon, authenticated;

drop function if exists public.get_household_members();

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile or owner views household"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id or (select private.is_owner()));

-- Covering indexes for composite (fk_col, user_id) constraints
create index if not exists food_logs_meal_user_idx on public.food_logs (meal_id, user_id);
create index if not exists meal_items_meal_user_idx on public.meal_items (meal_id, user_id);
create index if not exists personal_records_workout_user_idx on public.personal_records (workout_id, user_id);
create index if not exists personal_records_set_user_idx on public.personal_records (workout_set_id, user_id);
create index if not exists weekly_schedules_split_user_idx on public.weekly_schedules (split_id, user_id);
create index if not exists weekly_schedules_template_user_idx on public.weekly_schedules (template_id, user_id);
create index if not exists workout_exercises_workout_user_idx on public.workout_exercises (workout_id, user_id);
create index if not exists workout_sets_ex_user_idx on public.workout_sets (workout_exercise_id, user_id);
create index if not exists workout_sets_workout_user_idx on public.workout_sets (workout_id, user_id);
create index if not exists workout_template_exercises_tpl_user_idx on public.workout_template_exercises (template_id, user_id);
create index if not exists workout_templates_split_user_idx on public.workout_templates (split_id, user_id);
create index if not exists workouts_schedule_user_idx on public.workouts (schedule_id, user_id);
create index if not exists workouts_template_user_idx on public.workouts (template_id, user_id);
