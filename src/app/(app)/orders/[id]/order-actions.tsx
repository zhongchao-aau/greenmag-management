'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ORDER_STATUS_LABELS } from '@/lib/utils'

// Full order lifecycle. Any status can be selected (like samples), and an update can
// keep the current status and only add a note, e.g. "Supplier confirmed receipt of files".
const STATUSES = ['draft', 'sent', 'confirmed', 'manufacturing', 'partially_shipped', 'shipped', 'partially_received', 'received', 'closed']

function statusLabel(s: string): string {
  return ORDER_STATUS_LABELS[s as keyof typeof ORDER_STATUS_LABELS] ?? s
}

function toLocalDatetimeValue(date: Date): string {
  const offset = date.getTimezoneOffset()
  const local = new Date(date.getTime() - offset * 60000)
  return local.toISOString().slice(0, 16)
}

export function OrderActions({ orderId, status }: { orderId: string; status: string }) {
  const [selectedStatus, setSelectedStatus] = useState(status)
  const [notes, setNotes] = useState('')
  const [happenedAt, setHappenedAt] = useState(() => toLocalDatetimeValue(new Date()))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const options = STATUSES.includes(status) ? STATUSES : [status, ...STATUSES]
  const statusChanged = selectedStatus !== status
  const canSubmit = statusChanged || notes.trim().length > 0

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canSubmit) { setError('Choose a new status or add a note.'); return }
    setLoading(true)
    setError('')
    const supabase = createClient()

    if (statusChanged) {
      const { error: err } = await supabase
        .from('purchase_orders')
        .update({ status: selectedStatus })
        .eq('id', orderId)
      if (err) { setError(err.message); setLoading(false); return }
    }

    const { data: { user } } = await supabase.auth.getUser()
    const { error: logErr } = await supabase.from('activity_log').insert({
      entity_type: 'purchase_order',
      entity_id: orderId,
      action: statusChanged ? 'status_changed' : 'progress_update',
      description: statusChanged
        ? `Status changed: ${statusLabel(status)} → ${statusLabel(selectedStatus)}`
        : `Update (${statusLabel(selectedStatus)})`,
      performed_by: user?.id ?? null,
      metadata: { status: selectedStatus, previous_status: status, notes: notes.trim() || null },
      created_at: new Date(happenedAt).toISOString(),
    })
    if (logErr) { setError(logErr.message); setLoading(false); return }

    // Full reload so the status badge, history and dependent panels all refresh.
    window.location.reload()
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">Update Order</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Status</label>
            <select
              value={selectedStatus}
              onChange={e => setSelectedStatus(e.target.value)}
              className="w-full border border-[var(--border)] rounded-md px-3 py-2 text-sm bg-[var(--background)] text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            >
              {options.map(s => (
                <option key={s} value={s}>{statusLabel(s)}{s === status ? ' (current)' : ''}</option>
              ))}
            </select>
            <p className="text-xs text-[var(--muted-foreground)] mt-1">
              {statusChanged ? 'The order status will change.' : 'Keep the current status to log a progress note only.'}
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Date &amp; Time</label>
            <input
              type="datetime-local"
              value={happenedAt}
              onChange={e => setHappenedAt(e.target.value)}
              className="w-full border border-[var(--border)] rounded-md px-3 py-2 text-sm bg-[var(--background)] text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">
              Notes {statusChanged && <span className="text-[var(--muted-foreground)] font-normal">(optional)</span>}
            </label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={3}
              placeholder="e.g. Supplier confirmed receipt of design files"
              className="w-full border border-[var(--border)] rounded-md px-3 py-2 text-sm bg-[var(--background)] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)] resize-y"
            />
          </div>
          {error && <p className="text-xs text-[var(--destructive)]">{error}</p>}
          <Button type="submit" size="sm" variant="primary" className="w-full" loading={loading} disabled={!canSubmit}>
            {statusChanged ? 'Update Status' : 'Add Update'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
