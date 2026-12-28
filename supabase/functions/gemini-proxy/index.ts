import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import {
  decryptApiKey,
  encryptApiKey,
  hasEncryptionSecret,
  maskApiKey,
} from "./crypto.ts";
import { buildCompactFitnessContext } from "./context.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isoDateDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

function errorResponse(code: string, message: string, status = 400) {
  return jsonResponse({ error: { code, message } }, status);
}

const STYLE_INSTRUCTIONS: Record<string, string> = {
  concise: "Keep explanations crisp, punchy, and bulleted with zero fluff.",
  balanced: "Be clear, supportive, evidence-based, and practical.",
  detailed: "Provide thorough biomechanical, physiological, and nutritional reasoning.",
  strict_coach: "Act like a disciplined, direct strength and physique coach holding high accountability.",
};

const SCHEMAS = {
  coach_chat: {
    type: "OBJECT",
    properties: {
      answer: { type: "STRING" },
      keyTakeaways: { type: "ARRAY", items: { type: "STRING" } },
      suggestedPlan: {
        type: "OBJECT",
        nullable: true,
        properties: {
          name: { type: "STRING" },
          description: { type: "STRING" },
          estimatedDurationMin: { type: "INTEGER" },
          exercises: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                exerciseName: { type: "STRING" },
                primaryMuscle: { type: "STRING" },
                targetSets: { type: "INTEGER" },
                targetRepsMin: { type: "INTEGER" },
                targetRepsMax: { type: "INTEGER" },
                restSeconds: { type: "INTEGER" },
                notes: { type: "STRING" },
              },
              required: ["exerciseName", "primaryMuscle", "targetSets", "targetRepsMin", "targetRepsMax", "restSeconds", "notes"],
            },
          },
        },
        required: ["name", "description", "estimatedDurationMin", "exercises"],
      },
    },
    required: ["answer", "keyTakeaways"],
  },
  workout_analysis: {
    type: "OBJECT",
    properties: {
      summary: { type: "STRING" },
      sessionComparison: { type: "STRING" },
      stalledExercises: { type: "ARRAY", items: { type: "STRING" } },
      volumeAssessment: { type: "STRING" },
      muscleVolumeGaps: { type: "ARRAY", items: { type: "STRING" } },
      substitutions: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            currentExercise: { type: "STRING" },
            suggestedAlternative: { type: "STRING" },
            reason: { type: "STRING" },
          },
          required: ["currentExercise", "suggestedAlternative", "reason"],
        },
      },
      nextSessionTargets: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            exercise: { type: "STRING" },
            target: { type: "STRING" },
          },
          required: ["exercise", "target"],
        },
      },
      suggestedPlan: {
        type: "OBJECT",
        nullable: true,
        properties: {
          name: { type: "STRING" },
          description: { type: "STRING" },
          estimatedDurationMin: { type: "INTEGER" },
          exercises: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                exerciseName: { type: "STRING" },
                primaryMuscle: { type: "STRING" },
                targetSets: { type: "INTEGER" },
                targetRepsMin: { type: "INTEGER" },
                targetRepsMax: { type: "INTEGER" },
                restSeconds: { type: "INTEGER" },
                notes: { type: "STRING" },
              },
              required: ["exerciseName", "primaryMuscle", "targetSets", "targetRepsMin", "targetRepsMax", "restSeconds", "notes"],
            },
          },
        },
        required: ["name", "description", "estimatedDurationMin", "exercises"],
      },
    },
    required: ["summary", "sessionComparison", "stalledExercises", "volumeAssessment", "muscleVolumeGaps", "substitutions", "nextSessionTargets"],
  },
  nutrition_analysis: {
    type: "OBJECT",
    properties: {
      dailyAssessment: { type: "STRING" },
      proteinAssessment: { type: "STRING" },
      macroBalance: { type: "STRING" },
      loggingConsistency: { type: "STRING" },
      indianHighProteinSuggestions: { type: "ARRAY", items: { type: "STRING" } },
      remainingMacroMeals: { type: "ARRAY", items: { type: "STRING" } },
    },
    required: ["dailyAssessment", "proteinAssessment", "macroBalance", "loggingConsistency", "indianHighProteinSuggestions", "remainingMacroMeals"],
  },
  nl_food: {
    type: "OBJECT",
    properties: {
      items: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            name: { type: "STRING" },
            quantity: { type: "NUMBER" },
            serving_size: { type: "NUMBER" },
            serving_unit: { type: "STRING" },
            calories: { type: "NUMBER" },
            protein_g: { type: "NUMBER" },
            carbs_g: { type: "NUMBER" },
            fats_g: { type: "NUMBER" },
            fiber_g: { type: "NUMBER" },
            meal_category: { type: "STRING" },
            confidence_note: { type: "STRING" },
          },
          required: ["name", "quantity", "serving_size", "serving_unit", "calories", "protein_g", "carbs_g", "fats_g", "fiber_g", "meal_category", "confidence_note"],
        },
      },
      estimate_disclaimer: { type: "STRING" },
    },
    required: ["items", "estimate_disclaimer"],
  },
  nl_workout: {
    type: "OBJECT",
    properties: {
      title: { type: "STRING" },
      notes: { type: "STRING" },
      exercises: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            matched_exercise_id: { type: "STRING", nullable: true },
            exercise_name: { type: "STRING" },
            primary_muscle: { type: "STRING" },
            sets: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  set_type: { type: "STRING" },
                  weight_kg: { type: "NUMBER" },
                  reps: { type: "INTEGER" },
                  rpe: { type: "NUMBER", nullable: true },
                  rir: { type: "INTEGER", nullable: true },
                },
                required: ["set_type", "weight_kg", "reps"],
              },
            },
          },
          required: ["exercise_name", "primary_muscle", "sets"],
        },
      },
      warnings: { type: "ARRAY", items: { type: "STRING" } },
    },
    required: ["title", "notes", "exercises", "warnings"],
  },
  weekly_report: {
    type: "OBJECT",
    properties: {
      headline: { type: "STRING" },
      bodyweightTrendSummary: { type: "STRING" },
      nutritionSummary: { type: "STRING" },
      trainingSummary: { type: "STRING" },
      biggestImprovement: { type: "STRING" },
      areasNeedingAttention: { type: "ARRAY", items: { type: "STRING" } },
      nextWeekFocus: { type: "ARRAY", items: { type: "STRING" } },
    },
    required: ["headline", "bodyweightTrendSummary", "nutritionSummary", "trainingSummary", "biggestImprovement", "areasNeedingAttention", "nextWeekFocus"],
  },
} as const;

