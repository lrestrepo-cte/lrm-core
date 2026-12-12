// ─── Área Lucía ───────────────────────────────────────────────────────────────
// Colegio, salud, gastos, fechas importantes, llevarla y recogerla, los momentos
// juntos y tu gente (papá, mamá, hermano, terapia).
// Los gastos salen de Plata → Gastos (persona "Lucía"); aquí solo se resumen.
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

const MORADO = '#B57BFF'
const cop = n => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO')
const iStyle = { width:'100%', padding:'9px 11px', borderRadius:9, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontSize:14, fontFamily:'inherit', outline:'none', boxSizing:'border-box' }
const hoyISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10) }
const LETRAS = ['D', 'L', 'M', 'X', 'J', 'V', 'S']           // getDay(): 0 = domingo
const NOMBRE_DIA = { L:'Lun', M:'Mar', X:'Mié', J:'Jue', V:'Vie', S:'Sáb', D:'Dom' }
const TIPOS = {
  llevar:    { l:'Llevarla',   e:'🚗' },
  recoger:   { l:'Recogerla',  e:'🏠' },
  colegio:   { l:'Colegio',    e:'🎒' },
  salud:     { l:'Salud',      e:'🩺' },
  cumple:    { l:'Cumpleaños', e:'🎂' },
  actividad: { l:'Actividad',  e:'⚽' },
  otro:      { l:'Otro',       e:'📌' },
}
const MOMENTOS = { juntos:'💛 Juntos', logro:'🌟 Logro de ella', conversacion:'💬 Conversación', otro:'📌 Otro' }
const RELACION = { papa:'👨 Papá', mama:'👩 Mamá', hermano:'🧑 Hermano', terapia:'🧠 Terapia', otro:'👤 Otro' }

const fechaLarga = iso => new Date(iso + 'T12:00:00').toLocaleDateString('es-CO', { weekday:'short', day:'numeric', month:'short' })
const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000)
const sumarDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }

// Los próximos días: la rutina (L-M-X…) + lo que tiene fecha. Los cumpleaños se repiten cada año.
export function proximos(agenda, desde, cuantos = 7) {
  const out = []
  for (let i = 0; i < cuantos; i++) {
    const f = sumarDias(desde, i), letra = LETRAS[new Date(f + 'T12:00:00').getDay()]
    agenda.filter(a => a.activo && a.dias && a.dias.includes(letra)).forEach(a => out.push({ ...a, cuando: f }))
    agenda.filter(a => a.activo && a.fecha && !a.hecho && (a.tipo === 'cumple' ? a.fecha.slice(5) === f.slice(5) : a.fecha === f)).forEach(a => out.push({ ...a, cuando: f }))
  }
  return out.sort((a, b) => a.cuando.localeCompare(b.cuando) || String(a.hora || '').localeCompare(String(b.hora || '')))
}

