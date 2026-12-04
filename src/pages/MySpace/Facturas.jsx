// @ts-nocheck
// MySpace · Facturas electrónicas → gastos.
// Subes el .zip o el .xml que te llega al correo con cada factura (o pegas el texto del PDF)
// y la app saca proveedor, NIT, número, fecha, total, IVA y CUFE. Tú eliges para qué fue
// (personal, costo de LRM Trade o salud) y se guarda como gasto, sin repetir facturas.
import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { CATS_GASTO, PERSONAS } from './Finanzas'
import { useCuentas, cop } from './Cuentas'

const iStyle = { width:'100%', padding:'8px 10px', borderRadius:9, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontSize:14, fontFamily:'inherit', outline:'none', boxSizing:'border-box' }
export const USOS = { personal:'Personal', negocio:'Costo de LRM Trade', salud:'Salud (póliza / prepagada)' }

// "1.234.567,89" · "1,234,567.89" · "1234567.89" → 1234567.89
export function leerNumero(t) {
  let s = String(t || '').replace(/[^\d.,-]/g, '')
  if (!s) return 0
  const coma = s.lastIndexOf(','), punto = s.lastIndexOf('.')
  if (coma > punto) s = s.replace(/\./g, '').replace(',', '.')
  else if (punto > coma && coma >= 0) s = s.replace(/,/g, '')
  else if (punto >= 0 && s.length - punto - 1 === 3 && (s.match(/\./g) || []).length >= 1) s = s.replace(/\./g, '')   // 12.500 → 12500
  return Number(s) || 0
}
const fechaISO = t => {
  const a = String(t || '').match(/(\d{4})-(\d{2})-(\d{2})/); if (a) return `${a[1]}-${a[2]}-${a[3]}`
  const b = String(t || '').match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/); if (b) return `${b[3]}-${b[2].padStart(2, '0')}-${b[1].padStart(2, '0')}`
  return ''
}

// Categoría sugerida por el nombre del proveedor y lo que compraste
const PISTAS = [
  [/terpel|primax|biomax|texaco|mobil|esso|zeuss|petromil|estaci[oó]n de servicio|combustible|gasolina|acpm/i, 'Gasolina'],
  [/claro|movistar|tigo|wom|une |comcel|colombia m[oó]vil/i, 'Celular'],
  [/sura|sanitas|colsanitas|coomeva|compensar|allianz|medicina prepagada|plan complementario/i, 'Salud'],
  [/droguer|farmac|cruz verde|farmatodo|la rebaja|locatel|cafam/i, 'Salud'],
  [/[eé]xito|d1|koba|ara |jer[oó]nimo martins|ol[ií]mpica|jumbo|carulla|metro |makro|pricesmart|supermercado|mercado/i, 'Alimentación'],
  [/restaurante|crepes|frisby|kfc|mcdonald|burger|el corral|subway|domino|rappi|ifood/i, 'Almuerzos'],
  [/juan valdez|starbucks|tostao|oma |caf[eé]/i, 'Café y snacks'],
  [/uber|didi|cabify|indrive|transmetro|taxi|peaje|parqueadero/i, 'Transporte'],
  [/ktronix|alkosto|falabella|mac center|ishop|apple|samsung|lenovo|computador|celular/i, 'Tecnología'],
  [/netflix|disney|spotify|youtube|hbo|max |prime video/i, 'Streaming'],
  [/smart ?fit|bodytech|gimnasio|gym/i, 'Gym'],
  [/soat|seguros? del estado|previsora/i, 'Carro: SOAT'],
  [/tecnomec[aá]nica|cda /i, 'Carro: tecnomecánica'],
  [/taller|lubric|llantas|repuesto|autoservicio/i, 'Carro: mantenimiento'],
  [/air-e|electricaribe|triple a|gases del caribe|acueducto|energ[ií]a/i, 'Servicios'],
  [/universidad|matr[ií]cula|semestre/i, 'Universidad'],
  [/zara|arturo calle|studio f|koaj|tennis|adidas|nike|ropa/i, 'Ropa'],
]
export const categoriaSugerida = texto => (PISTAS.find(([rx]) => rx.test(texto || '')) || [null, 'Otro'])[1]

