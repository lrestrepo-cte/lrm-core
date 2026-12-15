// @ts-nocheck
// RV Sports · Estudio de mercado (misión de Ozzy)
// Cada precio que se encuentra en la calle o en internet queda registrado por canal.
// Resumen: mínimo, promedio y máximo por canal, comparado con nuestros precios y costo.
// Tablas: rv_mercado, rv_ajustes  (SQL 44)
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { cop, num, iStyle, hoyISO, fechaCorta, yoSoy, SOCIOS, CANALES, calcularCosto, useCosteo, FaltaSQL } from './rvComun'

const DONDE = ['Tienda deportiva', 'Centro comercial', 'Mercado Libre', 'Instagram', 'San Andresito', 'Mayorista', 'Distribuidor', 'Cancha / torneo', 'Otro']
const Etq = ({ children }) => <div style={{ fontSize:11, color:'var(--text3)' }}>{children}</div>
const porPar = r => Number(r.precio || 0) / Math.max(1, Number(r.pares || 1))

export default function RVMercado({ usuario }) {
  const quien = usuario?.nombre || SOCIOS[yoSoy(usuario)]
  const { c } = useCosteo()
  const costo = calcularCosto(c).total
  const [filas, setFilas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [falta, setFalta] = useState(false)
  const [canal, setCanal] = useState('todos')
  const [modal, setModal] = useState(null)

  const cargar = async () => {
    const r = await supabase.from('rv_mercado').select('*').order('fecha', { ascending:false }).order('created_at', { ascending:false })
    if (r.error) { setFalta(true); setCargando(false); return }
    setFilas(r.data || []); setCargando(false)
  }
  useEffect(() => { cargar() }, [])

  const resumen = useMemo(() => CANALES.map(ca => {
    const xs = filas.filter(f => f.canal === ca.id && f.con_grip).map(porPar).filter(x => x > 0)
    const prom = xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0
    return { ...ca, n: xs.length, min: xs.length ? Math.min(...xs) : 0, prom, max: xs.length ? Math.max(...xs) : 0, nuestro: c[ca.clave] }
  }), [filas, c])

  const borrar = async (f) => {
    if (!window.confirm(`¿Borrar el registro de ${f.marca}?`)) return
    await supabase.from('rv_mercado').delete().eq('id', f.id); cargar()
  }

  if (cargando) return <div style={{ color:'var(--text3)', fontSize:13 }}>Cargando…</div>
  if (falta) return <FaltaSQL />

  const visibles = filas.filter(f => canal === 'todos' || f.canal === canal)
  const meta = { retail:10, mayorista:5, distribuidor:3 }

  return (
    <div>
      <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:14, alignItems:'center' }}>
        <button id="mk-nuevo" className="btn-green" onClick={() => setModal({})} style={{ width:'auto', padding:'10px 18px' }}>＋ Registrar precio</button>
        <div style={{ fontSize:12, color:'var(--text3)' }}>Cada precio que veas: tienda, Mercado Libre, mayorista, torneo… Con foto o link si se puede.</div>
      </div>

      <div className="grid-3" style={{ gap:10, marginBottom:14 }}>
        {resumen.map(r => {
          const dif = r.prom && r.nuestro ? (r.nuestro - r.prom) / r.prom * 100 : null
          return (
            <div key={r.id} className="panel" style={{ padding:'14px 16px' }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline' }}>
                <div style={{ fontSize:13, fontWeight:800, color:'var(--text)' }}>{r.l}</div>
                <div style={{ fontSize:11, color: r.n >= meta[r.id] ? 'var(--green)' : '#E8A23A' }}>{r.n}/{meta[r.id]} referencias</div>
              </div>
              {r.n ? (
                <>
                  <div style={{ display:'flex', justifyContent:'space-between', marginTop:8, fontSize:12 }}>
                    <div><div style={{ color:'var(--text3)', fontSize:10 }}>Mínimo</div><b>{cop(r.min)}</b></div>
                    <div style={{ textAlign:'center' }}><div style={{ color:'var(--text3)', fontSize:10 }}>Promedio</div><b style={{ fontSize:15 }}>{cop(r.prom)}</b></div>
                    <div style={{ textAlign:'right' }}><div style={{ color:'var(--text3)', fontSize:10 }}>Máximo</div><b>{cop(r.max)}</b></div>
                  </div>
                  <div style={{ fontSize:11.5, color:'var(--text2)', marginTop:8 }}>
                    Nuestro: <b>{cop(r.nuestro)}</b>{dif != null && <span style={{ color: Math.abs(dif) < 10 ? 'var(--text2)' : dif > 0 ? '#E8A23A' : 'var(--green)' }}> · {dif > 0 ? '+' : ''}{Math.round(dif)}% vs. promedio</span>}
                  </div>
                </>
              ) : <div style={{ fontSize:12, color:'var(--text3)', marginTop:8 }}>Sin datos todavía.</div>}
            </div>
          )
        })}
      </div>
      <div style={{ fontSize:11, color:'var(--text3)', margin:'-6px 0 14px' }}>Precios por par, solo medias con grip. Nuestro costo hoy: {cop(costo)} por par (sale de Costeo y precios).</div>

      <div className="panel">
        <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:8 }}>
          {[{ id:'todos', l:'Todos' }, ...CANALES].map(ca => (
            <button key={ca.id} className="btn" onClick={() => setCanal(ca.id)} style={{ fontSize:11.5, padding:'5px 12px', ...(canal === ca.id ? { color:'var(--gold)', borderColor:'var(--gold-border)', background:'var(--gold-dim)' } : {}) }}>{ca.l}</button>
          ))}
        </div>
        {visibles.map(f => (
          <div key={f.id} className="mk-fila" style={{ display:'flex', justifyContent:'space-between', gap:10, padding:'10px 0', borderTop:'1px solid var(--border)' }}>
            <div style={{ minWidth:0, cursor:'pointer' }} onClick={() => setModal(f)}>
              <div style={{ fontSize:13.5, fontWeight:700, color:'var(--text)' }}>{f.marca}{f.producto ? <span style={{ fontWeight:400, color:'var(--text2)' }}> · {f.producto}</span> : ''}{!f.con_grip && <span style={{ fontSize:10, color:'var(--text3)' }}> (sin grip)</span>}</div>
              <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
                {CANALES.find(x => x.id === f.canal)?.l} · {[f.donde, f.ciudad].filter(Boolean).join(', ')} · {fechaCorta(f.fecha)}{f.registrado_por ? ' · ' + f.registrado_por.split(' ')[0] : ''}
                {f.link && <> · <a href={f.link} target="_blank" rel="noreferrer" style={{ color:'var(--blue)' }}>ver</a></>}
              </div>
              {f.notas && <div style={{ fontSize:11.5, color:'var(--text2)', marginTop:3 }}>{f.notas}</div>}
            </div>
            <div style={{ textAlign:'right', flexShrink:0 }}>
              <div style={{ fontSize:15, fontWeight:800, color:'var(--text)' }}>{cop(porPar(f))}</div>
              <div style={{ fontSize:10.5, color:'var(--text3)' }}>{f.pares > 1 ? `${cop(f.precio)} × ${f.pares} pares` : 'por par'}</div>
              <button onClick={() => borrar(f)} style={{ background:'none', border:'none', color:'var(--text3)', fontSize:11, cursor:'pointer', padding:0, marginTop:2 }}>borrar</button>
            </div>
          </div>
        ))}
        {!visibles.length && <div style={{ fontSize:13, color:'var(--text3)', padding:'14px 0', lineHeight:1.6 }}>
          Todavía no hay precios. La meta: 10 referencias de retail, 5 de mayorista y 3 de distribución.<br />Ejemplos: TruSox, Tapedesign, genéricas de Mercado Libre, tiendas deportivas de la Costa, San Andresito.
        </div>}
      </div>

      {modal && <Registro f={modal} quien={quien} onCerrar={() => setModal(null)} onGuardado={() => { setModal(null); cargar() }} />}
    </div>
  )
}