function Tarjeta({ titulo, children, extra }) {
  return (
    <div className="panel" style={{ padding:16, marginBottom:12 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
        <div style={{ fontSize:11, letterSpacing:1.5, fontWeight:800, color:'var(--text3)', textTransform:'uppercase' }}>{titulo}</div>
        {extra}
      </div>
      {children}
    </div>
  )
}

const Vacio = ({ t }) => <div style={{ fontSize:13, color:'var(--text4)', padding:'6px 0' }}>{t}</div>

export default function Lucia() {
  const [tab, setTab] = useState('hoy')
  const [agenda, setAgenda] = useState([])
  const [momentos, setMomentos] = useState([])
  const [gente, setGente] = useState([])
  const [gastos, setGastos] = useState([])
  const [falta, setFalta] = useState(false)
  const hoy = hoyISO(), mes = hoy.slice(0, 7)

  const cargar = async () => {
    const [a, m, g, gs] = await Promise.all([
      supabase.from('my_space_lucia_agenda').select('*').order('created_at'),
      supabase.from('my_space_lucia_momentos').select('*').order('fecha', { ascending:false }).limit(200),
      supabase.from('my_space_gente').select('*').eq('activo', true).order('orden'),
      supabase.from('my_space_gastos_v2').select('fecha,monto,categoria,descripcion').eq('persona', 'Lucía').gte('fecha', `${mes}-01`).lte('fecha', `${mes}-31`),
    ])
    setFalta(!!(a.error || m.error || g.error))
    setAgenda(a.data || []); setMomentos(m.data || []); setGente(g.data || []); setGastos(gs.data || [])
  }
  useEffect(() => { cargar() }, [])

  if (falta) return <div className="panel" style={{ padding:22, color:'var(--text2)' }}>Falta correr el <b>SQL 40</b> en Supabase para activar el área de Lucía.</div>

  const TABS = [['hoy', 'Esta semana'], ['agenda', 'Agenda'], ['gastos', 'Gastos'], ['momentos', 'Momentos'], ['gente', 'Mi gente']]
  return (
    <div>
      <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:14 }}>
        {TABS.map(([id, l]) => <div key={id} id={`lucia-${id}`} className={`sub-nav-item${tab === id ? ' active' : ''}`} onClick={() => setTab(id)}>{l}</div>)}
      </div>
      {tab === 'hoy' && <Semana agenda={agenda} momentos={momentos} gente={gente} gastos={gastos} hoy={hoy} irA={setTab} recargar={cargar} />}
      {tab === 'agenda' && <Agenda agenda={agenda} recargar={cargar} />}
      {tab === 'gastos' && <Gastos gastos={gastos} mes={mes} />}
      {tab === 'momentos' && <Momentos momentos={momentos} hoy={hoy} recargar={cargar} />}
      {tab === 'gente' && <Gente gente={gente} hoy={hoy} recargar={cargar} />}
    </div>
  )
}

// ─── Esta semana ──────────────────────────────────────────────────────────────
function Semana({ agenda, momentos, gente, gastos, hoy, irA, recargar }) {
  const lista = proximos(agenda, hoy, 7)
  const ultimo = momentos[0]
  const hace = ultimo ? diasEntre(ultimo.fecha, hoy) : null
  const pendientes = gente.filter(p => !p.ultimo || diasEntre(p.ultimo, hoy) >= p.cada_dias)
  const totalMes = gastos.reduce((t, g) => t + Number(g.monto || 0), 0)
  const contacto = async (p) => { await supabase.from('my_space_gente').update({ ultimo: hoy }).eq('id', p.id); recargar() }

  return (
    <div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(170px, 1fr))', gap:10, marginBottom:12 }}>
        <div className="panel" style={{ padding:14, cursor:'pointer' }} onClick={() => irA('momentos')}>
          <div style={{ fontSize:11, color:'var(--text3)' }}>Último momento juntos</div>
          <div style={{ fontSize:22, fontWeight:800, color: hace == null || hace > 7 ? '#E8A23A' : MORADO }}>{hace == null ? '—' : hace === 0 ? 'Hoy' : `Hace ${hace} día${hace === 1 ? '' : 's'}`}</div>
          <div style={{ fontSize:11.5, color:'var(--text4)' }}>{ultimo ? ultimo.titulo : 'Anota el primero'}</div>
        </div>
        <div className="panel" style={{ padding:14, cursor:'pointer' }} onClick={() => irA('gastos')}>
          <div style={{ fontSize:11, color:'var(--text3)' }}>Gastos de Lucía este mes</div>
          <div style={{ fontSize:22, fontWeight:800, color:'var(--text)' }}>{cop(totalMes)}</div>
          <div style={{ fontSize:11.5, color:'var(--text4)' }}>{gastos.length} registros</div>
        </div>
        <div className="panel" style={{ padding:14, cursor:'pointer' }} onClick={() => irA('gente')}>
          <div style={{ fontSize:11, color:'var(--text3)' }}>Tu gente</div>
          <div style={{ fontSize:22, fontWeight:800, color: pendientes.length ? '#E8A23A' : 'var(--green)' }}>{pendientes.length ? `${pendientes.length} por llamar` : 'Al día'}</div>
          <div style={{ fontSize:11.5, color:'var(--text4)' }}>{pendientes.map(p => p.nombre).join(', ') || 'Bien ahí'}</div>
        </div>
      </div>

      <Tarjeta titulo="Los próximos 7 días" extra={<button className="btn" style={{ padding:'4px 10px', fontSize:11 }} onClick={() => irA('agenda')}>+ Agregar</button>}>
        {!lista.length && <Vacio t="Nada en la agenda. Agrega cuándo la llevas y la recoges, citas, reuniones del colegio y cumpleaños." />}
        {lista.map((a, i) => (
          <div key={a.id + a.cuando + i} style={{ display:'flex', gap:10, alignItems:'center', padding:'8px 0', borderBottom:'0.5px solid var(--border)', opacity: a.cuando === hoy ? 1 : 0.85 }}>
            <div style={{ width:96, whiteSpace:'nowrap', fontSize:12, color: a.cuando === hoy ? MORADO : 'var(--text3)', fontWeight: a.cuando === hoy ? 800 : 500 }}>{a.cuando === hoy ? 'Hoy' : fechaLarga(a.cuando)}</div>
            <div style={{ fontSize:18 }}>{TIPOS[a.tipo]?.e}</div>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:14, color:'var(--text)' }}>{a.titulo}</div>
              {a.notas && <div style={{ fontSize:11.5, color:'var(--text4)' }}>{a.notas}</div>}
            </div>
            <div style={{ fontSize:12, color:'var(--text3)' }}>{a.hora}</div>
          </div>
        ))}
      </Tarjeta>

      {pendientes.length > 0 && (
        <Tarjeta titulo="Toca llamar o ir">
          {pendientes.map(p => (
            <div key={p.id} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'7px 0', borderBottom:'0.5px solid var(--border)' }}>
              <div><div style={{ fontSize:14, color:'var(--text)' }}>{p.nombre}</div><div style={{ fontSize:11.5, color:'var(--text4)' }}>{p.ultimo ? `Última vez: hace ${diasEntre(p.ultimo, hoy)} días` : 'Sin registro'} · cada {p.cada_dias} días</div></div>
              <button className="btn" style={{ padding:'5px 10px', fontSize:11.5 }} onClick={() => contacto(p)}>✓ Hoy</button>
            </div>
          ))}
        </Tarjeta>
      )}
    </div>
  )
}

