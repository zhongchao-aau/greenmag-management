/**
 * Carrier tracking utilities for GreenMag Procurement
 *
 * Supports: UPS, FedEx, DHL
 * Uses Aftership API (AFTERSHIP_API_KEY env var) as the primary aggregator.
 * Falls back to direct carrier public APIs when no key is set.
 *
 * Auto-tracking only applies to shipments in eu_transit status.
 */

export type CarrierSlug = 'ups' | 'fedex' | 'dhl' | 'ups-mi' | 'unknown'

export interface TrackingResult {
  carrier: string
  trackingNumber: string
  status: string          // normalised: cn_transit | eu_transit | customs | delivered | exception
  statusDetail: string    // human-readable description
  location: string
  estimatedDelivery?: string
  events: TrackingEvent[]
  updatedAt: string
  isException?: boolean   // true if the carrier reports an exception
}

export interface TrackingEvent {
  date: string
  location: string
  description: string
}

/** Detect carrier from tracking number format */
export function detectCarrier(trackingNumber: string): CarrierSlug {
  const tn = trackingNumber.trim().toUpperCase()
  if (/^1Z[A-Z0-9]{16}$/.test(tn)) return 'ups'
  if (/^\d{12}$/.test(tn) || /^\d{15}$/.test(tn) || /^\d{20}$/.test(tn)) return 'fedex'
  if (/^[0-9]{10}$/.test(tn) || /^[A-Z]{2}\d{9}[A-Z]{2}$/.test(tn) || /^CP\d{9}DE$/i.test(tn)) return 'dhl'
  return 'unknown'
}

/** Normalise carrier-specific status strings to our shipment_status enum values */
export function normaliseStatus(rawStatus: string): string {
  const s = rawStatus.toLowerCase()
  if (s.includes('delivered')) return 'delivered'
  if (s.includes('exception') || s.includes('failed') || s.includes('returned')) return 'exception'
  if (s.includes('out for delivery') || s.includes('out_for_delivery')) return 'eu_transit'
  if (s.includes('customs') || s.includes('held') || s.includes('clearance')) return 'on_hold'
  if (s.includes('in transit') || s.includes('in_transit') || s.includes('transit')) return 'eu_transit'
  if (s.includes('dispatched') || s.includes('picked up') || s.includes('accepted')) return 'eu_transit'
  return 'eu_transit'
}

// âââ Aftership (aggregator, preferred) âââââââââââââââââââââââââââââââââââââââ

async function trackViaAftership(
  trackingNumber: string,
  carrier: CarrierSlug,
  apiKey: string
): Promise<TrackingResult> {
  const slug = carrier === 'ups' ? 'ups' : carrier === 'fedex' ? 'fedex' : 'dhl'
  const url = `https://api.aftership.com/v4/trackings/${slug}/${trackingNumber}`
  const res = await fetch(url, {
    headers: {
      'aftership-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    next: { revalidate: 0 },
  })
  if (!res.ok) throw new Error(`Aftership ${res.status}: ${await res.text()}`)
  const json = await res.json()
  const t = json.data?.tracking
  if (!t) throw new Error('No tracking data in Aftership response')

  const events: TrackingEvent[] = (t.checkpoints || []).map((c: {checkpoint_time?: string, city?: string, message?: string}) => ({
    date: c.checkpoint_time || '',
    location: c.city || '',
    description: c.message || '',
  }))

  const normStatus = normaliseStatus(t.tag || '')
  return {
    carrier: slug,
    trackingNumber,
    status: normStatus,
    statusDetail: t.subtag_message || t.tag || '',
    location: t.destination_city || '',
    estimatedDelivery: t.expected_delivery || undefined,
    events,
    updatedAt: new Date().toISOString(),
    isException: normStatus === 'exception',
  }
}

// âââ UPS public (unofficial) âââââââââââââââââââââââââââââââââââââââââââââââââ

async function trackUPS(trackingNumber: string): Promise<TrackingResult> {
  const url = `https://www.ups.com/track/api/Track/GetStatus?loc=en_US`
  const body = JSON.stringify({
    Locale: 'en_US',
    TrackingNumber: [trackingNumber],
    TrackingOption: '01',
    SystemName: 'NESS',
    AccountNumber: '',
    Requester: 'st/trackdetails',
  })
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0',
      'X-XSRF-TOKEN': 'csrf',
    },
    body,
    next: { revalidate: 0 },
  })
  if (!res.ok) throw new Error(`UPS API ${res.status}`)
  const json = await res.json()
  const pkg = json?.trackDetails?.[0]
  if (!pkg) throw new Error('No UPS tracking data')

  const rawStatus = pkg.packageStatus || 'Unknown'
  const events: TrackingEvent[] = (pkg.activities || []).map((a: {date?: string, location?: {city?: string}, description?: string}) => ({
    date: a.date || '',
    location: a.location?.city || '',
    description: a.description || '',
  }))

  const normStatus = normaliseStatus(rawStatus)
  return {
    carrier: 'ups',
    trackingNumber,
    status: normStatus,
    statusDetail: pkg.statusDescription || rawStatus,
    location: pkg.deliveryDestination?.city || '',
    estimatedDelivery: pkg.scheduledDelivery,
    events,
    updatedAt: new Date().toISOString(),
    isException: normStatus === 'exception',
  }
}

// âââ FedEx public (unofficial) âââââââââââââââââââââââââââââââââââââââââââââââ

