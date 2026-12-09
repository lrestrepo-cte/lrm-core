// @ts-nocheck
// MySpace · Fechas de pago: un solo calendario con todo lo que tiene fecha.
// · Tarjetas de crédito (día de corte y día de pago, en Plata → Cuentas).
// · Pagos fijos (los que se anotan solos como gasto).
// · Vencimientos: servicios, acuerdos de pago, cuotas… (tienen fecha pero no se anotan solos).
// La Matriz muestra lo que viene en los próximos días y lo marcas como pagado.
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { cop } from './Cuentas'
import { hoyISO } from './Rutina'

const AZUL = '#7B93FF'
const iStyle = { width:'100%', padding:'10px 12px', borderRadius:10, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontSize:15, fontFamily:'inherit', outline:'none', marginTop:5, boxSizing:'border-box' }
const Etq = ({ children }) => <div style={{ fontSize:11.5, color:'var(--text3)', fontWeight:600 }}>{children}</div>
export const TIPOS_VENC = { servicio:'💡 Servicio', deuda:'🤝 Acuerdo de pago', cuota:'📆 Cuota', impuesto:'🧾 Impuesto', otro:'📌 Otro' }

// Próxima fecha (YYYY-MM-DD) en que cae el día `dia` desde `desde` (si el mes es corto, el último día)
export function proximaFecha(dia, desde = hoyISO()) {
  const d = new Date(desde + 'T12:00:00')
  for (let k = 0; k < 2; k++) {
    const y = d.getFullYear(), m = d.getMonth() + k
    const ultimo = new Date(y, m + 1, 0).getDate()
    const f = new Date(y, m, Math.min(dia, ultimo), 12)
    const iso = f.toISOString().slice(0, 10)
    if (iso >= desde) return iso
  }
  return desde
}
const diasHasta = iso => Math.round((new Date(iso + 'T12:00:00') - new Date(hoyISO() + 'T12:00:00')) / 86400000)
const cuando = n => n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : n < 0 ? `Hace ${-n} días` : `En ${n} días`
const fechaCorta = iso => new Date(iso + 'T12:00:00').toLocaleDateString('es-CO', { day:'numeric', month:'short' })

// Todo lo que tiene fecha, con su próximo vencimiento y si ya está pagado
export function usePagos() {
  const [d, setD] = useState(null)
  const cargar = async () => {
    const [c, f, v, h] = await Promise.all([
      supabase.from('my_space_cuentas').select('id,nombre,tipo,dia_corte,dia_pago,activa').eq('tipo', 'credito'),
      supabase.from('my_space_fijos').select('id,nombre,dia,monto,activo'),
      supabase.from('my_space_vencimientos').select('*').order('dia'),
      supabase.from('my_space_pagos_hechos').select('clave,mes'),
    ])
    if (v.error || c.error) return setD({ falta: true, items: [] })
    const hecho = new Set((h.data || []).map(x => `${x.clave}|${x.mes}`))
    const hoy = hoyISO(), items = []
    // Si ya pagaste el de este mes, el próximo es el del mes siguiente
    const conPago = (clave, dia) => {
      let f = proximaFecha(dia, hoy)
      const mesHoy = hoy.slice(0, 7)
      const fechaEsteMes = proximaFecha(dia, hoy.slice(0, 8) + '01')
      // Vencido sin pagar en la última semana: se sigue mostrando (en rojo) hasta que lo marques
      if (fechaEsteMes < hoy && diasHasta(fechaEsteMes) >= -7 && !hecho.has(`${clave}|${mesHoy}`)) f = fechaEsteMes
      return { fecha: f, pagado: hecho.has(`${clave}|${f.slice(0, 7)}`) }
    }
    ;(c.data || []).filter(x => x.activa !== false && x.dia_pago).forEach(x => {
      const clave = `tarjeta:${x.id}`, p = conPago(clave, x.dia_pago)
      items.push({ clave, tipo:'tarjeta', icono:'💳', nombre:`Pagar el total de ${x.nombre}`, ...p, dia: x.dia_pago, corte: x.dia_corte,
        detalle: x.dia_corte ? `Corte el ${x.dia_corte} · lo que compres del ${x.dia_corte + 1 > 31 ? 1 : x.dia_corte + 1} en adelante se paga en el siguiente` : 'Paga el total para no pagar intereses' })
    })
    ;(v.data || []).filter(x => x.activo).forEach(x => {
      const clave = `venc:${x.id}`, p = conPago(clave, x.dia)
      items.push({ clave, tipo:'venc', icono: (TIPOS_VENC[x.tipo] || '📌').split(' ')[0], nombre: x.nombre, ...p, dia: x.dia, monto: x.monto, detalle: x.notas || '' })
    })
    ;(f.data || []).filter(x => x.activo).forEach(x => {
      items.push({ clave:`fijo:${x.id}`, tipo:'fijo', icono:'🔁', nombre: x.nombre, fecha: proximaFecha(x.dia, hoy), dia: x.dia, monto: x.monto, detalle:'Pago fijo · se anota solo como gasto', pagado:false })
    })
    items.sort((a, b) => a.fecha.localeCompare(b.fecha))
    setD({ items, tarjetas: c.data || [], vencimientos: v.data || [] })
  }
  useEffect(() => { cargar() }, [])
  const marcar = async (it, pagado) => {
    const mes = it.fecha.slice(0, 7)
    if (pagado) await supabase.from('my_space_pagos_hechos').upsert({ clave: it.clave, mes }, { onConflict: 'clave,mes' })
    else await supabase.from('my_space_pagos_hechos').delete().eq('clave', it.clave).eq('mes', mes)
    cargar()
  }
  return { ...(d || {}), cargando: !d, recargar: cargar, marcar }
}

