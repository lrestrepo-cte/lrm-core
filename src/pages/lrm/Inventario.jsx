// @ts-nocheck
// LRM Trade Consulting · Inventario
// Productos que te pagaron en especie (o que ya tenías) para venderlos.
//  · Pago en especie: el producto entra a su costo y se registra un abono del cliente
//    sin cuenta de plata (baja su cartera, no suma a la caja).
//  · Vender: cuenta de cobro al comprador (sale en Cartera con su mensaje de cobro),
//    baja el stock y deja la utilidad = precio − costo. Si ya pagó, entra la plata a la cuenta.
// Tablas: lrm_inventario, lrm_movimientos (inventario_id, inventario_cantidad, inventario_costo), lrm_clientes, lrm_cuentas, lrm_cierres  (SQL 43)
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { hoyISO, fechaCorta } from './LRMClientes'

const cop = n => (n < 0 ? '−' : '') + '$' + Math.round(Math.abs(n || 0)).toLocaleString('es-CO')
const num = v => Number(String(v ?? '').replace(/\D/g, '')) || 0
const miles = v => (num(v) ? num(v).toLocaleString('es-CO') : '')
const iStyle = {
  width:'100%', padding:'9px 12px', borderRadius:8, background:'rgba(255,255,255,0.06)',
  border:'1px solid var(--border)', color:'var(--text)', fontSize:13, fontFamily:'inherit', outline:'none', marginTop:4, boxSizing:'border-box',
}
const Etiqueta = ({ children }) => <div style={{ fontSize:11, color:'var(--text3)' }}>{children}</div>
const ORIGEN = { especie:'Pago en especie', compra:'Compra', otro:'Ya lo tenía' }

function Kpi({ l, v, c = 'var(--text)', sub }) {
  return (
    <div style={{ background:'var(--bg2)', border:'1px solid var(--border)', borderRadius:12, padding:'12px 14px', minWidth:0 }}>
      <div style={{ fontSize:11, color:'var(--text3)' }}>{l}</div>
      <div style={{ fontSize:19, fontWeight:800, color:c, marginTop:2 }}>{v}</div>
      {sub && <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>{sub}</div>}
    </div>
  )
}

function Modal({ titulo, color = 'var(--gold)', children }) {
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, padding:16 }}>
      <div style={{ background:'var(--bg2)', borderRadius:16, padding:22, width:'100%', maxWidth:460, border:'1px solid var(--border)', maxHeight:'92vh', overflowY:'auto' }}>
        <div style={{ fontSize:16, fontWeight:800, color, marginBottom:14 }}>{titulo}</div>
        {children}
      </div>
    </div>
  )
}

// Saldo que debe cada cliente (cobros − abonos)
const saldoCliente = (movs, id) => movs.filter(m => m.cliente_id === id).reduce((s, m) => s + (m.tipo === 'cobro_cliente' ? 1 : m.tipo === 'abono_cliente' ? -1 : 0) * Number(m.monto || 0), 0)

// Selector de cliente con opción de crear uno nuevo
function ElegirCliente({ id, valor, onCambio, clientes, nuevo, setNuevo, etiqueta }) {
  return (
    <div style={{ marginBottom:10 }}>
      <Etiqueta>{etiqueta}</Etiqueta>
      {nuevo === null ? (
        <div style={{ display:'flex', gap:6 }}>
          <select id={id} value={valor} onChange={e => onCambio(e.target.value)} style={iStyle}>
            <option value="">Elegir…</option>
            {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}{c.empresa ? ` · ${c.empresa}` : ''}</option>)}
          </select>
          <button type="button" id={id + '-nuevo'} onClick={() => setNuevo({ nombre:'', telefono:'' })} className="btn" style={{ marginTop:4, whiteSpace:'nowrap' }}>＋ Nuevo</button>
        </div>
      ) : (
        <div style={{ display:'flex', gap:6 }}>
          <input id={id + '-nombre'} placeholder="Nombre" value={nuevo.nombre} onChange={e => setNuevo({ ...nuevo, nombre: e.target.value })} style={iStyle} />
          <input placeholder="Celular" inputMode="tel" value={nuevo.telefono} onChange={e => setNuevo({ ...nuevo, telefono: e.target.value })} style={{ ...iStyle, maxWidth:130 }} />
          <button type="button" onClick={() => setNuevo(null)} className="btn" style={{ marginTop:4 }}>✕</button>
        </div>
      )}
    </div>
  )
}

