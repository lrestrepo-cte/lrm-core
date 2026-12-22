// @ts-nocheck
// MySpace · Plata · Importar extracto del banco
// Subes los Excel de Bancolombia, la app propone qué es cada movimiento (gasto, ingreso,
// traslado entre tus cuentas, negocio o ignorar), lo revisas por grupos y se guarda todo de una.
// Lo que ya se importó no se repite (my_space_banco_movs) y lo que corriges se aprende (my_space_reglas_banco).
// SQL 45.
import { useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { PERSONAS, CATS_GASTO } from './Finanzas'
import { NEGOCIOS } from '../../lib/espacios'
import { leerFilas, ponerHuellas, proponer, concepto } from './extractos'

const cop = n => (n < 0 ? '−' : '') + '$' + Math.round(Math.abs(n || 0)).toLocaleString('es-CO')
const iS = { padding:'7px 9px', borderRadius:8, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontSize:12.5, fontFamily:'inherit', outline:'none', minWidth:0 }
const TIPOS = [
  { id:'gasto',    l:'Gasto',              c:'#e05252' },
  { id:'ingreso',  l:'Ingreso',            c:'var(--green)' },
  { id:'traslado', l:'Traslado mis cuentas', c:'#7B93FF' },
  { id:'negocio',  l:'Es de un negocio',   c:'var(--gold)' },
  { id:'ignorar',  l:'Ignorar',            c:'var(--text3)' },
]
const FUENTES = [
  { id:'honorarios', l:'Independiente / Honorarios', tipo:'variable' },
  { id:'inversiones', l:'Dividendos LRM Trade', tipo:'negocio' },
  { id:'zabu', l:'Dividendos ZABÚ', tipo:'negocio' },
  { id:'rv', l:'Dividendos RV Sports', tipo:'negocio' },
  { id:'freelance', l:'Freelance / Consultoría', tipo:'variable' },
  { id:'arriendo', l:'Arriendo recibido', tipo:'variable' },
  { id:'ocasional', l:'Ingreso ocasional', tipo:'variable' },
  { id:'apuestas', l:'Apuesta ganada', tipo:'variable' },
  { id:'otro', l:'Otro', tipo:'variable' },
]
const NEGS = NEGOCIOS.filter(x => x.activo)

// Supabase devuelve máximo 1000 filas por consulta: trae todo por páginas
async function traerTodo(q) {
  const out = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await q().range(desde, desde + 999)
    if (error) throw error
    out.push(...(data || [])); if (!data || data.length < 1000) return out
  }
}