// ─── Agenda ───────────────────────────────────────────────────────────────────
function Agenda({ agenda, recargar }) {
  const vacio = { tipo:'llevar', titulo:'', modo:'rutina', dias:'LMXJV', fecha:'', hora:'', notas:'' }
  const [f, setF] = useState(vacio)
  const [error, setError] = useState('')
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const toggleDia = l => set('dias', f.dias.includes(l) ? f.dias.replace(l, '') : 'LMXJVSD'.split('').filter(x => (f.dias + l).includes(x)).join(''))

  const guardar = async () => {
    setError('')
    const titulo = f.titulo.trim() || TIPOS[f.tipo].l
    if (f.modo === 'rutina' && !f.dias) return setError('Escoge al menos un día.')
    if (f.modo === 'fecha' && !f.fecha) return setError('Pon la fecha.')
    const { error } = await supabase.from('my_space_lucia_agenda').insert({
      tipo: f.tipo, titulo, hora: f.hora.trim() || null, notas: f.notas.trim() || null, activo: true, hecho: false,
      dias: f.modo === 'rutina' ? f.dias : null, fecha: f.modo === 'fecha' ? f.fecha : null,
    })
    if (error) return setError('No se guardó: ' + error.message)
    setF(vacio); recargar()
  }
  const quitar = async (a) => { await supabase.from('my_space_lucia_agenda').update({ activo:false }).eq('id', a.id); recargar() }
  const hecho = async (a) => { await supabase.from('my_space_lucia_agenda').update({ hecho: !a.hecho }).eq('id', a.id); recargar() }

  const rutina = agenda.filter(a => a.activo && a.dias)
  const fechas = agenda.filter(a => a.activo && a.fecha).sort((a, b) => a.fecha.localeCompare(b.fecha))

  return (
    <div>
      <Tarjeta titulo="Agregar">
        <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:10 }}>
          {Object.entries(TIPOS).map(([k, t]) => (
            <button key={k} onClick={() => { set('tipo', k); set('modo', k === 'llevar' || k === 'recoger' ? 'rutina' : 'fecha') }} className="btn"
              style={{ padding:'6px 10px', fontSize:12, background: f.tipo === k ? `${MORADO}26` : undefined, borderColor: f.tipo === k ? MORADO : undefined, color: f.tipo === k ? MORADO : undefined }}>{t.e} {t.l}</button>
          ))}
        </div>
        <input id="lucia-titulo" value={f.titulo} onChange={e => set('titulo', e.target.value)} placeholder={`Ej: ${f.tipo === 'salud' ? 'Control con la pediatra' : f.tipo === 'colegio' ? 'Reunión de padres' : f.tipo === 'cumple' ? 'Cumpleaños de Lucía' : TIPOS[f.tipo].l + ' al colegio'}`} style={{ ...iStyle, marginBottom:8 }} />
        <div style={{ display:'flex', gap:6, marginBottom:8 }}>
          {[['rutina', 'Cada semana'], ['fecha', 'Una fecha']].map(([m, l]) => (
            <button key={m} onClick={() => set('modo', m)} className="btn" style={{ flex:1, padding:'6px 0', fontSize:12, background: f.modo === m ? `${MORADO}26` : undefined, color: f.modo === m ? MORADO : undefined }}>{l}</button>
          ))}
        </div>
        {f.modo === 'rutina'
          ? <div style={{ display:'flex', gap:5, marginBottom:8 }}>{'LMXJVSD'.split('').map(l => (
              <button key={l} onClick={() => toggleDia(l)} className="btn" style={{ flex:1, padding:'7px 0', fontSize:12, background: f.dias.includes(l) ? `${MORADO}33` : undefined, color: f.dias.includes(l) ? MORADO : 'var(--text3)' }}>{NOMBRE_DIA[l]}</button>))}</div>
          : <input id="lucia-fecha" type="date" value={f.fecha} onChange={e => set('fecha', e.target.value)} style={{ ...iStyle, marginBottom:8 }} />}
        <div style={{ display:'flex', gap:8 }}>
          <input value={f.hora} onChange={e => set('hora', e.target.value)} placeholder="Hora (7:00 am)" style={{ ...iStyle, flex:'0 0 130px' }} />
          <input value={f.notas} onChange={e => set('notas', e.target.value)} placeholder="Notas (opcional)" style={iStyle} />
        </div>
        {error && <div style={{ color:'var(--red)', fontSize:12, marginTop:8 }}>{error}</div>}
        <button id="lucia-guardar" onClick={guardar} className="btn-gold" style={{ width:'100%', marginTop:10, padding:'10px 0' }}>Guardar</button>
      </Tarjeta>

      <Tarjeta titulo="Rutina de la semana">
        {!rutina.length && <Vacio t="Aún no hay rutina. Ej.: Llevarla al colegio, Lun a Vie, 6:30 am." />}
        {rutina.map(a => (
          <div key={a.id} style={{ display:'flex', gap:10, alignItems:'center', padding:'7px 0', borderBottom:'0.5px solid var(--border)' }}>
            <div style={{ fontSize:18 }}>{TIPOS[a.tipo]?.e}</div>
            <div style={{ flex:1 }}><div style={{ fontSize:14, color:'var(--text)' }}>{a.titulo}</div><div style={{ fontSize:11.5, color:'var(--text4)' }}>{a.dias.split('').map(l => NOMBRE_DIA[l]).join(' · ')}{a.hora ? ` · ${a.hora}` : ''}</div></div>
            <button onClick={() => quitar(a)} style={{ background:'none', border:'none', color:'var(--text4)', cursor:'pointer' }}>×</button>
          </div>
        ))}
      </Tarjeta>

      <Tarjeta titulo="Fechas importantes">
        {!fechas.length && <Vacio t="Citas médicas, reuniones del colegio, vacunas, cumpleaños…" />}
        {fechas.map(a => (
          <div key={a.id} style={{ display:'flex', gap:10, alignItems:'center', padding:'7px 0', borderBottom:'0.5px solid var(--border)', opacity: a.hecho ? 0.5 : 1 }}>
            <div style={{ fontSize:18 }}>{TIPOS[a.tipo]?.e}</div>
            <div style={{ flex:1 }}><div style={{ fontSize:14, color:'var(--text)', textDecoration: a.hecho ? 'line-through' : 'none' }}>{a.titulo}</div><div style={{ fontSize:11.5, color:'var(--text4)' }}>{fechaLarga(a.fecha)}{a.tipo === 'cumple' ? ' · cada año' : ''}{a.hora ? ` · ${a.hora}` : ''}{a.notas ? ` · ${a.notas}` : ''}</div></div>
            {a.tipo !== 'cumple' && <button onClick={() => hecho(a)} className="btn" style={{ padding:'4px 9px', fontSize:11 }}>{a.hecho ? 'Deshacer' : '✓ Listo'}</button>}
            <button onClick={() => quitar(a)} style={{ background:'none', border:'none', color:'var(--text4)', cursor:'pointer' }}>×</button>
          </div>
        ))}
      </Tarjeta>
    </div>
  )
}