// ─── En la Matriz: lo que viene ────────────────────────────────────────────────
export function ProximosPagos({ irA, dias = 10 }) {
  const P = usePagos()
  if (P.cargando || P.falta) return null
  const pendientes = P.items.filter(x => !x.pagado && diasHasta(x.fecha) <= dias)
  const sinFechas = !P.items.length
  return (
    <div className="panel" id="proximos-pagos">
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
        <div style={{ fontSize:11, letterSpacing:2, fontWeight:700, color:'var(--text3)' }}>📅 PRÓXIMOS PAGOS</div>
        {irA && <button type="button" onClick={() => irA('plata')} className="btn" style={{ width:'auto', fontSize:11.5, padding:'4px 10px' }}>Ver todos</button>}
      </div>
      {sinFechas ? <div style={{ fontSize:12.5, color:'var(--text3)' }}>Pon el día de corte y de pago de tus tarjetas en Plata → Cuentas, y tus servicios en Plata → Fechas de pago.</div>
        : pendientes.length === 0 ? <div style={{ fontSize:13, color:'var(--green)' }}>✓ Nada por pagar en los próximos {dias} días.</div>
        : pendientes.map(x => {
          const n = diasHasta(x.fecha)
          return (
            <div key={x.clave} className="pp-fila" style={{ display:'flex', gap:10, alignItems:'center', padding:'9px 0', borderTop:'1px solid var(--border)' }}>
              <div style={{ fontSize:18 }}>{x.icono}</div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13.5, fontWeight:700, color:'var(--text)' }}>{x.nombre}{x.monto ? ` · ${cop(x.monto)}` : ''}</div>
                <div style={{ fontSize:11.5, color: n < 0 ? 'var(--red)' : n <= 2 ? '#E8A23A' : 'var(--text3)' }}>{cuando(n)} · {fechaCorta(x.fecha)}{x.detalle ? ` · ${x.detalle}` : ''}</div>
              </div>
              {x.tipo !== 'fijo' && <button type="button" onClick={() => P.marcar(x, true)} className="btn" style={{ width:'auto', fontSize:11.5, padding:'5px 10px' }}>✓ Pagué</button>}
            </div>
          )
        })}
    </div>
  )
}

// ─── En Plata: el calendario completo y los vencimientos ──────────────────────
export function FechasDePago() {
  const P = usePagos()
  const [editar, setEditar] = useState(null)
  if (P.cargando) return <div style={{ color:'var(--text3)', fontSize:13 }}>Cargando…</div>
  if (P.falta) return <div className="panel" style={{ fontSize:13, color:'var(--text2)' }}>Corre el archivo <b>37_myspace_fechas_pago.sql</b> en Supabase.</div>
  const sinFecha = P.tarjetas.filter(t => t.activa !== false && !t.dia_pago)
  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-end', gap:10, marginBottom:12, flexWrap:'wrap' }}>
        <div>
          <div style={{ fontSize:17, fontWeight:800, color:'var(--text)' }}>Fechas de pago</div>
          <div style={{ fontSize:12.5, color:'var(--text3)', marginTop:2 }}>Tarjetas, servicios, acuerdos de pago y fijos en un solo calendario. Todo sale en la Matriz y en 📅 Al calendario de Mi día.</div>
        </div>
        <button id="fp-nuevo" type="button" className="btn-gold" onClick={() => setEditar({})} style={{ width:'auto' }}>+ Vencimiento</button>
      </div>
      {sinFecha.length > 0 && <div className="panel" style={{ fontSize:12.5, color:'#E8A23A', marginBottom:12 }}>Falta el día de corte y de pago de: {sinFecha.map(t => t.nombre).join(', ')}. Ponlo en Plata → Cuentas tocando la tarjeta.</div>}
      <div className="panel">
        {P.items.length === 0 && <div style={{ fontSize:13, color:'var(--text3)' }}>Todavía no hay fechas.</div>}
        {P.items.map(x => {
          const n = diasHasta(x.fecha), venc = x.tipo === 'venc' ? P.vencimientos.find(v => `venc:${v.id}` === x.clave) : null
          return (
            <div key={x.clave} className="fp-fila" style={{ display:'flex', gap:10, alignItems:'center', padding:'10px 0', borderTop:'1px solid var(--border)', opacity: x.pagado ? 0.5 : 1 }}>
              <div style={{ width:40, textAlign:'center', flexShrink:0 }}>
                <div style={{ fontSize:16, fontWeight:900, color: n < 0 && !x.pagado ? 'var(--red)' : 'var(--text)' }}>{new Date(x.fecha + 'T12:00:00').getDate()}</div>
                <div style={{ fontSize:10, color:'var(--text3)', textTransform:'uppercase' }}>{new Date(x.fecha + 'T12:00:00').toLocaleDateString('es-CO', { month:'short' })}</div>
              </div>
              <div style={{ flex:1, minWidth:0, cursor: venc ? 'pointer' : 'default' }} onClick={() => venc && setEditar(venc)}>
                <div style={{ fontSize:13.5, fontWeight:700, color:'var(--text)' }}>{x.icono} {x.nombre}{x.monto ? ` · ${cop(x.monto)}` : ''}</div>
                <div style={{ fontSize:11.5, color:'var(--text3)' }}>{x.pagado ? '✓ Pagado' : cuando(n)} · cada {x.dia} del mes{x.detalle ? ` · ${x.detalle}` : ''}</div>
              </div>
              {x.tipo !== 'fijo' && <button type="button" onClick={() => P.marcar(x, !x.pagado)} className="btn" style={{ width:'auto', fontSize:11.5, padding:'5px 10px' }}>{x.pagado ? 'Deshacer' : '✓ Pagué'}</button>}
            </div>
          )
        })}
      </div>
      {editar && <ModalVencimiento v0={editar} onCerrar={() => setEditar(null)} onListo={() => { setEditar(null); P.recargar() }} />}
    </div>
  )
}

