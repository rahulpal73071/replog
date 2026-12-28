import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { ConfirmDialog, ErrorState, PageHeader, PageSkeleton } from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  AI_RESPONSE_STYLES,
  AiProxyError,
  FALLBACK_GEMINI_MODELS,
  type AiResponseStyle,
} from './aiSchemas'
import {
  getAiStatus,
  listGeminiModels,
  removeGeminiApiKey,
  saveGeminiApiKey,
  testGeminiConnection,
  updateAiPreferences,
  type GeminiModelOption,
} from './aiService'

export function AiSettingsPage() {
  const { user } = useAuth()
  const qc = useQueryClient()

  // Key form state (kept strictly in component state; never persisted to localStorage)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [showKeyInput, setShowKeyInput] = useState(false)
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false)

  // Preferences state
  const [aiEnabled, setAiEnabled] = useState(true)
  const [modelId, setModelId] = useState('gemini-flash-lite-latest')
  const [temperature, setTemperature] = useState(0.4)
  const [maxTokens, setMaxTokens] = useState('2048')
  const [responseStyle, setResponseStyle] = useState<AiResponseStyle>('balanced')
  const [customInstructions, setCustomInstructions] = useState('')

  // Dynamically fetched model list + inline actionable error state
  const [dynamicModels, setDynamicModels] = useState<GeminiModelOption[]>([])
  const [actionError, setActionError] = useState<{ code: string; message: string; hint: string } | null>(
    null
  )

  const statusQuery = useQuery({
    queryKey: ['ai-status', user?.id],
    enabled: !!user,
    queryFn: () => getAiStatus(),
  })

  const settings = statusQuery.data?.settings ?? null
  const secretConfigured = statusQuery.data?.secretConfigured ?? false

  useEffect(() => {
    if (!settings) return
    setAiEnabled(settings.ai_enabled)
    setModelId(settings.model_id || 'gemini-flash-lite-latest')
    setTemperature(Number(settings.temperature ?? 0.4))
    setMaxTokens(String(settings.max_output_tokens ?? 2048))
    const validStyle = AI_RESPONSE_STYLES.some((s) => s.value === settings.response_style)
      ? (settings.response_style as AiResponseStyle)
      : 'balanced'
    setResponseStyle(validStyle)
    setCustomInstructions(settings.custom_instructions ?? '')
  }, [settings])

  const modelChoices = useMemo(() => {
    const map = new Map<string, GeminiModelOption>()
    for (const m of dynamicModels) {
      map.set(m.id, m)
    }
    for (const fallback of FALLBACK_GEMINI_MODELS) {
      if (!map.has(fallback.id)) {
        map.set(fallback.id, { ...fallback })
      }
    }
    if (modelId && !map.has(modelId)) {
      map.set(modelId, {
        id: modelId,
        displayName: `${modelId} (Custom ID)`,
        description: 'Manually specified Gemini model identifier',
      })
    }
    return Array.from(map.values())
  }, [dynamicModels, modelId])

  const handleProxyError = (err: unknown) => {
    if (err instanceof AiProxyError) {
      setActionError({ code: err.code, message: err.message, hint: err.hint })
      toast.error(err.message)
      return
    }
    const msg = err instanceof Error ? err.message : 'Unexpected error communicating with AI service.'
    setActionError({ code: 'AI_ERROR', message: msg, hint: 'Verify AI Settings and retry.' })
    toast.error(msg)
  }

  const saveKeyMutation = useMutation({
    mutationFn: () => saveGeminiApiKey(apiKeyInput),
    onSuccess: () => {
      setActionError(null)
      setApiKeyInput('')
      setShowKeyInput(false)
      qc.invalidateQueries({ queryKey: ['ai-status', user?.id] })
      toast.success('Gemini API key encrypted & saved securely on server')
    },
    onError: handleProxyError,
  })

  const removeKeyMutation = useMutation({
    mutationFn: () => removeGeminiApiKey(),
    onSuccess: () => {
      setActionError(null)
      setConfirmRemoveOpen(false)
      setDynamicModels([])
      qc.invalidateQueries({ queryKey: ['ai-status', user?.id] })
      toast.success('Gemini API key removed from server')
    },
    onError: handleProxyError,
  })

  const fetchModelsMutation = useMutation({
    mutationFn: () => listGeminiModels(),
    onSuccess: (res) => {
      setActionError(null)
      setDynamicModels(res.models)
      toast.success(`Loaded ${res.models.length} Gemini models from Google API`)
    },
    onError: handleProxyError,
  })

  const testConnectionMutation = useMutation({
    mutationFn: () => testGeminiConnection(modelId),
    onSuccess: () => {
      setActionError(null)
      qc.invalidateQueries({ queryKey: ['ai-status', user?.id] })
      toast.success(`Connected cleanly using ${modelId}`)
    },
    onError: (err) => {
      qc.invalidateQueries({ queryKey: ['ai-status', user?.id] })
      handleProxyError(err)
    },
  })

  const savePrefsMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Not signed in')
      const cleanModel = modelId.trim() || 'gemini-flash-lite-latest'
      const parsedTokens = Math.min(8192, Math.max(128, Math.round(Number(maxTokens) || 2048)))
      const parsedTemp = Math.min(1.5, Math.max(0, Math.round(temperature * 100) / 100))

      return updateAiPreferences(user.id, {
        ai_enabled: aiEnabled,
        model_id: cleanModel,
        temperature: parsedTemp,
        max_output_tokens: parsedTokens,
        response_style: responseStyle,
        custom_instructions: customInstructions.trim(),
      })
    },
    onSuccess: () => {
      setActionError(null)
      qc.invalidateQueries({ queryKey: ['ai-status', user?.id] })
      toast.success('AI coach preferences saved')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (statusQuery.isLoading) return <PageSkeleton cards={3} />
  if (statusQuery.isError) {
    return (
      <ErrorState
        message={(statusQuery.error as Error)?.message}
        onRetry={() => statusQuery.refetch()}
      />
    )
  }

  const connectionBadge = (() => {
    if (!settings?.has_api_key) {
      return (
        <Badge variant="outline" className="gap-1.5">
          <WifiOff className="h-3 w-3" /> Not Configured
        </Badge>
      )
    }
    if (settings.connection_status === 'connected') {
      return (
        <Badge variant="lime" className="gap-1.5">
          <Wifi className="h-3 w-3" /> Connected
        </Badge>
      )
    }
    if (settings.connection_status === 'error') {
      return (
        <Badge variant="destructive" className="gap-1.5">
          <AlertTriangle className="h-3 w-3" /> Error
        </Badge>
      )
    }
    return (
      <Badge variant="blue" className="gap-1.5">
        <KeyRound className="h-3 w-3" /> Key Saved — Run Test
      </Badge>
    )
  })()

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Settings"
        description="Configure your personal Google Gemini API key, model, and coaching behavior without touching code."
        actions={
          <Button variant="outline" asChild>
            <Link to="/ai-coach">
              <Sparkles className="h-4 w-4 text-[#4B720B] dark:text-[#C5F36A]" />
              Open AI Coach
            </Link>
          </Button>
        }
      />

      {!secretConfigured && (
        <Card className="border-amber-500/40 bg-amber-500/10">
          <CardContent className="p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-foreground">
                Server Encryption Secret Required Before Saving API Keys
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                For your security, REPLOG refuses to store Gemini API keys in plaintext or in{' '}
                <code>localStorage</code>. Add an Edge Function secret named{' '}
                <code>GEMINI_KEY_ENCRYPTION_SECRET</code> (any 32+ character random passphrase) in your
                Supabase Dashboard under <strong>Edge Functions → Secrets</strong>, then refresh this page.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {actionError && (
        <Card className="border-destructive/40 bg-destructive/10">
          <CardContent className="p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">{actionError.message}</span>
                <Badge variant="outline" className="text-[10px]">
                  {actionError.code}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">{actionError.hint}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Connection Status Summary Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Connection Status</p>
              <div className="mt-1.5">{connectionBadge}</div>
              {settings?.last_error_message && settings.connection_status === 'error' && (
                <p className="mt-1.5 text-xs text-destructive line-clamp-2">
                  {settings.last_error_message}
                </p>
              )}
            </div>
            <Bot className="h-8 w-8 text-muted-foreground/40" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Active Gemini Model</p>
            <p className="mt-1.5 text-base font-semibold tracking-tight truncate">
              {settings?.model_id || modelId}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {settings?.ai_enabled ? 'AI Features Active' : 'AI Features Paused'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Last Successful Connection</p>
            <p className="mt-1.5 text-sm font-semibold tabular-nums">
              {settings?.last_connected_at
                ? format(new Date(settings.last_connected_at), 'PP · p')
                : 'Not verified yet'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Per-user isolated proxy via Edge Function
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* API Key Management */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[#4B720B] dark:text-[#C5F36A]" />
              Personal Gemini API Key
            </CardTitle>
            <CardDescription>
              Encrypted server-side with AES-256-GCM before storage. Full keys are never displayed or returned to your browser after saving.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {settings?.has_api_key && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/40 px-3.5 py-2.5">
                <div>
                  <p className="text-xs text-muted-foreground">Saved Key (Masked)</p>
                  <p className="font-mono text-sm font-medium">{settings.api_key_masked}</p>
                </div>
                <Badge variant="lime" className="gap-1">
                  <ShieldCheck className="h-3 w-3" /> Encrypted at Rest
                </Badge>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="gemini-api-key">
                {settings?.has_api_key ? 'Replace Saved API Key' : 'Enter Gemini API Key'}
              </Label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    id="gemini-api-key"
                    type={showKeyInput ? 'text' : 'password'}
                    autoComplete="off"
                    spellCheck={false}
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="AIzaSy..."
                    className="pr-10 font-mono text-sm"
                  />
                  <button
                    type="button"
                    aria-label={showKeyInput ? 'Hide API key' : 'Show API key'}
                    onClick={() => setShowKeyInput((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showKeyInput ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <Button
                  variant="lime"
                  disabled={
                    !secretConfigured ||
                    apiKeyInput.trim().length < 20 ||
                    saveKeyMutation.isPending
                  }
                  onClick={() => saveKeyMutation.mutate()}
                >
                  {saveKeyMutation.isPending ? 'Saving...' : 'Save Key'}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Create a free Google AI Studio key anytime and paste it above. Replace it anytime without redeploying.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                variant="outline"
                disabled={!settings?.has_api_key || testConnectionMutation.isPending}
                onClick={() => testConnectionMutation.mutate()}
              >
                <CheckCircle2 className="h-4 w-4" />
                {testConnectionMutation.isPending ? 'Testing Connection...' : 'Test API Connection'}
              </Button>

              {settings?.has_api_key && (
                <Button
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  disabled={removeKeyMutation.isPending}
                  onClick={() => setConfirmRemoveOpen(true)}
                >
                  <Trash2 className="h-4 w-4" />
                  Remove Key
                </Button>
              )}
            </div>

            <div className="rounded-xl border border-border/80 bg-secondary/25 p-3 space-y-1.5 text-xs text-muted-foreground">
              <p className="font-medium text-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#5E9BFF]" />
                Zero-Trust Security Architecture
              </p>
              <ul className="list-disc pl-4 space-y-0.5">
                <li>Keys never touch <code>localStorage</code>, Vite env vars, or browser telemetry.</li>
                <li>Every AI call authenticates your Supabase session JWT before decrypting your key server-side.</li>
                <li>Enforces per-user rate limiting (20 requests/min) and structured JSON validation via Zod.</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Model & Behavior Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-[#5E9BFF]" />
              Model & Assistant Preferences
            </CardTitle>
            <CardDescription>
              Tune model intelligence, response length, coaching tone, and custom dietary/training rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="text-sm font-medium">Enable AI Assistant</p>
                <p className="text-xs text-muted-foreground">
                  Toggle all Gemini intelligence features across your account
                </p>
              </div>
              <Switch checked={aiEnabled} onCheckedChange={setAiEnabled} />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Gemini Model Selection</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={!settings?.has_api_key || fetchModelsMutation.isPending}
                  onClick={() => fetchModelsMutation.mutate()}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${fetchModelsMutation.isPending ? 'animate-spin' : ''}`}
                  />
                  Fetch Available Models
                </Button>
              </div>

              <Select value={modelId} onValueChange={setModelId}>
                <SelectTrigger className="[&>span]:truncate">
                  <SelectValue placeholder="Choose Gemini model" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {modelChoices.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.displayName} ({m.id})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="space-y-1">
                <Label htmlFor="manual-model-id" className="text-xs text-muted-foreground">
                  Manual Model ID Fallback
                </Label>
                <Input
                  id="manual-model-id"
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  placeholder="gemini-flash-lite-latest"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Response Style</Label>
                <Select
                  value={responseStyle}
                  onValueChange={(v) => setResponseStyle(v as AiResponseStyle)}
                >
                  <SelectTrigger className="[&>span]:truncate">
                    <SelectValue>
                      {AI_RESPONSE_STYLES.find((s) => s.value === responseStyle)?.label ?? 'Balanced'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {AI_RESPONSE_STYLES.map((style) => (
                      <SelectItem key={style.value} value={style.value}>
                        {style.label} — {style.description}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {AI_RESPONSE_STYLES.find((s) => s.value === responseStyle)?.description}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="max-tokens-input">Max Response Length (Tokens)</Label>
                <Input
                  id="max-tokens-input"
                  type="number"
                  min={128}
                  max={8192}
                  step={128}
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="temperature-slider">Temperature (Creativity vs Precision)</Label>
                <span className="text-xs font-mono tabular-nums text-muted-foreground">
                  {temperature.toFixed(1)}
                </span>
              </div>
              <input
                id="temperature-slider"
                type="range"
                min={0}
                max={1.5}
                step={0.1}
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="w-full accent-[#C5F36A] cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>0.0 (Deterministic)</span>
                <span>0.4 (Balanced)</span>
                <span>1.5 (Creative)</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="custom-ai-instructions">Custom AI Instructions</Label>
              <Textarea
                id="custom-ai-instructions"
                rows={3}
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                placeholder="Example: Prefer vegetarian + egg Indian meals, focus on upper-chest hypertrophy, avoid heavy spinal axial loading due to lower-back sensitivity."
              />
            </div>

            <Button
              variant="lime"
              onClick={() => savePrefsMutation.mutate()}
              disabled={savePrefsMutation.isPending}
            >
              {savePrefsMutation.isPending ? 'Saving Preferences...' : 'Save AI Preferences'}
            </Button>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmRemoveOpen}
        onOpenChange={setConfirmRemoveOpen}
        title="Remove Saved Gemini API Key?"
        description="Your encrypted API key will be permanently wiped from the server. You can paste a new key here anytime."
        confirmLabel="Remove API Key"
        destructive
        loading={removeKeyMutation.isPending}
        onConfirm={() => removeKeyMutation.mutate()}
      />
    </div>
  )
}
