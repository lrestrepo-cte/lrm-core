// @ts-nocheck
// MySpace · Fiscal → Declaración: el borrador del formulario 210 (renta de personas naturales).
// 1) Importas el Excel de la exógena que bajas de la DIAN (o llenas con lo que llevas en la app).
// 2) Completas lo que la DIAN no sabe: lo que te costaron tus bienes, deudas, retenciones, dependiente, póliza…
// 3) La app calcula la cédula general, el impuesto, el anticipo, la sanción si vas tarde y el total a pagar.
// Es un borrador para pasar al portal de la DIAN y que el contador lo revise.
import { useState } from 'react'
import { cop } from './Cuentas'

const iStyle = { width:'100%', padding:'8px 10px', borderRadius:9, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontSize:14, fontFamily:'inherit', outline:'none', boxSizing:'border-box' }
const num = v => Number(String(v ?? '').replace(/[^\d.-]/g, '')) || 0
const mil = n => Math.round((Number(n) || 0) / 1000) * 1000          // la DIAN redondea a miles
const Etq = ({ children }) => <div style={{ fontSize:11.5, color:'var(--text3)', fontWeight:600, marginBottom:4 }}>{children}</div>

// Tabla del art. 241 (en UVT)
function tabla241(u) {
  if (u <= 1090) return 0
  if (u <= 1700) return (u - 1090) * 0.19
  if (u <= 4100) return (u - 1700) * 0.28 + 116
  if (u <= 8670) return (u - 4100) * 0.33 + 788
  if (u <= 18970) return (u - 8670) * 0.35 + 2296
  if (u <= 31000) return (u - 18970) * 0.37 + 5901
  return (u - 31000) * 0.39 + 10352
}
// Meses o fracción entre dos fechas (para la sanción por extemporaneidad)
function mesesDeAtraso(limite, presenta) {
  if (!limite || !presenta || presenta <= limite) return 0
  const a = new Date(limite + 'T12:00:00'), b = new Date(presenta + 'T12:00:00')
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth())
  if (b.getDate() > a.getDate()) m += 1
  return Math.max(1, m)
}

// ─── Leer el Excel de la exógena (Consulta de información reportada por terceros) ───
export async function leerExogena(archivo) {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(new Uint8Array(await archivo.arrayBuffer()), { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  // El archivo de la DIAN trae mal el tamaño de la hoja: se recalcula con las celdas que de verdad tiene
  const celdas = Object.keys(ws).filter(k => !k.startsWith('!')).map(k => XLSX.utils.decode_cell(k))
  if (celdas.length) ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(...celdas.map(c => c.r)), c: Math.max(...celdas.map(c => c.c)) } })
  const filas = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null })
  const anio = Number(filas.find(r => /año al que se refiere/i.test(String(r[0] || '')))?.[2]) || null
  const cab = filas.findIndex(r => r.some(c => /^detalle$/i.test(String(c || '').trim())) && r.some(c => /^valor$/i.test(String(c || '').trim())))
  if (cab < 0) throw new Error('No reconozco este Excel. Debe ser el de "Consulta de información reportada por terceros" de la DIAN.')
  const h = filas[cab].map(c => String(c || '').trim().toLowerCase())
  const iDet = h.indexOf('detalle'), iVal = h.indexOf('valor'), iUso = h.findIndex(c => c.startsWith('uso')), iInfo = h.findIndex(c => c.startsWith('información') || c.startsWith('informacion'))
  const topes = {}, ingresos = [], bienes = [], deudas = []
  let beneficioFE = 0, comprasFE = 0
  for (const r of filas.slice(cab + 1)) {
    const det = String(r[iDet] || ''), val = Number(r[iVal]) || 0, uso = String(r[iUso] || ''), info = String(r[iInfo] || '')
    const quien = String(r[1] || '').replace(/\s+/g, ' ').trim()
    const t = det.match(/^Tope (\d)/i); if (t) { topes[t[1]] = val; continue }
    if (!det || !val) continue
    if (/^Tope 1/i.test(uso) && !/documentos soporte/i.test(det)) {
      ingresos.push({ concepto: `${quien} · ${det.replace(/\s*\(Concepto:.*\)/i, '')}`, valor: val, cedula: /R74|no laborales/i.test(uso) ? 'no_laboral' : 'trabajo' })
    } else if (/saldo cuentas bancarias/i.test(det)) {
      const cta = (info.match(/Documento:\s*(\d+)/) || [])[1] || ''
      ;(val >= 0 ? bienes : deudas).push({ nombre: `${quien.split(' ')[0]} cuenta ···${cta.slice(-5)}`, valor: Math.abs(val) })
    } else if (/aval[uú]o veh[ií]culo/i.test(det)) {
      bienes.push({ nombre: 'Carro (pon lo que te costó, no el avalúo)', valor: val, avaluo: true })
    } else if (/^Tope 2/i.test(uso)) {
      bienes.push({ nombre: `${det.replace(/\s*\(Concepto:.*\)/i, '')} · ${quien}`, valor: val })
    } else if (/susceptible de beneficio/i.test(det)) beneficioFE = val
    else if (/suma valor total facturas/i.test(det)) comprasFE = val
  }
  return { anio, topes, ingresos, bienes, deudas, beneficioFE, comprasFE }
}

