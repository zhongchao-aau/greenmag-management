import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { notFound } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { SampleEdit } from './sample-edit'

export const dynamic = 'force-dynamic'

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

const STATUS_CLASS: Record<string, string> = {
  approved_to_build: 'badge-draft',
  manufacturing: 'badge-under-review',
  measurement: 'badge-under-review',
  reliability_testing: 'badge-ordered',
  failure_analysis: 'badge-cancelled',
  mission_complete: 'badge-approved',
  scrapped: 'badge-cancelled',
  deployed: 'badge-approved',
  reference: 'badge-pending',
}

export default async function SampleDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user?.id ?? '')
    .single()

  const isAdmin = profile?.role === 'admin'

  const { data: sample } = await supabase
    .from('samples')
    .select('id, code, variant_serial, status, manufacture_date, notes, created_at, variant:product_variants(id, name, code, product:products(id, name))')
    .eq('id', id)
    .single()

  if (!sample) notFound()

  const typedSample = sample as {
    id: string
    code: string
    variant_serial: number
    status: string
    manufacture_date: string | null
    notes: string | null
    created_at: string
    variant: { id: string; name: string; code: string; product: { id: string; name: string } | null } | null
  }

  const { data: history } = await supabase
    .from('sample_status_history')
    .select('*')
    .eq('sample_id', id)
    .order('changed_at', { ascending: false })

  const typedHistory = (history ?? []) as {
    id: string
    sample_id: string
    status: string
    changed_by_email: string | null
    notes: string | null
    changed_at: string
  }[]

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Back */}
      <Link href="/samples" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4">
        <ChevronLeft className="w-4 h-4" />Back to Samples
      </Link>

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold">{typedSample.code}</h1>
        <p className="text-muted-foreground text-sm mt-1">
          {typedSample.variant?.product?.name} · {typedSample.variant?.name} · Serial #{typedSample.variant_serial}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* LEFT COLUMN (col-span-2) */}
        <div className="col-span-2 space-y-6">
          {/* Sample Info Card */}
          <Card>
            <CardHeader>
              <CardTitle>Sample Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Status</span>
                <Badge className={STATUS_CLASS[typedSample.status] ?? 'bg-gray-100 text-gray-800'}>
                  {STATUS_LABELS[typedSample.status] ?? typedSample.status}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Code</span>
                <span className="text-sm font-mono">{typedSample.code}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Variant</span>
                <span className="text-sm">{typedSample.variant?.name ?? '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Serial #</span>
                <span className="text-sm">{typedSample.variant_serial}</span>
              </div>
              {typedSample.manufacture_date && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Date</span>
                  <span className="text-sm">{typedSample.manufacture_date}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Created</span>
                <span className="text-sm">{new Date(typedSample.created_at).toLocaleDateString()}</span>
              </div>
              {typedSample.notes && (
                <div className="pt-2 border-t">
                  <p className="text-sm text-muted-foreground mb-1">Notes</p>
                  <p className="text-sm">{typedSample.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Status History Card */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Status History</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="relative">
                <div className="absolute left-2 top-0 bottom-0 w-px bg-border" />
                <div className="space-y-4">
                  {typedHistory.map((entry) => (
                    <div key={entry.id} className="flex gap-4 pl-6 relative">
                      <div className="absolute left-0 top-1.5 w-4 h-4 rounded-full border-2 border-background bg-border" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge className={`${STATUS_CLASS[entry.status] ?? 'bg-gray-100 text-gray-800'} text-xs`}>
                            {STATUS_LABELS[entry.status] ?? entry.status}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {new Date(entry.changed_at).toLocaleString()}
                          </span>
                        </div>
                        {entry.changed_by_email && (
                          <p className="text-xs text-muted-foreground mt-0.5">{entry.changed_by_email}</p>
                        )}
                        {entry.notes && (
                          <p className="text-xs text-muted-foreground mt-0.5 italic">{entry.notes}</p>
                        )}
                      </div>
                    </div>
                  ))}
                  {typedHistory.length === 0 && (
                    <div className="flex gap-4 pl-6 relative">
                      <div className="absolute left-0 top-1.5 w-4 h-4 rounded-full border-2 border-background bg-border" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge className={`${STATUS_CLASS[typedSample.status] ?? 'bg-gray-100 text-gray-800'} text-xs`}>
                            {STATUS_LABELS[typedSample.status] ?? typedSample.status}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {new Date(typedSample.created_at).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">Initial status</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN (col-span-1) */}
        <div className="space-y-6">
          {isAdmin && (
            <SampleEdit
              sampleId={typedSample.id}
              status={typedSample.status}
              manufactureDate={typedSample.manufacture_date}
              notes={typedSample.notes}
            />
          )}

          {/* Product Info Card */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">Product</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div>
                <p className="text-xs text-muted-foreground">Product</p>
                <p className="text-sm">{typedSample.variant?.product?.name ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Variant</p>
                <p className="text-sm">{typedSample.variant?.name ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Variant Code</p>
                <p className="text-sm font-mono">{typedSample.variant?.code ?? '—'}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