// ─── Leer el XML (UBL 2.1 de la DIAN: AttachedDocument o Invoice) ─────────────
const hijos = (n, nombre) => n ? Array.from(n.getElementsByTagName('*')).filter(x => x.localName === nombre) : []
const uno = (n, nombre) => hijos(n, nombre)[0]
const txt = (n, nombre) => (uno(n, nombre)?.textContent || '').trim()
const directo = (n, nombre) => n ? Array.from(n.children).find(x => x.localName === nombre) : null
export function leerFacturaXML(xml) {
  let doc = new DOMParser().parseFromString(xml, 'application/xml')
  // El correo trae un AttachedDocument con la factura adentro (en un CDATA)
  if (doc.documentElement.localName === 'AttachedDocument') {
    const dentro = hijos(doc, 'Description').map(d => d.textContent).find(t => /<(\w+:)?Invoice[\s>]/.test(t))
    if (dentro) doc = new DOMParser().parseFromString(dentro.trim(), 'application/xml')
  }
  const inv = doc.documentElement
  if (!inv || !/Invoice|CreditNote|DebitNote/.test(inv.localName)) return null
  const prov = uno(inv, 'AccountingSupplierParty'), cli = uno(inv, 'AccountingCustomerParty')
  const total = uno(inv, 'LegalMonetaryTotal')
  const iva = hijos(inv, 'TaxTotal').filter(t => t.parentElement === inv).reduce((s, t) => s + leerNumero(directo(t, 'TaxAmount')?.textContent), 0)
  const lineas = hijos(inv, 'InvoiceLine').map(l => txt(uno(l, 'Item'), 'Description')).filter(Boolean)
  return {
    tipo: inv.localName === 'Invoice' ? 'factura' : inv.localName === 'CreditNote' ? 'nota crédito' : 'nota débito',
    proveedor: txt(prov, 'RegistrationName') || txt(prov, 'Name'),
    nit: txt(prov, 'CompanyID'),
    numero: (directo(inv, 'ID')?.textContent || '').trim(),
    fecha: fechaISO(directo(inv, 'IssueDate')?.textContent),
    total: leerNumero(txt(total, 'PayableAmount')),
    iva,
    cufe: (directo(inv, 'UUID')?.textContent || '').trim(),
    adquiriente: txt(cli, 'CompanyID'),
    detalle: lineas.slice(0, 4).join(' · '),
  }
}