async function crearCliente(nuevo) {
  const r = await supabase.from('lrm_clientes').insert({ nombre: nuevo.nombre.trim(), telefono: nuevo.telefono || null, estado:'activo' }).select().single()
  if (r.error) throw new Error('No se pudo crear el cliente: ' + r.error.message)
  return r.data
}

// ── Recibir un pago en especie (o cargar algo que ya tenías) ───────────────
function ModalEntrada({ origen, clientes, movs, cerrado, onCerrar, onGuardado }) {
  const especie = origen === 'especie'
  const [f, setF] = useState({ cliente_id:'', producto:'', detalle:'', cantidad:'1', total:'', precio:'', fecha: hoyISO(), notas:'' })
  const [nuevo, setNuevo] = useState(null)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }))
  const cant = Math.max(1, Number(f.cantidad) || 1)
  const total = num(f.total)
  const unit = total / cant
  const debe = f.cliente_id ? saldoCliente(movs, f.cliente_id) : 0

  const guardar = async () => {
    if (!f.producto.trim()) return setError('Escribe qué producto es.')
    if (!total) return setError(especie ? 'Escribe en cuánto te lo recibieron.' : 'Escribe cuánto te costó.')
    if (especie && !f.cliente_id && !nuevo?.nombre?.trim()) return setError('Elige el cliente que te pagó.')
    if (cerrado(f.fecha.slice(0, 7))) return setError('Ese mes ya está cerrado en Caja. Reábrelo o usa otra fecha.')
    setGuardando(true); setError('')
    try {
      let cliente_id = f.cliente_id || null
      if (especie && nuevo) cliente_id = (await crearCliente(nuevo)).id
      const r = await supabase.from('lrm_inventario').insert({
        producto: f.producto.trim(), detalle: f.detalle.trim() || null, cantidad: cant,
        costo_unitario: Math.round(unit), precio_venta: num(f.precio) || null,
        origen, cliente_id: especie ? cliente_id : null, fecha: f.fecha, notas: f.notas.trim() || null,
      }).select().single()
      if (r.error) throw new Error('No se pudo guardar el producto: ' + r.error.message)
      if (especie) {
        const m = await supabase.from('lrm_movimientos').insert({
          tipo:'abono_cliente', fecha: f.fecha, monto: total, concepto:'otro', cliente_id, cuenta_id: null,
          inventario_id: r.data.id, inventario_cantidad: cant,
          referencia:'Pago en especie', notas: `Pago en especie: ${f.producto.trim()}${cant > 1 ? ' ×' + cant : ''}`,
        })
        if (m.error) { await supabase.from('lrm_inventario').delete().eq('id', r.data.id); throw new Error('No se pudo registrar el abono: ' + m.error.message) }
      }
      onGuardado()
    } catch (e) { setError(e.message); setGuardando(false) }
  }

  return (
    <Modal titulo={especie ? '⇣ Recibir pago en especie' : '＋ Producto que ya tenías'} color={especie ? 'var(--green)' : 'var(--gold)'}>
      {especie && <ElegirCliente id="inv-cliente" etiqueta="¿Quién te pagó?" valor={f.cliente_id} onCambio={v => setF(p => ({ ...p, cliente_id: v }))} clientes={clientes} nuevo={nuevo} setNuevo={setNuevo} />}
      {especie && f.cliente_id && <div style={{ fontSize:12, color: debe > 0 ? 'var(--text2)' : 'var(--text3)', margin:'-4px 0 10px' }}>Te debe hoy: <b>{cop(debe)}</b>{total > 0 && debe > 0 && <> · después de este pago: <b style={{ color: debe - total > 0 ? 'var(--gold)' : 'var(--green)' }}>{cop(Math.max(0, debe - total))}</b></>}{total > debe && debe >= 0 && total > 0 && <div style={{ color:'#E8A23A', marginTop:2 }}>Ojo: recibes más de lo que debe; quedaría con saldo a favor.</div>}</div>}
      <div style={{ marginBottom:10 }}><Etiqueta>Producto</Etiqueta><input id="inv-producto" value={f.producto} onChange={set('producto')} placeholder="Ej: Tablet, Perfume, iPhone" style={iStyle} /></div>
      <div style={{ marginBottom:10 }}><Etiqueta>Detalle (marca, modelo, estado)</Etiqueta><input value={f.detalle} onChange={set('detalle')} placeholder="Ej: Samsung Tab S9 128 GB, nueva" style={iStyle} /></div>
      <div className="grid-2" style={{ gap:10, marginBottom:10 }}>
        <div><Etiqueta>Cantidad</Etiqueta><input id="inv-cantidad" inputMode="numeric" value={f.cantidad} onChange={e => setF(p => ({ ...p, cantidad: e.target.value.replace(/\D/g, '') }))} style={iStyle} /></div>
        <div><Etiqueta>{especie ? 'Valor recibido (total)' : 'Costo total'}</Etiqueta><input id="inv-total" inputMode="numeric" value={miles(f.total)} onChange={set('total')} style={iStyle} /></div>
      </div>
      <div className="grid-2" style={{ gap:10, marginBottom:10 }}>
        <div><Etiqueta>Precio de venta (c/u)</Etiqueta><input id="inv-precio" inputMode="numeric" value={miles(f.precio)} onChange={set('precio')} placeholder="Opcional" style={iStyle} /></div>
        <div><Etiqueta>Fecha</Etiqueta><input type="date" value={f.fecha} onChange={set('fecha')} style={iStyle} /></div>
      </div>
      {total > 0 && <div style={{ fontSize:12, color:'var(--text2)', marginBottom:10 }}>Costo por unidad: <b>{cop(unit)}</b>{num(f.precio) > 0 && <> · utilidad esperada: <b style={{ color: num(f.precio) - unit >= 0 ? 'var(--green)' : 'var(--red)' }}>{cop((num(f.precio) - unit) * cant)}</b></>}</div>}
      <div style={{ marginBottom:14 }}><Etiqueta>Nota (opcional)</Etiqueta><input value={f.notas} onChange={set('notas')} style={iStyle} /></div>
      {error && <div style={{ fontSize:12, color:'var(--red)', marginBottom:10 }}>{error}</div>}
      <div style={{ display:'flex', gap:10 }}>
        <button id="inv-guardar" onClick={guardar} disabled={guardando} className="btn-green" style={{ flex:1 }}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        <button onClick={onCerrar} className="btn">Cancelar</button>
      </div>
    </Modal>
  )
}

