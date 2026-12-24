// LRM Trade · Rastreo de guías: puente seguro hacia Ship24 (api.ship24.com).
// La llave vive solo aquí, en Vercel (variable SHIP24_API_KEY); nunca llega al navegador.
// Solo el dueño con sesión abierta puede usarlo.
// POST { tracking, trackerId? } → estado normalizado de la guía (USPS, UPS, FedEx, DHL, Amazon, China, Panamá…)
const SUPABASE_URL = 'https://kksudwzrehzeuwyphfkz.supabase.co'
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtrc3Vkd3pyZWh6ZXV3eXBoZmt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEwNTgwMDgsImV4cCI6MjA5NjYzNDAwOH0.xpP6FGcdRXbcIN4qxjfaV6XvbUfDWkkACgkia5T9fqU'
const BASE = 'https://api.ship24.com/public/v1'

// Ship24 devuelve el primer seguimiento de la lista; lo pasamos a un formato corto para la app
export function normalizar(t) {
  if (!t) return null
  const sh = t.shipment || {}
  const eventos = (t.events || []).map(e => ({
    fecha: e.occurrenceDatetime || e.datetime || null,
    texto: e.status || '',
    lugar: typeof e.location === 'string' ? e.location : [e.location?.city, e.location?.state, e.location?.countryCode].filter(Boolean).join(', '),
    estado: e.statusMilestone || '',
    transportadora: e.courierCode || '',
  })).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
  const ultimo = eventos[0] || {}
  const entrega = eventos.find(e => e.estado === 'delivered')
  const tsEntrega = t.statistics?.timestamps?.deliveredDatetime || entrega?.fecha || null
  return {
    trackerId: t.tracker?.trackerId || null,
    estado: sh.statusMilestone || ultimo.estado || 'pending',
    detalle: ultimo.texto || '',
    lugar: ultimo.lugar || '',
    transportadora: (t.tracker?.courierCode || [])[0] || ultimo.transportadora || (eventos.find(e => e.transportadora) || {}).transportadora || '',
    entregado_at: sh.statusMilestone === 'delivered' ? tsEntrega : null,
    firmado: sh.delivery?.signedBy || null,
    estimada: sh.delivery?.estimatedDeliveryDate || null,
    eventos: eventos.slice(0, 60),
  }
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Usa POST' })
    const auth = req.headers.authorization || ''
    if (!auth.startsWith('Bearer ')) return res.status(401).json({ error: 'Inicia sesión' })
    const dueno = await fetch(`${SUPABASE_URL}/rest/v1/rpc/es_dueno`, {
      method: 'POST', headers: { Authorization: auth, apikey: SUPABASE_ANON, 'Content-Type': 'application/json' }, body: '{}',
    })
    if (!dueno.ok || (await dueno.json()) !== true) return res.status(403).json({ error: 'Solo el dueño' })

    const key = process.env.SHIP24_API_KEY
    if (!key) return res.status(500).json({ error: 'falta_llave' })

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})
    const tracking = String(body.tracking || '').replace(/\s/g, '').toUpperCase()
    const trackerId = String(body.trackerId || '')
    if (!tracking && !trackerId) return res.status(400).json({ error: 'Falta la guía' })
    if (tracking && !/^[A-Z0-9-]{6,40}$/.test(tracking)) return res.status(400).json({ error: 'Guía no válida' })

    const h = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json; charset=utf-8' }
    // Con trackerId ya guardado se piden los resultados (no gasta otra guía); si no, se crea el seguimiento
    let r = trackerId
      ? await fetch(`${BASE}/trackers/${encodeURIComponent(trackerId)}/results`, { headers: h })
      : await fetch(`${BASE}/trackers/track`, { method: 'POST', headers: h, body: JSON.stringify({ trackingNumber: tracking }) })
    if (trackerId && r.status === 404 && tracking)
      r = await fetch(`${BASE}/trackers/track`, { method: 'POST', headers: h, body: JSON.stringify({ trackingNumber: tracking }) })
    const data = await r.json().catch(() => ({}))
    res.setHeader('Cache-Control', 'no-store')
    if (!r.ok) {
      const msg = data?.errors?.[0]?.message || data?.message || `Ship24 respondió ${r.status}`
      return res.status(r.status === 429 ? 429 : 502).json({ error: r.status === 402 || /quota|limit/i.test(msg) ? 'sin_cupo' : msg })
    }
    const t = data?.data?.trackings?.[0]
    return res.status(200).json(normalizar(t) || { estado: 'pending', detalle: '', eventos: [] })
  } catch (e) {
    return res.status(500).json({ error: String(e?.message || e) })
  }
}