export default function ImportarExtracto() {
  const [cuenta, setCuenta] = useState('Bancolombia ahorros')
  const [archivos, setArchivos] = useState([])     // { nombre, formato, n, desde, hasta, error }
  const [movs, setMovs] = useState([])             // con ref, concepto
  const [yaRefs, setYaRefs] = useState(new Set())
  const [grupos, setGrupos] = useState({})         // concepto → clasificación (+ editado)
  const [filas, setFilas] = useState({})           // ref → tipo forzado
  const [filtro, setFiltro] = useState('revisar')
  const [abierto, setAbierto] = useState(null)
  const [leyendo, setLeyendo] = useState(false)
  const [guardando, setGuardando] = useState('')
  const [hecho, setHecho] = useState(null)
  const [error, setError] = useState('')
  const [recordar, setRecordar] = useState(true)
  const [busca, setBusca] = useState('')
  const [seguro, setSeguro] = useState(false)

  const leer = async (lista) => {
    setLeyendo(true); setError(''); setHecho(null)
    try {
      const XLSX = await import('xlsx')
      const info = []; let todos = []; let cuentaDetectada = ''
      for (const f of lista) {
        const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const r = leerFilas(XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' }))
        info.push({ nombre: f.name, formato: r.formato, n: r.movs.length, desde: r.movs.reduce((a, m) => !a || m.fecha < a ? m.fecha : a, ''), hasta: r.movs.reduce((a, m) => m.fecha > a ? m.fecha : a, ''), error: r.error })
        if (r.cuentaArchivo) cuentaDetectada = r.cuentaArchivo
        todos.push(...r.movs)
      }
      const nombreCuenta = cuentaDetectada && cuenta === 'Bancolombia ahorros' ? `Bancolombia ahorros ${cuentaDetectada.slice(-4)}` : cuenta
      setCuenta(nombreCuenta)
      // mismo movimiento en dos archivos → una sola vez
      const conHuella = ponerHuellas(todos.sort((a, b) => a.fecha.localeCompare(b.fecha)), nombreCuenta)
      const unicos = [...new Map(conHuella.map(m => [m.ref, m])).values()].map(m => ({ ...m, concepto: concepto(m) + (m.valor < 0 ? ' · sale' : ' · entra') }))
      const [ya, reglas] = await Promise.all([
        traerTodo(() => supabase.from('my_space_banco_movs').select('ref').eq('cuenta', nombreCuenta)),
        traerTodo(() => supabase.from('my_space_reglas_banco').select('*')),
      ])
      const aprendidas = Object.fromEntries(reglas.map(r => [r.patron, { tipo: r.tipo, persona: r.persona, categoria: r.categoria, subcategoria: r.subcategoria || '', fuente: r.fuente, negocio: r.negocio }]))
      const g = {}
      unicos.forEach(m => { if (!g[m.concepto]) g[m.concepto] = { ...proponer(m, aprendidas[m.concepto] ? { [concepto(m)]: aprendidas[m.concepto] } : {}), editado: false } })
      setArchivos(info); setMovs(unicos); setYaRefs(new Set(ya.map(x => x.ref))); setGrupos(g)
      // Ya confirmado: los $8.400.000 del 19-dic-2026 son de LRM Trade
      setFilas(Object.fromEntries(unicos.filter(m => m.fecha === '2026-12-19' && Math.abs(m.valor) === 8400000).map(m => [m.ref, 'negocio']))); setFiltro('revisar')
    } catch (e) { setError(e.message?.includes('my_space_') ? 'Falta correr el SQL 45 en Supabase.' : 'No pude leer el archivo: ' + e.message) }
    setLeyendo(false)
  }

  const nuevos = useMemo(() => movs.filter(m => !yaRefs.has(m.ref)), [movs, yaRefs])
  const final = m => { const g = grupos[m.concepto] || {}; const t = filas[m.ref]; return t && t !== g.tipo ? { ...g, tipo: t, persona: g.persona || 'Luis', categoria: g.categoria || 'Otro', fuente: g.fuente || 'ocasional', negocio: g.negocio || 'inversiones' } : g }

  const lista = useMemo(() => {
    const m = {}
    nuevos.forEach(x => { (m[x.concepto] ||= { concepto: x.concepto, movs: [], total: 0 }); m[x.concepto].movs.push(x); m[x.concepto].total += x.valor })
    return Object.values(m).sort((a, b) => Math.abs(b.total) - Math.abs(a.total))
  }, [nuevos])

  const resumen = useMemo(() => {
    const r = Object.fromEntries(TIPOS.map(t => [t.id, { n: 0, v: 0 }]))
    nuevos.forEach(m => { const f = final(m); r[f.tipo].n++; r[f.tipo].v += m.valor })
    return r
  }, [nuevos, grupos, filas])
  const porRevisar = lista.filter(g => grupos[g.concepto]?.revisar && !grupos[g.concepto]?.editado)

  const cambiar = (c, cambios) => setGrupos(p => {
    const g = { ...p[c], ...cambios, editado: true, revisar: false }
    if (cambios.persona && !(CATS_GASTO[cambios.persona] || []).includes(g.categoria)) g.categoria = (CATS_GASTO[cambios.persona] || ['Otro'])[0]
    if (cambios.tipo === 'gasto') { g.persona ||= 'Luis'; g.categoria ||= 'Otro' }
    if (cambios.tipo === 'ingreso') g.fuente ||= 'ocasional'
    if (cambios.tipo === 'negocio') g.negocio ||= 'inversiones'
    return { ...p, [c]: g }
  })

  const visibles = lista.filter(g => {
    const c = grupos[g.concepto] || {}
    if (busca && !g.concepto.toLowerCase().includes(busca.toLowerCase())) return false
    if (filtro === 'revisar') return c.revisar && !c.editado
    if (filtro === 'todos') return true
    return g.movs.some(m => final(m).tipo === filtro)
  })

  const importar = async () => {
    if (porRevisar.length && !seguro) { setSeguro(true); return }
    setSeguro(false); setError(''); setGuardando('Guardando…')
    try {
      const banco = [], gastos = [], ingresos = []
      nuevos.forEach(m => {
        const f = final(m)
        banco.push({ ref: m.ref, cuenta, fecha: m.fecha, descripcion: m.descripcion, referencia: m.referencia || null, valor: m.valor, tipo: f.tipo,
          persona: f.tipo === 'gasto' ? f.persona : null, categoria: f.tipo === 'gasto' ? f.categoria : null, subcategoria: f.subcategoria || null,
          fuente: f.tipo === 'ingreso' ? f.fuente : null, negocio: f.tipo === 'negocio' ? f.negocio : null })
        if (f.tipo === 'gasto') gastos.push({ fecha: m.fecha, persona: f.persona, categoria: f.categoria, subcategoria: f.subcategoria || null, descripcion: m.descripcion,
          monto: Math.round(Math.abs(m.valor)), recurrente: false, forma_pago: cuenta, proveedor: m.descripcion.replace(/^(COMPRA EN|COMPRA INTL|PAGO QR|PAGO PSE|TRANSF A)\s+/i, '').slice(0, 60), ref_banco: m.ref })
        if (f.tipo === 'ingreso') ingresos.push({ fecha: m.fecha, fuente: f.fuente, descripcion: m.descripcion, monto: Math.round(Math.abs(m.valor)),
          tipo: FUENTES.find(x => x.id === f.fuente)?.tipo || 'variable', recurrente: false, ref_banco: m.ref })
      })
      const lotes = (arr, k) => Array.from({ length: Math.ceil(arr.length / k) }, (_, i) => arr.slice(i * k, i * k + k))
      for (const [i, l] of lotes(gastos, 400).entries()) { setGuardando(`Gastos ${i * 400 + l.length}/${gastos.length}…`); const r = await supabase.from('my_space_gastos_v2').insert(l); if (r.error) throw r.error }
      for (const l of lotes(ingresos, 400)) { setGuardando('Ingresos…'); const r = await supabase.from('my_space_ingresos_v2').insert(l); if (r.error) throw r.error }
      for (const l of lotes(banco, 400)) { setGuardando('Historial del banco…'); const r = await supabase.from('my_space_banco_movs').upsert(l, { onConflict: 'ref', ignoreDuplicates: true }); if (r.error) throw r.error }
      if (recordar) {
        const reglas = Object.entries(grupos).filter(([, g]) => g.editado).map(([patron, g]) => ({ patron, tipo: g.tipo, persona: g.tipo === 'gasto' ? g.persona : null, categoria: g.tipo === 'gasto' ? g.categoria : null,
          subcategoria: g.subcategoria || null, fuente: g.tipo === 'ingreso' ? g.fuente : null, negocio: g.tipo === 'negocio' ? g.negocio : null, updated_at: new Date().toISOString() }))
        if (reglas.length) await supabase.from('my_space_reglas_banco').upsert(reglas, { onConflict: 'patron' })
      }
      setHecho({ gastos: gastos.length, vg: gastos.reduce((s, g) => s + g.monto, 0), ingresos: ingresos.length, vi: ingresos.reduce((s, g) => s + g.monto, 0), total: banco.length })
      setYaRefs(new Set([...yaRefs, ...banco.map(b => b.ref)]))
    } catch (e) { setError((e.message || String(e)).includes('duplicate') ? 'Algunos movimientos ya estaban importados. Vuelve a cargar los archivos y repite.' : 'No se pudo guardar: ' + (e.message || e)) }
    setGuardando('')
  }

  return (
    <div>
      <div className="panel" style={{ marginBottom:14 }}>
        <div className="panel-title">Importar extracto del banco</div>
        <div style={{ fontSize:12.5, color:'var(--text3)', lineHeight:1.55, marginBottom:12 }}>
          Sube los Excel de Bancolombia (el extracto trimestral o "Movimientos de tus cuentas"). Puedes subir varios a la vez: lo que ya importaste no se repite.
        </div>
        <div style={{ display:'flex', gap:10, flexWrap:'wrap', alignItems:'center' }}>
          <label className="btn-green" style={{ width:'auto', padding:'10px 16px', cursor:'pointer' }}>
            {leyendo ? 'Leyendo…' : '📂 Elegir archivos'}
            <input id="imp-archivos" type="file" accept=".xlsx,.xls" multiple style={{ display:'none' }} onChange={e => e.target.files?.length && leer([...e.target.files])} />
          </label>
          <div style={{ display:'flex', alignItems:'center', gap:6, flex:'1 1 220px' }}>
            <span style={{ fontSize:12, color:'var(--text3)', whiteSpace:'nowrap' }}>Cuenta:</span>
            <input value={cuenta} onChange={e => setCuenta(e.target.value)} style={{ ...iS, flex:1 }} />
          </div>
        </div>
        {archivos.map(a => (
          <div key={a.nombre} style={{ fontSize:12, color: a.error ? 'var(--red)' : 'var(--text2)', marginTop:8 }}>
            {a.error ? `✗ ${a.nombre}: ${a.error}` : `✓ ${a.nombre} · ${a.formato} · ${a.n} movimientos · ${a.desde} a ${a.hasta}`}
          </div>
        ))}
        {error && <div style={{ fontSize:12.5, color:'var(--red)', marginTop:10 }}>{error}</div>}
      </div>

      {hecho && (
        <div id="imp-hecho" className="panel" style={{ marginBottom:14, borderColor:'rgba(76,175,80,0.4)' }}>
          <div style={{ fontSize:15, fontWeight:800, color:'var(--green)' }}>✓ Listo: {hecho.total} movimientos importados</div>
          <div style={{ fontSize:13, color:'var(--text2)', marginTop:6 }}>{hecho.gastos} gastos ({cop(hecho.vg)}) y {hecho.ingresos} ingresos ({cop(hecho.vi)}) ya están en Gastos e Ingresos. Los traslados, negocios e ignorados quedan en el historial del banco.</div>
        </div>
      )}

      {movs.length > 0 && (
        <>
          <div className="grid-4" style={{ gap:10, marginBottom:12 }}>
            {[['Nuevos', nuevos.length, `${movs.length - nuevos.length} ya importados`], ['Gastos', cop(-resumen.gasto.v), `${resumen.gasto.n} movimientos`], ['Ingresos', cop(resumen.ingreso.v), `${resumen.ingreso.n} movimientos`], ['Por revisar', porRevisar.length, 'grupos']].map(([l, v, s]) => (
              <div key={l} className="panel" style={{ padding:'12px 14px' }}>
                <div style={{ fontSize:11, color:'var(--text3)' }}>{l}</div>
                <div style={{ fontSize:20, fontWeight:800, color: l === 'Por revisar' && porRevisar.length ? '#E8A23A' : 'var(--text)' }}>{v}</div>
                <div style={{ fontSize:11, color:'var(--text3)' }}>{s}</div>
              </div>
            ))}
          </div>

          <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:10, alignItems:'center' }}>
            {[['revisar', `Por revisar (${porRevisar.length})`], ['todos', 'Todos'], ...TIPOS.map(t => [t.id, `${t.l} (${resumen[t.id].n})`])].map(([id, l]) => (
              <button key={id} id={'imp-f-' + id} className="btn" onClick={() => setFiltro(id)} style={{ fontSize:11.5, padding:'5px 11px', ...(filtro === id ? { color:'var(--gold)', borderColor:'var(--gold-border)', background:'var(--gold-dim)' } : {}) }}>{l}</button>
            ))}
            <input placeholder="Buscar…" value={busca} onChange={e => setBusca(e.target.value)} style={{ ...iS, width:150, marginLeft:'auto' }} />
          </div>

          {!nuevos.length && <div className="panel" style={{ fontSize:13, color:'var(--text3)' }}>Todo lo de estos archivos ya estaba importado.</div>}
          {filtro === 'revisar' && nuevos.length > 0 && !visibles.length && <div className="panel" style={{ fontSize:13, color:'var(--green)' }}>✓ No queda nada por revisar. Dale a Importar.</div>}

          {visibles.slice(0, 200).map(g => {
            const c = grupos[g.concepto] || {}
            const tipo = TIPOS.find(t => t.id === c.tipo)
            return (
              <div key={g.concepto} className="panel imp-grupo" style={{ padding:'12px 14px', marginBottom:8, borderLeft:`3px solid ${tipo?.c}` }}>
                <div style={{ display:'flex', justifyContent:'space-between', gap:10, alignItems:'flex-start' }}>
                  <div style={{ minWidth:0, cursor:'pointer' }} onClick={() => setAbierto(abierto === g.concepto ? null : g.concepto)}>
                    <div style={{ fontSize:13.5, fontWeight:700, color:'var(--text)', wordBreak:'break-word' }}>{g.concepto || '(sin descripción)'}</div>
                    <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>{g.movs.length} mov · {g.movs[0].fecha}{g.movs.length > 1 ? ` a ${g.movs.at(-1).fecha}` : ''} · {abierto === g.concepto ? 'ocultar' : 'ver'}{c.aprendida ? ' · aprendida' : ''}{c.revisar && !c.editado ? ' · ' : ''}{c.revisar && !c.editado && <span style={{ color:'#E8A23A' }}>revisar</span>}</div>
                  </div>
                  <div style={{ fontSize:14.5, fontWeight:800, color: g.total < 0 ? 'var(--text)' : 'var(--green)', flexShrink:0 }}>{cop(g.total)}</div>
                </div>
                <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginTop:9 }}>
                  <select className="imp-tipo" value={c.tipo} onChange={e => cambiar(g.concepto, { tipo: e.target.value })} style={{ ...iS, color: tipo?.c, fontWeight:700 }}>
                    {TIPOS.map(t => <option key={t.id} value={t.id}>{t.l}</option>)}
                  </select>
                  {c.tipo === 'gasto' && <>
                    <select value={c.persona} onChange={e => cambiar(g.concepto, { persona: e.target.value })} style={iS}>{PERSONAS.map(p => <option key={p}>{p}</option>)}</select>
                    <select className="imp-cat" value={c.categoria} onChange={e => cambiar(g.concepto, { categoria: e.target.value })} style={iS}>{(CATS_GASTO[c.persona] || []).map(x => <option key={x}>{x}</option>)}</select>
                    <input placeholder="Detalle (opcional)" value={c.subcategoria || ''} onChange={e => cambiar(g.concepto, { subcategoria: e.target.value })} style={{ ...iS, flex:'1 1 120px' }} />
                  </>}
                  {c.tipo === 'ingreso' && <select value={c.fuente} onChange={e => cambiar(g.concepto, { fuente: e.target.value })} style={iS}>{FUENTES.map(f => <option key={f.id} value={f.id}>{f.l}</option>)}</select>}
                  {c.tipo === 'negocio' && <select value={c.negocio} onChange={e => cambiar(g.concepto, { negocio: e.target.value })} style={iS}>{NEGS.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>}
                  {c.revisar && !c.editado && <button className="btn imp-ok" onClick={() => cambiar(g.concepto, {})} style={{ fontSize:11.5, padding:'5px 10px' }}>✓ Está bien</button>}
                </div>
                {abierto === g.concepto && (
                  <div style={{ marginTop:10, borderTop:'1px solid var(--border)' }}>
                    {g.movs.map(m => (
                      <div key={m.ref} style={{ display:'flex', gap:8, alignItems:'center', padding:'6px 0', borderBottom:'1px solid var(--border)', fontSize:12 }}>
                        <span style={{ color:'var(--text3)', width:78, flexShrink:0 }}>{m.fecha}</span>
                        <span style={{ flex:1, minWidth:0, color:'var(--text2)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{m.descripcion}{m.referencia ? ` · ${m.referencia}` : ''}</span>
                        <span style={{ fontWeight:700, flexShrink:0 }}>{cop(m.valor)}</span>
                        <select value={filas[m.ref] || ''} onChange={e => setFilas(p => ({ ...p, [m.ref]: e.target.value || undefined }))} style={{ ...iS, padding:'4px 6px', fontSize:11.5, width:118 }}>
                          <option value="">Como el grupo</option>
                          {TIPOS.map(t => <option key={t.id} value={t.id}>{t.l}</option>)}
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
          {visibles.length > 200 && <div style={{ fontSize:12, color:'var(--text3)', margin:'6px 0' }}>Mostrando 200 de {visibles.length} grupos. Usa el buscador o los filtros.</div>}

          {nuevos.length > 0 && (
            <div className="panel" style={{ position:'sticky', bottom:8, marginTop:12, zIndex:5, background:'var(--bg2)' }}>
              <div style={{ fontSize:12, color:'var(--text2)', lineHeight:1.6 }}>
                Se guardan <b>{resumen.gasto.n}</b> gastos ({cop(-resumen.gasto.v)}) y <b>{resumen.ingreso.n}</b> ingresos ({cop(resumen.ingreso.v)}). Traslados ({resumen.traslado.n}), negocio ({resumen.negocio.n}) e ignorados ({resumen.ignorar.n}) quedan solo en el historial.
                {porRevisar.length > 0 && <span style={{ color:'#E8A23A' }}> Quedan {porRevisar.length} grupos sin revisar: se guardan con lo que propone la app.</span>}
              </div>
              <div style={{ display:'flex', gap:10, alignItems:'center', marginTop:10, flexWrap:'wrap' }}>
                <button id="imp-guardar" className="btn-green" disabled={!!guardando} onClick={importar} style={{ width:'auto', padding:'10px 18px' }}>{guardando || (seguro ? `Sí, importar igual (${porRevisar.length} sin revisar)` : `Importar ${nuevos.length} movimientos`)}</button>
                <label style={{ fontSize:12, color:'var(--text3)', display:'flex', gap:6, alignItems:'center', cursor:'pointer' }}>
                  <input type="checkbox" checked={recordar} onChange={e => setRecordar(e.target.checked)} /> Recordar lo que clasifiqué para el próximo extracto
                </label>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