// ─── Gastos (resumen; se registran en Plata) ──────────────────────────────────
function Gastos({ gastos, mes }) {
  const total = gastos.reduce((t, g) => t + Number(g.monto || 0), 0)
  const porCat = Object.entries(gastos.reduce((o, g) => ({ ...o, [g.categoria || 'Otro']: (o[g.categoria || 'Otro'] || 0) + Number(g.monto || 0) }), {})).sort((a, b) => b[1] - a[1])
  const nombreMes = new Date(mes + '-15').toLocaleDateString('es-CO', { month:'long', year:'numeric' })
  return (
    <Tarjeta titulo={`Gastos de Lucía · ${nombreMes}`}>
      <div style={{ fontSize:26, fontWeight:800, color:'var(--text)', marginBottom:10 }}>{cop(total)}</div>
      {!porCat.length && <Vacio t="Sin gastos este mes." />}
      {porCat.map(([c, v]) => (
        <div key={c} style={{ marginBottom:8 }}>
          <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'var(--text2)' }}>{c}</span><span style={{ color:'var(--text)' }}>{cop(v)}</span></div>
          <div style={{ height:5, borderRadius:3, background:'rgba(255,255,255,0.06)', marginTop:4 }}><div style={{ width:`${total ? (v / total) * 100 : 0}%`, height:'100%', borderRadius:3, background:MORADO }} /></div>
        </div>
      ))}
      <div style={{ fontSize:11.5, color:'var(--text4)', marginTop:10 }}>Se registran en Plata → Gastos, con "Para: Lucía". También puedes pegar el recibo.</div>
    </Tarjeta>
  )
}

