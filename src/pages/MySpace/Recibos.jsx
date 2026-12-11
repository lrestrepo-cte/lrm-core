// ─── Pegar recibo: un solo formato para cualquier papel ───────────────────────
// Tirilla, factura electrónica, warehouse receipt, comprobante de pago, remisión o
// recibo a mano: el chat que transforma recibos devuelve siempre este bloque, y aquí
// se pega. Si el gasto es de un negocio y lo pagó Luis, queda además como
// "me debe" de ese negocio, para que se vea la trazabilidad.
import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { PERSONAS, CATS_GASTO } from './Finanzas'
import { SelectCuenta } from './Cuentas'

const cop = n => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO')
const iStyle = { width:'100%', padding:'8px 10px', borderRadius:9, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontSize:14, fontFamily:'inherit', outline:'none', boxSizing:'border-box' }
const sinTildes = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

export const FORMATO_RECIBO = `Tipo: Tirilla | Factura electronica | Warehouse receipt | Comprobante de pago | Remision | Recibo manual
Fecha: 2026-12-11
Proveedor:
NIT:
Numero:
CUFE:
A nombre de:
Concepto:
Items:
cantidad | descripcion | impuesto | valor
Descuentos:
Base:
Impuesto: IVA 19% 0
Total:
Medio de pago: Efectivo | Nequi | Nu | Tuya | Bancolombia | Tarjeta debito
Categoria:
Para: Luis | Lucía | Mis papás
Negocio: Personal | LRM Trade | ZABÚ | RV Sports | LRM Inversiones
Pagó: Luis
Uso fiscal:`

// "42.795" → 42795 · "18.000,00" → 18000 · "9,400" → 9400 · "-3.305" → -3305
export function numero(v) {
  let s = String(v || '').trim()
  if (!/\d/.test(s)) return null
  const neg = /^-|^\(/.test(s)
  s = s.replace(/[^\d.,]/g, '')
  if (/[.,]\d{2}$/.test(s) && !/[.,]\d{3}$/.test(s)) s = s.slice(0, -3)
  const n = Number(s.replace(/[.,]/g, ''))
  return Number.isFinite(n) ? (neg ? -n : n) : null
}

const dudoso = v => /⚠|no se lee|ilegible|no dice|no aparece|no tiene|dime/i.test(v || '')
const limpio = v => (dudoso(v) ? '' : String(v || '').replace(/\s*\(.*?\)\s*$/, '').trim())

function fechaISO(v) {
  const s = String(v || '').trim()
  let m = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = s.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/)
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  return ''
}

const ALIAS_CAT = { comida:'Alimentación', mercado:'Alimentación', restaurante:'Alimentación', cafe:'Café y snacks', snack:'Café y snacks', farmacia:'Salud', drogueria:'Salud', medicamento:'Salud', taxi:'Transporte', uber:'Transporte', peaje:'Transporte', combustible:'Gasolina', ropa:'Ropa', aseo:'Cuidado personal' }
function categoriaDe(texto, persona) {
  const lista = CATS_GASTO[persona] || CATS_GASTO.Luis
  const t = sinTildes(texto)
  if (!t) return 'Otro'
  const exacta = lista.find(c => sinTildes(c) === t) || lista.find(c => sinTildes(c).includes(t) || t.includes(sinTildes(c)))
  if (exacta) return exacta
  const alias = Object.entries(ALIAS_CAT).find(([k]) => t.includes(k))
  return alias && lista.includes(alias[1]) ? alias[1] : 'Otro'
}