// ── Vender un producto del stock ───────────────────────────────────────────
function ModalVenta({ item, disponibles, clientes, cuentas, cerrado, onCerrar, onGuardado }) {
  const [f, setF] = useState({ cliente_id:'', cantidad:'1', precio: item.precio_venta ? String(item.precio_venta) : '', fecha: hoyISO(), vence:'', pagado:'no', cuenta_id: cuentas[0]?.id || '', notas:'' })
  const [nuevo, setNuevo] = useState(null)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }))
  const cant = Math.max(1, Number(f.cantidad) || 1)
  const precio = num(f.precio)
  const total = precio * cant
  const costo = Number(item.costo_unitario || 0) * cant
  const util = total - costo

  const guardar = async () => {
    if (!f.cliente_id && !nuevo?.nombre?.trim()) return setError('Elige a quién le vendes.')
    if (cant > disponibles) return setError(`Solo hay ${disponibles} disponible${disponibles === 1 ? '' : 's'}.`)
    if (!precio) return setError('Escribe el precio de venta.')
    if (f.pagado === 'si' && !f.cuenta_id) return setError('Elige la cuenta donde entró la plata.')
    if (cerrado(f.fecha.slice(0, 7))) return setError('Ese mes ya está cerrado en Caja. Reábrelo o usa otra fecha.')
    setGuardando(true); setError('')
    try {
      let cliente_id = f.cliente_id
      if (nuevo) cliente_id = (await crearCliente(nuevo)).id
      const nota = `Venta: ${item.producto}${item.detalle ? ' (' + item.detalle + ')' : ''}${cant > 1 ? ' ×' + cant : ''}`
      const filas = [{
        tipo:'cobro_cliente', fecha: f.fecha, monto: total, concepto:'otro', cliente_id, vence: f.vence || null,
        inventario_id: item.id, inventario_cantidad: cant, inventario_costo: costo,
        referencia: 'Venta de stock', notas: f.notas.trim() ? `${nota} · ${f.notas.trim()}` : nota,
      }]
      if (f.pagado === 'si') filas.push({ tipo:'abono_cliente', fecha: f.fecha, monto: total, concepto:'otro', cliente_id, cuenta_id: f.cuenta_id, inventario_id: item.id, referencia:'Pago venta de stock', notas: nota })
      const r = await supabase.from('lrm_movimientos').insert(filas)
      if (r.error) throw new Error('No se pudo guardar: ' + r.error.message)
      onGuardado()
    } catch (e) { setError(e.message); setGuardando(false) }
  }

  return (
    <Modal titulo={`⇡ Vender · ${item.producto}`}>
      <div style={{ fontSize:12, color:'var(--text3)', marginBottom:12 }}>{item.detalle ? item.detalle + ' · ' : ''}{disponibles} disponible{disponibles === 1 ? '' : 's'} · costo {cop(item.costo_unitario)} c/u</div>
      <ElegirCliente id="venta-cliente" etiqueta="¿A quién se lo vendes?" valor={f.cliente_id} onCambio={v => setF(p => ({ ...p, cliente_id: v }))} clientes={clientes} nuevo={nuevo} setNuevo={setNuevo} />
      <div className="grid-2" style={{ gap:10, marginBottom:10 }}>
        <div><Etiqueta>Cantidad</Etiqueta><input id="venta-cantidad" inputMode="numeric" value={f.cantidad} onChange={e => setF(p => ({ ...p, cantidad: e.target.value.replace(/\D/g, '') }))} style={iStyle} /></div>
        <div><Etiqueta>Precio c/u</Etiqueta><input id="venta-precio" inputMode="numeric" value={miles(f.precio)} onChange={set('precio')} style={iStyle} /></div>
      </div>
      <div className="grid-2" style={{ gap:10, marginBottom:10 }}>
        <div><Etiqueta>Fecha</Etiqueta><input type="date" value={f.fecha} onChange={set('fecha')} style={iStyle} /></div>
        <div><Etiqueta>Vence (opcional)</Etiqueta><input type="date" value={f.vence} onChange={set('vence')} style={iStyle} /></div>
      </div>
      <div style={{ marginBottom:10 }}><Etiqueta>¿Ya te pagó?</Etiqueta>
        <div style={{ display:'flex', gap:6, marginTop:4 }}>
          {[['no', 'No, queda en Cartera'], ['si', 'Sí, de contado']].map(([v, l]) => (
            <button key={v} id={'venta-pagado-' + v} type="button" onClick={() => setF(p => ({ ...p, pagado: v }))} className="btn" style={{ flex:1, fontSize:12, background: f.pagado === v ? 'rgba(201,168,76,0.18)' : undefined, borderColor: f.pagado === v ? 'var(--gold)' : undefined, color: f.pagado === v ? 'var(--gold)' : undefined }}>{l}</button>
          ))}
        </div>
      </div>
      {f.pagado === 'si' && (
        <div style={{ marginBottom:10 }}><Etiqueta>Entró a</Etiqueta>
          <select value={f.cuenta_id} onChange={set('cuenta_id')} style={iStyle}>{cuentas.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></div>
      )}
      <div style={{ marginBottom:12 }}><Etiqueta>Nota (opcional)</Etiqueta><input value={f.notas} onChange={set('notas')} style={iStyle} /></div>
      {precio > 0 && (
        <div style={{ background:'rgba(255,255,255,0.04)', borderRadius:10, padding:'10px 12px', marginBottom:12, fontSize:13 }}>
          {[['Venta', total], ['Costo', -costo]].map(([l, v]) => <div key={l} style={{ display:'flex', justifyContent:'space-between', color:'var(--text2)' }}><span>{l}</span><span>{cop(v)}</span></div>)}
          <div style={{ display:'flex', justifyContent:'space-between', fontWeight:800, marginTop:4, color: util > 0 ? 'var(--green)' : util < 0 ? 'var(--red)' : 'var(--text2)' }}><span>{util > 0 ? 'Utilidad' : util < 0 ? 'Pérdida' : 'Sin utilidad'}</span><span id="venta-util">{cop(util)}</span></div>
        </div>
      )}
      {error && <div style={{ fontSize:12, color:'var(--red)', marginBottom:10 }}>{error}</div>}
      <div style={{ display:'flex', gap:10 }}>
        <button id="venta-guardar" onClick={guardar} disabled={guardando} className="btn-green" style={{ flex:1 }}>{guardando ? 'Guardando…' : 'Registrar venta'}</button>
        <button onClick={onCerrar} className="btn">Cancelar</button>
      </div>
    </Modal>
  )
}

