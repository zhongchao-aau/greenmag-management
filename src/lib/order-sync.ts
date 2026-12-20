// Keeps purchase order status in step with its shipments.
// Called after a shipment changes status (shipment actions, receiving form).
// Orders only ever move forward: a status set further along by hand is left alone.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SupabaseLike = any

const ORDER_RANK: Record<string, number> = {
  draft: 0, approved: 1, sent: 1, ordered: 1, confirmed: 2, manufacturing: 3,
  partially_shipped: 4, shipped: 5, partially_received: 6, received: 7, closed: 8,
}

const ORDER_LABELS: Record<string, string> = {
  draft: 'Draft', sent: 'Sent', confirmed: 'Confirmed', manufacturing: 'Manufacturing',
  partially_shipped: 'Partially Shipped', shipped: 'Shipped',
  partially_received: 'Partially Received', received: 'Received', closed: 'Closed',
  approved: 'Approved', ordered: 'Ordered',
}

const DISPATCHED = ['china_dispatched', 'cn_transit', 'customs', 'on_hold', 'eu_transit', 'delivered', 'dispatched', 'in_transit', 'out_for_delivery']
const RECEIVED = ['received', 'complete']

function targetStatus(shipmentStatuses: string[]): string | null {
  if (shipmentStatuses.length === 0) return null
  const received = shipmentStatuses.filter(s => RECEIVED.includes(s)).length
  const moving = shipmentStatuses.filter(s => DISPATCHED.includes(s) || RECEIVED.includes(s)).length
  if (received === shipmentStatuses.length) return 'received'
  if (received > 0) return 'partially_received'
  if (moving === shipmentStatuses.length) return 'shipped'
  if (moving > 0) return 'partially_shipped'
  return null
}

export async function syncOrdersFromShipment(supabase: SupabaseLike, shipmentId: string, userId: string | null) {
  // Orders linked to this shipment (many-to-many table + legacy shipments.order_id)
  const orderIds = new Set<string>()
  const { data: links } = await supabase.from('shipment_orders').select('order_id').eq('shipment_id', shipmentId)
  for (const l of links ?? []) if (l.order_id) orderIds.add(l.order_id)
  const { data: sh } = await supabase.from('shipments').select('order_id, code').eq('id', shipmentId).single()
  if (sh?.order_id) orderIds.add(sh.order_id)
  const shipmentCode: string = sh?.code ?? ''

  for (const orderId of orderIds) {
    const { data: order } = await supabase.from('purchase_orders').select('status').eq('id', orderId).single()
    if (!order) continue

    // All shipments of this order
    const shipmentIds = new Set<string>()
    const { data: so } = await supabase.from('shipment_orders').select('shipment_id').eq('order_id', orderId)
    for (const r of so ?? []) if (r.shipment_id) shipmentIds.add(r.shipment_id)
    const { data: direct } = await supabase.from('shipments').select('id').eq('order_id', orderId)
    for (const r of direct ?? []) shipmentIds.add(r.id)
    if (shipmentIds.size === 0) continue
    const { data: ships } = await supabase.from('shipments').select('status').in('id', [...shipmentIds])

    const target = targetStatus((ships ?? []).map((s: { status: string }) => s.status))
    if (!target) continue
    if ((ORDER_RANK[target] ?? -1) <= (ORDER_RANK[order.status] ?? -1)) continue

    const { error } = await supabase.from('purchase_orders').update({ status: target }).eq('id', orderId)
    if (error) continue
    const from = ORDER_LABELS[order.status] ?? order.status
    const to = ORDER_LABELS[target] ?? target
    await supabase.from('activity_log').insert({
      entity_type: 'purchase_order',
      entity_id: orderId,
      action: 'status_changed',
      description: `Status changed automatically: ${from} → ${to} (shipment ${shipmentCode})`,
      performed_by: userId,
      metadata: { status: target, previous_status: order.status, notes: null, auto: true, shipment: shipmentCode },
    })
  }
}