// ─── El cálculo de la declaración (cédula general) ─────────────────────────────
export function calcularDeclaracion(d, uvt, uvtPresentacion) {
  const U = uvt || 1
  const trab = (d.ingresos || []).filter(x => x.cedula !== 'no_laboral').reduce((s, x) => s + num(x.valor), 0)
  const nolab = (d.ingresos || []).filter(x => x.cedula === 'no_laboral').reduce((s, x) => s + num(x.valor), 0)
  const brutos = trab + nolab
  const incr = Math.min(num(d.aportes_ss), trab)                                   // salud y pensión obligatorios
  const costosT = d.costos_trabajo ? num(d.costos_trabajo) : 0                      // si eliges costos, pierdes el 25%
  const costosN = num(d.costos_no_laboral)
  const rlT = Math.max(0, trab - incr - costosT), rlN = Math.max(0, nolab - costosN)
  // Deducciones dentro del límite del 40%
  const dep = d.dependiente === 'no' ? 0 : d.dependiente === '72' ? 0 : Math.min(0.1 * trab, 384 * U)
  const poliza = Math.min(num(d.poliza), 192 * U)
  const gmf = 0.5 * num(d.gmf)
  const vivienda = Math.min(num(d.intereses_vivienda), 1200 * U)
  const deducciones = dep + poliza + gmf + vivienda
  const exenta = costosT ? 0 : Math.min(0.25 * Math.max(0, rlT - deducciones), 790 * U)
  const limite = Math.min(0.4 * Math.max(0, brutos - incr), 1340 * U)
  const limitadas = Math.min(deducciones + exenta, limite)
  // Fuera del límite: 72 UVT por dependiente y 1% de compras con factura electrónica
  const dep72 = d.dependiente === '72' ? 72 * U : 0
  const fe = Math.min(0.01 * num(d.beneficio_fe), 240 * U)
  const gravable = mil(Math.max(0, rlT + rlN - limitadas - dep72 - fe))
  const impuesto = mil(tabla241(gravable / U) * U)
  const retenciones = num(d.retenciones)
  const pctAnticipo = d.anticipo === 'no' ? 0 : d.anticipo === '50' ? 0.5 : d.anticipo === '75' ? 0.75 : 0.25
  const anticipo = mil(Math.max(0, impuesto * pctAnticipo - retenciones))
  const anticipoAnterior = num(d.anticipo_anterior)
  // Sanción por extemporaneidad (art. 641) con mínimo de 10 UVT del año en que presentas; reducción del art. 640
  const meses = mesesDeAtraso(d.fecha_limite, d.fecha_presentacion)
  const patrimonioBruto = (d.bienes || []).reduce((s, x) => s + num(x.valor), 0)
  let sancion = 0
  if (meses) {
    sancion = impuesto > 0 ? Math.min(impuesto * 0.05 * meses, impuesto) : Math.min(brutos * 0.005 * meses, brutos * 0.05)
    sancion = Math.max(sancion, 10 * (uvtPresentacion || U))
    if (d.reduccion) sancion = sancion * 0.5
    sancion = mil(sancion)
  }
  const saldo = Math.max(0, impuesto + anticipo + sancion - retenciones - anticipoAnterior)
  const aFavor = Math.max(0, retenciones + anticipoAnterior - impuesto - anticipo - sancion)
  // Intereses de mora sobre el impuesto (se pagan en el recibo 490, no van en el formulario)
  const diasMora = d.fecha_limite && d.fecha_presentacion > d.fecha_limite ? Math.round((new Date(d.fecha_presentacion) - new Date(d.fecha_limite)) / 86400000) : 0
  const intereses = Math.round(Math.max(0, impuesto - retenciones - anticipoAnterior) * (num(d.tasa_mora) || 26.3) / 100 / 365 * diasMora / 1000) * 1000
  const deudas = (d.deudas || []).reduce((s, x) => s + num(x.valor), 0)
  return {
    patrimonioBruto: mil(patrimonioBruto), deudas: mil(deudas), patrimonioLiquido: mil(Math.max(0, patrimonioBruto - deudas)),
    trab: mil(trab), nolab: mil(nolab), brutos: mil(brutos), incr: mil(incr), costosT: mil(costosT), costosN: mil(costosN),
    rlT: mil(rlT), rlN: mil(rlN), dep: mil(dep), poliza: mil(poliza), gmf: mil(gmf), vivienda: mil(vivienda), exenta: mil(exenta),
    limite: mil(limite), limitadas: mil(limitadas), recortado: deducciones + exenta > limite, dep72: mil(dep72), fe: mil(fe),
    gravable, impuesto, retenciones: mil(retenciones), anticipo, anticipoAnterior: mil(anticipoAnterior), meses, sancion, saldo: mil(saldo), aFavor: mil(aFavor), intereses,
    totalHoy: mil(saldo) + intereses,
  }
}