async function trackFedEx(trackingNumber: string): Promise<TrackingResult> {
  const url = `https://www.fedex.com/trackingCal/track`
  const body = new URLSearchParams({
    data: JSON.stringify({
      TrackPackagesRequest: {
        appType: 'WTRK',
        uniqueKey: '',
        processingParameters: { anonymousTransaction: true, clientId: 'WTRK', returnDetailedErrors: true, returnLocalizedDateTime: false },
        trackingInfoList: [{ trackNumberInfo: { trackingNumber, trackingQualifier: '', trackingCarrier: '' } }],
      },
    }),
    action: 'trackpackages',
    locale: 'en_US',
    version: '1',
    format: 'json',
  })
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'Mozilla/5.0',
    },
    body,
    next: { revalidate: 0 },
  })
  if (!res.ok) throw new Error(`FedEx API ${res.status}`)
  const json = await res.json()
  const pkg = json?.TrackPackagesResponse?.packageList?.[0]
  if (!pkg) throw new Error('No FedEx data')

  const events: TrackingEvent[] = (pkg.scanEventList || []).map((e: {date?: string, scanLocation?: string, eventDescription?: string}) => ({
    date: e.date || '',
    location: e.scanLocation || '',
    description: e.eventDescription || '',
  }))

  const normStatus = normaliseStatus(pkg.keyStatus || '')
  return {
    carrier: 'fedex',
    trackingNumber,
    status: normStatus,
    statusDetail: pkg.statusDescription || pkg.keyStatus || '',
    location: pkg.destinationCity || '',
    estimatedDelivery: pkg.displayEstimatedDeliveryDate,
    events,
    updatedAt: new Date().toISOString(),
    isException: normStatus === 'exception',
  }
}

// âââ DHL public ââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââ

// DHL sends event times as local time of the event place without a UTC offset
// (e.g. "2026-12-21T12:18:00"). Read those as Central European time (Germany / Denmark).
function dhlLocalToIso(ts: string | undefined): string {
  if (!ts) return ''
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(ts)) return new Date(ts).toISOString()
  const asUtc = new Date(ts + 'Z')
  if (isNaN(asUtc.getTime())) return ts
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Berlin', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(asUtc)
  const g = (t: string) => Number(p.find(x => x.type === t)?.value)
  const berlinWall = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'))
  const offset = berlinWall - asUtc.getTime()
  return new Date(asUtc.getTime() - offset).toISOString()
}

async function trackDHL(trackingNumber: string, recipientPostalCode?: string): Promise<TrackingResult> {
  // DHL Shipment Tracking - Unified API. Works for DHL Express and DHL Parcel (e.g. CP...DE numbers).
  // Requires a free key from developer.dhl.com, stored in Vercel as DHL_API_KEY.
  const apiKey = process.env.DHL_API_KEY
  if (!apiKey) throw new Error('DHL_API_KEY is not set in the Vercel environment')
  // With the recipient's postal code DHL reveals more detail (e.g. the city of each scan)
  const postal = recipientPostalCode?.trim()
  const url = `https://api-eu.dhl.com/track/shipments?trackingNumber=${encodeURIComponent(trackingNumber)}&language=en${postal ? `&recipientPostalCode=${encodeURIComponent(postal)}` : ''}`
  const res = await fetch(url, {
    headers: { 'DHL-API-Key': apiKey, Accept: 'application/json' },
    next: { revalidate: 0 },
  })
  if (res.status === 404) throw new Error('DHL has no data for this tracking number yet')
  if (!res.ok) throw new Error(`DHL API ${res.status}`)
  const json = await res.json()
  const shp = json?.shipments?.[0]
  if (!shp) throw new Error('No DHL data')

  type DhlEvent = { timestamp?: string; location?: { address?: { addressLocality?: string } }; description?: string; status?: string; statusCode?: string }
  const events: TrackingEvent[] = (shp.events || []).map((e: DhlEvent) => ({
    date: dhlLocalToIso(e.timestamp),
    location: e.location?.address?.addressLocality || '',
    description: e.description || e.status || '',
  }))

  // statusCode is one of: pre-transit, transit, delivered, failure, unknown
  const code: string = shp.status?.statusCode || ''
  const normStatus = code === 'delivered' ? 'delivered'
    : code === 'failure' ? 'exception'
    : normaliseStatus(shp.status?.description || shp.status?.status || 'transit')
  return {
    carrier: 'dhl',
    trackingNumber,
    status: normStatus,
    statusDetail: shp.status?.description || shp.status?.status || code,
    location: shp.status?.location?.address?.addressLocality || '',
    estimatedDelivery: shp.estimatedTimeOfDelivery ? dhlLocalToIso(shp.estimatedTimeOfDelivery) : undefined,
    events,
    updatedAt: new Date().toISOString(),
    isException: normStatus === 'exception',
  }
}

// âââ Main entry point âââââââââââââââââââââââââââââââââââââââââââââââââââââââââ

/**
 * Fetch tracking info for a single shipment.
 * Uses Aftership if AFTERSHIP_API_KEY is set, otherwise tries direct carrier APIs.
 * Note: auto-tracking only runs for shipments in eu_transit status.
 */
export async function fetchTracking(
  trackingNumber: string,
  carrierHint?: string,
  recipientPostalCode?: string
): Promise<TrackingResult> {
  const tn = trackingNumber.trim()
  const carrier = (carrierHint?.toLowerCase() as CarrierSlug) || detectCarrier(tn)

  const aftershipKey = process.env.AFTERSHIP_API_KEY
  if (aftershipKey) {
    return trackViaAftership(tn, carrier, aftershipKey)
  }

  // Direct carrier fallback
  switch (carrier) {
    case 'ups': return trackUPS(tn)
    case 'fedex': return trackFedEx(tn)
    case 'dhl': return trackDHL(tn, recipientPostalCode)
    default:
      throw new Error(`Unsupported carrier for tracking number ${tn}`)
  }
}