// Lee el bloque. Devuelve { datos, avisos } — avisos: lo que falta o no se leyó.
export function leerBloque(texto) {
  const d = { items: [] }, avisos = []
  let enItems = false
  for (const bruta of String(texto || '').split(/\r?\n/)) {
    const linea = bruta.replace(/^[\s>*-]+/, '').trim()
    if (!linea || /^```/.test(linea)) continue
    const kv = linea.match(/^([A-Za-zÁÉÍÓÚáéíóúñÑ /().]+?):\s*(.*)$/)
    if (kv && !linea.includes('|')) {
      const k = sinTildes(kv[1]).replace(/\s+/g, ' ')
      enItems = k === 'items'
      if (!enItems) d[k] = kv[2].trim()
      continue
    }
    if (enItems && linea.includes('|')) {
      const p = linea.split('|').map(x => x.trim())
      if (/^cantidad$/i.test(p[0])) continue
      const valor = numero(p[p.length - 1])
      if (valor == null) continue
      d.items.push({ cant: numero(p[0]) || 1, desc: p[1] || '', impuesto: p.length > 3 ? p[2] : '', valor })
    }
  }
  const total = numero(d.total) ?? (d.items.length ? d.items.reduce((t, i) => t + i.valor, 0) + (numero(d.descuentos) || 0) : null)
  const imp = String(d.impuesto || '')
  const tipoImp = /inc|consumo/i.test(imp) ? 'INC' : /iva/i.test(imp) ? 'IVA' : ''
  const valImp = tipoImp ? numero(imp.replace(/\d+\s*%/, '')) : null
  const persona = PERSONAS.find(p => sinTildes(p) === sinTildes(d.para)) || 'Luis'
  const negocio = limpio(d.negocio) || 'Personal'
  const r = {
    tipo: limpio(d.tipo) || 'Recibo',
    fecha: fechaISO(d.fecha),
    proveedor: limpio(d.proveedor),
    nit: limpio(d.nit),
    numero: limpio(d.numero),
    cufe: (limpio(d.cufe).match(/[0-9a-f]{40,}/i) || [''])[0],
    concepto: limpio(d.concepto),
    items: d.items,
    descuentos: numero(d.descuentos),
    base: numero(d.base),
    impuestoTipo: tipoImp,
    impuesto: valImp,
    total,
    medio: limpio(d['medio de pago']),
    persona,
    categoria: categoriaDe(d.categoria, persona),
    negocio,
    esNegocio: sinTildes(negocio) !== 'personal',
    pago: limpio(d.pago) || 'Luis',
    usoFiscal: d['uso fiscal'] || '',
  }
  if (!r.total) avisos.push('No encontré el total.')
  if (!r.fecha) avisos.push('No encontré la fecha (uso hoy).')
  ;['proveedor', 'medio de pago', 'concepto'].forEach(k => { if (dudoso(d[k])) avisos.push(`${k[0].toUpperCase() + k.slice(1)}: ${d[k]}`) })
  return { datos: r, avisos }
}

// El medio de pago escrito → la cuenta de MySpace ("Nequi" → Nequi Luis Restrepo)
function cuentaPorMedio(medio, cuentas) {
  const t = sinTildes(medio)
  if (!t) return ''
  const pal = ['nequi', 'daviplata', 'bancolombia', 'davivienda', 'tuya', 'efectivo', 'nubank', 'nu'].find(p => new RegExp(`\\b${p}\\b`).test(t))
  if (!pal) return ''
  const c = cuentas.find(c => new RegExp(`\\b${pal === 'nu' ? 'nu(bank)?' : pal}\\b`).test(sinTildes(c.nombre)))
  return c?.id || ''
}

export function PegarRecibo({ onCerrar, onGuardado }) {
  const [texto, setTexto] = useState('')
  const [leido, setLeido] = useState(null)
  const [cuentaId, setCuentaId] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [copiado, setCopiado] = useState(false)

  const leer = async (t = texto) => {
    setAviso('')
    const r = leerBloque(t)
    if (!r.datos.total) { setLeido(null); return setAviso('No encontré el total. Revisa que el bloque tenga "Total:".') }
    setLeido(r)
    const { data } = await supabase.from('my_space_cuentas').select('id,nombre').eq('activa', true)
    setCuentaId(cuentaPorMedio(r.datos.medio, data || []))
  }

  const guardar = async () => {
    const d = leido.datos
    setGuardando(true); setAviso('')
    const resumenItems = d.items.map(i => i.desc).filter(Boolean).join(', ')
    const descripcion = [d.proveedor, d.concepto || resumenItems].filter(Boolean).join(' · ').slice(0, 200) || d.tipo
    const fila = {
      fecha: d.fecha || new Date().toISOString().slice(0, 10),
      persona: d.persona, categoria: d.esNegocio ? 'Otro' : d.categoria,
      subcategoria: d.esNegocio ? `Pagado por ${d.negocio}` : null,
      descripcion, monto: Math.round(d.total), recurrente: false,
      proveedor: d.proveedor || null, nit: d.nit || null, numero_factura: d.numero || null, forma_pago: d.medio || null,
      cufe: d.cufe || null, iva: d.impuestoTipo === 'IVA' ? Math.round(d.impuesto || 0) || null : null,
      uso_fiscal: d.esNegocio ? 'negocio' : (/salud|poliza|prepagada/i.test(d.usoFiscal) ? 'salud' : 'personal'),
      tipo_soporte: d.tipo, negocio: d.negocio, impuesto_tipo: d.impuestoTipo || null, impuesto: d.impuesto,
      detalle: { items: d.items, descuentos: d.descuentos, base: d.base, pago: d.pago, uso_fiscal_texto: d.usoFiscal },
      ...(cuentaId ? { cuenta_id: cuentaId } : {}),
    }
    const { error } = await supabase.from('my_space_gastos_v2').insert(fila)
    if (error) {
      setGuardando(false)
      return setAviso(/tipo_soporte|detalle|negocio|impuesto/.test(error.message) ? 'Falta correr el SQL 38 en Supabase.'
        : /duplicate|unique/.test(error.message) ? 'Esa factura ya estaba guardada (mismo CUFE).' : 'No se guardó: ' + error.message)
    }
    // Gasto de un negocio que pagó Luis: el negocio le queda debiendo
    if (d.esNegocio && sinTildes(d.pago) === 'luis') {
      await supabase.from('my_space_deudas').insert({
        tipo: 'me_deben', acreedor: d.negocio, saldo_total: Math.round(d.total), cuota_mensual: 0,
        descripcion: `Pagué yo: ${descripcion} (${fila.fecha})`,
      })
    }
    setGuardando(false)
    onGuardado?.(d)
  }

  const copiarFormato = async () => {
    try { await navigator.clipboard.writeText(FORMATO_RECIBO); setCopiado(true); setTimeout(() => setCopiado(false), 1500) } catch { /* sin portapapeles */ }
  }

  const d = leido?.datos
  const fila = (l, v, c) => v ? <div style={{ display:'flex', justifyContent:'space-between', gap:10, padding:'5px 0', borderBottom:'0.5px solid var(--border)', fontSize:13 }}><span style={{ color:'var(--text3)' }}>{l}</span><span style={{ color: c || 'var(--text)', textAlign:'right' }}>{v}</span></div> : null

  return (
    <div onClick={onCerrar} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.75)', display:'flex', alignItems:'flex-start', justifyContent:'center', zIndex:100, padding:20, overflowY:'auto' }}>
      <div id="pegar-recibo" onClick={e => e.stopPropagation()} style={{ background:'var(--bg2)', border:'1px solid var(--border)', borderRadius:16, padding:22, width:'100%', maxWidth:520 }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:4 }}>
          <div style={{ fontSize:16, fontWeight:800, color:'var(--text)' }}>🧾 Pegar recibo</div>
          <button onClick={copiarFormato} className="btn" style={{ padding:'4px 10px', fontSize:11 }}>{copiado ? '✓ Copiado' : 'Copiar formato'}</button>
        </div>
        <div style={{ fontSize:12, color:'var(--text3)', marginBottom:12 }}>Tirilla, factura electrónica, comprobante, remisión o recibo a mano: pega aquí el bloque que te devuelve el chat de recibos.</div>

        <textarea id="recibo-texto" value={texto} onChange={e => { setTexto(e.target.value); setLeido(null) }} onPaste={e => { const t = e.clipboardData.getData('text'); setTimeout(() => leer(t), 0) }}
          rows={8} placeholder={'Tipo: Tirilla\nFecha: 2026-12-11\nProveedor: …\nTotal: …'} style={{ ...iStyle, fontFamily:'ui-monospace, monospace', fontSize:12, resize:'vertical' }} />
        {!leido && <button onClick={() => leer()} disabled={!texto.trim()} className="btn-gold" style={{ width:'100%', marginTop:10, padding:'10px 0' }}>Leer recibo</button>}

        {d && (
          <div style={{ marginTop:14 }}>
            {leido.avisos.length > 0 && (
              <div style={{ padding:'8px 10px', borderRadius:9, background:'rgba(232,162,58,0.1)', border:'1px solid rgba(232,162,58,0.35)', color:'#E8A23A', fontSize:12, marginBottom:10 }}>
                {leido.avisos.map(a => <div key={a}>⚠️ {a}</div>)}
              </div>
            )}
            {fila('Tipo', d.tipo)}
            {fila('Fecha', d.fecha || 'hoy')}
            {fila('Proveedor', [d.proveedor, d.nit && `NIT ${d.nit}`].filter(Boolean).join(' · '))}
            {fila('Número', d.numero)}
            {fila('CUFE', d.cufe && d.cufe.slice(0, 14) + '…')}
            {d.items.map((i, k) => <div key={k}>{fila(`${i.cant} × ${i.desc}${i.impuesto ? ` (${i.impuesto})` : ''}`, cop(i.valor))}</div>)}
            {fila('Descuentos', d.descuentos ? cop(d.descuentos) : '')}
            {fila('Base', d.base ? cop(d.base) : '')}
            {fila(d.impuestoTipo || 'Impuesto', d.impuesto ? cop(d.impuesto) : '')}
            {fila('Total', cop(d.total), 'var(--gold)')}
            {fila('Para', d.esNegocio ? `${d.negocio} (lo pagó ${d.pago})` : `${d.persona} · ${d.categoria}`, d.esNegocio ? '#C9A84C' : undefined)}
            {d.esNegocio && sinTildes(d.pago) === 'luis' && <div style={{ fontSize:11.5, color:'var(--text3)', margin:'8px 0' }}>Sale de tu cuenta y queda en Deudas como <b>{d.negocio} me debe {cop(d.total)}</b>. No cuenta como gasto tuyo del mes.</div>}
            <div style={{ marginTop:10 }}><SelectCuenta value={cuentaId} onChange={setCuentaId} etiqueta={d.medio ? `Salió de (${d.medio})` : 'Salió de'} id="recibo-cuenta" /></div>
            {aviso && <div style={{ color:'var(--red)', fontSize:12, marginBottom:8 }}>{aviso}</div>}
            <div style={{ display:'flex', gap:8 }}>
              <button id="recibo-guardar" onClick={guardar} disabled={guardando} className="btn-gold" style={{ flex:1, padding:'10px 0' }}>{guardando ? 'Guardando…' : 'Guardar gasto'}</button>
              <button onClick={onCerrar} className="btn" style={{ padding:'10px 16px' }}>Cancelar</button>
            </div>
          </div>
        )}
        {!d && aviso && <div style={{ color:'var(--red)', fontSize:12, marginTop:8 }}>{aviso}</div>}
      </div>
    </div>
  )
}

