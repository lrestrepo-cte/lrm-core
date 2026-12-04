// @ts-nocheck
// LRM Trade Consulting · La meta del año (2027)
// Equipos: 20 clientes que traigan 10 unidades al mes (celulares, tablets, computadores) dejando mínimo $50.000 por unidad.
// Perfumes: Andrés 1.000 lb al mes + 3 clientes de 500 lb al mes.
// Utilidad: $15 M al mes para ganar el año; $30 M al mes es el sueño.
// Todo se lee de las cargas y de Caja: no hay que anotar nada a mano.
import { useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'

const cop = n => (n < 0 ? '−' : '') + '$' + Math.round(Math.abs(n || 0)).toLocaleString('es-CO')
const millones = n => (n < 0 ? '−' : '') + '$' + (Math.abs(n || 0) / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' M'
const fmt = (v, d = 0) => Number(v || 0).toLocaleString('es-CO', { maximumFractionDigits: d })
const num = v => Number(v || 0)
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const iStyle = { width:'100%', padding:'8px 10px', borderRadius:8, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontSize:13, fontFamily:'inherit', outline:'none', marginTop:4 }

export const EQUIPOS = ['Celulares', 'Tablets', 'Computadores']
export const META_2027_BASE = {
  anio: 2027, utilidad: 15000000, sueno: 30000000,
  eq_clientes: 20, eq_unidades: 10, eq_min: 50000,
  andres_id: '', andres_lb: 1000, pf_clientes: 3, pf_lb: 500,
}

// Cómo va un mes contra la meta
export function avanceMeta(mes, B, cfg, utilidadMes) {
  const { movs, cargas, clientes } = B
  const porCarga = {}
  movs.forEach(m => {
    if (!m.carga_id) return
    const x = (porCarga[m.carga_id] ||= { cobro:0, costo:0 })
    if (m.tipo === 'cobro_cliente') x.cobro += num(m.monto)
    if (m.tipo === 'costo_proveedor') x.costo += num(m.monto)
  })
  const delMes = cargas.filter(c => (c.fecha_recibo || '').startsWith(mes))
  const nombre = id => clientes.find(c => c.id === id)?.nombre || 'Sin cliente'

  // Equipos, por cliente
  const eq = {}
  delMes.filter(c => EQUIPOS.includes(c.categoria)).forEach(c => {
    const k = c.cliente_id || 'x', u = num(c.unidades) || num(c.piezas) || 0, pc = porCarga[c.id] || { cobro:0, costo:0 }
    const x = (eq[k] ||= { id:k, nombre: nombre(c.cliente_id), unidades:0, utilidad:0 })
    x.unidades += u; x.utilidad += pc.cobro - pc.costo
  })
  const eqClientes = Object.values(eq).map(x => ({ ...x, porUnidad: x.unidades ? x.utilidad / x.unidades : 0 }))
    .map(x => ({ ...x, cumple: x.unidades >= cfg.eq_unidades && x.porUnidad >= cfg.eq_min })).sort((a, b) => b.unidades - a.unidades)
  const eqUnidades = eqClientes.reduce((s, x) => s + x.unidades, 0)
  const eqUtilidad = eqClientes.reduce((s, x) => s + x.utilidad, 0)

  // Perfumes, por cliente (libras reales)
  const pf = {}
  delMes.filter(c => c.categoria === 'Perfumes').forEach(c => {
    const k = c.cliente_id || 'x'
    const x = (pf[k] ||= { id:k, nombre: nombre(c.cliente_id), lb:0, utilidad:0 })
    const pc = porCarga[c.id] || { cobro:0, costo:0 }
    x.lb += num(c.libras); x.utilidad += pc.cobro - pc.costo
  })
  const andres = pf[cfg.andres_id] || { lb:0, utilidad:0 }
  const pfOtros = Object.values(pf).filter(x => x.id !== cfg.andres_id).map(x => ({ ...x, cumple: x.lb >= cfg.pf_lb })).sort((a, b) => b.lb - a.lb)
  const pfLb = Object.values(pf).reduce((s, x) => s + x.lb, 0)
  const pfUtilidad = Object.values(pf).reduce((s, x) => s + x.utilidad, 0)

  return {
    utilidad: utilidadMes,
    eq: { clientes: eqClientes, activos: eqClientes.filter(x => x.id !== 'x').length, cumplen: eqClientes.filter(x => x.cumple && x.id !== 'x').length, unidades: eqUnidades, utilidad: eqUtilidad, porUnidad: eqUnidades ? eqUtilidad / eqUnidades : 0 },
    pf: { andres, otros: pfOtros, cumplen: pfOtros.filter(x => x.cumple && x.id !== 'x').length, lb: pfLb, utilidad: pfUtilidad },
  }
}

function Barra({ l, v, meta, f, nota }) {
  const p = meta ? Math.min(100, v / meta * 100) : 0
  return (
    <div className="m27-barra">
      <div style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:12.5 }}><span style={{ color:'var(--text2)' }}>{l}</span><b style={{ color: p >= 100 ? 'var(--green)' : 'var(--text)' }}>{meta ? fmt(v / meta * 100) + '%' : '—'}</b></div>
      <div style={{ height:8, borderRadius:4, background:'rgba(255,255,255,0.07)', margin:'5px 0', overflow:'hidden' }}><div style={{ width:`${Math.max(0, p)}%`, height:'100%', borderRadius:4, background: p >= 100 ? 'var(--green)' : 'var(--gold)' }} /></div>
      <div style={{ fontSize:11, color:'var(--text3)' }}>{f(v)} de {f(meta)}{p < 100 ? ` · faltan ${f(meta - v)}` : ' · ✓ cumplida'}{nota ? ` · ${nota}` : ''}</div>
    </div>
  )
}

