import { useMemo, useState, type ChangeEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Camera, Lock, Plus, Scale, Trash2, TrendingDown, TrendingUp } from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { roundTo, toIsoDate } from '@/lib/utils'
import {
  cmToDisplay,
  displayToCm,
  displayToKg,
  kgToDisplay,
  lengthUnitLabel,
  weightUnitLabel,
  type UnitSystem,
} from '@/lib/fitness/units'
import {
  calculateMonthlyWeightTrendDelta,
  calculateWeeklyBodyweightAverages,
} from '@/lib/fitness/body'
import { ChartCard } from '@/components/charts/ChartCard'
import { ConfirmDialog, ErrorState, KpiCard, PageHeader, PageSkeleton } from '@/components/shared/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export function BodyMetricsPage() {
  const { user, preferences } = useAuth()
  const qc = useQueryClient()
  const unitSystem: UnitSystem = (preferences?.unit_system as UnitSystem) || 'metric'
  const wLabel = weightUnitLabel(unitSystem)
  const lLabel = lengthUnitLabel(unitSystem)

  const [logOpen, setLogOpen] = useState(false)
  const [logDate, setLogDate] = useState(() => toIsoDate(new Date()))
  const [weight, setWeight] = useState('')
  const [waist, setWaist] = useState('')
  const [chest, setChest] = useState('')
  const [arms, setArms] = useState('')
  const [thighs, setThighs] = useState('')
  const [hips, setHips] = useState('')
  const [neck, setNeck] = useState('')
  const [bodyFat, setBodyFat] = useState('')
  const [notes, setNotes] = useState('')
  const [customValues, setCustomValues] = useState<Record<string, string>>({})

  const [newFieldOpen, setNewFieldOpen] = useState(false)
  const [fieldName, setFieldName] = useState('')
  const [fieldUnit, setFieldUnit] = useState(lLabel)

  const [photoPose, setPhotoPose] = useState<'front' | 'side' | 'back' | 'other'>('front')
  const [photoDate, setPhotoDate] = useState(() => toIsoDate(new Date()))
  const [photoNotes, setPhotoNotes] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [deleteMetricId, setDeleteMetricId] = useState<string | null>(null)
  const [deletePhoto, setDeletePhoto] = useState<{ id: string; storage_path: string } | null>(null)

  const metricsQuery = useQuery({
    queryKey: ['body-metrics', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const [mRes, defRes, pRes] = await Promise.all([
        supabase
          .from('body_metrics')
          .select('*')
          .eq('user_id', user!.id)
          .order('log_date', { ascending: false }),
        supabase
          .from('custom_metric_definitions')
          .select('*')
          .eq('user_id', user!.id)
          .order('created_at', { ascending: true }),
        supabase
          .from('progress_photos')
          .select('*')
          .eq('user_id', user!.id)
          .order('log_date', { ascending: false }),
      ])
      if (mRes.error) throw mRes.error
      if (defRes.error) throw defRes.error
      if (pRes.error) throw pRes.error

      // Generate private short-lived signed URLs for owner-only photos
      const photosWithUrls = await Promise.all(
        pRes.data.map(async (photo) => {
          const { data: signed } = await supabase.storage
            .from('progress-photos')
            .createSignedUrl(photo.storage_path, 3600)
          return { ...photo, signedUrl: signed?.signedUrl ?? null }
        })
      )

      return {
        metrics: mRes.data,
        customDefs: defRes.data,
        photos: photosWithUrls,
      }
    },
  })

  const metrics = metricsQuery.data?.metrics ?? []
  const customDefs = metricsQuery.data?.customDefs ?? []
  const photos = metricsQuery.data?.photos ?? []

  const weightPoints = useMemo(
    () =>
      metrics
        .filter((m) => m.weight_kg !== null)
        .map((m) => ({ log_date: m.log_date, weight_kg: Number(m.weight_kg) }))
        .sort((a, b) => a.log_date.localeCompare(b.log_date)),
    [metrics]
  )

  const latestMetric = metrics[0] ?? null
  const baselineMetric = metrics.length > 1 ? metrics[metrics.length - 1] : null
  const weeklyAverages = useMemo(() => calculateWeeklyBodyweightAverages(weightPoints), [weightPoints])
  const latestWeeklyAvgKg = weeklyAverages[weeklyAverages.length - 1]?.averageKg ?? null
  const monthlyDeltaKg = useMemo(() => calculateMonthlyWeightTrendDelta(weightPoints), [weightPoints])

  const weightChartData = useMemo(
    () =>
      weightPoints.map((p) => ({
        date: format(new Date(`${p.log_date}T00:00:00`), 'MMM d'),
        weight: kgToDisplay(p.weight_kg, unitSystem),
      })),
    [weightPoints, unitSystem]
  )

  const weeklyAvgChartData = useMemo(
    () =>
      weeklyAverages.map((w) => ({
        label: w.label,
        avg: kgToDisplay(w.averageKg, unitSystem),
      })),
    [weeklyAverages, unitSystem]
  )

  const invalidateBody = () => {
    qc.invalidateQueries({ queryKey: ['body-metrics', user?.id] })
    qc.invalidateQueries({ queryKey: ['overview-data', user?.id] })
    qc.invalidateQueries({ queryKey: ['analytics-data', user?.id] })
    qc.invalidateQueries({ queryKey: ['calendar-data', user?.id] })
  }

  const saveMetricsMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) return
      const parsedCustom: Record<string, number> = {}
      Object.entries(customValues).forEach(([k, v]) => {
        if (v.trim() && !Number.isNaN(Number(v))) {
          parsedCustom[k] = Number(v)
        }
      })

      const { error } = await supabase.from('body_metrics').upsert(
        {
          user_id: user.id,
          log_date: logDate,
          weight_kg: weight.trim() ? displayToKg(Number(weight), unitSystem) : null,
          waist_cm: waist.trim() ? displayToCm(Number(waist), unitSystem) : null,
          chest_cm: chest.trim() ? displayToCm(Number(chest), unitSystem) : null,
          arms_cm: arms.trim() ? displayToCm(Number(arms), unitSystem) : null,
          thighs_cm: thighs.trim() ? displayToCm(Number(thighs), unitSystem) : null,
          hips_cm: hips.trim() ? displayToCm(Number(hips), unitSystem) : null,
          neck_cm: neck.trim() ? displayToCm(Number(neck), unitSystem) : null,
          body_fat_pct: bodyFat.trim() ? Number(bodyFat) : null,
          custom_measurements: parsedCustom,
          notes: notes.trim(),
        },
        { onConflict: 'user_id,log_date' }
      )
      if (error) throw error
    },
    onSuccess: () => {
      invalidateBody()
      toast.success('Body metrics saved')
      setLogOpen(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const createCustomFieldMutation = useMutation({
    mutationFn: async () => {
      if (!fieldName.trim()) throw new Error('Enter measurement name')
      const { error } = await supabase.from('custom_metric_definitions').insert({
        user_id: user!.id,
        name: fieldName.trim(),
        unit: fieldUnit.trim() || lLabel,
      })
      if (error) throw error
    },
    onSuccess: () => {
      invalidateBody()
      toast.success('Custom measurement field created')
      setNewFieldOpen(false)
      setFieldName('')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !user?.id) return
    setUploadingPhoto(true)
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const storagePath = `${user.id}/${crypto.randomUUID()}.${ext}`
      const { error: upErr } = await supabase.storage
        .from('progress-photos')
        .upload(storagePath, file, { upsert: false })
      if (upErr) throw upErr

      const { error: dbErr } = await supabase.from('progress_photos').insert({
        user_id: user.id,
        log_date: photoDate,
        storage_path: storagePath,
        pose: photoPose,
        notes: photoNotes.trim(),
      })
      if (dbErr) throw dbErr

      invalidateBody()
      toast.success('Private progress photo uploaded')
      setPhotoNotes('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploadingPhoto(false)
      e.target.value = ''
    }
  }

  const deleteMetricMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('body_metrics').delete().eq('id', id).eq('user_id', user!.id)
      if (error) throw error
    },
    onSuccess: () => {
      invalidateBody()
      toast.success('Entry deleted')
      setDeleteMetricId(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deletePhotoMutation = useMutation({
    mutationFn: async (photo: { id: string; storage_path: string }) => {
      await supabase.storage.from('progress-photos').remove([photo.storage_path])
      const { error } = await supabase.from('progress_photos').delete().eq('id', photo.id).eq('user_id', user!.id)
      if (error) throw error
    },
    onSuccess: () => {
      invalidateBody()
      toast.success('Progress photo deleted')
      setDeletePhoto(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (metricsQuery.isLoading) return <PageSkeleton cards={4} />
  if (metricsQuery.isError) return <ErrorState onRetry={() => metricsQuery.refetch()} />

  const latestWeightDisplay = latestMetric?.weight_kg
    ? `${kgToDisplay(Number(latestMetric.weight_kg), unitSystem)} ${wLabel}`
    : '—'
  const weeklyAvgDisplay = latestWeeklyAvgKg
    ? `${kgToDisplay(latestWeeklyAvgKg, unitSystem)} ${wLabel}`
    : '—'
  const monthlyTrendDisplay =
    monthlyDeltaKg !== null
      ? `${monthlyDeltaKg > 0 ? '+' : ''}${kgToDisplay(monthlyDeltaKg, unitSystem)} ${wLabel}`
      : '—'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Body Metrics"
        description="Track scale weight, weekly averages, tape measurements, custom fields, and strictly private progress photos."
        actions={
          <>
            <Button variant="outline" onClick={() => setNewFieldOpen(true)}>
              + Custom Field
            </Button>
            <Button variant="lime" onClick={() => setLogOpen(true)}>
              <Plus className="h-4 w-4" /> Log Measurements
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Latest Bodyweight"
          value={latestWeightDisplay}
          subvalue={latestMetric ? `Logged ${latestMetric.log_date}` : 'No scale logs yet'}
          icon={<Scale className="h-4 w-4" />}
          accent="lime"
        />
        <KpiCard
          label="Weekly Average Weight"
          value={weeklyAvgDisplay}
          subvalue="Current ISO week average"
          icon={<TrendingUp className="h-4 w-4" />}
          accent="blue"
        />
        <KpiCard
          label="Monthly Weight Trend"
          value={monthlyTrendDisplay}
          subvalue="30-day scale change"
          icon={<TrendingDown className="h-4 w-4" />}
        />
        <KpiCard
          label="Latest Body Fat / Waist"
          value={
            latestMetric?.body_fat_pct
              ? `${latestMetric.body_fat_pct}%`
              : latestMetric?.waist_cm
                ? `${cmToDisplay(Number(latestMetric.waist_cm), unitSystem)} ${lLabel}`
                : '—'
          }
          subvalue={`${metrics.length} total check-in(s)`}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard
          title={`Weight History (${wLabel})`}
          description="Daily recorded scale entries"
          empty={weightChartData.length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={weightChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(141,151,167,0.16)" />
              <XAxis dataKey="date" tick={{ fill: '#8D97A7', fontSize: 12 }} />
              <YAxis domain={['auto', 'auto']} tick={{ fill: '#8D97A7', fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#12161D',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  color: '#F4F6F9',
                }}
              />
              <Line type="monotone" dataKey="weight" stroke="#C5F36A" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title={`Weekly Average Weight (${wLabel})`}
          description="Weekly mean trend across check-ins"
          empty={weeklyAvgChartData.length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={weeklyAvgChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(141,151,167,0.16)" />
              <XAxis dataKey="label" tick={{ fill: '#8D97A7', fontSize: 12 }} />
              <YAxis domain={['auto', 'auto']} tick={{ fill: '#8D97A7', fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#12161D',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  color: '#F4F6F9',
                }}
              />
              <Line type="monotone" dataKey="avg" stroke="#5E9BFF" strokeWidth={2.5} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Measurement Comparisons */}
      {latestMetric && baselineMetric && (
        <Card>
          <CardHeader>
            <CardTitle>Measurement Comparison</CardTitle>
            <CardDescription>
              Latest ({latestMetric.log_date}) vs Baseline ({baselineMetric.log_date})
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 tabular-nums">
              {[
                { key: 'waist_cm', label: 'Waist' },
                { key: 'chest_cm', label: 'Chest' },
                { key: 'arms_cm', label: 'Arms' },
                { key: 'thighs_cm', label: 'Thighs' },
                { key: 'hips_cm', label: 'Hips' },
                { key: 'neck_cm', label: 'Neck' },
              ].map((m) => {
                const cur = latestMetric[m.key as keyof typeof latestMetric] as number | null
                const base = baselineMetric[m.key as keyof typeof baselineMetric] as number | null
                const delta =
                  cur !== null && base !== null
                    ? roundTo(cmToDisplay(Number(cur), unitSystem) - cmToDisplay(Number(base), unitSystem), 1)
                    : null
                return (
                  <div key={m.key} className="rounded-xl bg-secondary/40 p-3">
                    <span className="text-xs text-muted-foreground block">{m.label}</span>
                    <span className="text-base font-bold">
                      {cur !== null ? `${cmToDisplay(Number(cur), unitSystem)} ${lLabel}` : '—'}
                    </span>
                    {delta !== null && (
                      <span className="block text-[11px] text-muted-foreground">
                        {delta > 0 ? '+' : ''}
                        {delta} {lLabel}
                      </span>
                    )}
                  </div>
                )
              })}
              <div className="rounded-xl bg-secondary/40 p-3">
                <span className="text-xs text-muted-foreground block">Body Fat</span>
                <span className="text-base font-bold">
                  {latestMetric.body_fat_pct !== null ? `${latestMetric.body_fat_pct}%` : '—'}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Private Progress Photos */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#C5F36A]" /> Private Progress Photos
            </CardTitle>
            <CardDescription>
              Stored in a private bucket accessible only to your authenticated account via expiring signed URLs.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              className="w-36 h-9"
              value={photoDate}
              onChange={(e) => e.target.value && setPhotoDate(e.target.value)}
            />
            <Select value={photoPose} onValueChange={(v) => setPhotoPose(v as typeof photoPose)}>
              <SelectTrigger className="w-28 h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="front">Front</SelectItem>
                <SelectItem value="side">Side</SelectItem>
                <SelectItem value="back">Back</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
            <label className="inline-flex items-center gap-2 rounded-xl bg-[#C5F36A] text-[#090B0F] px-3.5 h-9 text-xs font-semibold cursor-pointer hover:bg-[#b8eb55]">
              <Camera className="h-4 w-4" />
              {uploadingPhoto ? 'Uploading...' : 'Upload Photo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploadingPhoto}
                onChange={handlePhotoUpload}
              />
            </label>
          </div>
        </CardHeader>
        <CardContent>
          {photos.length === 0 ? (
            <p className="text-sm text-muted-foreground">No progress photos uploaded yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {photos.map((photo) => (
                <div key={photo.id} className="rounded-xl border border-border overflow-hidden bg-background/50">
                  {photo.signedUrl ? (
                    <img
                      src={photo.signedUrl}
                      alt={`${photo.pose} ${photo.log_date}`}
                      className="w-full h-48 object-cover"
                    />
                  ) : (
                    <div className="w-full h-48 flex items-center justify-center text-xs text-muted-foreground">
                      Unavailable
                    </div>
                  )}
                  <div className="p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {photo.pose}
                      </Badge>
                      <span className="text-xs text-muted-foreground block mt-1">{photo.log_date}</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive"
                      onClick={() => setDeletePhoto({ id: photo.id, storage_path: photo.storage_path })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Check-ins History */}
      {metrics.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Check-in History ({metrics.length})</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {metrics.slice(0, 20).map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="tabular-nums">
                  <span className="font-semibold">{m.log_date}</span>
                  <span className="text-xs text-muted-foreground ml-3">
                    {m.weight_kg !== null ? `${kgToDisplay(Number(m.weight_kg), unitSystem)} ${wLabel}` : ''}
                    {m.waist_cm !== null ? ` · Waist ${cmToDisplay(Number(m.waist_cm), unitSystem)} ${lLabel}` : ''}
                    {m.body_fat_pct !== null ? ` · BF ${m.body_fat_pct}%` : ''}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive"
                  onClick={() => setDeleteMetricId(m.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Log Measurements Dialog */}
      <Dialog open={logOpen} onOpenChange={setLogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Log Body Metrics</DialogTitle>
            <DialogDescription>Enter any subset of measurements ({wLabel} / {lLabel}).</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Date</Label><Input type="date" value={logDate} onChange={(e) => setLogDate(e.target.value)} /></div>
              <div><Label>Bodyweight ({wLabel})</Label><Input type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div><Label>Waist ({lLabel})</Label><Input type="number" step="0.1" value={waist} onChange={(e) => setWaist(e.target.value)} /></div>
              <div><Label>Chest ({lLabel})</Label><Input type="number" step="0.1" value={chest} onChange={(e) => setChest(e.target.value)} /></div>
              <div><Label>Arms ({lLabel})</Label><Input type="number" step="0.1" value={arms} onChange={(e) => setArms(e.target.value)} /></div>
              <div><Label>Thighs ({lLabel})</Label><Input type="number" step="0.1" value={thighs} onChange={(e) => setThighs(e.target.value)} /></div>
              <div><Label>Hips ({lLabel})</Label><Input type="number" step="0.1" value={hips} onChange={(e) => setHips(e.target.value)} /></div>
              <div><Label>Neck ({lLabel})</Label><Input type="number" step="0.1" value={neck} onChange={(e) => setNeck(e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Body Fat % (estimate)</Label><Input type="number" step="0.1" value={bodyFat} onChange={(e) => setBodyFat(e.target.value)} /></div>
              {customDefs.map((def) => (
                <div key={def.id}>
                  <Label>{def.name} ({def.unit})</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={customValues[def.name] ?? ''}
                    onChange={(e) => setCustomValues((p) => ({ ...p, [def.name]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Morning fasted check-in..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLogOpen(false)}>Cancel</Button>
            <Button variant="lime" onClick={() => saveMetricsMutation.mutate()} disabled={saveMetricsMutation.isPending}>
              Save Check-in
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Custom Field Dialog */}
      <Dialog open={newFieldOpen} onOpenChange={setNewFieldOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>New Custom Measurement</DialogTitle>
            <DialogDescription>Add any body measurement field (e.g., Forearms, Calves, Shoulders).</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><Label>Field Name</Label><Input value={fieldName} onChange={(e) => setFieldName(e.target.value)} placeholder="Shoulders" /></div>
            <div><Label>Unit</Label><Input value={fieldUnit} onChange={(e) => setFieldUnit(e.target.value)} placeholder={lLabel} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewFieldOpen(false)}>Cancel</Button>
            <Button variant="lime" onClick={() => createCustomFieldMutation.mutate()}>Create Field</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteMetricId}
        onOpenChange={(o) => !o && setDeleteMetricId(null)}
        title="Delete body metric check-in?"
        description="This removes this date's body weight and measurement entry permanently."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (deleteMetricId) deleteMetricMutation.mutate(deleteMetricId)
        }}
      />

      <ConfirmDialog
        open={!!deletePhoto}
        onOpenChange={(o) => !o && setDeletePhoto(null)}
        title="Delete private progress photo?"
        description="This deletes the photo file from Supabase Storage and removes the log entry."
        confirmLabel="Delete Photo"
        destructive
        onConfirm={() => {
          if (deletePhoto) deletePhotoMutation.mutate(deletePhoto)
        }}
      />
    </div>
  )
}