// ─── Pantalla ──────────────────────────────────────────────────────────────────
export function Declaracion({ anio, uvt, uvtPresentacion, guardada, desdeApp, poliza, onGuardar }) {
  const base = {
    ingresos: [], bienes: [], deudas: [], aportes_ss: '', costos_trabajo: '', costos_no_laboral: '', dependiente: '10', poliza: poliza || '',
    gmf: '', intereses_vivienda: '', beneficio_fe: '', retenciones: '', anticipo: '25', anticipo_anterior: '',
    fecha_limite: '', fecha_presentacion: new Date().toISOString().slice(0, 10), reduccion: false, tasa_mora: '26.3',
  }
  const [d, setD] = useState({ ...base, ...(guardada || {}) })
  const [aviso, setAviso] = useState('')
  const [abierto, setAbierto] = useState(!!guardada)
  const R = calcularDeclaracion(d, uvt, uvtPresentacion)
  const set = k => e => setD(p => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const lista = (k, i, campo, v) => setD(p => ({ ...p, [k]: p[k].map((x, j) => j === i ? { ...x, [campo]: v } : x) }))
  const quitar = (k, i) => setD(p => ({ ...p, [k]: p[k].filter((_, j) => j !== i) }))
  const guardar = async () => { await onGuardar({ ...d, actualizado: new Date().toISOString() }); setAviso('✓ Guardado.') }

  const importar = async e => {
    const a = e.target.files?.[0]; e.target.value = ''
    if (!a) return
    try {
      const x = await leerExogena(a)
      if (x.anio && x.anio !== anio) return setAviso(`Ese Excel es del ${x.anio} y estás en el ${anio}. Cambia de año arriba.`)
      setD(p => ({ ...p, ingresos: x.ingresos, bienes: [...x.bienes, ...p.bienes.filter(b => !x.bienes.some(n => n.nombre === b.nombre))], deudas: x.deudas.length ? x.deudas : p.deudas, beneficio_fe: x.beneficioFE || p.beneficio_fe, exogena: x.topes }))
      setAbierto(true)
      setAviso(`✓ Exógena ${x.anio || ''} importada: ${x.ingresos.length} ingresos, ${x.bienes.length} bienes. Revisa lo marcado en naranja y completa lo que falta. Luego Guardar.`)
    } catch (err) { setAviso(err.message || 'No pude leer ese archivo.') }
  }
  const llenarDesdeApp = () => {
    if (!desdeApp) return
    setD(p => ({ ...p, ingresos: desdeApp.ingresos, costos_no_laboral: String(Math.round(desdeApp.costos || 0)), beneficio_fe: String(Math.round(desdeApp.comprasFE || 0)), poliza: String(Math.round(poliza || 0)) }))
    setAbierto(true); setAviso('✓ Lleno con lo que llevas en LRM Trade y en Plata. Revisa y completa.')
  }

  const Fila = ({ l, v, fuerte, nota, signo = '' }) => (
    <div style={{ display:'flex', justifyContent:'space-between', gap:10, padding:'5px 0', borderTop:'1px solid var(--border)', fontSize: fuerte ? 14 : 12.5 }}>
      <span style={{ color: fuerte ? 'var(--text)' : 'var(--text2)', fontWeight: fuerte ? 800 : 400 }}>{l}{nota && <span style={{ fontSize:10.5, color:'var(--text4)' }}> · {nota}</span>}</span>
      <span style={{ color: fuerte ? 'var(--gold)' : 'var(--text)', fontWeight: fuerte ? 800 : 600, whiteSpace:'nowrap' }}>{signo}{cop(v)}</span>
    </div>
  )
  const copiar = () => {
    const t = [`Borrador declaración de renta AG ${anio}`, `Patrimonio bruto: ${cop(R.patrimonioBruto)}`, `Deudas: ${cop(R.deudas)}`, `Patrimonio líquido: ${cop(R.patrimonioLiquido)}`,
      `Ingresos rentas de trabajo (honorarios): ${cop(R.trab)}`, `Ingresos rentas no laborales: ${cop(R.nolab)}`, `INCRNGO (salud y pensión): ${cop(R.incr)}`, `Costos: ${cop(R.costosT + R.costosN)}`,
      `Rentas exentas y deducciones (con límite 40%): ${cop(R.limitadas)}`, `Dependiente 72 UVT / 1% factura electrónica: ${cop(R.dep72 + R.fe)}`, `Renta líquida gravable: ${cop(R.gravable)}`,
      `Impuesto sobre la renta: ${cop(R.impuesto)}`, `Retenciones: ${cop(R.retenciones)}`, `Anticipo año siguiente: ${cop(R.anticipo)}`, `Sanciones: ${cop(R.sancion)}`, `Saldo a pagar: ${cop(R.saldo)}`, `Saldo a favor: ${cop(R.aFavor)}`, `Intereses de mora (recibo 490): ${cop(R.intereses)}`].join('\n')
    navigator.clipboard?.writeText(t).then(() => setAviso('✓ Borrador copiado.')).catch(() => {})
  }

  return (
    <div className="panel" id="decl" style={{ marginBottom:14 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap', marginBottom:8 }}>
        <div>
          <div style={{ fontSize:11, letterSpacing:2, fontWeight:700, color:'var(--text3)' }}>📄 DECLARACIÓN DE RENTA {anio}</div>
          <div style={{ fontSize:11.5, color:'var(--text4)' }}>Borrador del formulario 210 · se presenta en {anio + 1}</div>
        </div>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
          <label className="btn-gold" style={{ width:'auto', padding:'6px 12px', fontSize:12, cursor:'pointer' }}>📥 Importar exógena (.xlsx)<input id="decl-exogena" type="file" accept=".xlsx,.xls" onChange={importar} style={{ display:'none' }} /></label>
          {desdeApp && <button type="button" id="decl-app" onClick={llenarDesdeApp} className="btn" style={{ width:'auto', padding:'6px 12px', fontSize:12 }}>Llenar con la app</button>}
          {!abierto && <button type="button" onClick={() => setAbierto(true)} className="btn" style={{ width:'auto', padding:'6px 12px', fontSize:12 }}>Abrir</button>}
        </div>
      </div>
      {aviso && <div id="decl-aviso" style={{ fontSize:12, color:'var(--text2)', marginBottom:8 }}>{aviso}</div>}

      {abierto && (
        <>
          {/* 1. Ingresos */}
          <div style={{ fontSize:13, fontWeight:800, color:'var(--text)', margin:'10px 0 6px' }}>1 · Ingresos</div>
          {d.ingresos.map((x, i) => (
            <div key={i} className="decl-ing" style={{ display:'grid', gridTemplateColumns:'2fr 1fr 1.4fr auto', gap:6, marginBottom:6 }}>
              <input value={x.concepto} onChange={e => lista('ingresos', i, 'concepto', e.target.value)} style={iStyle} />
              <input inputMode="numeric" value={x.valor} onChange={e => lista('ingresos', i, 'valor', num(e.target.value))} style={iStyle} />
              <select value={x.cedula} onChange={e => lista('ingresos', i, 'cedula', e.target.value)} style={iStyle}><option value="trabajo">Rentas de trabajo (honorarios)</option><option value="no_laboral">Rentas no laborales</option></select>
              <button type="button" onClick={() => quitar('ingresos', i)} className="btn" style={{ width:'auto' }}>✕</button>
            </div>
          ))}
          <button type="button" onClick={() => setD(p => ({ ...p, ingresos: [...p.ingresos, { concepto:'', valor:0, cedula:'trabajo' }] }))} className="btn" style={{ width:'auto', fontSize:11.5, padding:'4px 10px' }}>+ Ingreso</button>
          <div style={{ fontSize:11, color:'var(--text4)', marginTop:4 }}>Honorarios por tu trabajo = rentas de trabajo (tienen el 25% exento). Lo que vendes o intermedias con costos (como LRM Trade) suele ir como no laborales. Si una empresa te pagó en especie por tu trabajo, el contador decide si va como honorarios o donde la reportaron.</div>

          {/* 2. Patrimonio */}
          <div style={{ fontSize:13, fontWeight:800, color:'var(--text)', margin:'14px 0 6px' }}>2 · Lo que tenías al 31 de diciembre</div>
          {d.bienes.map((x, i) => (
            <div key={i} className="decl-bien" style={{ display:'grid', gridTemplateColumns:'2fr 1fr auto', gap:6, marginBottom:6 }}>
              <input value={x.nombre} onChange={e => lista('bienes', i, 'nombre', e.target.value)} style={{ ...iStyle, ...(x.avaluo ? { borderColor:'#E8A23A' } : {}) }} />
              <input inputMode="numeric" value={x.valor} onChange={e => setD(p => ({ ...p, bienes: p.bienes.map((y, j) => j === i ? { ...y, valor: num(e.target.value), avaluo: false } : y) }))} style={{ ...iStyle, ...(x.avaluo ? { borderColor:'#E8A23A' } : {}) }} />
              <button type="button" onClick={() => quitar('bienes', i)} className="btn" style={{ width:'auto' }}>✕</button>
            </div>
          ))}
          <button type="button" onClick={() => setD(p => ({ ...p, bienes: [...p.bienes, { nombre:'', valor:0 }] }))} className="btn" style={{ width:'auto', fontSize:11.5, padding:'4px 10px' }}>+ Bien</button>
          <div style={{ fontSize:12, fontWeight:700, color:'var(--text2)', margin:'10px 0 4px' }}>Deudas a esa fecha</div>
          {d.deudas.map((x, i) => (
            <div key={i} style={{ display:'grid', gridTemplateColumns:'2fr 1fr auto', gap:6, marginBottom:6 }}>
              <input value={x.nombre} onChange={e => lista('deudas', i, 'nombre', e.target.value)} style={iStyle} />
              <input inputMode="numeric" value={x.valor} onChange={e => lista('deudas', i, 'valor', num(e.target.value))} style={iStyle} />
              <button type="button" onClick={() => quitar('deudas', i)} className="btn" style={{ width:'auto' }}>✕</button>
            </div>
          ))}
          <button type="button" onClick={() => setD(p => ({ ...p, deudas: [...p.deudas, { nombre:'', valor:0 }] }))} className="btn" style={{ width:'auto', fontSize:11.5, padding:'4px 10px' }}>+ Deuda</button>

          {/* 3. Lo que te baja el impuesto */}
          <div style={{ fontSize:13, fontWeight:800, color:'var(--text)', margin:'14px 0 6px' }}>3 · Lo que te baja el impuesto</div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(190px, 100%), 1fr))', gap:10 }}>
            <div><Etq>Tu hija como dependiente</Etq><select id="decl-dependiente" value={d.dependiente} onChange={set('dependiente')} style={iStyle}><option value="10">10% de los honorarios</option><option value="72">72 UVT fijos</option><option value="no">No la tomo (la toma la mamá)</option></select></div>
            <div><Etq>Póliza / prepagada de salud</Etq><input id="decl-poliza" inputMode="numeric" value={d.poliza} onChange={set('poliza')} style={iStyle} /></div>
            <div><Etq>Salud y pensión que pagaste</Etq><input id="decl-ss" inputMode="numeric" value={d.aportes_ss} onChange={set('aportes_ss')} placeholder="0" style={iStyle} /></div>
            <div><Etq>Costos de lo no laboral (con factura)</Etq><input id="decl-costos" inputMode="numeric" value={d.costos_no_laboral} onChange={set('costos_no_laboral')} placeholder="0" style={iStyle} /></div>
            <div><Etq>Costos de tus honorarios (si no tomas el 25%)</Etq><input id="decl-costos-t" inputMode="numeric" value={d.costos_trabajo} onChange={set('costos_trabajo')} placeholder="0 = tomo el 25%" style={iStyle} /></div>
            <div><Etq>Compras con factura electrónica (base del 1%)</Etq><input id="decl-fe" inputMode="numeric" value={d.beneficio_fe} onChange={set('beneficio_fe')} style={iStyle} /></div>
            <div><Etq>4x1000 pagado en el año</Etq><input id="decl-gmf" inputMode="numeric" value={d.gmf} onChange={set('gmf')} placeholder="0" style={iStyle} /></div>
            <div><Etq>Intereses de crédito de vivienda</Etq><input inputMode="numeric" value={d.intereses_vivienda} onChange={set('intereses_vivienda')} placeholder="0" style={iStyle} /></div>
            <div><Etq>Retenciones que te hicieron</Etq><input id="decl-ret" inputMode="numeric" value={d.retenciones} onChange={set('retenciones')} placeholder="0" style={iStyle} /></div>
          </div>

          {/* 4. Fechas */}
          <div style={{ fontSize:13, fontWeight:800, color:'var(--text)', margin:'14px 0 6px' }}>4 · Fechas y anticipo</div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(190px, 100%), 1fr))', gap:10 }}>
            <div><Etq>Fecha límite (según tu cédula)</Etq><input id="decl-limite" type="date" value={d.fecha_limite} onChange={set('fecha_limite')} style={iStyle} /></div>
            <div><Etq>Fecha en que la presentas</Etq><input id="decl-presenta" type="date" value={d.fecha_presentacion} onChange={set('fecha_presentacion')} style={iStyle} /></div>
            <div><Etq>¿Cuántas veces has declarado?</Etq><select id="decl-anticipo" value={d.anticipo} onChange={set('anticipo')} style={iStyle}><option value="25">Es la primera (anticipo 25%)</option><option value="50">Es la segunda (50%)</option><option value="75">Tres o más (75%)</option><option value="no">Sin anticipo</option></select></div>
            <div><Etq>Anticipo que pagaste el año pasado</Etq><input inputMode="numeric" value={d.anticipo_anterior} onChange={set('anticipo_anterior')} placeholder="0" style={iStyle} /></div>
          </div>
          {R.meses > 0 && <label style={{ display:'flex', gap:8, alignItems:'center', fontSize:12.5, color:'var(--text2)', marginTop:8 }}><input id="decl-reduccion" type="checkbox" checked={!!d.reduccion} onChange={set('reduccion')} /> No me han sancionado en los últimos 2 años (sanción a la mitad, art. 640)</label>}

          {/* El borrador */}
          <div id="decl-borrador" style={{ marginTop:16, padding:'12px 14px', borderRadius:12, background:'var(--bg4)' }}>
            <div style={{ fontSize:11, letterSpacing:2, fontWeight:700, color:'var(--text3)', marginBottom:6 }}>BORRADOR · FORMULARIO 210 · AÑO {anio}</div>
            <Fila l="Patrimonio bruto" v={R.patrimonioBruto} />
            <Fila l="Deudas" v={R.deudas} />
            <Fila l="Patrimonio líquido" v={R.patrimonioLiquido} fuerte />
            <Fila l="Ingresos brutos · rentas de trabajo" v={R.trab} />
            {R.nolab > 0 && <Fila l="Ingresos brutos · rentas no laborales" v={R.nolab} />}
            {R.incr > 0 && <Fila l="Ingresos no constitutivos (salud y pensión)" v={R.incr} signo="−" />}
            {R.costosT + R.costosN > 0 && <Fila l="Costos y gastos procedentes" v={R.costosT + R.costosN} signo="−" />}
            {R.dep > 0 && <Fila l="Deducción por dependiente (10%)" v={R.dep} signo="−" />}
            {R.poliza > 0 && <Fila l="Deducción por póliza de salud" v={R.poliza} signo="−" />}
            {R.gmf > 0 && <Fila l="Deducción 50% del 4x1000" v={R.gmf} signo="−" />}
            {R.vivienda > 0 && <Fila l="Deducción intereses de vivienda" v={R.vivienda} signo="−" />}
            {R.exenta > 0 && <Fila l="Renta exenta 25%" v={R.exenta} signo="−" />}
            {R.recortado && <div style={{ fontSize:11, color:'#E8A23A', padding:'3px 0' }}>Tus beneficios pasaban el límite del 40%: se tomaron {cop(R.limitadas)}.</div>}
            {R.dep72 > 0 && <Fila l="Dependiente 72 UVT (fuera del límite)" v={R.dep72} signo="−" />}
            {R.fe > 0 && <Fila l="1% de compras con factura electrónica" v={R.fe} signo="−" />}
            <Fila l="Renta líquida gravable" v={R.gravable} fuerte />
            <Fila l="Impuesto sobre la renta" v={R.impuesto} fuerte />
            {R.retenciones > 0 && <Fila l="Retenciones" v={R.retenciones} signo="−" />}
            {R.anticipoAnterior > 0 && <Fila l="Anticipo del año anterior" v={R.anticipoAnterior} signo="−" />}
            <Fila l={`Anticipo para el ${anio + 1}`} v={R.anticipo} />
            {R.sancion > 0 && <Fila l="Sanción por extemporaneidad" v={R.sancion} nota={`${R.meses} ${R.meses === 1 ? 'mes' : 'meses'} tarde${d.reduccion ? ', reducida' : ''}`} />}
            {R.aFavor > 0 ? <Fila l="Saldo a favor" v={R.aFavor} fuerte /> : <Fila l="Saldo a pagar (formulario)" v={R.saldo} fuerte />}
            {R.intereses > 0 && <Fila l="Intereses de mora (van en el recibo 490)" v={R.intereses} />}
            {R.saldo > 0 && <div id="decl-total" style={{ marginTop:8, fontSize:15, fontWeight:800, color:'var(--text)' }}>Total a pagar: <span style={{ color:'var(--gold)' }}>{cop(R.totalHoy)}</span></div>}
            {d.exogena && <div style={{ fontSize:11, color:'var(--text4)', marginTop:8 }}>Exógena: ingresos {cop(d.exogena[1])} · patrimonio {cop(d.exogena[2])} · tarjetas {cop(d.exogena[3])} · consignaciones {cop(d.exogena[4])} · compras {cop(d.exogena[5])}. Lo que declares debe cuadrar con esto o tener soporte de la diferencia.</div>}
          </div>
          <div style={{ display:'flex', gap:8, marginTop:12, flexWrap:'wrap' }}>
            <button id="decl-guardar" type="button" onClick={guardar} className="btn-gold" style={{ flex:1, minWidth:160 }}>Guardar</button>
            <button type="button" onClick={copiar} className="btn" style={{ width:'auto', padding:'8px 14px' }}>📋 Copiar borrador</button>
          </div>
          <div style={{ fontSize:11, color:'var(--text4)', marginTop:8 }}>Valores redondeados a miles como en el formulario. Es un borrador para planear: revísalo con el contador antes de presentar.</div>
        </>
      )}
    </div>
  )
}