function parseModelJson(rawText: string): unknown {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw err;
  }
}

async function callGeminiApi(params: {
  apiKey: string;
  modelId: string;
  systemText: string;
  contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>;
  temperature: number;
  maxOutputTokens: number;
  responseSchema?: unknown;
}) {
  const cleanModel = params.modelId.replace(/^models\//, "").trim() || "gemini-flash-lite-latest";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;

  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: params.systemText }] },
    contents: params.contents,
    generationConfig: {
      temperature: params.temperature,
      maxOutputTokens: params.maxOutputTokens,
      ...(params.responseSchema
        ? {
            responseMimeType: "application/json",
            responseSchema: params.responseSchema,
          }
        : {}),
    },
  };

  let resp: Response | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": params.apiKey,
        },
        body: JSON.stringify(body),
      });
    } catch {
      if (attempt === 1) {
        throw { code: "NETWORK_ERROR", status: 502, message: "Could not reach Google Gemini API." };
      }
      await new Promise((r) => setTimeout(r, 600));
      continue;
    }
    if ((resp.status === 502 || resp.status === 503) && attempt === 0) {
      await new Promise((r) => setTimeout(r, 600));
      continue;
    }
    break;
  }
  if (!resp) {
    throw { code: "NETWORK_ERROR", status: 502, message: "Could not reach Google Gemini API." };
  }

  if (!resp.ok) {
    let errDetail = "";
    try {
      const errJson = await resp.json();
      errDetail = String(errJson?.error?.message ?? errJson?.error?.status ?? "");
    } catch {
      errDetail = "";
    }
    const lower = errDetail.toLowerCase();
    if (resp.status === 401 || resp.status === 403 || lower.includes("api key") || lower.includes("api_key")) {
      throw { code: "INVALID_API_KEY", status: 400, message: "Gemini rejected the API key. Check your key in AI Settings." };
    }
    if (resp.status === 429 && (lower.includes("quota") || lower.includes("billing"))) {
      throw { code: "INSUFFICIENT_QUOTA", status: 429, message: "Gemini API quota exceeded for your key." };
    }
    if (resp.status === 429) {
      throw { code: "RATE_LIMIT", status: 429, message: "Gemini API rate limit reached. Wait a moment and retry." };
    }
    if (resp.status === 404 || lower.includes("not found") || lower.includes("not supported")) {
      throw { code: "MODEL_UNAVAILABLE", status: 400, message: `Model "${cleanModel}" is unavailable for your key. Choose another model in AI Settings.` };
    }
    throw {
      code: "GEMINI_UPSTREAM_ERROR",
      status: resp.status >= 500 ? 502 : 400,
      message: errDetail ? `Gemini request failed (${resp.status}).` : `Gemini API returned status ${resp.status}.`,
    };
  }

  const payload = await resp.json();
  const parts = Array.isArray(payload?.candidates?.[0]?.content?.parts)
    ? payload.candidates[0].content.parts
    : [];
  const text = parts
    .filter((p: { thought?: boolean; text?: unknown }) => !p.thought && typeof p.text === "string")
    .map((p: { text: string }) => p.text)
    .join("")
    .trim();
  if (!text) {
    throw { code: "INVALID_AI_RESPONSE", status: 502, message: "Gemini returned an empty or unreadable response." };
  }
  return text;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return errorResponse("METHOD_NOT_ALLOWED", "Use POST", 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
    return errorResponse("SERVER_CONFIG_ERROR", "Missing Supabase server environment configuration.", 500);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
    return errorResponse("UNAUTHORIZED", "Authentication required.", 401);
  }
  const jwt = authHeader.slice(7).trim();

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });

  const { data: userData, error: userErr } = await userClient.auth.getUser(jwt);
  if (userErr || !userData.user) {
    return errorResponse("UNAUTHORIZED", "Invalid or expired user session.", 401);
  }
  const userId = userData.user.id;

  const adminClient = createClient(supabaseUrl, supabaseServiceKey);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return errorResponse("BAD_REQUEST", "Invalid JSON body.", 400);
  }

  const action = String(body.action ?? "");

  // Rate-limit check for AI / Gemini calls (skip for read-only get_status)
  if (action !== "get_status" && action !== "remove_key") {
    const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
    const oneDayAgo = new Date(Date.now() - 86_400_000).toISOString();

    const [minRes, dayRes] = await Promise.all([
      adminClient
        .from("ai_usage_logs")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", oneMinAgo),
      adminClient
        .from("ai_usage_logs")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", oneDayAgo),
    ]);

    if ((minRes.count ?? 0) >= 20) {
      return errorResponse("RATE_LIMIT", "Too many AI requests per minute. Please wait briefly.", 429);
    }
    if ((dayRes.count ?? 0) >= 250) {
      return errorResponse("DAILY_QUOTA_EXCEEDED", "Daily AI request safety cap (250/day) reached.", 429);
    }
  }

  const { data: aiSettings } = await userClient
    .from("user_ai_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  // 1. Get Status (without touching or returning any secret)
  if (action === "get_status") {
    return jsonResponse({
      secretConfigured: hasEncryptionSecret(),
      settings: aiSettings,
    });
  }

  // 2. Save Encrypted API Key
  if (action === "save_key") {
    if (!hasEncryptionSecret()) {
      return errorResponse(
        "MISSING_ENCRYPTION_SECRET",
        "Server secret GEMINI_KEY_ENCRYPTION_SECRET is not configured in Supabase Edge Function Secrets. Cannot store key without server-side encryption.",
        503,
      );
    }
    const rawKey = String(body.apiKey ?? "").trim();
    if (rawKey.length < 20 || /\s/.test(rawKey)) {
      return errorResponse("INVALID_API_KEY", "Enter a valid Gemini API key (no spaces, at least 20 characters).", 400);
    }

    const { encryptedKey, iv } = await encryptApiKey(rawKey);
    const masked = maskApiKey(rawKey);

    const { error: rpcErr } = await adminClient.rpc("service_upsert_user_ai_secret", {
      p_user_id: userId,
      p_encrypted_key: encryptedKey,
      p_iv: iv,
    });
    if (rpcErr) {
      return errorResponse("KEY_STORAGE_ERROR", "Failed to store encrypted API key.", 500);
    }

    const { data: updatedSettings, error: updErr } = await adminClient
      .from("user_ai_settings")
      .upsert(
        {
          user_id: userId,
          has_api_key: true,
          api_key_masked: masked,
          connection_status: "unconfigured",
          last_error_message: "",
        },
        { onConflict: "user_id" },
      )
      .select("*")
      .single();

    if (updErr) {
      return errorResponse("SETTINGS_UPDATE_ERROR", "Failed to update AI settings.", 500);
    }

    await adminClient.from("ai_usage_logs").insert({
      user_id: userId,
      action_type: "save_key",
      status: "ok",
    });

    return jsonResponse({ settings: updatedSettings });
  }

  // 3. Remove API Key
  if (action === "remove_key") {
    await adminClient.rpc("service_delete_user_ai_secret", { p_user_id: userId });
    const { data: updatedSettings, error: updErr } = await adminClient
      .from("user_ai_settings")
      .update({
        has_api_key: false,
        api_key_masked: "",
        connection_status: "unconfigured",
        last_connected_at: null,
        last_error_message: "",
      })
      .eq("user_id", userId)
      .select("*")
      .single();

    if (updErr) {
      return errorResponse("SETTINGS_UPDATE_ERROR", "Failed to remove API key metadata.", 500);
    }
    return jsonResponse({ settings: updatedSettings });
  }

  // Decrypt user's own stored API key for all remaining actions
  if (!hasEncryptionSecret()) {
    return errorResponse(
      "MISSING_ENCRYPTION_SECRET",
      "Server secret GEMINI_KEY_ENCRYPTION_SECRET is not configured in Supabase Edge Function Secrets.",
      503,
    );
  }

  const { data: secretRows, error: secErr } = await adminClient.rpc("service_get_user_ai_secret", {
    p_user_id: userId,
  });
  const secretRow = Array.isArray(secretRows) ? secretRows[0] : null;
  if (secErr || !secretRow?.encrypted_key || !secretRow?.iv) {
    return errorResponse("NO_API_KEY", "No Gemini API key configured for your account. Add one in AI Settings.", 400);
  }

  let apiKey: string;
  try {
    apiKey = await decryptApiKey(secretRow.encrypted_key, secretRow.iv);
  } catch {
    return errorResponse("DECRYPT_FAILED", "Stored API key could not be decrypted. Please re-save your Gemini API key.", 400);
  }

  const modelId = String(body.modelId ?? aiSettings?.model_id ?? "gemini-flash-lite-latest").trim();
  const temperature = Number(aiSettings?.temperature ?? 0.4);
  const maxOutputTokens = Number(aiSettings?.max_output_tokens ?? 2048);

  // 4. Dynamic List Models
  if (action === "list_models") {
    try {
      const resp = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
        headers: { "x-goog-api-key": apiKey },
      });
      if (!resp.ok) {
        if (resp.status === 400 || resp.status === 401 || resp.status === 403) {
          return errorResponse("INVALID_API_KEY", "Gemini rejected your API key while listing models.", 400);
        }
        return errorResponse("GEMINI_UPSTREAM_ERROR", `Failed to fetch Gemini models (${resp.status}).`, 502);
      }
      const data = await resp.json();
      const models = (Array.isArray(data?.models) ? data.models : [])
        .filter(
          (m: { name?: string; supportedGenerationMethods?: string[] }) =>
            Array.isArray(m.supportedGenerationMethods) &&
            m.supportedGenerationMethods.includes("generateContent") &&
            typeof m.name === "string",
        )
        .map((m: { name: string; displayName?: string; description?: string }) => ({
          id: m.name.replace(/^models\//, ""),
          displayName: m.displayName ?? m.name.replace(/^models\//, ""),
          description: m.description ?? "",
        }));

      await adminClient.from("ai_usage_logs").insert({
        user_id: userId,
        action_type: "list_models",
        status: "ok",
      });
      return jsonResponse({ models });
    } catch {
      return errorResponse("NETWORK_ERROR", "Network error reaching Gemini models endpoint.", 502);
    }
  }

  // 5. Test API Connection
  if (action === "test_connection") {
    try {
      await callGeminiApi({
        apiKey,
        modelId,
        systemText: "Respond only with OK.",
        contents: [{ role: "user", parts: [{ text: "Health check: reply OK" }] }],
        temperature: 0,
        maxOutputTokens: 256,
      });

      const nowIso = new Date().toISOString();
      const { data: updatedSettings } = await adminClient
        .from("user_ai_settings")
        .update({
          model_id: modelId,
          connection_status: "connected",
          last_connected_at: nowIso,
          last_error_message: "",
        })
        .eq("user_id", userId)
        .select("*")
        .single();

      await adminClient.from("ai_usage_logs").insert({
        user_id: userId,
        action_type: "test_connection",
        model_id: modelId,
        status: "ok",
      });

      return jsonResponse({ ok: true, settings: updatedSettings });
    } catch (e: unknown) {
      const errObj = (e && typeof e === "object" ? e : {}) as { code?: string; status?: number; message?: string };
      const msg = errObj.message || "Connection test failed.";
      await adminClient
        .from("user_ai_settings")
        .update({
          connection_status: "error",
          last_error_message: msg,
        })
        .eq("user_id", userId);

      await adminClient.from("ai_usage_logs").insert({
        user_id: userId,
        action_type: "test_connection",
        model_id: modelId,
        status: errObj.code ?? "error",
      });

      return errorResponse(errObj.code ?? "CONNECTION_FAILED", msg, errObj.status ?? 400);
    }
  }

  // All intelligence tasks require AI enabled
  if (aiSettings && !aiSettings.ai_enabled) {
    return errorResponse("AI_DISABLED", "AI assistance is currently disabled in AI Settings.", 403);
  }

  const styleGuide = STYLE_INSTRUCTIONS[aiSettings?.response_style ?? "balanced"] ?? STYLE_INSTRUCTIONS.balanced;
  const customInstr = aiSettings?.custom_instructions?.trim()
    ? `\nUser's custom coaching instructions:\n${aiSettings.custom_instructions.trim()}`
    : "";

  const baseSystemPrompt = `You are REPLOG AI, an expert evidence-based strength, hypertrophy, and sports nutrition assistant integrated into the user's personal fitness OS.
Style rule: ${styleGuide}${customInstr}
Integrity rules:
- Use ONLY the provided real user database context. Never invent logged workouts, PRs, weights, or calorie entries that do not exist in the context.
- If data is missing, state clearly what is missing rather than fabricating numbers.
- Respect the user's unit_system preference in explanatory prose, while storing numeric schema fields in metric (kg) when requested by schema.
- Output strictly valid JSON matching the requested schema.`;

  try {
    let taskPrompt = "";
    let schema: unknown = undefined;
    let includeExerciseCatalog = false;
    let focusWorkoutId: string | undefined;

    if (action === "coach_chat") {
      const userMessage = String(body.message ?? "").trim();
      if (!userMessage) return errorResponse("BAD_REQUEST", "Message cannot be empty.", 400);
      schema = SCHEMAS.coach_chat;
      const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
      const context = await buildCompactFitnessContext(userClient, userId);

      const contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [
        {
          role: "user",
          parts: [{ text: `USER FITNESS CONTEXT (JSON):\n${JSON.stringify(context)}` }],
        },
        ...history.map((h: { role?: string; content?: string }) => ({
          role: (h.role === "assistant" ? "model" : "user") as "user" | "model",
          parts: [{ text: String(h.content ?? "") }],
        })),
        { role: "user", parts: [{ text: userMessage }] },
      ];

      const rawText = await callGeminiApi({
        apiKey,
        modelId,
        systemText: `${baseSystemPrompt}\nIf the user asks for a workout recommendation or next workout, include a concrete 'suggestedPlan' object; otherwise set 'suggestedPlan' to null.`,
        contents,
        temperature,
        maxOutputTokens,
        responseSchema: schema,
      });

      const parsed = parseModelJson(rawText);
      await adminClient.from("ai_usage_logs").insert({
        user_id: userId,
        action_type: action,
        model_id: modelId,
        status: "ok",
      });
      return jsonResponse({ data: parsed, modelId });
    }

    if (action === "workout_analysis") {
      focusWorkoutId = typeof body.workoutId === "string" ? body.workoutId : undefined;
      schema = SCHEMAS.workout_analysis;
      const context = await buildCompactFitnessContext(userClient, userId, { focusWorkoutId });
      taskPrompt = focusWorkoutId
        ? `Analyze workout id="${focusWorkoutId}" in the context, comparing it against previous sessions, identifying stalled lifts, excessive volume, missing muscle groups across the 7-day muscle_sets_7d map, exercise substitution ideas, next-session weight/rep targets, and optionally a suggestedPlan.`
        : `Analyze the user's recent training block, workout split, weekly muscle-group volume (muscle_sets_7d), missing muscle groups, stalled exercises, excessive volume risks, substitutions, and next-session targets. Optionally include a suggestedPlan.`;

      const rawText = await callGeminiApi({
        apiKey,
        modelId,
        systemText: baseSystemPrompt,
        contents: [
          { role: "user", parts: [{ text: `USER FITNESS CONTEXT (JSON):\n${JSON.stringify(context)}\n\nTASK:\n${taskPrompt}` }] },
        ],
        temperature,
        maxOutputTokens,
        responseSchema: schema,
      });
      const parsed = parseModelJson(rawText);
      await adminClient.from("ai_usage_logs").insert({ user_id: userId, action_type: action, model_id: modelId, status: "ok" });
      return jsonResponse({ data: parsed, modelId });
    }

    if (action === "nutrition_analysis") {
      schema = SCHEMAS.nutrition_analysis;
      const targetDate = typeof body.logDate === "string" ? body.logDate : undefined;
      const context = await buildCompactFitnessContext(userClient, userId);
      taskPrompt = `Analyze the user's daily nutrition (${targetDate ?? context.today}), 14-day calorie/protein averages, macro distribution, inconsistent logging days, and suggest practical meals and high-protein Indian food options aligned with their remaining calories/macros and fitness goal.`;

      const rawText = await callGeminiApi({
        apiKey,
        modelId,
        systemText: baseSystemPrompt,
        contents: [
          { role: "user", parts: [{ text: `USER FITNESS CONTEXT (JSON):\n${JSON.stringify(context)}\n\nTASK:\n${taskPrompt}` }] },
        ],
        temperature,
        maxOutputTokens,
        responseSchema: schema,
      });
      const parsed = parseModelJson(rawText);
      await adminClient.from("ai_usage_logs").insert({ user_id: userId, action_type: action, model_id: modelId, status: "ok" });
      return jsonResponse({ data: parsed, modelId });
    }

    if (action === "nl_food") {
      const text = String(body.text ?? "").trim();
      const defaultCategory = String(body.defaultCategory ?? "Lunch");
      if (!text) return errorResponse("BAD_REQUEST", "Food description cannot be empty.", 400);
      schema = SCHEMAS.nl_food;
      taskPrompt = `Parse this natural-language food entry into structured items with honest estimated nutrition values (kcal, protein_g, carbs_g, fats_g, fiber_g). Use reasonable standard portion sizes (e.g., Indian roti ~40g, boiled egg ~50g, milk in ml). Default meal_category to "${defaultCategory}" unless meal context implies otherwise. Set estimate_disclaimer clearly noting these are AI estimates to verify against labels.\n\nENTRY:\n"${text}"`;

      const rawText = await callGeminiApi({
        apiKey,
        modelId,
        systemText: baseSystemPrompt,
        contents: [{ role: "user", parts: [{ text: taskPrompt }] }],
        temperature: Math.min(temperature, 0.3),
        maxOutputTokens,
        responseSchema: schema,
      });
      const parsed = parseModelJson(rawText);
      await adminClient.from("ai_usage_logs").insert({ user_id: userId, action_type: action, model_id: modelId, status: "ok" });
      return jsonResponse({ data: parsed, modelId });
    }

    if (action === "nl_workout") {
      const text = String(body.text ?? "").trim();
      if (!text) return errorResponse("BAD_REQUEST", "Workout description cannot be empty.", 400);
      includeExerciseCatalog = true;
      schema = SCHEMAS.nl_workout;
      const context = await buildCompactFitnessContext(userClient, userId, { includeExerciseCatalog });
      taskPrompt = `Parse this natural-language workout log into structured exercises and sets. Match each movement to the closest entry in exercise_catalog by setting matched_exercise_id and exact exercise_name and primary_muscle when a match exists; if no exact match exists, set matched_exercise_id to null and add a warning so the user can confirm. Convert weights to kg (note user's unit_system is ${context.athlete.unit_system}; if entry specifies kg keep kg, if lb convert to kg). set_type must be one of "working", "warmup", "dropset", "failure".\n\nEXERCISE CATALOG:\n${JSON.stringify(context.exercise_catalog)}\n\nWORKOUT ENTRY:\n"${text}"`;

      const rawText = await callGeminiApi({
        apiKey,
        modelId,
        systemText: baseSystemPrompt,
        contents: [{ role: "user", parts: [{ text: taskPrompt }] }],
        temperature: Math.min(temperature, 0.25),
        maxOutputTokens,
        responseSchema: schema,
      });
      const parsed = parseModelJson(rawText);
      await adminClient.from("ai_usage_logs").insert({ user_id: userId, action_type: action, model_id: modelId, status: "ok" });
      return jsonResponse({ data: parsed, modelId });
    }

    if (action === "weekly_report") {
      schema = SCHEMAS.weekly_report;
      const context = await buildCompactFitnessContext(userClient, userId);
      taskPrompt = `Generate an insightful Weekly Fitness Report strictly grounded in stats_7d, body_metrics_history, nutrition_daily_14d, recent_workouts, and personal_records. Never invent missing stats.`;

      const rawText = await callGeminiApi({
        apiKey,
        modelId,
        systemText: baseSystemPrompt,
        contents: [
          { role: "user", parts: [{ text: `USER FITNESS CONTEXT (JSON):\n${JSON.stringify(context)}\n\nTASK:\n${taskPrompt}` }] },
        ],
        temperature,
        maxOutputTokens,
        responseSchema: schema,
      });
      const parsed = parseModelJson(rawText);

      const endIso = context.today;
      const startIso = isoDateDaysAgo(6);
      const { data: savedReport, error: repErr } = await userClient
        .from("ai_weekly_reports")
        .insert({
          user_id: userId,
          week_start_date: startIso,
          week_end_date: endIso,
          stats_snapshot: context.stats_7d,
          report_json: parsed,
          model_id: modelId,
        })
        .select("*")
        .single();

      if (repErr) {
        return errorResponse("REPORT_SAVE_ERROR", "Generated report could not be saved.", 500);
      }

      await adminClient.from("ai_usage_logs").insert({ user_id: userId, action_type: action, model_id: modelId, status: "ok" });
      return jsonResponse({ data: parsed, report: savedReport, modelId });
    }

    return errorResponse("UNKNOWN_ACTION", `Unsupported action "${action}".`, 400);
  } catch (e: unknown) {
    if (e instanceof SyntaxError) {
      await adminClient.from("ai_usage_logs").insert({ user_id: userId, action_type: action, model_id: modelId, status: "INVALID_AI_RESPONSE" });
      return errorResponse("INVALID_AI_RESPONSE", "Gemini returned malformed JSON. Please try again.", 502);
    }
    const errObj = (e && typeof e === "object" ? e : {}) as { code?: string; status?: number; message?: string };
    await adminClient.from("ai_usage_logs").insert({
      user_id: userId,
      action_type: action,
      model_id: modelId,
      status: errObj.code ?? "ERROR",
    });
    return errorResponse(errObj.code ?? "AI_ERROR", errObj.message ?? "AI request failed.", errObj.status ?? 500);
  }
});
