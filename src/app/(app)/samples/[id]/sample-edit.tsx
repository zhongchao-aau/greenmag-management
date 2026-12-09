'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Check } from 'lucide-react'

const STATUS_LABELS: Record<string, string> = {
  approved_to_build: 'Approved to Build',
  manufacturing: 'Manufacturing',
  measurement: 'Measurement',
  reliability_testing: 'Reliability Testing',
  failure_analysis: 'Failure Analysis',
  mission_complete: 'Mission Complete',
  scrapped: 'Scrapped',
  deployed: 'Deployed',
  reference: 'Reference',
}

interface SampleEditProps {
  sampleId: string
  status: string
  manufactureDate: string | null
  notes: string | null
}

export function SampleEdit({ sampleId, status, manufactureDate, notes }: SampleEditProps) {
  const router = useRouter()
  const [form, setForm] = useState({
    status,
    manufactureDate: manufactureDate ?? '',
    notes: notes ?? '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  async function handleSave() {
    setLoading(true)
    setError(null)
    setSaved(false)

    const supabase = createClient()

    const { error: updateErr } = await supabase
      .from('samples')
      .update({
        status: form.status,
        manufacture_date: form.manufactureDate || null,
        notes: form.notes || null,
      })
      .eq('id', sampleId)

    if (updateErr) {
      setLoading(false)
      setError(updateErr.message)
      return
    }

    // Insert history record if status changed
    if (form.status !== status) {
      const { data: { user } } = await supabase.auth.getUser()
      await supabase.from('sample_status_history').insert({
        sample_id: sampleId,
        status: form.status,
        changed_by_email: user?.email ?? null,
      })
    }

    setLoading(false)
    setSaved(true)
    router.refresh()

    setTimeout(() => setSaved(false), 3000)
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium">Update Sample</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Status</label>
          <select
            className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background"
            value={form.status}
            onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
          >
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Manufacture Date</label>
          <input
            type="date"
            className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background"
            value={form.manufactureDate}
            onChange={e => setForm(f => ({ ...f, manufactureDate: e.target.value }))}
          />
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Notes</label>
          <textarea
            className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background resize-none"
            rows={3}
            value={form.notes}
            onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            placeholder="Add notes..."
          />
        </div>

        {error && (
          <p className="text-xs text-destructive">{error}</p>
        )}

        {saved && (
          <p className="text-xs text-green-600 flex items-center gap-1">
            <Check className="w-3 h-3" /> Saved successfully
          </p>
        )}

        <Button
          size="sm"
          className="w-full"
          onClick={handleSave}
          disabled={loading}
        >
          {loading ? 'Saving...' : 'Save Changes'}
        </Button>
      </CardContent>
    </Card>
  )
}