function ModalVencimiento({ v0, onCerrar, onListo }) {
  const nuevo = !v0.id
  const [f, setF] = useState({ nombre: v0.nombre || '', dia: String(v0.dia ?? ''), monto: String(v0.monto ?? ''), tipo: v0.tipo || 'servicio', notas: v0.notas || '', activo: v0.activo ?? true })
  const [error, setError] = useState('')
  const set = k => e => setF(p => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const guardar = async () => {
    const dia = Math.min(31, Math.max(1, Number(f.dia) || 0))
    if (!f.nombre.trim() || !Number(f.dia)) return setError('Pon el nombre y el día del mes.')
    const fila = { nombre: f.nombre.trim(), dia, monto: Number(String(f.monto).replace(/\D/g, '')) || null, tipo: f.tipo, notas: f.notas.trim() || null, activo: f.activo }
    const r = nuevo ? await supabase.from('my_space_vencimientos').insert(fila) : await supabase.from('my_space_vencimientos').update(fila).eq('id', v0.id)
    if (r.error) return setError(r.error.message)
    onListo()
  }
  const borrar = async () => { await supabase.from('my_space_vencimientos').delete().eq('id', v0.id); onListo() }
  return (
    <div onClick={onCerrar} style={{ position:'fixed', inset:0, zIndex:80, background:'rgba(0,0,0,0.65)', display:'flex', alignItems:'center', justifyContent:'center', padding:12 }}>
      <div onClick={e => e.stopPropagation()} className="panel" style={{ width:'100%', maxWidth:460 }}>
        <div style={{ fontSize:16, fontWeight:800, color:'var(--text)', marginBottom:12 }}>{nuevo ? 'Nuevo vencimiento' : v0.nombre}</div>
        <div style={{ marginBottom:12 }}><Etq>Qué es</Etq><input id="fv-nombre" value={f.nombre} onChange={set('nombre')} placeholder="Air-e, Triple A, acuerdo Solventa, cuota QNT" style={iStyle} /></div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:12 }}>
          <div><Etq>Día del mes</Etq><input id="fv-dia" inputMode="numeric" value={f.dia} onChange={set('dia')} placeholder="15" style={iStyle} /></div>
          <div><Etq>Monto aprox. (opcional)</Etq><input id="fv-monto" inputMode="numeric" value={f.monto} onChange={set('monto')} style={iStyle} /></div>
        </div>
        <div style={{ marginBottom:12 }}><Etq>Tipo</Etq><select id="fv-tipo" value={f.tipo} onChange={set('tipo')} style={iStyle}>{Object.entries(TIPOS_VENC).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div style={{ marginBottom:12 }}><Etq>Nota</Etq><input value={f.notas} onChange={set('notas')} placeholder="Pagar por PSE · referencia 123" style={iStyle} /></div>
        {!nuevo && <label style={{ display:'flex', gap:8, alignItems:'center', fontSize:13, color:'var(--text2)', marginBottom:12 }}><input type="checkbox" checked={f.activo} onChange={set('activo')} /> Activo</label>}
        {error && <div style={{ fontSize:12.5, color:'var(--red)', marginBottom:10 }}>{error}</div>}
        <div style={{ display:'flex', gap:8 }}>
          <button id="fv-guardar" type="button" className="btn-gold" onClick={guardar}>Guardar</button>
          {!nuevo && <button type="button" className="btn" onClick={borrar} style={{ color:'var(--red)', width:'auto' }}>Borrar</button>}
          <button type="button" className="btn" onClick={onCerrar} style={{ width:'auto' }}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}
