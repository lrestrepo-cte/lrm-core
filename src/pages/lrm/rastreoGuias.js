// @ts-nocheck
// LRM Trade · Rastreo automático de las guías de las prealertas (Ship24 por /api/rastreo) — SQL 46
import { supabase } from '../../lib/supabase'

export const ESTADOS_GUIA = {
  pending:              { l:'Sin información aún', c:'var(--text3)', i:'⏳' },
  info_received:        { l:'Etiqueta creada',     c:'#7B93FF',      i:'🏷️' },
  in_transit:           { l:'En tránsito',         c:'#7B93FF',      i:'🚚' },
  out_for_delivery:     { l:'En reparto',          c:'#E8A23A',      i:'📍' },
  failed_attempt:       { l:'Intento fallido',     c:'var(--red)',   i:'⚠️' },
  available_for_pickup: { l:'Para recoger',        c:'#E8A23A',      i:'🏪' },
  delivered:            { l:'Entregada',           c:'var(--green)', i:'✅' },
  exception:            { l:'Problema',            c:'var(--red)',   i:'🚨' },
}

// Adivina la transportadora por el número (solo para el link de prueba de entrega; Ship24 detecta solo)
export function transportadoraDe(tn, pista = '') {
  const t = String(tn || '').replace(/\s/g, '').toUpperCase(), p = String(pista || '').toLowerCase()
  if (p.includes('ups')) return 'ups'
  if (p.includes('fedex')) return 'fedex'
  if (p.includes('usps')) return 'usps'
  if (p.includes('dhl')) return 'dhl'
  if (p.includes('amazon')) return 'amazon'
  if (/^1Z[0-9A-Z]{16}$/.test(t)) return 'ups'
  if (/^TBA\d+/.test(t)) return 'amazon'
  if (/^(9[2-5]\d{18,24}|[A-Z]{2}\d{9}US)$/.test(t)) return 'usps'
  if (/^(\d{12}|\d{15}|\d{20}|96\d{20})$/.test(t)) return 'fedex'
  if (/^\d{10}$/.test(t)) return 'dhl'
  return 'otra'
}
const CODIGOS_SHIP24 = { 'us-post':'USPS', usps:'USPS', ups:'UPS', fedex:'FedEx', dhl:'DHL', 'dhl-express':'DHL', amazon:'Amazon', 'amazon-shipping':'Amazon', 'china-post':'China Post', 'china-ems':'China EMS', cainiao:'Cainiao' }
export const nombreCourier = c => CODIGOS_SHIP24[String(c || '').toLowerCase()] || (c ? String(c).replace(/-/g, ' ').toUpperCase() : null)
export const NOMBRE_TRANSP = { ups:'UPS', fedex:'FedEx', usps:'USPS', dhl:'DHL', amazon:'Amazon', otra:'Otra' }

// Página oficial donde se ve o se descarga la prueba de entrega (firma / foto), gratis
export function linkPrueba(tn, pista) {
  const t = encodeURIComponent(String(tn || '').replace(/\s/g, ''))
  switch (transportadoraDe(tn, pista)) {
    case 'ups':    return `https://www.ups.com/track?tracknum=${t}`
    case 'fedex':  return `https://www.fedex.com/fedextrack/?trknbr=${t}`
    case 'usps':   return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${t}`
    case 'dhl':    return `https://www.dhl.com/global-en/home/tracking/tracking-express.html?submit=1&tracking-id=${t}`
    case 'amazon': return `https://track.amazon.com/tracking/${t}`
    default:       return `https://t.17track.net/es#nums=${t}`
  }
}

// Horas que una guía lleva entregada por la transportadora sin que la bodega la haya recibido
export const horasSinBodega = x => x?.estado === 'pendiente' && x?.rastreo_estado === 'delivered' && x?.rastreo_entregado_at
  ? (Date.now() - new Date(x.rastreo_entregado_at).getTime()) / 3600000 : null
export const HORAS_ALERTA = 24
export const enAlerta = x => (horasSinBodega(x) ?? -1) >= HORAS_ALERTA

// Pide el estado a Ship24 y lo guarda en la prealerta
export async function actualizarRastreo(x) {
  if (!x?.tracking) return { error: 'Sin guía' }
  const { data } = await supabase.auth.getSession()
  const r = await fetch('/api/rastreo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (data.session?.access_token || '') },
    body: JSON.stringify({ tracking: x.tracking, trackerId: x.rastreo_tracker || '' }),
  }).catch(() => null)
  if (!r) return { error: 'Sin conexión' }
  const j = await r.json().catch(() => ({}))
  if (!r.ok) {
    const error = j.error === 'falta_llave' ? 'Falta la llave de Ship24 en Vercel (SHIP24_API_KEY).'
      : j.error === 'sin_cupo' ? 'Se acabó el cupo de guías del mes en Ship24.' : (j.error || 'No se pudo rastrear')
    await supabase.from('lrm_prealertas').update({ rastreo_error: error, rastreo_at: new Date().toISOString() }).eq('id', x.id)
    return { error }
  }
  const cambios = {
    rastreo_tracker: j.trackerId || x.rastreo_tracker || null,
    rastreo_estado: j.estado || 'pending', rastreo_detalle: j.detalle || null, rastreo_lugar: j.lugar || null,
    transportadora: nombreCourier(j.transportadora) || x.transportadora || null,
    rastreo_entregado_at: j.entregado_at || null, rastreo_firmado: j.firmado || null, rastreo_estimada: j.estimada || null,
    rastreo_eventos: j.eventos || [], rastreo_at: new Date().toISOString(), rastreo_error: null,
  }
  const { error } = await supabase.from('lrm_prealertas').update(cambios).eq('id', x.id)
  return error ? { error: error.message } : { ...x, ...cambios }
}

// Refresca las guías pendientes que no se han mirado en las últimas `horas` (de a 3 a la vez)
export async function refrescarPendientes(lista, horas = 3) {
  const viejas = (lista || []).filter(x => x.tracking && x.estado === 'pendiente' && x.rastreo_estado !== 'delivered'
    && (!x.rastreo_at || Date.now() - new Date(x.rastreo_at).getTime() > horas * 3600000))
  let n = 0
  for (let i = 0; i < viejas.length; i += 3) {
    const r = await Promise.all(viejas.slice(i, i + 3).map(actualizarRastreo))
    n += r.filter(z => !z.error).length
    if (r.some(z => /llave|cupo/.test(z.error || ''))) break
  }
  return n
}