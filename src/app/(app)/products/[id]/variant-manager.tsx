'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Edit, Trash2, Check, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { BomManager } from './bom-manager'

interface Component {
  id: string
  code: string
  name: string
  unit: string | null
}

interface BomItem {
  id: string
  quantity: number
  unit: string | null
  notes: string | null
  component: Component | null
}

interface Variant {
  id: string
  code: string
  name: string
  status: string
  bill_of_materials: BomItem[] | null
}

interface VariantManagerProps {
  variant: Variant
  components: Component[]
  isAdmin: boolean
  statusClass: Record<string, string>
}

const VARIANT_STATUSES = ['active', 'prototype', 'obsolete', 'discontinued']

export function VariantManager({ variant, components, isAdmin, statusClass }: VariantManagerProps) {
  const router = useRouter()

  // Variant edit state
  const [editingVariant, setEditingVariant] = useState(false)
  const [variantForm, setVariantForm] = useState({ name: variant.name, status: variant.status })
  const [variantLoading, setVariantLoading] = useState(false)
  const [variantError, setVariantError] = useState<string | null>(null)

  // BOM edit state
  const [editingBomId, setEditingBomId] = useState<string | null>(null)
  const [bomEditForm, setBomEditForm] = useState({ quantity: '', notes: '' })
  const [bomLoading, setBomLoading] = useState(false)

  // Delete states
  const [deletingVariant, setDeletingVariant] = useState(false)
  const [deletingBomId, setDeletingBomId] = useState<string | null>(null)

  async function handleSaveVariant() {
    if (!variantForm.name.trim()) return
    setVariantLoading(true)
    setVariantError(null)
    const supabase = createClient()
    const { error } = await supabase
      .from('product_variants')
      .update({ name: variantForm.name.trim(), status: variantForm.status })
      .eq('id', variant.id)
    setVariantLoading(false)
    if (error) { setVariantError(error.message); return }
    setEditingVariant(false)
    router.refresh()
  }

  async function handleDeleteVariant() {
    if (!confirm(`Delete variant "${variant.name}"? This will also delete its BOM.`)) return
    setDeletingVariant(true)
    const supabase = createClient()
    await supabase.from('bill_of_materials').delete().eq('variant_id', variant.id)
    const { error } = await supabase.from('product_variants').delete().eq('id', variant.id)
    setDeletingVariant(false)
    if (error) { alert(error.message); return }
    router.refresh()
  }

  function startEditBom(bom: BomItem) {
    setEditingBomId(bom.id)
    setBomEditForm({ quantity: String(bom.quantity), notes: bom.notes ?? '' })
  }

  async function handleSaveBom(bomId: string) {
    setBomLoading(true)
    const supabase = createClient()
    const { error } = await supabase
      .from('bill_of_materials')
      .update({ quantity: parseFloat(bomEditForm.quantity), notes: bomEditForm.notes || null })
      .eq('id', bomId)
    setBomLoading(false)
    if (error) { alert(error.message); return }
    setEditingBomId(null)
    router.refresh()
  }

  async function handleDeleteBom(bomId: string) {
    if (!confirm('Remove this component from BOM?')) return
    setDeletingBomId(bomId)
    const supabase = createClient()
    const { error } = await supabase.from('bill_of_materials').delete().eq('id', bomId)
    setDeletingBomId(null)
    if (error) { alert(error.message); return }
    router.refresh()
  }

  return (
    <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--card)]">
      {/* Variant Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-[var(--secondary)] border-b border-[var(--border)]">
        {editingVariant ? (
          <div className="flex items-center gap-2 flex-1">
            <input
              value={variantForm.name}
              onChange={e => setVariantForm(p => ({ ...p, name: e.target.value }))}
              className="border border-[var(--border)] rounded px-2 py-1 text-sm bg-[var(--background)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
            />
            <select
              value={variantForm.status}
              onChange={e => setVariantForm(p => ({ ...p, status: e.target.value }))}
              className="border border-[var(--border)] rounded px-2 py-1 text-sm bg-[var(--background)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
            >
              {VARIANT_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            {variantError && <span className="text-red-500 text-xs">{variantError}</span>}
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm font-medium text-[var(--primary)]">{variant.code}</span>
            <span className="font-medium text-sm">{variant.name}</span>
            <Badge className={statusClass[variant.status] ?? 'badge-pending'}>{variant.status}</Badge>
          </div>
        )}
        {isAdmin && (
          <div className="flex items-center gap-1 ml-3 shrink-0">
            {editingVariant ? (
              <>
                <button
                  onClick={handleSaveVariant}
                  disabled={variantLoading}
                  className="p-1.5 rounded text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors disabled:opacity-50"
                  title="Save"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => { setEditingVariant(false); setVariantError(null) }}
                  className="p-1.5 rounded text-[var(--muted-foreground)] hover:bg-[var(--card)] transition-colors"
                  title="Cancel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => { setEditingVariant(true); setVariantForm({ name: variant.name, status: variant.status }) }}
                  className="p-1.5 rounded text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--card)] transition-colors"
                  title="Edit variant"
                >
                  <Edit className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handleDeleteVariant}
                  disabled={deletingVariant}
                  className="p-1.5 rounded text-[var(--muted-foreground)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50"
                  title="Delete variant"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* BOM Section */}
      <div className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-semibold text-[var(--muted-foreground)] uppercase tracking-wide">Bill of Materials</h3>
          <span className="text-xs text-[var(--muted-foreground)]">{variant.bill_of_materials?.length ?? 0} component(s)</span>
        </div>

        {variant.bill_of_materials && variant.bill_of_materials.length > 0 ? (
          <Table className="mb-3">
            <TableHeader>
              <TableRow>
                <TableHead>Component</TableHead>
                <TableHead>ID</TableHead>
                <TableHead>Qty</TableHead>
                <TableHead>Unit</TableHead>
                <TableHead>Notes</TableHead>
                {isAdmin && <TableHead className="w-16"></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {variant.bill_of_materials.map(bom => (
                <TableRow key={bom.id}>
                  <TableCell className="font-medium">{bom.component?.name ?? '—'}</TableCell>
                  <TableCell className="font-mono text-xs text-[var(--muted-foreground)]">{bom.component?.code ?? '—'}</TableCell>
                  {editingBomId === bom.id ? (
                    <>
                      <TableCell>
                        <input
                          type="number"
                          step="any"
                          min="0.0001"
                          value={bomEditForm.quantity}
                          onChange={e => setBomEditForm(p => ({ ...p, quantity: e.target.value }))}
                          className="w-20 border border-[var(--border)] rounded px-1.5 py-0.5 text-xs bg-[var(--background)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                        />
                      </TableCell>
                      <TableCell className="text-[var(--muted-foreground)]">{bom.unit ?? bom.component?.unit ?? '—'}</TableCell>
                      <TableCell>
                        <input
                          value={bomEditForm.notes}
                          onChange={e => setBomEditForm(p => ({ ...p, notes: e.target.value }))}
                          placeholder="Notes..."
                          className="w-full border border-[var(--border)] rounded px-1.5 py-0.5 text-xs bg-[var(--background)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleSaveBom(bom.id)}
                            disabled={bomLoading}
                            className="p-1 rounded text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors disabled:opacity-50"
                            title="Save"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setEditingBomId(null)}
                            className="p-1 rounded text-[var(--muted-foreground)] hover:bg-[var(--card)] transition-colors"
                            title="Cancel"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </TableCell>
                    </>
                  ) : (
                    <>
                      <TableCell>{bom.quantity}</TableCell>
                      <TableCell className="text-[var(--muted-foreground)]">{bom.unit ?? bom.component?.unit ?? '—'}</TableCell>
                      <TableCell className="text-[var(--muted-foreground)]">{bom.notes ?? '—'}</TableCell>
                      {isAdmin && (
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => startEditBom(bom)}
                              className="p-1 rounded text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)] transition-colors"
                              title="Edit"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteBom(bom.id)}
                              disabled={deletingBomId === bom.id}
                              className="p-1 rounded text-[var(--muted-foreground)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50"
                              title="Remove from BOM"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </TableCell>
                      )}
                    </>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-sm text-[var(--muted-foreground)] mb-3">No components in BOM yet.</p>
        )}

        {isAdmin && (
          <BomManager variantId={variant.id} components={components} />
        )}
      </div>
    </div>
  )
}