// ─── Momentos juntos ──────────────────────────────────────────────────────────
function Momentos({ momentos, hoy, recargar }) {
  const [f, setF] = useState({ titulo:'', nota:'', tipo:'juntos', fecha: hoy })
  const guardar = async () => {
    if (!f.titulo.trim()) return
    await supabase.from('my_space_lucia_momentos').insert({ ...f, titulo: f.titulo.trim(), nota: f.nota.trim() || null })
    setF({ titulo:'', nota:'', tipo:'juntos', fecha: hoy }); recargar()
  }
  const borrar = async (m) => { await supabase.from('my_space_lucia_momentos').delete().eq('id', m.id); recargar() }
  const delMes = momentos.filter(m => m.fecha.slice(0, 7) === hoy.slice(0, 7)).length

  return (
    <div>
      <Tarjeta titulo="Anotar un momento" extra={<span style={{ fontSize:12, color:MORADO, fontWeight:700 }}>{delMes} este mes</span>}>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:8 }}>
          {Object.entries(MOMENTOS).map(([k, l]) => <button key={k} onClick={() => setF(p => ({ ...p, tipo:k }))} className="btn" style={{ padding:'6px 10px', fontSize:12, background: f.tipo === k ? `${MORADO}26` : undefined, color: f.tipo === k ? MORADO : undefined }}>{l}</button>)}
        </div>
        <input id="momento-titulo" value={f.titulo} onChange={e => setF(p => ({ ...p, titulo:e.target.value }))} placeholder="Ej: Fuimos al parque y montó bicicleta" style={{ ...iStyle, marginBottom:8 }} />
        <div style={{ display:'flex', gap:8 }}>
          <input type="date" value={f.fecha} onChange={e => setF(p => ({ ...p, fecha:e.target.value }))} style={{ ...iStyle, flex:'0 0 150px' }} />
          <input value={f.nota} onChange={e => setF(p => ({ ...p, nota:e.target.value }))} placeholder="Algo que dijo o que quieras recordar" style={iStyle} />
        </div>
        <button id="momento-guardar" onClick={guardar} className="btn-gold" style={{ width:'100%', marginTop:10, padding:'10px 0' }}>Guardar momento</button>
      </Tarjeta>
      <Tarjeta titulo="Sus momentos">
        {!momentos.length && <Vacio t="Aquí va quedando la historia de ustedes dos." />}
        {momentos.map(m => (
          <div key={m.id} style={{ display:'flex', gap:10, padding:'8px 0', borderBottom:'0.5px solid var(--border)' }}>
            <div style={{ width:96, whiteSpace:'nowrap', fontSize:12, color:'var(--text3)' }}>{fechaLarga(m.fecha)}</div>
            <div style={{ flex:1 }}><div style={{ fontSize:14, color:'var(--text)' }}>{MOMENTOS[m.tipo]?.split(' ')[0]} {m.titulo}</div>{m.nota && <div style={{ fontSize:12, color:'var(--text4)', fontStyle:'italic' }}>"{m.nota}"</div>}</div>
            <button onClick={() => borrar(m)} style={{ background:'none', border:'none', color:'var(--text4)', cursor:'pointer' }}>×</button>
          </div>
        ))}
      </Tarjeta>
    </div>
  )
}

