# REPLOG — Personal Fitness Operating System

A private, production-ready personal fitness operating system built for 1–5 household or training partners. Combines structured strength planning, crash-safe live workout tracking, automatic Epley PR detection, nutrition & hydration logging (including Indian staple reference foods), private progress photos, body metrics, calendar views, analytics, PWA support, and **Google Gemini AI Fitness Intelligence**.

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS v4, shadcn/ui (Radix primitives), Lucide Icons, Recharts, React Router, React Hook Form + Zod, `date-fns`, TanStack Query, `idb`
- **Backend & AI Proxy:** Supabase PostgreSQL (RLS enforced on all user tables), Supabase Auth (Email/Password + Password Reset), Supabase Private Storage (`progress-photos`, `avatars`), Supabase Edge Functions (`gemini-proxy` on Deno)
- **AI Engine:** Google Gemini API (per-user encrypted BYO API key configured from AI Settings in the frontend)
- **PWA:** `vite-plugin-pwa` with installable manifest & offline app shell + IndexedDB workout mutation sync queue

---

## 1. Local Setup Instructions

```bash
git clone <your-repo-url>
cd replog
npm install
cp .env.example .env
```

Fill `.env` with your Supabase project URL and publishable key:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
VITE_APP_NAME=REPLOG
```

> **Security Warning:** Never place your Supabase `service_role` key, encryption passphrase, or Gemini API key in `.env` or any `VITE_` frontend variable.

Start development server:

```bash
npm run dev
```

Run automated tests and production build verification:

```bash
npm test
npm run build
```

---

## 2. Supabase Setup & Database Migrations

Migrations live inside `supabase/migrations/`:

1. `0001_initial_schema.sql` — Relational tables (`profiles`, `user_preferences`, `user_goals`, `exercises`, `user_exercise_settings`, `workout_splits`, `workout_templates`, `workout_template_exercises`, `weekly_schedules`, `workouts`, `workout_exercises`, `workout_sets`, `personal_records`, `foods`, `user_food_settings`, `meal_categories`, `meals`, `meal_items`, `food_logs`, `water_logs`, `daily_activity_logs`, `custom_metric_definitions`, `body_metrics`, `progress_photos`), composite tenant foreign keys, `handle_new_user()` onboarding trigger, strict RLS policies, and atomic RPCs (`complete_workout_with_prs`, `duplicate_week_schedule`, `duplicate_food_log_day`, `delete_workout_and_reconcile_prs`).
2. `0002_storage_buckets.sql` — Private `progress-photos` and `avatars` buckets with per-user folder RLS (`${auth.uid()}/...`).
3. `0003_seed_exercises.sql` — 116 curated exercises across all 12 muscle categories (`user_id = NULL`).
4. `0004_seed_foods.sql` — 74 reference food items including Indian staples (`Roti`, `Rice`, `Dal`, `Paneer`, `Soya Chunks`, `Curd`, `Eggs`, `Chicken`, `Whey`, fruits & vegetables).
5. `0005_advisor_fixes.sql` & `0006_pr_exercise_index.sql` — Non-exposed `private.is_owner()` helper and covering foreign-key indexes.
6. `0008_ai_intelligence.sql`, `0009_ai_secret_rpcs.sql`, `0010_default_gemini_model.sql`, & `0011_default_flash_lite_latest.sql` — AI fitness coach & configuration schema (`height_cm` and `fitness_goal` on `user_goals`, `private.user_ai_secrets`, `public.user_ai_settings`, `public.ai_usage_logs`, `public.ai_coach_messages`, `public.ai_weekly_reports`) and `service_role`-only encryption RPCs.

### Applying Migrations with Supabase CLI

```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```

Or run each migration SQL file sequentially in the Supabase Dashboard **SQL Editor**.

### Auth Configuration Notes

In Supabase Dashboard → **Authentication → URL Configuration**, add your production and local URLs (e.g., `http://localhost:5173`, `https://your-domain.com`, `https://your-domain.com/reset-password`) to **Redirect URLs**.

---

## 3. Gemini AI Edge Function & Encryption Setup

REPLOG routes all Gemini calls through a Supabase Edge Function (`supabase/functions/gemini-proxy`):

```
Frontend (JWT auth) -> Supabase Edge Function (gemini-proxy) -> Google Gemini API
```

### Step 1: Set the Server-Side Key Encryption Secret

Each user's personal Gemini API key is encrypted at rest using **AES-256-GCM** inside `private.user_ai_secrets` (inaccessible to browser/PostgREST clients). You must configure a strong random encryption secret in Supabase Edge Function Secrets:

```bash
supabase secrets set GEMINI_KEY_ENCRYPTION_SECRET="replace-with-a-32+-character-random-secret"
```

Or add `GEMINI_KEY_ENCRYPTION_SECRET` in Supabase Dashboard → **Edge Functions → Secrets**.
Without this secret set, the Edge Function explicitly blocks API key storage (`503 MISSING_ENCRYPTION_SECRET`) rather than storing plaintext keys.

### Step 2: Deploy the `gemini-proxy` Edge Function

```bash
supabase functions deploy gemini-proxy
```

### Step 3: Configure Gemini Directly from Frontend

1. Sign in to REPLOG and navigate to **AI Settings** (`/ai-settings`).
2. Paste your Google AI Studio Gemini API key, click **Save Key**, then click **Test API Connection**.
3. Click **Fetch Available Models** (or enter any model ID manually, e.g. `gemini-flash-lite-latest`).
4. Tune Temperature, Max Response Length, Response Style, Custom Instructions, and AI Enable toggle anytime without editing code or redeploying.

### AI Security & Abuse Controls

- Per-user isolation: Every Edge Function call validates the caller's Supabase JWT and decrypts only that user's own stored key.
- Rate limits enforced in `ai_usage_logs`: **20 requests/minute** and **250 requests/day** per user.
- Structured JSON responses validated client-side with **Zod** (`src/features/ai/aiSchemas.ts`).
- Human-in-the-loop safety: AI never auto-overwrites existing workout templates/splits and never saves natural-language workouts or estimated nutrition logs without explicit user preview and confirmation.

---

## 4. Production Deployment (Static Hosting)

REPLOG compiles into a static SPA (`dist/`):

```bash
npm run build
```

Deploy `dist/` to Cloudflare Pages, Vercel, Netlify, or GitHub Pages:
- Build command: `npm run build`
- Output directory: `dist`
- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the hosting environment variables.
- Configure SPA fallback rewrite (`/* -> /index.html` with `200`).

---

## 5. Backups & Data Portability

Inside **Settings → Data Exports, Import & Database Backup**:
- Export **Workouts CSV**
- Export **Exercise History CSV**
- Export **Food Logs CSV**
- Export **Body Metrics CSV**
- Export **Full Backup (JSON)** containing your personal configuration, splits, templates, schedules, workouts, sets, PRs, custom exercises/foods, nutrition logs, hydration, steps, and body metrics.
- Import **Body Metrics CSV** directly.
