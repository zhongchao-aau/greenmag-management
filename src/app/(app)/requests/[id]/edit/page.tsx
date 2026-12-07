'use client'
import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import Link from 'next/link'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'

type RequestType = 'procure' | 'build' | 'component_update' | 'component_new'

const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  procure: 'Procure',
  build: 'Build Sample',
  component_update: 'Component Update',
  component_new: 'New Component',
}

const COMPONENT_TYPES = [
  { value: 'raw_material', label: 'Raw Material' },
  { value: 'consumable', label: 'Consumable' },
  { value: 'equipment', label: 'Equipment' },
]

interface RequestItem {
  id?: string
  component_id: string
  quantity: string
  unit: string
  notes: string
}

function parseComponentNewNotes(raw: string) {
  const result = { name: '', code: '', unit: '', type: 'raw_material', description: '', additionalNotes: '' }
  const lines = raw.split('\n')
  for (const line of lines) {
    if (line.startsWith('Name: ')) result.name = line.slice(6)
    else if (line.startsWith('Code: ')) result.code = line.slice(6)
    else if (line.startsWith('Unit: ')) result.unit = line.slice(6)
    else if (line.startsWith('Type: ')) {
      const typeLabel = line.slice(6)
      const found = COMPONENT_TYPES.find(ct => ct.label === typeLabel)
      result.type = found ? found.value : typeLabel
    } else if (line.startsWith('Description: ')) result.description = line.slice(13)
    else if (line.startsWith('Additional notes: ')) result.additionalNotes = line.slice(18)
  }
  return result
}