// ── Pantalla ───────────────────────────────────────────────────────────────
export default function Inventario() {
  const [items, setItems] = useState([])
  const [movs, setMovs] = useState([])
  const [clientes, setClientes] = useState([])
  const [cuentas, setCuentas] = useState([])
  const [cierres, setCierres] = useState([])
  const [cargando, setCargando] = useState(true)
  const [faltaTabla, setFaltaTabla] = useState(false)
  const [modal, setModal] = useState(null)   // { tipo:'especie'|'otro'|'venta'|'precio', item }
  const [verAgotados, setVerAgotados] = useState(false)
  const [borrando, setBorrando] = useState(null)

  const cargar = async () => {
    const [inv, mo, cl, cu, ci] = await Promise.all([
      supabase.from('lrm_inventario').select('*').order('fecha', { ascending:false }),
      supabase.from('lrm_movimientos').select('*').in('tipo', ['cobro_cliente', 'abono_cliente']),
      supabase.from('lrm_clientes').select('id,nombre,empresa,telefono').order('nombre'),
      supabase.from('lrm_cuentas').select('*').order('created_at'),
      supabase.from('lrm_cierres').select('*'),
    ])
    if (inv.error) { setFaltaTabla(true); setCargando(false); return }
    setItems(inv.data || []); setMovs(mo.data || []); setClientes(cl.data || [])
    setCuentas((cu.data || []).filter(c => c.activa !== false)); setCierres(ci.data || [])
    setCargando(false)
  }
  useEffect(() => { cargar() }, [])

  const cerrado = m => cierres.some(c => c.mes === m)
  const nombreCliente = id => clientes.find(c => c.id === id)?.nombre || '—'
  const ventasDe = id => movs.filter(m => m.inventario_id === id && m.tipo === 'cobro_cliente')
  const vendidas = id => ventasDe(id).reduce((s, m) => s + Number(m.inventario_cantidad || 0), 0)

  const filas = useMemo(() => items.map(it => {
    const disp = Math.max(0, it.cantidad - vendidas(it.id))
    const precio = Number(it.precio_venta || 0)
    return { ...it, disp, valorCosto: disp * it.costo_unitario, valorVenta: disp * precio, utilEsperada: precio ? disp * (precio - it.costo_unitario) : 0 }
  }), [items, movs])
  const ventas = useMemo(() => movs.filter(m => m.inventario_id && m.tipo === 'cobro_cliente').sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')).map(m => {
    const it = items.find(i => i.id === m.inventario_id)
    // ¿Ya pagó el comprador? (FIFO simple: lo que debe hoy vs esta venta)
    const debe = saldoCliente(movs, m.cliente_id)
    return { ...m, producto: it?.producto || '—', util: Number(m.monto || 0) - Number(m.inventario_costo || 0), estado: debe <= 0 ? 'pagado' : 'en cartera' }
  }), [movs, items])

  const enStock = filas.filter(f => f.disp > 0)
  const agotados = filas.filter(f => f.disp === 0)
  const tot = {
    costo: enStock.reduce((s, f) => s + f.valorCosto, 0),
    venta: enStock.reduce((s, f) => s + f.valorVenta, 0),
    esperada: enStock.reduce((s, f) => s + f.utilEsperada, 0),
    realizada: ventas.reduce((s, v) => s + v.util, 0),
    sinPrecio: enStock.filter(f => !f.precio_venta).length,
  }

  const borrar = async (it) => {
    if (ventasDe(it.id).length) return window.alert('Este producto ya tiene ventas. Borra primero las ventas.')
    if (borrando !== it.id) { setBorrando(it.id); return }
    await supabase.from('lrm_movimientos').delete().eq('inventario_id', it.id)
    await supabase.from('lrm_inventario').delete().eq('id', it.id)
    setBorrando(null); cargar()
  }
  const borrarVenta = async (v) => {
    if (borrando !== v.id) { setBorrando(v.id); return }
    await supabase.from('lrm_movimientos').delete().eq('id', v.id)
    // Si fue de contado, también se borra el pago que entró a la cuenta
    const pago = movs.find(m => m.tipo === 'abono_cliente' && m.inventario_id === v.inventario_id && m.cuenta_id && m.cliente_id === v.cliente_id && m.fecha === v.fecha && Number(m.monto) === Number(v.monto))
    if (pago) await supabase.from('lrm_movimientos').delete().eq('id', pago.id)
    setBorrando(null); cargar()
  }
  const cambiarPrecio = async (it) => {
    const v = window.prompt(`Precio de venta por unidad · ${it.producto}`, it.precio_venta ? String(it.precio_venta) : '')
    if (v === null) return
    await supabase.from('lrm_inventario').update({ precio_venta: num(v) || null }).eq('id', it.id)
    cargar()
  }

  if (cargando) return <div style={{ color:'var(--text3)', fontSize:13 }}>Cargando…</div>
  if (faltaTabla) return <div className="panel" style={{ padding:20, fontSize:13, color:'var(--text2)' }}>Falta crear la tabla del inventario. Corre el SQL <b>43_lrm_inventario.sql</b> en Supabase y recarga.</div>

  const Producto = ({ f }) => (
    <div className="panel" style={{ padding:14, minWidth:0, opacity: f.disp ? 1 : 0.6 }}>
      <div style={{ display:'flex', justifyContent:'space-between', gap:8, alignItems:'flex-start' }}>
        <div style={{ minWidth:0 }}>
          <div style={{ fontSize:15, fontWeight:800, color:'var(--text)' }}>{f.producto}</div>
          {f.detalle && <div style={{ fontSize:12, color:'var(--text2)', marginTop:1 }}>{f.detalle}</div>}
          <div style={{ fontSize:11, color:'var(--text3)', marginTop:3 }}>{ORIGEN[f.origen] || f.origen}{f.cliente_id ? ` · ${nombreCliente(f.cliente_id)}` : ''} · {fechaCorta(f.fecha)}</div>
        </div>
        <div style={{ textAlign:'right', flexShrink:0 }}>
          <div style={{ fontSize:20, fontWeight:800, color: f.disp ? 'var(--gold)' : 'var(--text3)' }}>{f.disp}<span style={{ fontSize:12, color:'var(--text3)', fontWeight:600 }}>/{f.cantidad}</span></div>
          <div style={{ fontSize:10, color:'var(--text3)' }}>{f.disp ? 'disponibles' : 'agotado'}</div>
        </div>
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(3, minmax(0,1fr))', gap:6, marginTop:10, fontSize:12 }}>
        <div><div style={{ color:'var(--text3)', fontSize:10 }}>Costo c/u</div><div style={{ fontWeight:700 }}>{cop(f.costo_unitario)}</div></div>
        <div><div style={{ color:'var(--text3)', fontSize:10 }}>Precio c/u</div><div style={{ fontWeight:700, color: f.precio_venta ? 'var(--text)' : '#E8A23A' }}>{f.precio_venta ? cop(f.precio_venta) : 'Sin precio'}</div></div>
        <div><div style={{ color:'var(--text3)', fontSize:10 }}>Utilidad c/u</div><div style={{ fontWeight:700, color: !f.precio_venta ? 'var(--text3)' : f.precio_venta - f.costo_unitario >= 0 ? 'var(--green)' : 'var(--red)' }}>{f.precio_venta ? cop(f.precio_venta - f.costo_unitario) : '—'}</div></div>
      </div>
      <div style={{ display:'flex', gap:6, marginTop:12, flexWrap:'wrap' }}>
        {f.disp > 0 && <button className="btn-green inv-vender" onClick={() => setModal({ tipo:'venta', item: f })} style={{ flex:1, fontSize:12 }}>Vender</button>}
        <button className="btn" onClick={() => cambiarPrecio(f)} style={{ fontSize:12 }}>Precio</button>
        <button className="btn" onClick={() => borrar(f)} style={{ fontSize:12, color: borrando === f.id ? 'var(--red)' : undefined }}>{borrando === f.id ? '¿Seguro?' : 'Borrar'}</button>
      </div>
    </div>
  )

  return (
    <div>
      <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:16 }}>
        <button id="inv-especie" className="btn-green" onClick={() => setModal({ tipo:'especie' })} style={{ width:'auto', padding:'10px 18px' }}>⇣ Recibir pago en especie</button>
        <button id="inv-otro" className="btn" onClick={() => setModal({ tipo:'otro' })}>＋ Producto que ya tenía</button>
      </div>

      <div className="grid-4" style={{ gap:10, marginBottom:18 }}>
        <Kpi l="En stock (a costo)" v={cop(tot.costo)} sub={`${enStock.reduce((s, f) => s + f.disp, 0)} unidades`} />
        <Kpi l="Si lo vendes todo" v={cop(tot.venta)} sub={tot.sinPrecio ? `${tot.sinPrecio} sin precio` : 'a precio de venta'} />
        <Kpi l="Utilidad esperada" v={cop(tot.esperada)} c={tot.esperada >= 0 ? 'var(--green)' : 'var(--red)'} />
        <Kpi l="Utilidad ya vendida" v={cop(tot.realizada)} c={tot.realizada >= 0 ? 'var(--green)' : 'var(--red)'} sub={`${ventas.length} venta${ventas.length === 1 ? '' : 's'}`} />
      </div>

      {!items.length && (
        <div className="panel" style={{ padding:18, fontSize:13, color:'var(--text2)', lineHeight:1.6, marginBottom:18 }}>
          Aquí quedan los productos que te pagan en especie. Ejemplo: Andrés te debía $10.000.000 y te pagó $2.000.000 con una tablet →
          “Recibir pago en especie”, valor $2.000.000. Su cartera baja a $8.000.000 y la tablet queda en stock a ese costo.
          Cuando la vendas, el comprador aparece en Cartera con su mensaje de cobro y aquí ves la utilidad.
        </div>
      )}

      {enStock.length > 0 && (
        <>
          <div style={{ fontSize:12, fontWeight:700, letterSpacing:1.5, color:'var(--text3)', marginBottom:8 }}>EN STOCK</div>
          <div className="grid-3" style={{ gap:10, marginBottom:18 }}>{enStock.map(f => <Producto key={f.id} f={f} />)}</div>
        </>
      )}
      {agotados.length > 0 && (
        <button className="btn" onClick={() => setVerAgotados(v => !v)} style={{ fontSize:12, marginBottom:10 }}>{verAgotados ? 'Ocultar' : 'Ver'} vendidos ({agotados.length})</button>
      )}
      {verAgotados && <div className="grid-3" style={{ gap:10, marginBottom:18 }}>{agotados.map(f => <Producto key={f.id} f={f} />)}</div>}

      {ventas.length > 0 && (
        <div className="panel" style={{ padding:14 }}>
          <div style={{ fontSize:12, fontWeight:700, letterSpacing:1.5, color:'var(--text3)', marginBottom:8 }}>VENTAS</div>
          {ventas.map(v => (
            <div key={v.id} className="inv-venta" style={{ display:'flex', justifyContent:'space-between', gap:10, padding:'9px 0', borderTop:'1px solid var(--border)', fontSize:13 }}>
              <div style={{ minWidth:0 }}>
                <div style={{ fontWeight:700 }}>{v.producto}{v.inventario_cantidad > 1 ? ` ×${v.inventario_cantidad}` : ''} → {nombreCliente(v.cliente_id)}</div>
                <div style={{ fontSize:11, color:'var(--text3)' }}>{fechaCorta(v.fecha)} · venta {cop(v.monto)} · costo {cop(v.inventario_costo)} · <span style={{ color: v.estado === 'pagado' ? 'var(--green)' : 'var(--gold)' }}>{v.estado}</span></div>
              </div>
              <div style={{ textAlign:'right', flexShrink:0 }}>
                <div style={{ fontWeight:800, color: v.util > 0 ? 'var(--green)' : v.util < 0 ? 'var(--red)' : 'var(--text3)' }}>{cop(v.util)}</div>
                <button onClick={() => borrarVenta(v)} style={{ background:'none', border:'none', color: borrando === v.id ? 'var(--red)' : 'var(--text3)', fontSize:11, cursor:'pointer', padding:0 }}>{borrando === v.id ? '¿Borrar?' : 'borrar'}</button>
              </div>
            </div>
          ))}
          <div style={{ fontSize:11, color:'var(--text3)', marginTop:8 }}>Lo que no han pagado está en Cartera, con su mensaje de cobro. Cuando te paguen, regístralo allá con “Registrar pago”.</div>
        </div>
      )}

      {(modal?.tipo === 'especie' || modal?.tipo === 'otro') && <ModalEntrada origen={modal.tipo} clientes={clientes} movs={movs} cerrado={cerrado} onCerrar={() => setModal(null)} onGuardado={() => { setModal(null); cargar() }} />}
      {modal?.tipo === 'venta' && <ModalVenta item={modal.item} disponibles={modal.item.disp} clientes={clientes} cuentas={cuentas} cerrado={cerrado} onCerrar={() => setModal(null)} onGuardado={() => { setModal(null); cargar() }} />}
    </div>
  )
}