// ─── Mi gente ─────────────────────────────────────────────────────────────────
function Gente({ gente, hoy, recargar }) {
  const [nuevo, setNuevo] = useState({ nombre:'', relacion:'otro', cada_dias:7 })
  const actualizar = async (p, cambios) => { await supabase.from('my_space_gente').update(cambios).eq('id', p.id); recargar() }
  const agregar = async () => {
    if (!nuevo.nombre.trim()) return
    await supabase.from('my_space_gente').insert({ ...nuevo, nombre: nuevo.nombre.trim(), orden: gente.length + 1 })
    setNuevo({ nombre:'', relacion:'otro', cada_dias:7 }); recargar()
  }
  return (
    <div>
      <Tarjeta titulo="Tu gente">
        {gente.map(p => {
          const hace = p.ultimo ? diasEntre(p.ultimo, hoy) : null
          const toca = hace == null || hace >= p.cada_dias
          return (
            <div key={p.id} style={{ padding:'10px 0', borderBottom:'0.5px solid var(--border)' }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8 }}>
                <div>
                  <div style={{ fontSize:14.5, color:'var(--text)', fontWeight:600 }}>{RELACION[p.relacion]?.split(' ')[0]} {p.nombre}</div>
                  <div style={{ fontSize:12, color: toca ? '#E8A23A' : 'var(--text4)' }}>{hace == null ? 'Sin registro' : hace === 0 ? 'Hoy' : `Hace ${hace} días`} · {p.relacion === 'terapia' ? 'sesión' : 'llamar o ir'} cada
                    <select value={p.cada_dias} onChange={e => actualizar(p, { cada_dias:Number(e.target.value) })} style={{ marginLeft:5, background:'transparent', color:'inherit', border:'none', fontFamily:'inherit', fontSize:12 }}>
                      {[1, 2, 3, 7, 14, 21, 30].map(n => <option key={n} value={n}>{n} días</option>)}
                    </select>
                  </div>
                </div>
                <div style={{ display:'flex', gap:6 }}>
                  <input type="date" value={p.ultimo || ''} onChange={e => actualizar(p, { ultimo: e.target.value || null })} style={{ ...iStyle, width:140, padding:'5px 8px', fontSize:12 }} />
                  <button className="btn" style={{ padding:'5px 10px', fontSize:12 }} onClick={() => actualizar(p, { ultimo: hoy })}>✓ Hoy</button>
                </div>
              </div>
            </div>
          )
        })}
      </Tarjeta>
      <Tarjeta titulo="Agregar a alguien">
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          <input value={nuevo.nombre} onChange={e => setNuevo(p => ({ ...p, nombre:e.target.value }))} placeholder="Nombre" style={{ ...iStyle, flex:'1 1 160px' }} />
          <select value={nuevo.relacion} onChange={e => setNuevo(p => ({ ...p, relacion:e.target.value }))} style={{ ...iStyle, flex:'0 0 140px' }}>{Object.entries(RELACION).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <button onClick={agregar} className="btn-gold" style={{ padding:'9px 16px' }}>Agregar</button>
        </div>
      </Tarjeta>
    </div>
  )
}

