import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  Bot,
  CalendarDays,
  CheckCircle2,
  Dumbbell,
  FileBarChart2,
  KeyRound,
  Send,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { formatVolume, formatWeight, type UnitSystem } from '@/lib/fitness/units'
import {
  ConfirmDialog,
  EmptyState,
  KpiCard,
  PageHeader,
  PageSkeleton,
} from '@/components/shared/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { ApplyPlanDialog } from './ApplyPlanDialog'
import {
  AiProxyError,
  COACH_STARTER_PROMPTS,
  CoachResponseSchema,
  WeeklyReportSchema,
  WeeklyStatsSnapshotSchema,
  type CoachResponse,
  type SuggestedPlan,
} from './aiSchemas'
import {
  clearCoachHistory,
  generateWeeklyReport,
  getAiStatus,
  listCoachMessages,
  listWeeklyReports,
  sendCoachMessage,
} from './aiService'

export function AiCoachPage() {
  const { user, preferences, goals } = useAuth()
  const unit: UnitSystem = (preferences?.unit_system as UnitSystem) ?? 'metric'
  const qc = useQueryClient()

  const [promptInput, setPromptInput] = useState('')
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)
  const [applyPlan, setApplyPlan] = useState<SuggestedPlan | null>(null)
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null)
  const [coachError, setCoachError] = useState<{ code: string; message: string; hint: string } | null>(
    null
  )

  const statusQuery = useQuery({
    queryKey: ['ai-status', user?.id],
    enabled: !!user,
    queryFn: () => getAiStatus(),
  })

  const messagesQuery = useQuery({
    queryKey: ['ai-coach-messages', user?.id],
    enabled: !!user,
    queryFn: () => listCoachMessages(user!.id),
  })

  const reportsQuery = useQuery({
    queryKey: ['ai-weekly-reports', user?.id],
    enabled: !!user,
    queryFn: () => listWeeklyReports(user!.id),
  })

  const settings = statusQuery.data?.settings ?? null
  const isReady = !!settings?.has_api_key && !!settings?.ai_enabled

  const sendMutation = useMutation({
    mutationFn: async (textToSend: string) => {
      if (!user) throw new Error('Sign in required')
      const clean = textToSend.trim()
      if (!clean) throw new Error('Enter a question for your coach.')
      const history = (messagesQuery.data ?? []).map((m) => ({
        role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        content: m.content,
      }))
      return sendCoachMessage({
        userId: user.id,
        message: clean,
        history,
      })
    },
    onSuccess: () => {
      setCoachError(null)
      setPromptInput('')
      qc.invalidateQueries({ queryKey: ['ai-coach-messages', user?.id] })
    },
    onError: (err: unknown) => {
      if (err instanceof AiProxyError) {
        setCoachError({ code: err.code, message: err.message, hint: err.hint })
        toast.error(err.message)
      } else {
        const msg = err instanceof Error ? err.message : 'Failed to contact AI Coach.'
        setCoachError({ code: 'AI_ERROR', message: msg, hint: 'Verify your Gemini key in AI Settings.' })
        toast.error(msg)
      }
    },
  })

  const clearMutation = useMutation({
    mutationFn: () => clearCoachHistory(user!.id),
    onSuccess: () => {
      setConfirmClearOpen(false)
      qc.invalidateQueries({ queryKey: ['ai-coach-messages', user?.id] })
      toast.success('Conversation history cleared')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const reportMutation = useMutation({
    mutationFn: () => generateWeeklyReport(),
    onSuccess: (res) => {
      setCoachError(null)
      setSelectedReportId(res.report.id)
      qc.invalidateQueries({ queryKey: ['ai-weekly-reports', user?.id] })
      toast.success('Weekly fitness report generated from your logged stats')
    },
    onError: (err: unknown) => {
      if (err instanceof AiProxyError) {
        setCoachError({ code: err.code, message: err.message, hint: err.hint })
        toast.error(err.message)
      } else {
        toast.error((err as Error)?.message ?? 'Failed to generate report')
      }
    },
  })

  if (statusQuery.isLoading || messagesQuery.isLoading) {
    return <PageSkeleton cards={3} />
  }

  const messages = messagesQuery.data ?? []
  const reports = reportsQuery.data ?? []
  const activeReport =
    reports.find((r) => r.id === selectedReportId) ?? reports[0] ?? null

  const activeReportParsed = activeReport
    ? WeeklyReportSchema.safeParse(activeReport.report_json)
    : null
  const activeStatsParsed = activeReport
    ? WeeklyStatsSnapshotSchema.safeParse(activeReport.stats_snapshot)
    : null

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!promptInput.trim() || sendMutation.isPending) return
    sendMutation.mutate(promptInput)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Coach & Weekly Reports"
        description="Evidence-based guidance grounded directly in your workouts, PRs, bodyweight trend, and nutrition logs."
        actions={
          <div className="flex items-center gap-2">
            {settings?.model_id && (
              <Badge variant="outline" className="font-mono text-xs">
                {settings.model_id}
              </Badge>
            )}
            <Button variant="outline" size="sm" asChild>
              <Link to="/ai-settings">
                <KeyRound className="h-4 w-4" />
                AI Settings
              </Link>
            </Button>
          </div>
        }
      />

      {!isReady && (
        <Card className="border-[#C5F36A]/35 bg-[#C5F36A]/5">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#4B720B] dark:text-[#C5F36A]" />
                {!settings?.has_api_key
                  ? 'Add Your Gemini API Key to Activate AI Coach'
                  : 'AI Features Are Currently Disabled'}
              </p>
              <p className="text-xs text-muted-foreground">
                {!settings?.has_api_key
                  ? 'Store your personal Google Gemini API key securely in AI Settings. Keys are encrypted server-side per account.'
                  : 'Turn on "Enable AI Assistant" in AI Settings to resume coaching insights.'}
              </p>
            </div>
            <Button variant="lime" size="sm" asChild>
              <Link to="/ai-settings">Configure AI Settings</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {coachError && (
        <Card className="border-destructive/40 bg-destructive/10">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-destructive" />
                <span className="text-sm font-semibold">{coachError.message}</span>
                <Badge variant="outline" className="text-[10px]">
                  {coachError.code}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">{coachError.hint}</p>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/ai-settings">Check AI Settings</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="coach" className="space-y-5">
        <TabsList>
          <TabsTrigger value="coach" className="gap-1.5">
            <Bot className="h-4 w-4" />
            AI Fitness Coach
          </TabsTrigger>
          <TabsTrigger value="report" className="gap-1.5">
            <FileBarChart2 className="h-4 w-4" />
            Weekly Fitness Report
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: CONVERSATIONAL FITNESS COACH */}
        <TabsContent value="coach" className="space-y-5">
          {/* Athlete Profile Context Pill Strip */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Live Context Grounding:</span>
            <Badge variant="outline" className="capitalize">
              Goal: {(goals?.fitness_goal ?? 'recomposition').replace('_', ' ')}
            </Badge>
            <Badge variant="outline">
              Target: {goals?.calories_target ?? 2400} kcal · {goals?.protein_g_target ?? 160}g P
            </Badge>
            {goals?.height_cm ? (
              <Badge variant="outline">Height: {goals.height_cm} cm</Badge>
            ) : null}
            <Badge variant="outline">Workouts/wk goal: {goals?.weekly_workout_target ?? 4}</Badge>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Conversation Starters */}
            <Card className="lg:col-span-1 h-fit">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#4B720B] dark:text-[#C5F36A]" />
                  Coaching Prompts
                </CardTitle>
                <CardDescription>
                  Click any starter to query your real logged history.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {COACH_STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    disabled={!isReady || sendMutation.isPending}
                    onClick={() => sendMutation.mutate(starter)}
                    className="w-full text-left rounded-xl border border-border bg-secondary/35 px-3 py-2.5 text-xs font-medium text-foreground transition-colors hover:border-[#C5F36A]/50 hover:bg-secondary/70 disabled:opacity-50 flex items-center justify-between gap-2"
                  >
                    <span>{starter}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </CardContent>
            </Card>

            {/* Chat Feed & Composer */}
            <Card className="lg:col-span-2 flex flex-col">
              <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-base">Coach Thread</CardTitle>
                  <CardDescription>
                    Persistent coach history synced to your private account
                  </CardDescription>
                </div>
                {messages.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmClearOpen(true)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                    Clear
                  </Button>
                )}
              </CardHeader>

              <CardContent className="flex-1 flex flex-col gap-4">
                <div className="space-y-4 max-h-[540px] overflow-y-auto pr-1">
                  {messages.length === 0 ? (
                    <EmptyState
                      icon={<Bot className="h-6 w-6" />}
                      title="Ask your AI Fitness Coach anything"
                      description="Your coach analyzes your sets, reps, PR progression, weekly volume, bodyweight trend, and nutrition logs on demand."
                    />
                  ) : (
                    messages.map((msg) => {
                      const isAssistant = msg.role === 'assistant'
                      const parsed = isAssistant && msg.structured_payload
                        ? CoachResponseSchema.safeParse(msg.structured_payload)
                        : null
                      const structured: CoachResponse | null = parsed?.success ? parsed.data : null

                      return (
                        <div
                          key={msg.id}
                          className={`rounded-2xl p-4 border ${
                            isAssistant
                              ? 'border-border bg-secondary/35'
                              : 'border-[#C5F36A]/30 bg-[#C5F36A]/10 ml-6'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-2 text-xs font-semibold">
                              {isAssistant ? (
                                <>
                                  <Bot className="h-4 w-4 text-[#5E9BFF]" />
                                  <span>REPLOG Coach</span>
                                  {msg.model_id && (
                                    <Badge variant="outline" className="text-[10px] font-mono">
                                      {msg.model_id}
                                    </Badge>
                                  )}
                                </>
                              ) : (
                                <>
                                  <User className="h-4 w-4 text-[#4B720B] dark:text-[#C5F36A]" />
                                  <span>You</span>
                                </>
                              )}
                            </div>
                            <span className="text-[11px] text-muted-foreground tabular-nums">
                              {format(new Date(msg.created_at), 'MMM d, p')}
                            </span>
                          </div>

                          <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                            {structured?.answer ?? msg.content}
                          </p>

                          {structured && structured.keyTakeaways.length > 0 && (
                            <div className="mt-3 pt-3 border-t border-border/60 space-y-1.5">
                              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                Key Takeaways
                              </p>
                              <ul className="space-y-1">
                                {structured.keyTakeaways.map((pt, idx) => (
                                  <li
                                    key={idx}
                                    className="text-xs text-foreground/90 flex items-start gap-2"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#4B720B] dark:text-[#C5F36A] mt-0.5" />
                                    <span>{pt}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {structured?.suggestedPlan && (
                            <div className="mt-3 rounded-xl border border-[#C5F36A]/35 bg-card p-3 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                                    <Dumbbell className="h-3.5 w-3.5 text-[#4B720B] dark:text-[#C5F36A]" />
                                    Suggested Plan: {structured.suggestedPlan.name}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {structured.suggestedPlan.exercises.length} exercises · ~
                                    {structured.suggestedPlan.estimatedDurationMin} min
                                  </p>
                                </div>
                                <Button
                                  size="sm"
                                  variant="lime"
                                  onClick={() => setApplyPlan(structured.suggestedPlan)}
                                >
                                  Apply Suggestion
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })
                  )}

                  {sendMutation.isPending && (
                    <div className="rounded-2xl border border-border bg-secondary/35 p-4 text-sm text-muted-foreground flex items-center gap-2">
                      <Sparkles className="h-4 w-4 animate-pulse text-[#C5F36A]" />
                      Analyzing your training, nutrition & PR context with Gemini...
                    </div>
                  )}
                </div>

                <form onSubmit={handleSubmit} className="space-y-2 pt-2 border-t border-border">
                  <Textarea
                    rows={2}
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    disabled={!isReady || sendMutation.isPending}
                    placeholder={
                      isReady
                        ? 'Ask about progressive overload, stalling lifts, calorie targets, or ask for your next workout...'
                        : 'Configure your Gemini API key in AI Settings to start chatting...'
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        if (promptInput.trim() && isReady && !sendMutation.isPending) {
                          sendMutation.mutate(promptInput)
                        }
                      }
                    }}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-muted-foreground">
                      Grounded in bounded 14–30 day database snapshots · Enter to send
                    </span>
                    <Button
                      type="submit"
                      variant="lime"
                      size="sm"
                      disabled={!isReady || !promptInput.trim() || sendMutation.isPending}
                    >
                      <Send className="h-4 w-4" />
                      {sendMutation.isPending ? 'Thinking...' : 'Ask Coach'}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 2: ON-DEMAND WEEKLY FITNESS REPORT */}
        <TabsContent value="report" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {reports.length > 0 &&
                reports.slice(0, 5).map((r) => (
                  <Button
                    key={r.id}
                    size="sm"
                    variant={activeReport?.id === r.id ? 'lime' : 'outline'}
                    onClick={() => setSelectedReportId(r.id)}
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    {r.week_start_date} → {r.week_end_date}
                  </Button>
                ))}
            </div>
            <Button
              variant="lime"
              disabled={!isReady || reportMutation.isPending}
              onClick={() => reportMutation.mutate()}
            >
              <Sparkles className="h-4 w-4" />
              {reportMutation.isPending ? 'Generating Report...' : 'Generate Weekly Report'}
            </Button>
          </div>

          {!activeReport || !activeReportParsed?.success ? (
            <EmptyState
              icon={<FileBarChart2 className="h-6 w-6" />}
              title="No Weekly Report Generated Yet"
              description="Generate a weekly executive summary built strictly from your logged workouts, adherence, volume, bodyweight trend, PRs, and nutrition data."
              action={
                <Button
                  variant="lime"
                  disabled={!isReady || reportMutation.isPending}
                  onClick={() => reportMutation.mutate()}
                >
                  <Sparkles className="h-4 w-4" />
                  {reportMutation.isPending ? 'Generating...' : 'Generate My First Weekly Report'}
                </Button>
              }
            />
          ) : (
            <div className="space-y-5">
              {/* Real Database Stats Snapshot */}
              {activeStatsParsed?.success && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <KpiCard
                    label="Workouts & Adherence"
                    value={`${activeStatsParsed.data.workouts_completed} / ${activeStatsParsed.data.weekly_workout_target}`}
                    subvalue={`${activeStatsParsed.data.adherence_pct}% target adherence (7d)`}
                    accent="lime"
                  />
                  <KpiCard
                    label="7-Day Training Volume"
                    value={formatVolume(activeStatsParsed.data.total_volume_kg, unit)}
                    subvalue={`${activeStatsParsed.data.new_prs_count} new PR${
                      activeStatsParsed.data.new_prs_count === 1 ? '' : 's'
                    } logged`}
                    accent="blue"
                  />
                  <KpiCard
                    label="Avg Daily Nutrition"
                    value={
                      activeStatsParsed.data.avg_daily_calories !== null
                        ? `${activeStatsParsed.data.avg_daily_calories} kcal`
                        : 'No food logs'
                    }
                    subvalue={
                      activeStatsParsed.data.avg_daily_protein_g !== null
                        ? `${activeStatsParsed.data.avg_daily_protein_g}g protein/day (${activeStatsParsed.data.nutrition_days_logged}d logged)`
                        : 'Log meals to compute averages'
                    }
                  />
                  <KpiCard
                    label="Latest Bodyweight"
                    value={
                      activeStatsParsed.data.latest_weight_kg !== null
                        ? formatWeight(activeStatsParsed.data.latest_weight_kg, unit)
                        : 'Not logged'
                    }
                    subvalue={
                      activeStatsParsed.data.weight_delta_recent_kg !== null
                        ? `Recent change: ${
                            activeStatsParsed.data.weight_delta_recent_kg > 0 ? '+' : ''
                          }${activeStatsParsed.data.weight_delta_recent_kg} kg`
                        : 'Add weigh-ins for trend delta'
                    }
                  />
                </div>
              )}

              {/* Narrative & Insights */}
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle>{activeReportParsed.data.headline}</CardTitle>
                      <CardDescription>
                        Period {activeReport.week_start_date} to {activeReport.week_end_date} · Model{' '}
                        {activeReport.model_id}
                      </CardDescription>
                    </div>
                    <Badge variant="lime">Real Data Grounded</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div className="rounded-xl border border-border bg-secondary/35 p-4 space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Training & Strength
                      </p>
                      <p className="text-sm leading-relaxed">
                        {activeReportParsed.data.trainingSummary}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-secondary/35 p-4 space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Nutrition & Protein
                      </p>
                      <p className="text-sm leading-relaxed">
                        {activeReportParsed.data.nutritionSummary}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-secondary/35 p-4 space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Bodyweight Trend
                      </p>
                      <p className="text-sm leading-relaxed">
                        {activeReportParsed.data.bodyweightTrendSummary}
                      </p>
                    </div>
                  </div>

                  {activeStatsParsed?.success && activeStatsParsed.data.new_prs.length > 0 && (
                    <div className="rounded-xl border border-[#C5F36A]/35 bg-[#C5F36A]/10 p-4 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#4B720B] dark:text-[#C5F36A] flex items-center gap-1.5">
                        <Award className="h-4 w-4" />
                        New Personal Records Achieved
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {activeStatsParsed.data.new_prs.map((pr, idx) => (
                          <Badge key={idx} variant="lime">
                            {pr.exercise}: {pr.type.replace('_', ' ')} ({pr.value})
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div className="rounded-xl border border-[#C5F36A]/30 bg-card p-4 space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#4B720B] dark:text-[#C5F36A]">
                        Biggest Improvement
                      </p>
                      <p className="text-sm text-foreground">
                        {activeReportParsed.data.biggestImprovement}
                      </p>
                    </div>

                    <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-amber-500">
                        Areas Needing Attention
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-sm text-muted-foreground">
                        {activeReportParsed.data.areasNeedingAttention.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-[#5E9BFF]/30 bg-card p-4 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#5E9BFF]">
                        Suggested Focus Next Week
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-sm text-foreground">
                        {activeReportParsed.data.nextWeekFocus.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <ApplyPlanDialog
        open={!!applyPlan}
        onOpenChange={(open) => {
          if (!open) setApplyPlan(null)
        }}
        plan={applyPlan}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        onOpenChange={setConfirmClearOpen}
        title="Clear Coach Conversation?"
        description="Deletes your saved AI Coach messages from Supabase. Your workout, PR, and nutrition records remain intact."
        confirmLabel="Clear History"
        destructive
        loading={clearMutation.isPending}
        onConfirm={() => clearMutation.mutate()}
      />
    </div>
  )
}
