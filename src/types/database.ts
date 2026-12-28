export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      ai_coach_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          model_id: string
          role: string
          structured_payload: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          model_id?: string
          role: string
          structured_payload?: Json | null
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          model_id?: string
          role?: string
          structured_payload?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_coach_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_logs: {
        Row: {
          action_type: string
          created_at: string
          id: string
          model_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          model_id?: string
          status?: string
          user_id: string
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          model_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_weekly_reports: {
        Row: {
          created_at: string
          id: string
          model_id: string
          report_json: NonNullable<Json>
          stats_snapshot: NonNullable<Json>
          user_id: string
          week_end_date: string
          week_start_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          model_id?: string
          report_json: NonNullable<Json>
          stats_snapshot: NonNullable<Json>
          user_id: string
          week_end_date: string
          week_start_date: string
        }
        Update: {
          created_at?: string
          id?: string
          model_id?: string
          report_json?: NonNullable<Json>
          stats_snapshot?: NonNullable<Json>
          user_id?: string
          week_end_date?: string
          week_start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_weekly_reports_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      body_metrics: {
        Row: {
          arms_cm: number | null
          body_fat_pct: number | null
          chest_cm: number | null
          created_at: string
          custom_measurements: NonNullable<Json>
          hips_cm: number | null
          id: string
          log_date: string
          neck_cm: number | null
          notes: string
          thighs_cm: number | null
          updated_at: string
          user_id: string
          waist_cm: number | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          arms_cm?: number | null
          body_fat_pct?: number | null
          chest_cm?: number | null
          created_at?: string
          custom_measurements?: NonNullable<Json>
          hips_cm?: number | null
          id?: string
          log_date?: string
          neck_cm?: number | null
          notes?: string
          thighs_cm?: number | null
          updated_at?: string
          user_id: string
          waist_cm?: number | null
          weight_kg?: number | null
        }
        Update: {
          arms_cm?: number | null
          body_fat_pct?: number | null
          chest_cm?: number | null
          created_at?: string
          custom_measurements?: NonNullable<Json>
          hips_cm?: number | null
          id?: string
          log_date?: string
          neck_cm?: number | null
          notes?: string
          thighs_cm?: number | null
          updated_at?: string
          user_id?: string
          waist_cm?: number | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "body_metrics_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_metric_definitions: {
        Row: {
          created_at: string
          id: string
          name: string
          unit: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          unit?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          unit?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_metric_definitions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_activity_logs: {
        Row: {
          id: string
          log_date: string
          notes: string
          steps: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          log_date?: string
          notes?: string
          steps?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          id?: string
          log_date?: string
          notes?: string
          steps?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_activity_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          created_at: string
          equipment: string
          exercise_type: string
          id: string
          instructions: string
          is_compound: boolean
          name: string
          primary_muscle: string
          secondary_muscles: string[]
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          equipment?: string
          exercise_type?: string
          id?: string
          instructions?: string
          is_compound?: boolean
          name: string
          primary_muscle: string
          secondary_muscles?: string[]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          equipment?: string
          exercise_type?: string
          id?: string
          instructions?: string
          is_compound?: boolean
          name?: string
          primary_muscle?: string
          secondary_muscles?: string[]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercises_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      food_logs: {
        Row: {
          calories: number
          carbs_g: number
          created_at: string
          fats_g: number
          fiber_g: number
          food_id: string | null
          food_name_snapshot: string
          id: string
          log_date: string
          logged_at: string
          meal_category: string
          meal_id: string | null
          protein_g: number
          quantity: number
          serving_size: number
          serving_unit: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calories?: number
          carbs_g?: number
          created_at?: string
          fats_g?: number
          fiber_g?: number
          food_id?: string | null
          food_name_snapshot: string
          id?: string
          log_date?: string
          logged_at?: string
          meal_category?: string
          meal_id?: string | null
          protein_g?: number
          quantity?: number
          serving_size?: number
          serving_unit?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          calories?: number
          carbs_g?: number
          created_at?: string
          fats_g?: number
          fiber_g?: number
          food_id?: string | null
          food_name_snapshot?: string
          id?: string
          log_date?: string
          logged_at?: string
          meal_category?: string
          meal_id?: string | null
          protein_g?: number
          quantity?: number
          serving_size?: number
          serving_unit?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_logs_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "food_logs_meal_id_user_id_fkey"
            columns: ["meal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "food_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      foods: {
        Row: {
          brand: string
          calories: number
          carbs_g: number
          category: string
          created_at: string
          fats_g: number
          fiber_g: number
          id: string
          name: string
          protein_g: number
          serving_size: number
          serving_unit: string
          source_note: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          brand?: string
          calories?: number
          carbs_g?: number
          category?: string
          created_at?: string
          fats_g?: number
          fiber_g?: number
          id?: string
          name: string
          protein_g?: number
          serving_size?: number
          serving_unit?: string
          source_note?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          brand?: string
          calories?: number
          carbs_g?: number
          category?: string
          created_at?: string
          fats_g?: number
          fiber_g?: number
          id?: string
          name?: string
          protein_g?: number
          serving_size?: number
          serving_unit?: string
          source_note?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "foods_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_categories: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          name: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          sort_order?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_categories_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_items: {
        Row: {
          food_id: string
          id: string
          meal_id: string
          quantity: number
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          food_id: string
          id?: string
          meal_id: string
          quantity?: number
          sort_order?: number
          user_id: string
        }
        Update: {
          food_id?: string
          id?: string
          meal_id?: string
          quantity?: number
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_items_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_items_meal_id_user_id_fkey"
            columns: ["meal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "meal_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meals: {
        Row: {
          created_at: string
          default_category: string
          id: string
          name: string
          notes: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_category?: string
          id?: string
          name: string
          notes?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          default_category?: string
          id?: string
          name?: string
          notes?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      personal_records: {
        Row: {
          achieved_at: string
          created_at: string
          exercise_id: string | null
          exercise_name_snapshot: string
          id: string
          is_current: boolean
          primary_muscle_snapshot: string
          record_type: string
          reps: number
          user_id: string
          value: number
          weight_bucket_kg: number | null
          weight_kg: number
          workout_id: string
          workout_set_id: string | null
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string
          created_at?: string
          exercise_id?: string | null
          exercise_name_snapshot: string
          id?: string
          is_current?: boolean
          primary_muscle_snapshot?: string
          record_type: string
          reps?: number
          user_id: string
          value: number
          weight_bucket_kg?: number | null
          weight_kg?: number
          workout_id: string
          workout_set_id?: string | null
        }
        Update: {
          achieved_at?: string
          created_at?: string
          exercise_id?: string | null
          exercise_name_snapshot?: string
          id?: string
          is_current?: boolean
          primary_muscle_snapshot?: string
          record_type?: string
          reps?: number
          user_id?: string
          value?: number
          weight_bucket_kg?: number | null
          weight_kg?: number
          workout_id?: string
          workout_set_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "personal_records_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personal_records_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personal_records_workout_id_user_id_fkey"
            columns: ["workout_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "personal_records_workout_set_id_user_id_fkey"
            columns: ["workout_set_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_sets"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string
          email: string
          id: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          email: string
          id: string
          role?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          email?: string
          id?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      progress_photos: {
        Row: {
          created_at: string
          id: string
          log_date: string
          notes: string
          pose: string
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          log_date?: string
          notes?: string
          pose?: string
          storage_path: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          log_date?: string
          notes?: string
          pose?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "progress_photos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_ai_settings: {
        Row: {
          ai_enabled: boolean
          api_key_masked: string
          connection_status: string
          created_at: string
          custom_instructions: string
          has_api_key: boolean
          last_connected_at: string | null
          last_error_message: string
          max_output_tokens: number
          model_id: string
          response_style: string
          temperature: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_enabled?: boolean
          api_key_masked?: string
          connection_status?: string
          created_at?: string
          custom_instructions?: string
          has_api_key?: boolean
          last_connected_at?: string | null
          last_error_message?: string
          max_output_tokens?: number
          model_id?: string
          response_style?: string
          temperature?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_enabled?: boolean
          api_key_masked?: string
          connection_status?: string
          created_at?: string
          custom_instructions?: string
          has_api_key?: boolean
          last_connected_at?: string | null
          last_error_message?: string
          max_output_tokens?: number
          model_id?: string
          response_style?: string
          temperature?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_ai_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_exercise_settings: {
        Row: {
          exercise_id: string
          is_favorite: boolean
          personal_notes: string
          substitute_exercise_ids: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          exercise_id: string
          is_favorite?: boolean
          personal_notes?: string
          substitute_exercise_ids?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          exercise_id?: string
          is_favorite?: boolean
          personal_notes?: string
          substitute_exercise_ids?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_exercise_settings_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_exercise_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_food_settings: {
        Row: {
          food_id: string
          is_favorite: boolean
          is_saved: boolean
          last_used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          food_id: string
          is_favorite?: boolean
          is_saved?: boolean
          last_used_at?: string | null
          user_id: string
        }
        Update: {
          food_id?: string
          is_favorite?: boolean
          is_saved?: boolean
          last_used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_food_settings_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_food_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_goals: {
        Row: {
          calories_target: number
          carbs_g_target: number
          created_at: string
          fats_g_target: number
          fiber_g_target: number
          fitness_goal: string
          height_cm: number | null
          protein_g_target: number
          steps_target: number
          target_bodyweight_kg: number | null
          updated_at: string
          user_id: string
          water_ml_target: number
          weekly_workout_target: number
        }
        ComputedFields: never
        Insert: {
          calories_target?: number
          carbs_g_target?: number
          created_at?: string
          fats_g_target?: number
          fiber_g_target?: number
          fitness_goal?: string
          height_cm?: number | null
          protein_g_target?: number
          steps_target?: number
          target_bodyweight_kg?: number | null
          updated_at?: string
          user_id: string
          water_ml_target?: number
          weekly_workout_target?: number
        }
        Update: {
          calories_target?: number
          carbs_g_target?: number
          created_at?: string
          fats_g_target?: number
          fiber_g_target?: number
          fitness_goal?: string
          height_cm?: number | null
          protein_g_target?: number
          steps_target?: number
          target_bodyweight_kg?: number | null
          updated_at?: string
          user_id?: string
          water_ml_target?: number
          weekly_workout_target?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_goals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          auto_start_rest_timer: boolean
          created_at: string
          dashboard_widgets: NonNullable<Json>
          default_rest_seconds: number
          show_progression_hints: boolean
          theme: string
          unit_system: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_start_rest_timer?: boolean
          created_at?: string
          dashboard_widgets?: NonNullable<Json>
          default_rest_seconds?: number
          show_progression_hints?: boolean
          theme?: string
          unit_system?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_start_rest_timer?: boolean
          created_at?: string
          dashboard_widgets?: NonNullable<Json>
          default_rest_seconds?: number
          show_progression_hints?: boolean
          theme?: string
          unit_system?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      water_logs: {
        Row: {
          amount_ml: number
          created_at: string
          id: string
          log_date: string
          logged_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_ml: number
          created_at?: string
          id?: string
          log_date?: string
          logged_at?: string
          user_id: string
        }
        Update: {
          amount_ml?: number
          created_at?: string
          id?: string
          log_date?: string
          logged_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "water_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_schedules: {
        Row: {
          created_at: string
          custom_title: string
          day_of_week: number
          id: string
          is_rest_day: boolean
          notes: string
          split_id: string | null
          template_id: string | null
          updated_at: string
          user_id: string
          week_start_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_title?: string
          day_of_week: number
          id?: string
          is_rest_day?: boolean
          notes?: string
          split_id?: string | null
          template_id?: string | null
          updated_at?: string
          user_id: string
          week_start_date: string
        }
        Update: {
          created_at?: string
          custom_title?: string
          day_of_week?: number
          id?: string
          is_rest_day?: boolean
          notes?: string
          split_id?: string | null
          template_id?: string | null
          updated_at?: string
          user_id?: string
          week_start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_schedules_split_id_user_id_fkey"
            columns: ["split_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_splits"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "weekly_schedules_template_id_user_id_fkey"
            columns: ["template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "weekly_schedules_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_exercises: {
        Row: {
          created_at: string
          exercise_id: string | null
          exercise_name_snapshot: string
          id: string
          notes: string
          primary_muscle_snapshot: string
          rest_seconds: number
          sort_order: number
          substituted_from_exercise_id: string | null
          target_reps_max: number
          target_reps_min: number
          target_rir: number | null
          target_rpe: number | null
          target_sets: number
          target_weight_kg: number | null
          user_id: string
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id?: string | null
          exercise_name_snapshot: string
          id?: string
          notes?: string
          primary_muscle_snapshot?: string
          rest_seconds?: number
          sort_order?: number
          substituted_from_exercise_id?: string | null
          target_reps_max?: number
          target_reps_min?: number
          target_rir?: number | null
          target_rpe?: number | null
          target_sets?: number
          target_weight_kg?: number | null
          user_id: string
          workout_id: string
        }
        Update: {
          created_at?: string
          exercise_id?: string | null
          exercise_name_snapshot?: string
          id?: string
          notes?: string
          primary_muscle_snapshot?: string
          rest_seconds?: number
          sort_order?: number
          substituted_from_exercise_id?: string | null
          target_reps_max?: number
          target_reps_min?: number
          target_rir?: number | null
          target_rpe?: number | null
          target_sets?: number
          target_weight_kg?: number | null
          user_id?: string
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_exercises_substituted_from_exercise_id_fkey"
            columns: ["substituted_from_exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_exercises_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_exercises_workout_id_user_id_fkey"
            columns: ["workout_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      workout_sets: {
        Row: {
          completed_at: string | null
          created_at: string
          duration_seconds: number | null
          id: string
          is_completed: boolean
          reps: number
          rir: number | null
          rpe: number | null
          set_number: number
          set_type: string
          user_id: string
          weight_kg: number
          workout_exercise_id: string
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          is_completed?: boolean
          reps?: number
          rir?: number | null
          rpe?: number | null
          set_number: number
          set_type?: string
          user_id: string
          weight_kg?: number
          workout_exercise_id: string
          workout_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          is_completed?: boolean
          reps?: number
          rir?: number | null
          rpe?: number | null
          set_number?: number
          set_type?: string
          user_id?: string
          weight_kg?: number
          workout_exercise_id?: string
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_sets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sets_workout_exercise_id_user_id_fkey"
            columns: ["workout_exercise_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_exercises"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "workout_sets_workout_id_user_id_fkey"
            columns: ["workout_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      workout_splits: {
        Row: {
          created_at: string
          description: string
          id: string
          is_active: boolean
          name: string
          split_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          name: string
          split_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          name?: string
          split_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_splits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_template_exercises: {
        Row: {
          created_at: string
          exercise_id: string
          id: string
          notes: string
          rest_seconds: number
          sort_order: number
          target_reps_max: number
          target_reps_min: number
          target_rir: number | null
          target_rpe: number | null
          target_sets: number
          target_weight_kg: number | null
          template_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id: string
          id?: string
          notes?: string
          rest_seconds?: number
          sort_order?: number
          target_reps_max?: number
          target_reps_min?: number
          target_rir?: number | null
          target_rpe?: number | null
          target_sets?: number
          target_weight_kg?: number | null
          template_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          exercise_id?: string
          id?: string
          notes?: string
          rest_seconds?: number
          sort_order?: number
          target_reps_max?: number
          target_reps_min?: number
          target_rir?: number | null
          target_rpe?: number | null
          target_sets?: number
          target_weight_kg?: number | null
          template_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_template_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_template_exercises_template_id_user_id_fkey"
            columns: ["template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "workout_template_exercises_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_templates: {
        Row: {
          created_at: string
          description: string
          estimated_duration_min: number
          id: string
          is_archived: boolean
          name: string
          notes: string
          split_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          estimated_duration_min?: number
          id?: string
          is_archived?: boolean
          name: string
          notes?: string
          split_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          estimated_duration_min?: number
          id?: string
          is_archived?: boolean
          name?: string
          notes?: string
          split_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_templates_split_id_user_id_fkey"
            columns: ["split_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_splits"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "workout_templates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workouts: {
        Row: {
          accumulated_paused_seconds: number
          completed_at: string | null
          created_at: string
          duration_seconds: number
          id: string
          notes: string
          paused_at: string | null
          schedule_id: string | null
          started_at: string
          status: string
          template_id: string | null
          title: string
          total_volume_kg: number
          total_working_sets: number
          updated_at: string
          user_id: string
          workout_date: string
        }
        ComputedFields: never
        Insert: {
          accumulated_paused_seconds?: number
          completed_at?: string | null
          created_at?: string
          duration_seconds?: number
          id?: string
          notes?: string
          paused_at?: string | null
          schedule_id?: string | null
          started_at?: string
          status?: string
          template_id?: string | null
          title: string
          total_volume_kg?: number
          total_working_sets?: number
          updated_at?: string
          user_id: string
          workout_date?: string
        }
        Update: {
          accumulated_paused_seconds?: number
          completed_at?: string | null
          created_at?: string
          duration_seconds?: number
          id?: string
          notes?: string
          paused_at?: string | null
          schedule_id?: string | null
          started_at?: string
          status?: string
          template_id?: string | null
          title?: string
          total_volume_kg?: number
          total_working_sets?: number
          updated_at?: string
          user_id?: string
          workout_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "workouts_schedule_id_user_id_fkey"
            columns: ["schedule_id", "user_id"]
            isOneToOne: false
            referencedRelation: "weekly_schedules"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "workouts_template_id_user_id_fkey"
            columns: ["template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "workouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      complete_workout_with_prs: {
        Args: {
          p_duration_seconds?: number
          p_notes?: string
          p_workout_id: string
        }
        Returns: {
          achieved_at: string
          created_at: string
          exercise_id: string | null
          exercise_name_snapshot: string
          id: string
          is_current: boolean
          primary_muscle_snapshot: string
          record_type: string
          reps: number
          user_id: string
          value: number
          weight_bucket_kg: number | null
          weight_kg: number
          workout_id: string
          workout_set_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "personal_records"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      delete_workout_and_reconcile_prs: {
        Args: { p_workout_id: string }
        Returns: undefined
      }
      duplicate_food_log_day: {
        Args: { p_source_date: string; p_target_date: string }
        Returns: number
      }
      duplicate_week_schedule: {
        Args: { p_source_week: string; p_target_week: string }
        Returns: number
      }
      service_delete_user_ai_secret: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      service_get_user_ai_secret: {
        Args: { p_user_id: string }
        Returns: {
          encrypted_key: string
          iv: string
          key_version: number
        }[]
      }
      service_upsert_user_ai_secret: {
        Args: { p_encrypted_key: string; p_iv: string; p_user_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
