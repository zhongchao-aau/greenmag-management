'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Edit, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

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
  isAdmin: boolean
}

export function SampleEdit({ sampleId, status, manufactureDate, notes, isAdmin }: SampleEditProps) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({
    status,
    manufactureDate: manufactureDate ?? '',
    notes: notes ?? '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isAdmin) return null

  async function handleSave() {
    setLoading(true)
    setError(null)
    const supabase = createClient()
    const { error: err } = await supabase
      .from('samples')
      .update({
        status: form.status,
        manufacture_date: form.manufactureDate || null,
        notes: form.notes || null,
      })
      .eq('id', sampleId)
    setLoading(false)
    if (err) { setError(err.message); return }
    setEditing(false)
    router.refresh()
  }

  function handleCancel() {
    setEditing(false)
    setForm({ status, manufactureDate: manufactureDate ?? '', notes: notes ?? '' })
    setError(null)
  }

  if (!editing) {
    return (
      <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
        <Edit className="w-3.5 h-3.5 mr-1.5" />Edit
      </Button>
    )
  }

  return (
    <div className="border border-[var(--border)] rounded-lg p-4 space-y-3 mt-3">
      <div className="space-y-1">
        <label className="text-xs font-medium text-[var(--muted-foreground)]">Status</label>
        <select
          className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm"
          value={form.status}
          onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
        >
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-[var(--muted-foreground)]">Manufacture Date</label>
        <input
          type="date"
          className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm"
          value={form.manufactureDate}
          onChange={e => setForm(f => ({ ...f, manufactureDate: e.target.value }))}
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-[var(--muted-foreground)]">Notes</label>
        <textarea
          className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm min-h-[80px] resize-y"
          value={form.notes}
          onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
          placeholder="Add notes..."
        />
      </div>

      {error && <p className="text-xs text-red-500">{error}</p>}

      <div className="flex gap-2">
        <Button size="sm" onClick={handleSave} disabled={loading}>
          <Check className="w-3.5 h-3.5 mr-1.5" />{loading ? 'Saving...' : 'Save'}
        </Button>
        <Button size="sm" variant="outline" onClick={handleCancel}>
          <X className="w-3.5 h-3.5 mr-1.5" />Cancel
        </Button>
      </div>
    </div>
  )
}