// ─── Leer el texto pegado (del PDF o del correo) ───────────────────────────────
export function leerFacturaTexto(t) {
  const s = String(t || '')
  if (!s.trim()) return null
  const lineas = s.split(/\n/).map(x => x.trim()).filter(Boolean)
  const nit = (s.match(/NIT[^\d]{0,6}([\d.]{6,15}(?:\s*-\s*\d)?)/i) || [])[1] || ''
  const numero = ((s.match(/factura[^\n]{0,40}?(?:No\.?|N[°º.]|#|n[uú]mero)\s*:?\s*([A-Z]{0,6}[-\s]?\d{1,12})/i) || s.match(/\b([A-Z]{2,6}[-\s]?\d{3,12})\b/) || [])[1] || '').replace(/\s/g, '')
  const totales = Array.from(s.matchAll(/total(?:\s*(?:a\s*pagar|factura|neto|general))?\s*[:$]*\s*\$?\s*([\d][\d.,]*)/gi)).map(m => leerNumero(m[1]))
  const iva = leerNumero((s.match(/\bIVA\b(?:\s*\(?\d{1,2}(?:[.,]\d+)?\s*%\)?)?[^\d$\n]{0,25}\$?\s*([\d][\d.,]*)/i) || [])[1])
  return {
    tipo: 'factura',
    proveedor: lineas.find(l => /S\.?A\.?S|LTDA|S\.?A\.?\b|E\.?S\.?P|SAS/i.test(l)) || lineas[0] || '',
    nit: nit.replace(/\s/g, ''),
    numero,
    fecha: fechaISO((s.match(/fecha[^\n\d]{0,25}(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})/i) || [])[1] || s),
    total: totales.length ? Math.max(...totales) : 0,
    iva,
    cufe: ((s.match(/CUFE[^a-f0-9]{0,10}([a-f0-9]{64,96})/i) || [])[1] || '').toLowerCase(),
    adquiriente: '',
    detalle: '',
  }
}

// Saca los XML de un archivo: .xml directo o .zip del correo (lo abre con la librería de Excel que ya tiene la app)
async function xmlsDe(archivo) {
  const nombre = archivo.name.toLowerCase()
  if (nombre.endsWith('.xml')) return [await archivo.text()]
  if (nombre.endsWith('.zip')) {
    const { CFB } = await import('xlsx')
    const zip = CFB.read(new Uint8Array(await archivo.arrayBuffer()), { type: 'array' })
    return zip.FileIndex.map((f, i) => [f, zip.FullPaths[i]]).filter(([f, p]) => /\.xml$/i.test(p) && f.content?.length)
      .map(([f]) => new TextDecoder('utf-8').decode(f.content instanceof Uint8Array ? f.content : new Uint8Array(f.content)))
  }
  return []
}

export function CargarFacturas({ cedula = '', onCerrar, onGuardado }) {
  const { cuentas } = useCuentas()
  const [leidas, setLeidas] = useState([])
  const [texto, setTexto] = useState('')
  const [aviso, setAviso] = useState('')
  const [guardando, setGuardando] = useState(false)

  const agregar = async nuevas => {
    const buenas = nuevas.filter(f => f && (f.total || f.proveedor))
    if (!buenas.length) return setAviso('No encontré datos de factura. Prueba con el .zip o el .xml del correo, o pega el texto completo.')
    // ¿Ya está guardada? (por CUFE, o por NIT + número)
    const cufes = buenas.map(f => f.cufe).filter(Boolean)
    const ya = cufes.length ? ((await supabase.from('my_space_gastos_v2').select('cufe').in('cufe', cufes)).data || []).map(x => x.cufe) : []
    const filas = buenas.map(f => {
      const cat = categoriaSugerida(`${f.proveedor} ${f.detalle}`)
      return { ...f, repetida: !!f.cufe && ya.includes(f.cufe), persona: 'Luis', categoria: cat, uso: cat === 'Salud' && /sura|sanitas|colsanitas|coomeva|complementario|prepagada|allianz/i.test(f.proveedor) ? 'salud' : 'personal', cuenta_id: '', incluir: !(f.cufe && ya.includes(f.cufe)) }
    })
    setLeidas(p => [...p, ...filas.filter(n => !p.some(x => (n.cufe && x.cufe === n.cufe) || (n.nit && x.nit === n.nit && x.numero === n.numero)))])
    setAviso(`${filas.length} ${filas.length === 1 ? 'factura leída' : 'facturas leídas'}${filas.some(x => x.repetida) ? ' · las que ya tenías quedan sin marcar' : ''}.`)
  }
  const subir = async e => {
    const archivos = Array.from(e.target.files || []); e.target.value = ''
    const out = []
    for (const a of archivos) {
      if (a.name.toLowerCase().endsWith('.pdf')) { setAviso('Del PDF no puedo leer los datos: sube el .zip o el .xml que viene en el mismo correo, o copia el texto del PDF y pégalo abajo.'); continue }
      try { for (const x of await xmlsDe(a)) out.push(leerFacturaXML(x)) } catch { /* archivo raro: se ignora */ }
    }
    if (out.length) agregar(out)
  }
  const pegar = () => { agregar([leerFacturaTexto(texto)]); setTexto('') }
  const cambiar = (i, k, v) => setLeidas(p => p.map((x, j) => j === i ? { ...x, [k]: v, ...(k === 'persona' ? { categoria: CATS_GASTO[v]?.includes(x.categoria) ? x.categoria : 'Otro' } : {}) } : x))

  const guardar = async () => {
    const filas = leidas.filter(f => f.incluir && f.total && f.fecha)
    if (!filas.length) return setAviso('Marca al menos una factura con fecha y total.')
    setGuardando(true)
    const registros = filas.map(f => ({
      fecha: f.fecha, persona: f.persona, categoria: f.categoria, descripcion: [f.tipo !== 'factura' ? f.tipo : null, f.detalle || f.proveedor].filter(Boolean).join(': ').slice(0, 200),
      monto: Math.round(f.tipo === 'nota crédito' ? -f.total : f.total), proveedor: f.proveedor || null, nit: f.nit || null, numero_factura: f.numero || null,
      cufe: f.cufe || null, iva: Math.round(f.iva) || null, uso_fiscal: f.uso, ...(f.cuenta_id ? { cuenta_id: f.cuenta_id } : {}),
    }))
    const { error } = await supabase.from('my_space_gastos_v2').insert(registros)
    setGuardando(false)
    if (error) return setAviso(/cufe|uso_fiscal|iva/.test(error.message) ? 'Falta correr el SQL 36 en Supabase.' : /duplicate|unique/.test(error.message) ? 'Una de esas facturas ya estaba guardada. Desmárcala y vuelve a guardar.' : 'No se pudo guardar: ' + error.message)
    onGuardado?.(registros.length)
  }

  const marcadas = leidas.filter(f => f.incluir)
  return (
    <div onClick={onCerrar} style={{ position:'fixed', inset:0, zIndex:80, background:'rgba(0,0,0,0.65)', display:'flex', alignItems:'center', justifyContent:'center', padding:12 }}>
      <div onClick={e => e.stopPropagation()} className="panel" style={{ width:'100%', maxWidth:780, maxHeight:'92vh', overflowY:'auto' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
          <div style={{ fontSize:16, fontWeight:800, color:'var(--text)' }}>📎 Cargar facturas electrónicas</div>
          <button type="button" onClick={onCerrar} className="btn" style={{ width:'auto', padding:'4px 10px' }}>✕</button>
        </div>
        <div style={{ fontSize:12, color:'var(--text3)', marginBottom:12 }}>Cada factura te llega al correo con un <b>.zip</b> (adentro trae el PDF y el XML). Sube el .zip o el .xml, puedes varios a la vez. Si solo tienes el PDF, copia su texto y pégalo.</div>

        <label style={{ display:'block', padding:'18px 14px', borderRadius:12, border:'1px dashed var(--border2)', textAlign:'center', cursor:'pointer', fontSize:13, color:'var(--text2)', marginBottom:10 }}>
          📂 Elegir archivos (.zip o .xml)
          <input id="fac-archivos" type="file" multiple accept=".zip,.xml,.pdf" onChange={subir} style={{ display:'none' }} />
        </label>
        <textarea id="fac-texto" value={texto} onChange={e => setTexto(e.target.value)} rows={3} placeholder="…o pega aquí el texto de la factura (del PDF o del correo)" style={{ ...iStyle, resize:'vertical' }} />
        {texto.trim() && <button id="fac-leer" type="button" onClick={pegar} className="btn" style={{ width:'auto', marginTop:6, fontSize:12, padding:'5px 12px' }}>Leer texto</button>}
        {aviso && <div id="fac-aviso" style={{ fontSize:12, color:'var(--text2)', marginTop:8 }}>{aviso}</div>}

        {leidas.map((f, i) => (
          <div key={i} className="fac-fila" style={{ marginTop:10, padding:'10px 12px', borderRadius:10, background:'var(--bg4)', opacity: f.incluir ? 1 : 0.55 }}>
            <div style={{ display:'flex', gap:10, alignItems:'flex-start' }}>
              <input type="checkbox" checked={f.incluir} onChange={e => cambiar(i, 'incluir', e.target.checked)} style={{ marginTop:4 }} />
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ display:'flex', justifyContent:'space-between', gap:8, flexWrap:'wrap' }}>
                  <div style={{ fontSize:13.5, fontWeight:700, color:'var(--text)' }}>{f.proveedor || 'Proveedor sin nombre'}{f.repetida && <span style={{ fontSize:11, color:'#E8A23A', fontWeight:400 }}> · ya la tenías</span>}</div>
                  <div style={{ fontSize:14, fontWeight:800, color:'var(--gold)' }}>{f.tipo === 'nota crédito' ? '−' : ''}{cop(f.total)}</div>
                </div>
                <div style={{ fontSize:11.5, color:'var(--text3)' }}>{[f.nit && `NIT ${f.nit}`, f.numero && `No. ${f.numero}`, f.iva ? `IVA ${cop(f.iva)}` : null, f.tipo !== 'factura' ? f.tipo : null, f.detalle].filter(Boolean).join(' · ')}</div>
                {f.adquiriente && cedula && !String(f.adquiriente).replace(/\D/g, '').startsWith(String(cedula).replace(/\D/g, '')) && <div style={{ fontSize:11, color:'#E8A23A' }}>Ojo: esta factura está a nombre de {f.adquiriente}, no de tu cédula.</div>}
                <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(130px, 100%), 1fr))', gap:6, marginTop:8 }}>
                  <input type="date" value={f.fecha} onChange={e => cambiar(i, 'fecha', e.target.value)} style={iStyle} />
                  <input inputMode="numeric" value={f.total} onChange={e => cambiar(i, 'total', leerNumero(e.target.value))} style={iStyle} title="Total" />
                  <select value={f.uso} onChange={e => cambiar(i, 'uso', e.target.value)} className="fac-uso" style={iStyle}>{Object.entries(USOS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                  <select value={f.persona} onChange={e => cambiar(i, 'persona', e.target.value)} style={iStyle}>{PERSONAS.map(p => <option key={p}>{p}</option>)}</select>
                  <select value={f.categoria} onChange={e => cambiar(i, 'categoria', e.target.value)} style={iStyle}>{(CATS_GASTO[f.persona] || ['Otro']).map(c => <option key={c}>{c}</option>)}</select>
                  <select value={f.cuenta_id} onChange={e => cambiar(i, 'cuenta_id', e.target.value)} style={iStyle}><option value="">¿Con qué pagaste?</option>{cuentas.filter(c => c.activa !== false).map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
                </div>
              </div>
            </div>
          </div>
        ))}

        {leidas.length > 0 && (
          <button id="fac-guardar" type="button" onClick={guardar} disabled={guardando || !marcadas.length} className="btn-gold" style={{ marginTop:12, width:'100%' }}>
            {guardando ? 'Guardando…' : `Guardar ${marcadas.length} ${marcadas.length === 1 ? 'factura' : 'facturas'} · ${cop(marcadas.reduce((s, f) => s + (f.tipo === 'nota crédito' ? -f.total : f.total), 0))}`}
          </button>
        )}
      </div>
    </div>
  )
}