export default function EditRequestPage() {
  const router = useRouter()
  const params = useParams()
  const id = params.id as string

  const [loadingData, setLoadingData] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [requestType, setRequestType] = useState<RequestType>('procure')
  const [purpose, setPurpose] = useState('')
  const [notes, setNotes] = useState('')

  // Procure / component_update
  const [components, setComponents] = useState<{ id: string; code: string; name: string; unit: string }[]>([])
  const [items, setItems] = useState<RequestItem[]>([])

  // Build
  const [products, setProducts] = useState<{ id: string; name: string }[]>([])
  const [variants, setVariants] = useState<{ id: string; name: string; product_id: string }[]>([])
  const [productId, setProductId] = useState('')
  const [variantId, setVariantId] = useState('')
  const [quantityToBuild, setQuantityToBuild] = useState(1)

  // Component Update
  const [updateComponentId, setUpdateComponentId] = useState('')

  // Component New
  const [newComponent, setNewComponent] = useState({ name: '', code: '', unit: '', type: 'raw_material', description: '' })
  const [additionalNotes, setAdditionalNotes] = useState('')

  useEffect(() => {
    async function load() {
      const supabase = createClient()
      const [{ data: req }, { data: reqItems }, { data: comps }, { data: vars }] = await Promise.all([
        supabase.from('purchase_requests').select('*').eq('id', id).single(),
        supabase.from('request_items').select('id, component_id, quantity_requested, notes, component:components(unit)').eq('request_id', id),
        supabase.from('components').select('id, code, name, unit').eq('is_active', true).order('name'),
        supabase.from('product_variants').select('id, name, product_id, products(id, name)').eq('status', 'active').order('name'),
      ])

      setComponents(comps ?? [])

      // Build product list from variants
      const allVars = (vars as any[]) ?? []
      const seen = new Set<string>()
      const prods: { id: string; name: string }[] = []
      allVars.forEach((v: any) => {
        const p = v.products
        if (p?.id && !seen.has(p.id)) {
          seen.add(p.id)
          prods.push({ id: p.id, name: p.name })
        }
      })
      prods.sort((a, b) => a.name.localeCompare(b.name))
      setProducts(prods)
      setVariants(allVars.map((v: any) => ({ id: v.id, name: v.name, product_id: v.products?.id ?? '' })))

      if (req) {
        const rt = (req.request_type as RequestType) ?? 'procure'
        setRequestType(rt)
        setPurpose(req.purpose ?? '')

        if (rt === 'build') {
          const vid = req.variant_id ?? ''
          setVariantId(vid)
          setQuantityToBuild(req.quantity_to_build ?? 1)
          if (vid) {
            const v = allVars.find((v: any) => v.id === vid)
            if (v?.products?.id) setProductId(v.products.id)
          }
        } else if (rt === 'component_new' && req.notes) {
          const parsed = parseComponentNewNotes(req.notes)
          setNewComponent({ name: parsed.name, code: parsed.code, unit: parsed.unit, type: parsed.type, description: parsed.description })
          setAdditionalNotes(parsed.additionalNotes)
        } else {
          setNotes(req.notes ?? '')
        }
      }

      const loadedItems = ((reqItems ?? []) as any[]).map((i) => ({
        id: i.id,
        component_id: i.component_id,
        quantity: i.quantity_requested.toString(),
        unit: i.component?.unit ?? '',
        notes: i.notes ?? '',
      }))

      if (req?.request_type === 'procure') {
        setItems(loadedItems.length > 0 ? loadedItems : [{ component_id: '', quantity: '', unit: '', notes: '' }])
      } else if (req?.request_type === 'component_update') {
        if (loadedItems.length > 0) setUpdateComponentId(loadedItems[0].component_id)
      }

      setLoadingData(false)
    }
    load()
  }, [id])

  function setItem(index: number, field: keyof RequestItem, value: string) {
    setItems(prev => {
      const updated = [...prev]
      updated[index] = { ...updated[index], [field]: value }
      if (field === 'component_id') {
        const comp = components.find(c => c.id === value)
        if (comp) updated[index].unit = comp.unit
      }
      return updated
    })
  }

  function addItem() { setItems(prev => [...prev, { component_id: '', quantity: '', unit: '', notes: '' }]) }
  function removeItem(index: number) { setItems(prev => prev.filter((_, i) => i !== index)) }

  const filteredVariants = productId ? variants.filter(v => v.product_id === productId) : variants

  async function handleSave(asDraft: boolean) {
    setError('')
    setSaving(true)
    const supabase = createClient()

    try {
      let finalNotes: string | null = null

      if (requestType === 'component_new') {
        if (!newComponent.name.trim()) { setError('Component name is required.'); setSaving(false); return }
        if (!newComponent.unit.trim()) { setError('Unit is required.'); setSaving(false); return }
        const typeLabel = COMPONENT_TYPES.find(ct => ct.value === newComponent.type)?.label ?? newComponent.type
        const parts = [
          'New component request:',
          `Name: ${newComponent.name}`,
          newComponent.code ? `Code: ${newComponent.code}` : null,
          `Unit: ${newComponent.unit}`,
          `Type: ${typeLabel}`,
          newComponent.description ? `Description: ${newComponent.description}` : null,
          additionalNotes.trim() ? `Additional notes: ${additionalNotes.trim()}` : null,
        ].filter(Boolean)
        finalNotes = parts.join('\n')
      } else {
        finalNotes = notes || null
      }

      const updatePayload: Record<string, unknown> = {
        purpose: purpose || null,
        notes: finalNotes,
        status: asDraft ? 'draft' : 'submitted',
      }

      if (requestType === 'build') {
        if (!variantId) { setError('Please select a product variant.'); setSaving(false); return }
        updatePayload.variant_id = variantId
        updatePayload.quantity_to_build = quantityToBuild
      }

      const { error: reqErr } = await supabase.from('purchase_requests').update(updatePayload).eq('id', id)
      if (reqErr) throw reqErr

      if (requestType === 'procure') {
        const validItems = items.filter(i => i.component_id && i.quantity)
        if (validItems.length === 0) { setError('Add at least one component.'); setSaving(false); return }
        await supabase.from('request_items').delete().eq('request_id', id)
        const { error: itemsErr } = await supabase.from('request_items').insert(
          validItems.map(item => ({
            request_id: id,
            component_id: item.component_id,
            quantity_requested: parseFloat(item.quantity),
            notes: item.notes || null,
          }))
        )
        if (itemsErr) throw itemsErr
      } else if (requestType === 'component_update') {
        await supabase.from('request_items').delete().eq('request_id', id)
        if (updateComponentId) {
          const { error: itemsErr } = await supabase.from('request_items').insert([{
            request_id: id,
            component_id: updateComponentId,
            quantity_requested: 1,
            notes: null,
          }])
          if (itemsErr) throw itemsErr
        }
      }

      router.push(`/requests/${id}`)
      router.refresh()
    } catch (e: unknown) {
      setError((e as Error).message ?? 'An error occurred')
      setSaving(false)
    }
  }

  if (loadingData) return <div className="p-6 text-sm text-[var(--muted-foreground)]">Loading…</div>

  const inputCls = 'w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:border-transparent'

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <Link href={`/requests/${id}`} className="flex items-center gap-1.5 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)] mb-6">
        <ArrowLeft className="w-4 h-4" />Back to Request
      </Link>
      <h1 className="text-xl font-semibold mb-1">Edit Request</h1>
      <p className="text-sm text-[var(--muted-foreground)] mb-6">{REQUEST_TYPE_LABELS[requestType]}</p>

      <div className="space-y-6">
        {/* Common fields */}
        <Card>
          <CardHeader><CardTitle>Request Details</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Input label="Purpose / Project" value={purpose} onChange={e => setPurpose(e.target.value)} />
            {requestType !== 'component_new' && (
              <div>
                <label className="block text-sm font-medium mb-1.5">Notes</label>
                <textarea className={`${inputCls} min-h-[60px] resize-y`} value={notes} onChange={e => setNotes(e.target.value)} />
              </div>
            )}
          </CardContent>
        </Card>

        {/* Procure: component list */}
        {requestType === 'procure' && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Components</CardTitle>
                <Button type="button" variant="outline" size="sm" onClick={addItem}><Plus className="w-4 h-4 mr-1.5" />Add</Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {items.map((item, index) => (
                <div key={index} className="grid grid-cols-12 gap-3 items-center">
                  <div className="col-span-5">
                    <select className={inputCls} value={item.component_id} onChange={e => setItem(index, 'component_id', e.target.value)}>
                      <option value="">— Select —</option>
                      {components.map(c => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <input type="number" min="0.01" step="0.01" className={inputCls} value={item.quantity} onChange={e => setItem(index, 'quantity', e.target.value)} />
                  </div>
                  <div className="col-span-1">
                    <p className="text-sm text-[var(--muted-foreground)]">{item.unit || '—'}</p>
                  </div>
                  <div className="col-span-3">
                    <input type="text" className={inputCls} value={item.notes} onChange={e => setItem(index, 'notes', e.target.value)} placeholder="Note" />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    {items.length > 1 && (
                      <button type="button" onClick={() => removeItem(index)} className="p-2 text-[var(--muted-foreground)] hover:text-[var(--destructive)]">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Build: product + variant + quantity */}
        {requestType === 'build' && (
          <Card>
            <CardHeader><CardTitle>Build Details</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">Product <span className="text-[var(--destructive)]">*</span></label>
                <select className={inputCls} value={productId} onChange={e => { setProductId(e.target.value); setVariantId('') }}>
                  <option value="">Select product…</option>
                  {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Variant <span className="text-[var(--destructive)]">*</span></label>
                <select className={inputCls} value={variantId} onChange={e => setVariantId(e.target.value)} disabled={!productId}>
                  <option value="">{productId ? 'Select variant…' : 'Select a product first…'}</option>
                  {filteredVariants.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Quantity to Build <span className="text-[var(--destructive)]">*</span></label>
                <input type="number" min="1" max="100" className={`${inputCls} w-32`} value={quantityToBuild} onChange={e => setQuantityToBuild(Math.max(1, Number(e.target.value)))} />
              </div>
            </CardContent>
          </Card>
        )}

        {/* Component Update: pick existing component */}
        {requestType === 'component_update' && (
          <Card>
            <CardHeader><CardTitle>Component to Update</CardTitle></CardHeader>
            <CardContent>
              <select className={inputCls} value={updateComponentId} onChange={e => setUpdateComponentId(e.target.value)}>
                <option value="">Select component…</option>
                {components.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
              </select>
            </CardContent>
          </Card>
        )}

        {/* Component New: structured fields */}
        {requestType === 'component_new' && (
          <Card>
            <CardHeader><CardTitle>New Component Details</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-[var(--muted-foreground)]">Request creation of a new component that doesn&apos;t exist in the system yet.</p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1.5">Component Name <span className="text-[var(--destructive)]">*</span></label>
                  <input type="text" className={inputCls} value={newComponent.name} onChange={e => setNewComponent(prev => ({ ...prev, name: e.target.value }))} placeholder="e.g. Copper wire 0.5mm" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">Suggested Code</label>
                  <input type="text" className={inputCls} value={newComponent.code} onChange={e => setNewComponent(prev => ({ ...prev, code: e.target.value }))} placeholder="e.g. CW-0.5" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">Unit <span className="text-[var(--destructive)]">*</span></label>
                  <input type="text" className={inputCls} value={newComponent.unit} onChange={e => setNewComponent(prev => ({ ...prev, unit: e.target.value }))} placeholder="e.g. m, kg, pcs" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">Type</label>
                  <select className={inputCls} value={newComponent.type} onChange={e => setNewComponent(prev => ({ ...prev, type: e.target.value }))}>
                    {COMPONENT_TYPES.map(ct => <option key={ct.value} value={ct.value}>{ct.label}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Description / Specification</label>
                <textarea className={`${inputCls} min-h-[80px] resize-y`} value={newComponent.description} onChange={e => setNewComponent(prev => ({ ...prev, description: e.target.value }))} placeholder="Describe the component specifications…" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Additional Notes</label>
                <textarea className={`${inputCls} min-h-[60px] resize-y`} value={additionalNotes} onChange={e => setAdditionalNotes(e.target.value)} />
              </div>
            </CardContent>
          </Card>
        )}

        {error && <p className="text-sm text-[var(--destructive)] bg-red-50 px-3 py-2 rounded-md">{error}</p>}

        <div className="flex gap-3">
          <Button type="button" loading={saving} onClick={() => handleSave(false)}>Submit Request</Button>
          <Button type="button" variant="outline" loading={saving} onClick={() => handleSave(true)}>Save as Draft</Button>
          <Link href={`/requests/${id}`}><Button type="button" variant="ghost">Cancel</Button></Link>
        </div>
      </div>
    </div>
  )
}
