-- REPLOG AI Upgrade Schema: Gemini configuration, encrypted server-only secrets,
-- coach messages, weekly reports, usage rate-limiting, plus height_cm & fitness_goal on user_goals.

alter table public.user_goals
  add column if not exists height_cm numeric(5,1) check (height_cm is null or height_cm between 80 and 260),
  add column if not exists fitness_goal text not null default 'recomposition'
    check (fitness_goal in ('fat_loss', 'muscle_gain', 'recomposition', 'strength', 'maintenance', 'endurance'));

-- Non-exposed server-only table for AES-256-GCM encrypted Gemini API keys
create table if not exists private.user_ai_secrets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  encrypted_key text not null,
  iv text not null,
  key_version integer not null default 1,
  updated_at timestamptz not null default now()
);

revoke all on table private.user_ai_secrets from public, anon, authenticated;

-- Public user-owned AI settings (never contains raw or encrypted key!)
create table public.user_ai_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  ai_enabled boolean not null default true,
  model_id text not null default 'gemini-2.5-flash',
  temperature numeric(3,2) not null default 0.40 check (temperature >= 0 and temperature <= 2),
  max_output_tokens integer not null default 2048 check (max_output_tokens between 128 and 8192),
  response_style text not null default 'balanced' check (response_style in ('concise', 'balanced', 'detailed', 'strict_coach')),
  custom_instructions text not null default '',
  has_api_key boolean not null default false,
  api_key_masked text not null default '',
  connection_status text not null default 'unconfigured' check (connection_status in ('unconfigured', 'connected', 'error')),
  last_connected_at timestamptz,
  last_error_message text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger user_ai_settings_updated_at
  before update on public.user_ai_settings
  for each row execute function public.set_updated_at();

alter table public.user_ai_settings enable row level security;

create policy "Users manage own AI settings"
  on public.user_ai_settings for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Prevent client from faking has_api_key or api_key_masked directly without going through Edge Function?
-- Actually user_ai_settings only contains metadata; secrets live exclusively in private.user_ai_secrets.

create table public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  action_type text not null,
  model_id text not null default '',
  status text not null default 'ok',
  created_at timestamptz not null default now()
);

create index ai_usage_logs_user_time_idx on public.ai_usage_logs (user_id, created_at desc);

alter table public.ai_usage_logs enable row level security;

create policy "Users view own AI usage logs"
  on public.ai_usage_logs for select
  to authenticated
  using ((select auth.uid()) = user_id);

create table public.ai_coach_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  structured_payload jsonb,
  model_id text not null default '',
  created_at timestamptz not null default now()
);

create index ai_coach_messages_user_time_idx on public.ai_coach_messages (user_id, created_at asc);

alter table public.ai_coach_messages enable row level security;

create policy "Users manage own AI coach messages"
  on public.ai_coach_messages for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.ai_weekly_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  week_start_date date not null,
  week_end_date date not null,
  stats_snapshot jsonb not null,
  report_json jsonb not null,
  model_id text not null default '',
  created_at timestamptz not null default now()
);

create index ai_weekly_reports_user_time_idx on public.ai_weekly_reports (user_id, created_at desc);

alter table public.ai_weekly_reports enable row level security;

create policy "Users manage own AI weekly reports"
  on public.ai_weekly_reports for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Update onboarding trigger to also initialize user_ai_settings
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

  insert into public.user_ai_settings (user_id)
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

-- Backfill AI settings for any pre-existing profiles
insert into public.user_ai_settings (user_id)
select id from public.profiles
on conflict (user_id) do nothing;

-- Explicit table grant hygiene
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