export default function Meta2027({ B, mes, cfgGuardada, utilidadDe }) {
  const [cfg, setCfg] = useState({ ...META_2027_BASE, ...(cfgGuardada || {}) })
  const [editar, setEditar] = useState(false)
  const [borrador, setBorrador] = useState(cfg)
  const anio = Number(cfg.anio) || 2027
  const C = useMemo(() => Object.fromEntries(Object.entries(cfg).map(([k, v]) => [k, k === 'andres_id' ? v : num(v)])), [cfg])
  const A = useMemo(() => avanceMeta(mes, B, C, utilidadDe(mes)), [B, mes, C, utilidadDe])

  // El año mes a mes
  const hoy = new Date().toISOString().slice(0, 7)
  const anioMeses = useMemo(() => Array.from({ length: 12 }, (_, i) => { const m = `${anio}-${String(i + 1).padStart(2, '0')}`; return { m, utilidad: m <= hoy ? utilidadDe(m) : null } }), [anio, utilidadDe, hoy])
  const corridos = anioMeses.filter(x => x.utilidad != null)
  const acumulado = corridos.reduce((s, x) => s + x.utilidad, 0)
  const ritmo = corridos.length ? acumulado / corridos.length : 0
  const metaAnio = C.utilidad * 12
  const maxBar = Math.max(C.sueno, ...anioMeses.map(x => Math.abs(x.utilidad || 0)), 1)
  const eqMetaUtil = C.eq_clientes * C.eq_unidades * C.eq_min
  const pfMetaLb = C.andres_lb + C.pf_clientes * C.pf_lb
  const clientesPf = B.clientes.filter(c => String(c.nicho || '').includes('Perfumes') || B.cargas.some(k => k.cliente_id === c.id && k.categoria === 'Perfumes'))

  const guardar = async () => {
    const limpio = Object.fromEntries(Object.entries(borrador).map(([k, v]) => [k, k === 'andres_id' ? v : num(String(v).replace(/\./g, '').replace(',', '.'))]))
    await supabase.from('lrm_ajustes').upsert({ clave:'meta_2027', valor: JSON.stringify(limpio) })
    setCfg(limpio); setEditar(false)
  }
  const Campo = ({ k, l }) => <div><div style={{ fontSize:11, color:'var(--text3)' }}>{l}</div><input id={`m27-${k}`} inputMode="numeric" value={borrador[k] ?? ''} onChange={e => setBorrador(p => ({ ...p, [k]: e.target.value }))} style={iStyle} /></div>
  const fuera = !mes.startsWith(String(anio))

  return (
    <div className="panel" id="meta-2027">
      <div style={{ display:'flex', justifyContent:'space-between', gap:10, marginBottom:12, alignItems:'baseline', flexWrap:'wrap' }}>
        <div style={{ fontSize:11, letterSpacing:2, fontWeight:700, color:'var(--text3)' }}>🏆 META {anio}</div>
        <button id="m27-editar" onClick={() => { setBorrador(cfg); setEditar(e => !e) }} className="btn" style={{ width:'auto', fontSize:11, padding:'3px 10px' }}>{editar ? 'Cancelar' : '⚙ Ajustar meta'}</button>
      </div>

      {editar ? (
        <>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(160px, 100%), 1fr))', gap:10 }}>
            {Campo({ k:'anio', l:'Año' })}
            {Campo({ k:'utilidad', l:'Utilidad al mes para ganar el año ($)' })}
            {Campo({ k:'sueno', l:'Utilidad soñada al mes ($)' })}
            {Campo({ k:'eq_clientes', l:'Clientes de equipos' })}
            {Campo({ k:'eq_unidades', l:'Unidades al mes por cliente' })}
            {Campo({ k:'eq_min', l:'Ganancia mínima por unidad ($)' })}
            <div><div style={{ fontSize:11, color:'var(--text3)' }}>Cliente ancla de perfumes</div>
              <select id="m27-andres_id" value={borrador.andres_id || ''} onChange={e => setBorrador(p => ({ ...p, andres_id: e.target.value }))} style={iStyle}>
                <option value="">— Elige —</option>{(clientesPf.length ? clientesPf : B.clientes).map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select></div>
            {Campo({ k:'andres_lb', l:'Libras al mes del cliente ancla' })}
            {Campo({ k:'pf_clientes', l:'Otros clientes de perfumes' })}
            {Campo({ k:'pf_lb', l:'Libras al mes por cliente' })}
          </div>
          <button id="m27-guardar" onClick={guardar} className="btn-green" style={{ marginTop:12 }}>Guardar meta</button>
        </>
      ) : (
        <>
          {fuera && <div style={{ fontSize:11.5, color:'#E8A23A', marginBottom:10 }}>Estás viendo un mes fuera de {anio}: sirve de práctica para ver cómo vas contra la meta.</div>}

          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(250px, 100%), 1fr))', gap:14, marginBottom:16 }}>
            <Barra l="Utilidad del mes · para ganar el año" v={A.utilidad} meta={C.utilidad} f={millones} />
            <Barra l="Utilidad del mes · el sueño" v={A.utilidad} meta={C.sueno} f={millones} />
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap:14 }}>
            <div style={{ padding:'12px 14px', borderRadius:10, background:'var(--bg4)' }}>
              <div style={{ fontSize:13, fontWeight:700, color:'var(--text)', marginBottom:10 }}>📱 Equipos <span style={{ fontWeight:400, fontSize:11, color:'var(--text3)' }}>celulares, tablets, computadores</span></div>
              <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                <Barra l={`Clientes con ${C.eq_unidades}+ unidades y ${cop(C.eq_min)}+ por unidad`} v={A.eq.cumplen} meta={C.eq_clientes} f={v => fmt(v)} nota={`${A.eq.activos} trajeron equipos`} />
                <Barra l="Unidades del mes" v={A.eq.unidades} meta={C.eq_clientes * C.eq_unidades} f={v => fmt(v)} nota={A.eq.unidades ? `ganas ${cop(A.eq.porUnidad)} por unidad` : ''} />
                <Barra l="Utilidad de equipos" v={A.eq.utilidad} meta={eqMetaUtil} f={millones} />
              </div>
              {A.eq.clientes.length > 0 && (
                <div style={{ marginTop:10 }}>
                  {A.eq.clientes.slice(0, 8).map(x => (
                    <div key={x.id} className="m27-cli" style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:12, padding:'5px 0', borderTop:'1px solid var(--border)' }}>
                      <span style={{ color:'var(--text2)' }}>{x.cumple ? '✓ ' : ''}{x.nombre}</span>
                      <span style={{ color: x.cumple ? 'var(--green)' : 'var(--text3)', whiteSpace:'nowrap' }}>{fmt(x.unidades)} u · {cop(x.porUnidad)}/u</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ padding:'12px 14px', borderRadius:10, background:'var(--bg4)' }}>
              <div style={{ fontSize:13, fontWeight:700, color:'var(--text)', marginBottom:10 }}>🧴 Perfumes <span style={{ fontWeight:400, fontSize:11, color:'var(--text3)' }}>libras reales del mes</span></div>
              <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                {C.andres_id
                  ? <Barra l={B.clientes.find(c => c.id === C.andres_id)?.nombre || 'Cliente ancla'} v={A.pf.andres.lb} meta={C.andres_lb} f={v => fmt(v) + ' lb'} />
                  : <div style={{ fontSize:11.5, color:'var(--text3)' }}>Elige tu cliente ancla de perfumes en ⚙ Ajustar meta.</div>}
                <Barra l={`Clientes con ${fmt(C.pf_lb)}+ lb`} v={A.pf.cumplen} meta={C.pf_clientes} f={v => fmt(v)} nota={`${A.pf.otros.filter(x => x.id !== 'x').length} trajeron perfumes`} />
                <Barra l="Libras totales del mes" v={A.pf.lb} meta={pfMetaLb} f={v => fmt(v) + ' lb'} nota={A.pf.utilidad ? `utilidad ${millones(A.pf.utilidad)}` : ''} />
              </div>
              {A.pf.otros.length > 0 && (
                <div style={{ marginTop:10 }}>
                  {A.pf.otros.slice(0, 8).map(x => (
                    <div key={x.id} className="m27-cli" style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:12, padding:'5px 0', borderTop:'1px solid var(--border)' }}>
                      <span style={{ color:'var(--text2)' }}>{x.cumple ? '✓ ' : ''}{x.nombre}</span>
                      <span style={{ color: x.cumple ? 'var(--green)' : 'var(--text3)', whiteSpace:'nowrap' }}>{fmt(x.lb)} lb · {millones(x.utilidad)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div style={{ marginTop:16 }}>
            <div style={{ display:'flex', justifyContent:'space-between', gap:10, flexWrap:'wrap', fontSize:12, color:'var(--text2)', marginBottom:8 }}>
              <span><b style={{ color:'var(--text)' }}>Utilidad {anio}</b> · acumulado <b id="m27-acumulado" style={{ color: acumulado >= 0 ? 'var(--green)' : 'var(--red)' }}>{millones(acumulado)}</b> de {millones(metaAnio)}</span>
              <span>{corridos.length ? <>Ritmo: <b style={{ color: ritmo >= C.utilidad ? 'var(--green)' : '#E8A23A' }}>{millones(ritmo)}/mes</b> · a este ritmo cierras en <b>{millones(ritmo * 12)}</b></> : `El año empieza en enero de ${anio}`}</span>
            </div>
            <div style={{ position:'relative', display:'flex', alignItems:'flex-end', gap:6, height:110, borderBottom:'1px solid var(--border2)' }}>
              <div title={`Meta: ${millones(C.utilidad)} al mes`} style={{ position:'absolute', left:0, right:0, bottom: C.utilidad / maxBar * 104, borderTop:'1px dashed var(--gold)', opacity:0.7 }} />
              {anioMeses.map(x => {
                const v = x.utilidad, h = v == null ? 0 : Math.max(2, Math.abs(v) / maxBar * 104)
                return (
                  <div key={x.m} title={v == null ? `${x.m}: aún no` : `${x.m}: ${cop(v)}`} style={{ flex:1, display:'flex', justifyContent:'center', alignItems:'flex-end', height:'100%' }}>
                    <div style={{ width:'100%', maxWidth:26, height:h, borderRadius:'4px 4px 0 0', background: v == null ? 'transparent' : v < 0 ? 'var(--red)' : v >= C.utilidad ? 'var(--green)' : 'var(--gold)', opacity: x.m === mes ? 1 : 0.6 }} />
                  </div>
                )
              })}
            </div>
            <div style={{ display:'flex', gap:6, marginTop:4 }}>{anioMeses.map(x => <div key={x.m} style={{ flex:1, textAlign:'center', fontSize:10, color: x.m === mes ? 'var(--text)' : 'var(--text3)' }}>{MESES[Number(x.m.slice(5)) - 1]}</div>)}</div>
            <div style={{ fontSize:10.5, color:'var(--text4)', marginTop:6 }}>Línea punteada: {millones(C.utilidad)} al mes. Verde = mes cumplido.</div>
          </div>
        </>
      )}
    </div>
  )
}