function Registro({ f, quien, onCerrar, onGuardado }) {
  const [d, setD] = useState({ fecha: f.fecha || hoyISO(), marca: f.marca || '', producto: f.producto || '', canal: f.canal || 'retail',
    precio: f.precio ? String(f.precio) : '', pares: String(f.pares || 1), donde: f.donde || 'Tienda deportiva', ciudad: f.ciudad || 'Barranquilla',
    link: f.link || '', con_grip: f.con_grip ?? true, notas: f.notas || '' })
  const [error, setError] = useState('')
  const set = k => e => setD(p => ({ ...p, [k]: e.target.value }))
  const precio = num(d.precio), pares = Math.max(1, Number(d.pares) || 1)

  const guardar = async () => {
    if (!d.marca.trim()) return setError('Escribe la marca (o "genérica").')
    if (!precio) return setError('Escribe el precio.')
    const datos = { fecha: d.fecha, marca: d.marca.trim(), producto: d.producto.trim() || null, canal: d.canal, precio, pares, donde: d.donde || null,
      ciudad: d.ciudad.trim() || null, link: d.link.trim() || null, con_grip: d.con_grip, notas: d.notas.trim() || null }
    const r = f.id ? await supabase.from('rv_mercado').update(datos).eq('id', f.id) : await supabase.from('rv_mercado').insert({ ...datos, registrado_por: quien })
    if (r.error) return setError('No se pudo guardar: ' + r.error.message)
    onGuardado()
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, padding:16 }}>
      <div style={{ background:'var(--bg2)', borderRadius:16, padding:20, width:'100%', maxWidth:460, border:'1px solid var(--border)', maxHeight:'92vh', overflowY:'auto' }}>
        <div style={{ fontSize:16, fontWeight:800, marginBottom:14, color:'var(--text)' }}>{f.id ? 'Editar precio' : 'Registrar precio'}</div>
        <div style={{ marginBottom:10 }}><Etq>Canal</Etq>
          <div style={{ display:'flex', gap:6, marginTop:4 }}>
            {CANALES.map(ca => <button key={ca.id} id={'mk-canal-' + ca.id} type="button" className="btn" onClick={() => setD(p => ({ ...p, canal: ca.id }))}
              style={{ flex:1, fontSize:12, ...(d.canal === ca.id ? { color:'var(--gold)', borderColor:'var(--gold-border)', background:'var(--gold-dim)' } : {}) }}>{ca.l}</button>)}
          </div>
        </div>
        <div className="grid-2" style={{ gap:10, marginBottom:10 }}>
          <div><Etq>Marca</Etq><input id="mk-marca" value={d.marca} onChange={set('marca')} placeholder="TruSox, genérica…" style={iStyle} /></div>
          <div><Etq>Producto</Etq><input value={d.producto} onChange={set('producto')} placeholder="Media caña, grip…" style={iStyle} /></div>
        </div>
        <div className="grid-2" style={{ gap:10, marginBottom:6 }}>
          <div><Etq>Precio de la presentación</Etq><input id="mk-precio" inputMode="numeric" value={precio ? precio.toLocaleString('es-CO') : ''} onChange={set('precio')} style={iStyle} /></div>
          <div><Etq>Pares en la presentación</Etq><input id="mk-pares" inputMode="numeric" value={d.pares} onChange={e => setD(p => ({ ...p, pares: e.target.value.replace(/\D/g, '') }))} style={iStyle} /></div>
        </div>
        {precio > 0 && <div style={{ fontSize:12, color:'var(--text2)', marginBottom:10 }}>Por par: <b>{cop(precio / pares)}</b></div>}
        <div className="grid-2" style={{ gap:10, marginBottom:10 }}>
          <div><Etq>Dónde</Etq><select value={d.donde} onChange={set('donde')} style={iStyle}>{DONDE.map(x => <option key={x}>{x}</option>)}</select></div>
          <div><Etq>Ciudad</Etq><input value={d.ciudad} onChange={set('ciudad')} style={iStyle} /></div>
        </div>
        <div className="grid-2" style={{ gap:10, marginBottom:10 }}>
          <div><Etq>Fecha</Etq><input type="date" value={d.fecha} onChange={set('fecha')} style={iStyle} /></div>
          <div><Etq>¿Tiene grip?</Etq>
            <div style={{ display:'flex', gap:6, marginTop:4 }}>
              {[[true, 'Sí'], [false, 'No']].map(([val, l]) => <button key={l} type="button" className="btn" onClick={() => setD(p => ({ ...p, con_grip: val }))}
                style={{ flex:1, ...(d.con_grip === val ? { color:'var(--gold)', borderColor:'var(--gold-border)', background:'var(--gold-dim)' } : {}) }}>{l}</button>)}
            </div>
          </div>
        </div>
        <div style={{ marginBottom:10 }}><Etq>Link (opcional)</Etq><input value={d.link} onChange={set('link')} placeholder="https://…" style={iStyle} /></div>
        <div style={{ marginBottom:14 }}><Etq>Notas: calidad, empaque, qué promete, pedido mínimo, margen que piden…</Etq><textarea value={d.notas} onChange={set('notas')} rows={3} style={{ ...iStyle, resize:'vertical' }} /></div>
        {error && <div style={{ fontSize:12, color:'var(--red)', marginBottom:10 }}>{error}</div>}
        <div style={{ display:'flex', gap:8 }}>
          <button id="mk-guardar" className="btn-green" onClick={guardar} style={{ flex:1 }}>Guardar</button>
          <button className="btn" onClick={onCerrar}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}

