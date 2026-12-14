// MySpace · Coach físico: preguntas, plan de la semana alrededor del fútbol, la sesión del día
// (fuerza → velocidad/resistencia → core siempre), récords, perfil y alimentación
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { OBJETIVOS, LUGARES, armarPlan } from './Ejercicios'
import { GRUPOS, SESION_GRUPOS, CALENTAMIENTO, PRUEBAS, FRASES, semilla, RUNNING, sesionRunning, LUGARES_DEPORTE, FORMATOS, ritmos, pace } from './Banco'
import { DIAS, DIA_BASE, hoyISO, letraDe, masDias } from './Rutina'
import { useAjuste } from './MiDia'

const AZUL = '#7B93FF'
const iStyle = { width:'100%', padding:'10px 12px', borderRadius:10, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontSize:16, fontFamily:'inherit', outline:'none', marginTop:6, boxSizing:'border-box' }
const Pregunta = ({ n, t, sub, children }) => (
  <div className="panel">
    <div style={{ fontSize:11.5, fontWeight:800, color:AZUL, letterSpacing:1 }}>PREGUNTA {n}</div>
    <div style={{ fontSize:15.5, fontWeight:800, color:'var(--text)', marginTop:2 }}>{t}</div>
    {sub && <div style={{ fontSize:12, color:'var(--text3)', marginTop:2 }}>{sub}</div>}
    <div style={{ marginTop:10 }}>{children}</div>
  </div>
)
const Chips = ({ opciones, valor, onChange, multi, id }) => (
  <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
    {opciones.map(([k, l]) => {
      const on = multi ? (valor || []).includes(k) : valor === k
      return <button key={k} type="button" id={id ? `${id}-${k}` : undefined} onClick={() => onChange(multi ? (on ? valor.filter(x => x !== k) : [...(valor || []), k]) : k)}
        style={{ padding:'8px 12px', borderRadius:999, fontFamily:'inherit', fontSize:13, fontWeight:700, cursor:'pointer', background: on ? `${AZUL}26` : 'rgba(255,255,255,0.03)', color: on ? AZUL : 'var(--text2)', border:`1px solid ${on ? AZUL + '66' : 'var(--border)'}` }}>{l}</button>
    })}
  </div>
)
const Dias = ({ valor, onChange, id, deshabilitar = '' }) => (
  <div style={{ display:'flex', gap:5 }}>
    {DIAS.map(([d, l]) => {
      const on = String(valor || '').includes(d), off = deshabilitar.includes(d)
      return <button key={d} type="button" id={id ? `${id}-${d}` : undefined} disabled={off} onClick={() => onChange(on ? valor.replace(d, '') : DIAS.map(x => x[0]).filter(x => String(valor || '').includes(x) || x === d).join(''))}
        style={{ flex:1, padding:'9px 0', borderRadius:10, fontFamily:'inherit', fontSize:12, fontWeight:800, cursor: off ? 'default' : 'pointer', opacity: off ? 0.3 : 1, background: on ? `${AZUL}26` : 'transparent', color: on ? AZUL : 'var(--text3)', border:`1px solid ${on ? AZUL + '66' : 'var(--border)'}` }}>{l.slice(0, 2)}</button>
    })}
  </div>
)

// ─── Preguntas ────────────────────────────────────────────────────────────────
function Cuestionario({ inicial, onListo, onCancelar }) {
  const [r, setR] = useState(inicial || { objetivo:'futbol', nivel:'intermedio', futbol:'', partidos:'', horaFutbol:'19:00', horaPartido:'08:00', gym:'', minutos:60, hora:'manana', lugar:'gym', molestias:[] })
  const set = k => v => setR(p => ({ ...p, [k]: v }))
  const [error, setError] = useState('')
  const listo = () => {
    if (!r.gym) return setError('Elige al menos un día para el gym (pregunta 4)')
    onListo(r)
  }
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
      <div>
        <div style={{ fontSize:20, fontWeight:800, color:'var(--text)' }}>Tu coach</div>
        <div style={{ fontSize:12.5, color:'var(--text3)', marginTop:2 }}>Unas preguntas y armo tu plan alrededor del fútbol. Lo puedes rehacer cuando cambie tu semana.</div>
      </div>
      <Pregunta n={1} t="¿Qué buscas?"><Chips id="co-obj" opciones={Object.entries(OBJETIVOS).map(([k, v]) => [k, v.l])} valor={r.objetivo} onChange={set('objetivo')} /></Pregunta>
      <Pregunta n={2} t="¿Cómo vas en el gym?"><Chips opciones={[['principiante', 'Empezando'], ['intermedio', 'Voy hace rato'], ['avanzado', 'Llevo años']]} valor={r.nivel} onChange={set('nivel')} /></Pregunta>
      <Pregunta n={3} t="¿Qué días juegas fútbol?" sub="Y marca cuáles son partido o torneo: esos días el cuerpo se exige más.">
        <Dias id="co-fut" valor={r.futbol} onChange={v => setR(p => ({ ...p, futbol: v, partidos: p.partidos.split('').filter(d => v.includes(d)).join(''), gym: p.gym.split('').filter(d => !v.includes(d) || p.gym.includes(d)).join('') }))} />
        {r.futbol && <>
          <div style={{ fontSize:12, color:'var(--text3)', margin:'10px 0 6px' }}>De esos, ¿cuáles son partido o torneo?</div>
          <Dias id="co-par" valor={r.partidos} onChange={set('partidos')} deshabilitar={DIAS.map(d => d[0]).filter(d => !r.futbol.includes(d)).join('')} />
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginTop:8 }}>
            <div><div style={{ fontSize:11.5, color:'var(--text3)' }}>Hora de práctica</div><input type="time" value={r.horaFutbol} onChange={e => set('horaFutbol')(e.target.value)} style={iStyle} /></div>
            <div><div style={{ fontSize:11.5, color:'var(--text3)' }}>Hora de partido / torneo</div><input type="time" value={r.horaPartido} onChange={e => set('horaPartido')(e.target.value)} style={iStyle} /></div>
          </div>
        </>}
      </Pregunta>
      <Pregunta n={4} t="¿Qué días puedes ir al gym?" sub="Mejor los días sin fútbol. Si solo puedes un día de fútbol, lo acomodo con tren superior."><Dias id="co-gym" valor={r.gym} onChange={set('gym')} /></Pregunta>
      <Pregunta n={5} t="¿Cuánto tiempo por sesión y a qué hora?">
        <Chips opciones={[[45, '45 min'], [60, '1 hora'], [75, '1 h 15'], [90, '1 h 30']]} valor={Number(r.minutos)} onChange={set('minutos')} />
        <div style={{ height:8 }} />
        <Chips id="co-hora" opciones={[['manana', 'Mañana'], ['mediodia', 'Mediodía'], ['tarde', 'Tarde'], ['noche', 'Noche']]} valor={r.hora} onChange={set('hora')} />
      </Pregunta>
      <Pregunta n={6} t="¿Dónde entrenas?"><Chips opciones={Object.entries(LUGARES).map(([k, v]) => [k, v.l])} valor={r.lugar} onChange={set('lugar')} /></Pregunta>
      <Pregunta n={7} t="¿Algo que cuidar?" sub="Si algo duele de verdad, primero el médico o el fisioterapeuta."><Chips multi opciones={[['rodilla', 'Rodilla'], ['tobillo', 'Tobillo'], ['espalda', 'Espalda baja'], ['hombro', 'Hombro'], ['ingle', 'Ingle / aductor']]} valor={r.molestias} onChange={set('molestias')} /></Pregunta>
      {error && <div style={{ fontSize:12.5, color:'var(--red)' }}>{error}</div>}
      <div style={{ display:'flex', gap:8 }}>
        <button id="co-armar" type="button" className="btn-gold" onClick={listo}>Armar mi plan</button>
        {onCancelar && <button type="button" className="btn" onClick={onCancelar} style={{ width:'auto' }}>Cancelar</button>}
      </div>
    </div>
  )
}

// ─── Coach ────────────────────────────────────────────────────────────────────

// ─── Arma la sesión del día como coach: calentamiento → fuerza → atlético → core → calma
const ORO = '#C9A84C'
const NIVEL = { principiante:1, intermedio:2, avanzado:3 }
const disponibles = (grupo, lugar, nivel = 3) => {
  const equipo = LUGARES[lugar]?.equipo || LUGARES.gym.equipo
  const l = GRUPOS[grupo].lista.filter(([, eq, nv]) => equipo.includes(eq) && (nv || 1) <= nivel)
  return l.length ? l : GRUPOS[grupo].lista.filter(([, eq]) => eq === 'corporal')
}
export function armarSesion(id, lugar, fecha, { nivel = 2, antesDePartido = false } = {}) {
  const g = SESION_GRUPOS[id] || SESION_GRUPOS.F
  const s = semilla(fecha + id)
  const tomar = (grupo, n, extra = 0) => {
    const l = disponibles(grupo, lugar, grupo === 'pliometria' ? nivel : 3), ini = (s + extra) % l.length
    return Array.from({ length: Math.min(n, l.length) }, (_, i) => ({ grupo, base: (ini + i * 3) % l.length }))
  }
  const porGrupo = g.fuerza.length >= 3 ? 2 : 3
  return {
    titulo: g.titulo,
    bloques: [
      // Pliometría primero (con el cuerpo fresco); nunca el día antes de un partido
      ...(g.plio && !antesDePartido ? [{ id:'pliometria', t:'Pliometría (fresco, máxima intención)', items: tomar('pliometria', 3, 13) }] : []),
      { id:'fuerza', t:'Fuerza', items: g.fuerza.flatMap((gr, k) => tomar(gr, porGrupo, k * 7)) },
      { id:'atletico', t: g.atletico === 'velocidad' ? 'Velocidad y potencia' : 'Resistencia y condición', items: tomar(g.atletico, 2, 3) },
      { id:'core', t:'Core (siempre)', items: tomar('core', 3, 5) },
      { id:'calma', t:'Vuelta a la calma', items: tomar('movilidad', 2, 11) },
    ],
    frase: FRASES[s % FRASES.length],
  }
}
const DOSIS = {
  atletico: { velocidad:'6 repeticiones · descanso completo (90 s)', resistencia:'4 rondas · 40 s trabajo / 20 s pausa' },
  pliometria: '3–4 series × 5 saltos · descanso completo (90 s) · aterriza suave',
  core: '3 rondas · 40 s cada uno · 20 s de pausa',
  calma: '1 a 2 minutos cada uno, respirando lento',
}
const cmpPrueba = (p, a, b) => p.mejor === 'min' ? a < b : a > b
const fechaCorta = iso => new Date(iso + 'T12:00:00').toLocaleDateString('es-CO', { day:'numeric', month:'short' })
const Seccion = ({ t, sub, children, color = AZUL }) => (
  <div className="panel">
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', gap:10, flexWrap:'wrap', marginBottom:8 }}>
      <div style={{ fontSize:12, fontWeight:800, letterSpacing:1.5, color, textTransform:'uppercase' }}>{t}</div>
      {sub && <div style={{ fontSize:11.5, color:'var(--text3)' }}>{sub}</div>}
    </div>
    {children}
  </div>
)

const colorBloque = id => id === 'core' ? '#FF8A3D' : id === 'pliometria' ? '#4FC3F7' : AZUL
// Imagen del ejercicio: public/coach/<grupo>/<grupo>__<nombre>.png (o sin el prefijo)
export const slugEj = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x00-\x7F]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
function ImgEjercicio({ grupo, nombre, grande }) {
  const base = `/coach/${grupo}/`, s = slugEj(nombre)
  const fuentes = [`${base}${grupo}__${s}.png`, `${base}${s}.png`]
  const [i, setI] = useState(0)
  useEffect(() => setI(0), [grupo, nombre])
  const caja = { width:'100%', aspectRatio:'1 / 1', background:'#fff', display:'block' }
  if (i >= fuentes.length) return (
    <div style={{ ...caja, background:`linear-gradient(135deg, ${AZUL}33, rgba(255,255,255,0.04))`, display:'grid', placeItems:'center', textAlign:'center' }}>
      <div><div style={{ fontSize: grande ? 72 : 40 }}>{GRUPOS[grupo]?.e}</div>{grande && <div style={{ fontSize:12, color:'var(--text3)', marginTop:6 }}>Imagen pendiente</div>}</div>
    </div>
  )
  return <img src={fuentes[i]} alt={nombre} loading="lazy" onError={() => setI(x => x + 1)} style={{ ...caja, objectFit:'contain' }} />
}

// Modo entreno: un ejercicio por pantalla, se avanza con botones o deslizando
function Jugador({ lista, inicio, esHoy, hecho, setHecho, carga, setCarga, otro, historial, onCerrar, onTerminar }) {
  const [i, setI] = useState(inicio)
  const [toque, setToque] = useState(null)
  const ej = lista[i]
  if (!ej) return null
  const ultimo = i === lista.length - 1
  const ir = n => setI(x => Math.max(0, Math.min(lista.length - 1, x + n)))
  const listo = () => { if (esHoy) setHecho(p => ({ ...p, [ej.clave]: true })); ultimo ? onTerminar(ej.clave) : ir(1) }
  const h = ej.bloque === 'fuerza' ? historial(ej.nombre) : []
  const ult = h[0], mejor = h.reduce((m, x) => (Number(x.peso) || 0) > (Number(m?.peso) || 0) ? x : m, null)
  const hechos = lista.filter(x => hecho[x.clave]).length
  const inp = { flex:1, padding:'12px', borderRadius:12, background:'rgba(255,255,255,0.08)', border:'1px solid var(--border)', color:'var(--text)', fontFamily:'inherit', fontSize:18, textAlign:'center', minWidth:0 }
  return (
    <div id="co-jugador" style={{ position:'fixed', inset:0, zIndex:200, background:'var(--bg, #0b0b0b)', display:'flex', flexDirection:'column', overflowY:'auto' }}
      onTouchStart={e => setToque(e.touches[0].clientX)} onTouchEnd={e => { if (toque == null) return; const dx = e.changedTouches[0].clientX - toque; if (Math.abs(dx) > 60) ir(dx < 0 ? 1 : -1); setToque(null) }}>
      <div style={{ padding:'calc(14px + env(safe-area-inset-top)) 16px 0', maxWidth:560, width:'100%', margin:'0 auto', boxSizing:'border-box' }}>
        <div style={{ display:'flex', justifyContent:'flex-end', alignItems:'center', gap:10 }}>
          <div style={{ fontSize:13, color:'var(--text3)', fontWeight:700 }}>{i + 1} / {lista.length} · ✓ {hechos}</div>
        </div>
        <div style={{ display:'flex', gap:3, marginTop:10 }}>
          {lista.map((x, k) => <div key={x.clave} onClick={() => setI(k)} style={{ flex:1, height:5, borderRadius:3, cursor:'pointer', background: hecho[x.clave] ? 'var(--green)' : k === i ? x.color : 'rgba(255,255,255,0.12)' }} />)}
        </div>
        <div style={{ fontSize:11.5, fontWeight:800, letterSpacing:1.5, color:ej.color, textTransform:'uppercase', marginTop:12 }}>{ej.bloqueT}</div>
      </div>
      <div style={{ padding:'8px 16px', maxWidth:560, width:'100%', margin:'0 auto', boxSizing:'border-box', flex:1 }}>
        <div style={{ borderRadius:18, overflow:'hidden', border:'1px solid var(--border)' }}><ImgEjercicio grupo={ej.grupo} nombre={ej.nombre} grande /></div>
        <div style={{ fontSize:22, fontWeight:900, color:'var(--text)', marginTop:12, lineHeight:1.2 }}>{ej.nombre}</div>
        <div style={{ fontSize:13, color:'var(--text3)', marginTop:4 }}>{GRUPOS[ej.grupo].e} {GRUPOS[ej.grupo].l}{ej.nivel ? ` · nivel ${ej.nivel}` : ''}</div>
        <div style={{ fontSize:14.5, color:ORO, fontWeight:700, marginTop:8 }}>{ej.dosis}</div>
        {(ult || mejor?.peso) && <div style={{ fontSize:12.5, color:'var(--text2)', marginTop:6 }}>{ult ? `Última vez: ${ult.peso ? ult.peso + ' kg × ' : ''}${ult.reps || '—'}` : ''}{mejor?.peso ? ` · Récord: ${mejor.peso} kg` : ''}</div>}
        {esHoy && ej.bloque === 'fuerza' && (
          <div style={{ display:'flex', gap:8, marginTop:12 }}>
            <input id="jg-kg" inputMode="decimal" placeholder="kg" value={carga[ej.clave]?.peso || ''} onChange={e => setCarga(p => ({ ...p, [ej.clave]: { ...p[ej.clave], peso: e.target.value } }))} style={inp} />
            <input id="jg-reps" inputMode="numeric" placeholder="reps" value={carga[ej.clave]?.reps || ''} onChange={e => setCarga(p => ({ ...p, [ej.clave]: { ...p[ej.clave], reps: e.target.value } }))} style={inp} />
          </div>
        )}
      </div>
      <div style={{ position:'sticky', bottom:0, padding:'12px 16px calc(14px + env(safe-area-inset-bottom))', background:'linear-gradient(transparent, var(--bg, #0b0b0b) 30%)', maxWidth:560, width:'100%', margin:'0 auto', boxSizing:'border-box' }}>
        <div style={{ display:'flex', gap:8, marginBottom:8 }}>
          <button onClick={() => ir(-1)} disabled={i === 0} className="btn" style={{ flex:1, padding:'12px 0', opacity: i === 0 ? 0.4 : 1 }}>‹ Atrás</button>
          <button id="jg-otro" onClick={() => otro(ej.clave)} className="btn" style={{ flex:1, padding:'12px 0' }}>↻ Otro</button>
          <button onClick={() => ir(1)} disabled={ultimo} className="btn" style={{ flex:1, padding:'12px 0', opacity: ultimo ? 0.4 : 1 }}>Saltar ›</button>
        </div>
        <div style={{ display:'flex', gap:8 }}>
          <button id="jg-salir" onClick={onCerrar} className="btn" style={{ width:'auto', flex:'0 0 auto', padding:'15px 18px', fontSize:15, color:'var(--red)', borderColor:'rgba(224,82,82,0.4)' }}>Salir</button>
          <button id="jg-listo" onClick={listo} className="btn-gold" style={{ flex:1, padding:'15px 0', fontSize:16 }}>{ultimo ? (esHoy ? '🏁 Terminar sesión' : 'Cerrar') : esHoy ? '✓ Hecho · siguiente' : 'Siguiente ›'}</button>
        </div>
      </div>
    </div>
  )
}

export default function Coach() {
  const coach = useAjuste('coach'), dia = useAjuste('mi_dia')
  const hoy = hoyISO()
  const [tab, setTab] = useState('hoy')
  const [editar, setEditar] = useState(false)
  const [entrenos, setEntrenos] = useState([])
  const [marcas, setMarcas] = useState([])
  const [faltaSQL, setFaltaSQL] = useState(false)

  const cargarMarcas = () => supabase.from('my_space_marcas').select('*').order('fecha', { ascending:false }).limit(3000).then(r => { setFaltaSQL(!!r.error); setMarcas(r.data || []) })
  useEffect(() => {
    supabase.from('my_space_entrenos').select('*').gte('fecha', masDias(hoy, -60)).order('fecha', { ascending:false }).then(r => setEntrenos(r.data || []))
    cargarMarcas()
  }, [])

  const guardarRespuestas = async r => {
    const plan = armarPlan(r)
    await coach.guardar({ ...(coach.valor || {}), respuestas: r, plan })
    const base = dia.valor || DIA_BASE, fin = h => { const [a, b] = h.split(':').map(Number); return `${String(Math.min(23, a + 2)).padStart(2, '0')}:${String(b).padStart(2, '0')}` }
    const practica = r.futbol.split('').filter(d => !r.partidos.includes(d)).join('')
    const compromisos = [...(base.compromisos || []).filter(c => c.tipo !== 'futbol'),
      ...(practica ? [{ tipo:'futbol', nombre:'Fútbol', dias: practica, inicio: r.horaFutbol, fin: fin(r.horaFutbol) }] : []),
      ...(r.partidos ? [{ tipo:'futbol', nombre:'Partido / torneo', dias: r.partidos, inicio: r.horaPartido, fin: fin(r.horaPartido) }] : [])]
    await dia.guardar({ ...base, compromisos })
    setEditar(false)
  }

  if (coach.valor === undefined) return <div style={{ color:'var(--text3)', fontSize:13 }}>Cargando…</div>
  if (coach.falta) return <div className="panel" style={{ fontSize:13, color:'var(--text2)' }}>Corre el archivo <b>27_myspace_dia_coach.sql</b> en Supabase para usar el Coach.</div>
  if (!coach.valor?.plan || editar) return <Cuestionario inicial={coach.valor?.respuestas} onCancelar={coach.valor?.plan ? () => setEditar(false) : null} onListo={guardarRespuestas} />

  const perfil = coach.valor.perfil || {}
  const guardarPerfil = p => coach.guardar({ ...coach.valor, perfil: p })
  const TABS = [['hoy', '🏋️ Hoy'], ['records', '🏆 Récords'], ['comida', '🥗 Alimentación'], ['perfil', '👤 Mi perfil']]

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap' }}>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
          {TABS.map(([id, l]) => <div key={id} id={`co-tab-${id}`} className={`sub-nav-item${tab === id ? ' active' : ''}`} onClick={() => setTab(id)}>{l}</div>)}
        </div>
        <button id="co-rehacer" type="button" className="btn" onClick={() => setEditar(true)} style={{ width:'auto', fontSize:12 }}>Rehacer preguntas</button>
      </div>
      {faltaSQL && tab !== 'hoy' && <div className="panel" style={{ fontSize:13, color:'var(--text2)' }}>Corre el <b>SQL 41</b> en Supabase para guardar récords y alimentación.</div>}
      {tab === 'hoy' && <Hoy plan={coach.valor.plan} nivel={coach.valor.respuestas?.nivel} running={coach.valor.running} guardarRunning={r => coach.guardar({ ...coach.valor, running: r })} hoy={hoy} entrenos={entrenos} setEntrenos={setEntrenos} marcas={marcas} recargarMarcas={cargarMarcas} irA={setTab} />}
      {tab === 'records' && <Records marcas={marcas} hoy={hoy} recargar={cargarMarcas} />}
      {tab === 'comida' && <Alimentacion perfil={perfil} hoy={hoy} irA={setTab} />}
      {tab === 'perfil' && <Perfil perfil={perfil} onGuardar={guardarPerfil} marcas={marcas} hoy={hoy} recargar={cargarMarcas} />}
    </div>
  )
}

// ─── Hoy: la sesión que te arma el coach ─────────────────────────────────────
function Hoy({ plan, nivel, running, guardarRunning, hoy, entrenos, setEntrenos, marcas, recargarMarcas, irA }) {
  const [diaSel, setDiaSel] = useState(letraDe(hoy))
  const [eleccion, setEleccion] = useState({})   // clave → corrimiento ("Ocupado →")
  const [hecho, setHecho] = useState({})
  const [carga, setCarga] = useState({})         // clave → { peso, reps }
  const [aviso, setAviso] = useState('')
  const [jugar, setJugar] = useState(null)       // índice del ejercicio abierto en modo entreno
  const [agenda, setAgenda] = useState([])
  const [nuevoEv, setNuevoEv] = useState(null)
  const cargarAgenda = () => supabase.from('my_space_agenda_deporte').select('*').gte('fecha', masDias(hoy, -14)).order('fecha').order('hora').then(r => setAgenda(r.data || []))
  useEffect(() => { cargarAgenda() }, [])
  const d0 = plan.dias[diaSel] || { tipo:'movilidad' }
  const obj = OBJETIVOS[plan.objetivo] || OBJETIVOS.salud
  const esHoy = diaSel === letraDe(hoy)
  const fechaDia = masDias(hoy, (DIAS.findIndex(x => x[0] === diaSel) - DIAS.findIndex(x => x[0] === letraDe(hoy)) + 7) % 7)
  const evDia = agenda.filter(e => e.fecha === fechaDia)
  const partidoAg = evDia.find(e => e.tipo === 'partido')
  // Un partido agendado manda sobre el plan: ese día no hay gym pesado
  const d = partidoAg ? { tipo:'futbol', partido:true, agendado: partidoAg } : d0
  const yaHoy = entrenos.find(e => e.fecha === hoy)
  const manana = DIAS[(DIAS.findIndex(x => x[0] === diaSel) + 1) % 7][0]
  const antesDePartido = !!plan.dias[manana]?.partido || agenda.some(e => e.tipo === 'partido' && e.fecha === masDias(fechaDia, 1))
  const diasRun = running?.dias || ''
  const ordenRun = DIAS.map(x => x[0]).filter(l => diasRun.includes(l))
  const tipoRun = l => ordenRun.includes(l) ? ['intervalos', 'tempo', 'fondo'][ordenRun.indexOf(l) % 3] : 'fondo'   // carrera agendada fuera de tus días = fondo suave
  const semanaRun = running?.inicio ? Math.floor((new Date(fechaDia) - new Date(running.inicio)) / (7 * 86400000)) + 1 : 1
  const runAg = evDia.find(e => e.tipo === 'running')
  const run = (diasRun.includes(diaSel) || runAg) && !d.partido ? { tipo: tipoRun(diaSel), ...sesionRunning(tipoRun(diaSel), semanaRun, antesDePartido) } : null
  const carreras = marcas.filter(m => m.tipo === 'ejercicio' && String(m.clave).startsWith('Running'))
  const ses = d.tipo === 'gym' ? armarSesion(d.id, plan.lugar, fechaDia, { nivel: NIVEL[nivel] || 2, antesDePartido }) : null
  const icono = x => x.tipo === 'gym' ? '🏋️' : x.tipo === 'futbol' ? (x.partido ? '🏆' : '⚽') : '🧘'
  const nombreDe = (b, it, k) => { const l = disponibles(it.grupo, plan.lugar, it.grupo === 'pliometria' ? (NIVEL[nivel] || 2) : 3); return l[(it.base + (eleccion[`${b}-${k}`] || 0)) % l.length][0] }
  const historial = nombre => marcas.filter(m => m.tipo === 'ejercicio' && m.clave === nombre)
  const dosisDe = id => id === 'fuerza' ? `${obj.series} · descanso ${obj.descanso}` : id === 'atletico' ? DOSIS.atletico[SESION_GRUPOS[d.id]?.atletico] : DOSIS[id]
  const lista = ses ? ses.bloques.flatMap(b => b.items.map((it, k) => {
    const clave = `${b.id}-${k}`, nombre = nombreDe(b.id, it, k)
    const nv = it.grupo === 'pliometria' ? disponibles('pliometria', plan.lugar, NIVEL[nivel] || 2).find(x => x[0] === nombre)?.[2] : null
    return { clave, nombre, grupo: it.grupo, bloque: b.id, bloqueT: b.t, dosis: dosisDe(b.id), color: colorBloque(b.id), nivel: nv }
  })) : []
  const ultimaPrueba = marcas.find(m => m.tipo === 'prueba')
  const diasSinPrueba = ultimaPrueba ? Math.round((new Date(hoy) - new Date(ultimaPrueba.fecha)) / 86400000) : null

  const terminar = async (extra) => {
    const ejercicios = ses.bloques.flatMap(b => b.items.map((it, k) => { const clave = `${b.id}-${k}`; return { bloque: b.id, nombre: nombreDe(b.id, it, k), hecho: !!hecho[clave] || clave === extra, ...(carga[clave] || {}) } }))
    const r = await supabase.from('my_space_entrenos').insert({ fecha: hoy, sesion: `Hoy: ${ses.titulo}`, ejercicios })
    if (r.error) return setAviso('No se guardó: ' + r.error.message)
    const conCarga = ejercicios.filter(e => Number(e.peso) > 0 || Number(e.reps) > 0)
    if (conCarga.length) await supabase.from('my_space_marcas').insert(conCarga.map(e => ({ fecha: hoy, tipo:'ejercicio', clave: e.nombre, peso: Number(e.peso) || null, reps: Number(e.reps) || null, valor: Number(e.peso) || Number(e.reps) || null })))
    await supabase.from('my_space_dia_registro').upsert({ fecha: hoy, bloque:'entreno', hecho_at: new Date().toISOString() })
    const h = await supabase.from('my_space_habitos').select('id').eq('area', 'fisica').eq('activo', true).limit(1)
    if (h.data?.[0]) await supabase.from('my_space_habitos_registro').upsert({ fecha: hoy, habito_id: h.data[0].id })
    setEntrenos(p => [{ fecha: hoy, sesion: `Hoy: ${ses.titulo}`, ejercicios, hecho_at: new Date().toISOString() }, ...p])
    recargarMarcas()
    setAviso(`✓ Sesión guardada: ${ejercicios.filter(e => e.hecho).length} de ${ejercicios.length}. ¡Así se construye una máquina!`)
  }

  return (
    <>
      <div className="co-semana" style={{ display:'grid', gridTemplateColumns:'repeat(7, minmax(0, 1fr))', gap:6 }}>
        {DIAS.map(([l, nombre]) => { const x = plan.dias[l] || { tipo:'movilidad' }; const on = diaSel === l; return (
          <button key={l} type="button" id={`co-dia-${l}`} onClick={() => setDiaSel(l)} style={{ padding:'8px 2px', borderRadius:12, fontFamily:'inherit', cursor:'pointer', textAlign:'center', minWidth:0,
            background: on ? `${AZUL}26` : 'rgba(255,255,255,0.03)', border:`1px solid ${on ? AZUL + '66' : l === letraDe(hoy) ? 'var(--gold)' : 'var(--border)'}`, color: on ? AZUL : 'var(--text2)' }}>
            <div style={{ fontSize:11, fontWeight:800 }}>{nombre.slice(0, 3)}</div>
            <div style={{ fontSize:20 }}>{icono(x)}{diasRun.includes(l) && <span style={{ fontSize:13, marginLeft:2 }}>🏃</span>}{agenda.some(e => e.tipo === 'partido' && e.fecha === masDias(hoy, (DIAS.findIndex(y => y[0] === l) - DIAS.findIndex(y => y[0] === letraDe(hoy)) + 7) % 7)) && <span style={{ fontSize:13, marginLeft:2 }}>⚽</span>}</div>
            <div style={{ fontSize:9.5, color:'var(--text3)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{x.tipo === 'gym' ? ({ A:'Empuje', B:'Tirón', S:'Superior', P:'Pierna', Q:'Prevención', F:'Completo' }[x.id] || 'Gym') : x.tipo === 'futbol' ? (x.partido ? 'Partido' : 'Fútbol') : 'Movilidad'}</div>
          </button>
        ) })}
      </div>

      <AgendaDia fecha={fechaDia} eventos={evDia} proximos={agenda.filter(e => e.fecha >= hoy && e.fecha !== fechaDia).slice(0, 4)} recargar={cargarAgenda} />

      {esHoy && diasSinPrueba !== 0 && (diasSinPrueba == null || diasSinPrueba >= 21) && (
        <div className="panel" style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, borderColor:`${ORO}66` }}>
          <div style={{ fontSize:13, color:'var(--text2)' }}>🏆 {diasSinPrueba == null ? 'Aún no tienes tus marcas base.' : `Hace ${diasSinPrueba} días no mides tus marcas.`} Hazte las pruebas para ver cuánto has mejorado.</div>
          <button className="btn" style={{ width:'auto', fontSize:12 }} onClick={() => irA('records')}>Ir a récords</button>
        </div>
      )}

      {d.tipo === 'futbol' && (
        <Seccion t={d.partido ? '🏆 Día de partido' : '⚽ Día de fútbol'}>
          <div style={{ fontSize:15, color:'var(--text)', fontWeight:700, marginBottom:6 }}>Luis, hoy la cancha es tu gym.</div>
          {d.agendado && <div style={{ fontSize:14, color:ORO, fontWeight:700, marginBottom:8 }}>📍 {d.agendado.lugar || 'Cancha'} · {hora12(d.agendado.hora)}{d.agendado.detalle ? ` · ${d.agendado.detalle}` : ''}{d.agendado.duracion ? ` · ${d.agendado.duracion} min` : ''}</div>}
          <ul style={{ margin:0, paddingLeft:18, fontSize:13.5, color:'var(--text2)', lineHeight:1.8 }}>
            <li>Antes: 10 min de trote, movilidad de cadera, skipping y 4 aceleraciones cortas.</li>
            <li>Comida 2–3 horas antes, con carbohidrato; agua todo el día.</li>
            <li>Después: 10 min de estiramiento y proteína en la siguiente comida.</li>
            {!d.partido && <li>Core exprés al terminar: 2 rondas de plancha 40 s + plancha lateral 30 s por lado.</li>}
          </ul>
        </Seccion>
      )}
      {d.tipo === 'movilidad' && (
        <Seccion t="🧘 Recuperación activa">
          <div style={{ fontSize:15, color:'var(--text)', fontWeight:700, marginBottom:6 }}>Luis, hoy se recupera para volver más fuerte.</div>
          <div style={{ fontSize:13.5, color:'var(--text2)', lineHeight:1.7 }}>20 minutos: caminar suave, movilidad de cadera y tobillo, estiramiento de femoral, aductores y espalda. Cierra con <b>core suave</b>: dead bug 3 × 10 y bird-dog 3 × 10. Duerme bien: también es entreno.</div>
        </Seccion>
      )}

      {ses && (
        <>
          <div className="panel" style={{ background:`linear-gradient(135deg, ${AZUL}1f, rgba(255,255,255,0.02))` }}>
            <div style={{ fontSize:19, fontWeight:800, color:'var(--text)' }}>Luis, hoy vamos a trabajar {ses.titulo}.</div>
            <div style={{ fontSize:13.5, color:'var(--text2)', marginTop:6, lineHeight:1.6 }}>
              Teniendo en cuenta tu enfoque ({obj.l.toLowerCase()}), esta es tu rutina: fuerza {obj.series} con descanso de {obj.descanso}, un bloque de {ses.bloques[1].t.toLowerCase()} y el <b>core</b>, que no falta nunca.
            </div>
            {d.conFutbol && <div style={{ fontSize:12.5, color:'var(--gold)', marginTop:6 }}>Hoy también hay fútbol: haz el gym temprano y con 1 serie menos.</div>}
            {antesDePartido && SESION_GRUPOS[d.id]?.plio && <div style={{ fontSize:12.5, color:'var(--gold)', marginTop:4 }}>Mañana hay partido: hoy no hay pliometría, para que llegues con las piernas frescas.</div>}
            {plan.molestias?.length > 0 && <div style={{ fontSize:12, color:'var(--text3)', marginTop:6 }}>Cuidando: {plan.molestias.join(', ')}. Si algo molesta, dale "Otro →".</div>}
            <div style={{ fontSize:14, color:ORO, fontStyle:'italic', marginTop:10 }}>"{ses.frase}"</div>
          </div>

          <Seccion t="1 · Calentamiento" sub="8–10 min">
            {CALENTAMIENTO.map(c => <div key={c} style={{ fontSize:13.5, color:'var(--text2)', padding:'4px 0' }}>• {c}</div>)}
          </Seccion>

          {esHoy && !yaHoy && (
            <button id="co-empezar" type="button" className="btn-gold" onClick={() => setJugar(0)} style={{ padding:'14px 0', fontSize:16 }}>▶ Empezar entreno ({lista.length} ejercicios)</button>
          )}
          {ses.bloques.map((b, bi) => (
            <Seccion key={b.id} t={`${bi + 2} · ${b.t}`} sub={dosisDe(b.id)} color={colorBloque(b.id)}>
              <div className="co-tarjetas" style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(160px, 1fr))', gap:10 }}>
                {b.items.map((it, k) => {
                  const clave = `${b.id}-${k}`, nombre = nombreDe(b.id, it, k), idx = lista.findIndex(x => x.clave === clave)
                  return (
                    <div key={clave} id={`co-ej-${clave}`} onClick={() => setJugar(idx)} style={{ position:'relative', borderRadius:14, overflow:'hidden', cursor:'pointer', background:'rgba(255,255,255,0.03)', border:`1px solid ${hecho[clave] ? 'var(--green)' : 'var(--border)'}` }}>
                      <ImgEjercicio grupo={it.grupo} nombre={nombre} />
                      {hecho[clave] && <div style={{ position:'absolute', top:8, right:8, width:26, height:26, borderRadius:999, background:'var(--green)', color:'#0b0b0b', display:'grid', placeItems:'center', fontWeight:900 }}>✓</div>}
                      <div style={{ padding:'8px 10px 10px' }}>
                        <div className="co-nombre" style={{ fontSize:13, fontWeight:800, color:'var(--text)', lineHeight:1.25 }}>{nombre}</div>
                        <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>{GRUPOS[it.grupo].e} {GRUPOS[it.grupo].l}</div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </Seccion>
          ))}
          {jugar != null && (
            <Jugador lista={lista} inicio={jugar} esHoy={esHoy} hecho={hecho} setHecho={setHecho} carga={carga} setCarga={setCarga}
              otro={clave => setEleccion(p => ({ ...p, [clave]: (p[clave] || 0) + 1 }))} historial={historial}
              onCerrar={() => setJugar(null)} onTerminar={clave => { setJugar(null); if (esHoy && !yaHoy) terminar(clave) }} />
          )}

          {esHoy && (
            <div>
              {yaHoy ? <div style={{ fontSize:13, color:'var(--green)' }}>✓ Hoy ya entrenaste: {yaHoy.sesion}</div>
                : <button id="co-terminar" type="button" className="btn" onClick={() => terminar()}>Terminar sesión</button>}
              {aviso && <div style={{ fontSize:12.5, marginTop:8, color: aviso.startsWith('✓') ? 'var(--green)' : 'var(--red)' }}>{aviso}</div>}
            </div>
          )}
        </>
      )}

      <Running run={run} evento={runAg} cooper={marcas.filter(m => m.tipo === 'prueba' && m.clave === 'cooper').reduce((a, m) => Math.max(a, Number(m.valor) || 0), 0)} esHoy={esHoy} hoy={hoy} running={running} guardarRunning={guardarRunning} carreras={carreras} recargarMarcas={recargarMarcas} semana={semanaRun} />

      {entrenos.length > 0 && (
        <Seccion t="Últimos entrenos" sub={`${entrenos.filter(e => e.fecha >= masDias(hoy, -6)).length} en los últimos 7 días`}>
          {entrenos.slice(0, 6).map((e, i) => (
            <div key={i} style={{ display:'flex', justifyContent:'space-between', gap:10, padding:'7px 0', borderTop:'1px solid var(--border)', fontSize:13 }}>
              <span style={{ color:'var(--text2)' }}>{fechaCorta(e.fecha)} · {e.sesion}</span>
              <span style={{ color:'var(--text3)', whiteSpace:'nowrap' }}>{(e.ejercicios || []).filter(x => x.hecho).length}/{(e.ejercicios || []).length}</span>
            </div>
          ))}
        </Seccion>
      )}
    </>
  )
}

// ─── Agenda deportiva: partidos y carreras con lugar y hora ───────────────────
const hora12 = h => { if (!h) return ''; const [a, b] = String(h).split(':').map(Number); return `${((a + 11) % 12) + 1}:${String(b || 0).padStart(2, '0')} ${a >= 12 ? 'pm' : 'am'}` }
function AgendaDia({ fecha, eventos, proximos, recargar }) {
  const [f, setF] = useState(null)
  const nuevo = tipo => setF({ tipo, fecha, hora: tipo === 'partido' ? '20:00' : '18:00', duracion: 60, lugar:'', detalle: tipo === 'partido' ? 'Fútbol 9' : '', notas:'' })
  const guardar = async () => {
    const { error } = await supabase.from('my_space_agenda_deporte').insert({ ...f, duracion: Number(f.duracion) || null, lugar: f.lugar.trim() || null, detalle: f.detalle.trim() || null, notas: f.notas.trim() || null })
    if (error) return alert(/does not exist|schema cache/.test(error.message) ? 'Falta correr el SQL 42 en Supabase' : error.message)
    setF(null); recargar()
  }
  const borrar = async e => { await supabase.from('my_space_agenda_deporte').delete().eq('id', e.id); recargar() }
  const fila = e => (
    <div key={e.id} style={{ display:'flex', gap:10, alignItems:'center', padding:'8px 0', borderTop:'1px solid var(--border)' }}>
      <div style={{ fontSize:20 }}>{e.tipo === 'partido' ? '⚽' : e.tipo === 'running' ? '🏃' : '📌'}</div>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontSize:14, fontWeight:700, color:'var(--text)' }}>{e.detalle || (e.tipo === 'partido' ? 'Partido' : 'Running')} · {hora12(e.hora)}</div>
        <div style={{ fontSize:12, color:'var(--text3)' }}>{e.fecha !== fecha ? `${fechaCorta(e.fecha)} · ` : ''}{e.lugar || ''}{e.duracion ? ` · ${e.duracion} min` : ''}{e.notas ? ` · ${e.notas}` : ''}</div>
      </div>
      <button onClick={() => borrar(e)} style={{ background:'none', border:'none', color:'var(--text4)', cursor:'pointer', fontSize:16 }}>×</button>
    </div>
  )
  const chip = (v, on, fn) => <button key={v} type="button" onClick={fn} style={{ padding:'6px 10px', borderRadius:999, fontFamily:'inherit', fontSize:12, fontWeight:700, cursor:'pointer', background: on ? `${AZUL}26` : 'rgba(255,255,255,0.03)', color: on ? AZUL : 'var(--text2)', border:`1px solid ${on ? AZUL + '66' : 'var(--border)'}` }}>{v}</button>
  return (
    <div className="panel">
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, flexWrap:'wrap' }}>
        <div style={{ fontSize:12, fontWeight:800, letterSpacing:1.5, color:AZUL, textTransform:'uppercase' }}>📅 Agenda deportiva · {fechaCorta(fecha)}</div>
        <div style={{ display:'flex', gap:6 }}>
          <button id="ag-partido" className="btn" style={{ width:'auto', fontSize:12, padding:'6px 10px' }} onClick={() => nuevo('partido')}>+ ⚽ Partido</button>
          <button id="ag-running" className="btn" style={{ width:'auto', fontSize:12, padding:'6px 10px' }} onClick={() => nuevo('running')}>+ 🏃 Carrera</button>
        </div>
      </div>
      {!eventos.length && !f && <div style={{ fontSize:12.5, color:'var(--text4)', marginTop:8 }}>Nada agendado este día.</div>}
      {eventos.map(fila)}
      {f && (
        <div style={{ marginTop:10, padding:12, borderRadius:12, background:'rgba(255,255,255,0.03)', border:'1px solid var(--border)', display:'flex', flexDirection:'column', gap:8 }}>
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            <input id="ag-fecha" type="date" value={f.fecha} onChange={e => setF(p => ({ ...p, fecha:e.target.value }))} style={{ ...iStyle, flex:'1 1 140px', marginTop:0 }} />
            <input id="ag-hora" type="time" value={f.hora} onChange={e => setF(p => ({ ...p, hora:e.target.value }))} style={{ ...iStyle, flex:'1 1 110px', marginTop:0 }} />
            <input id="ag-dur" inputMode="numeric" value={f.duracion} onChange={e => setF(p => ({ ...p, duracion:e.target.value }))} placeholder="min" style={{ ...iStyle, flex:'0 0 80px', marginTop:0 }} />
          </div>
          <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>{LUGARES_DEPORTE[f.tipo]?.map(l => chip(l, f.lugar === l, () => setF(p => ({ ...p, lugar:l }))))}</div>
          <input id="ag-lugar" value={f.lugar} onChange={e => setF(p => ({ ...p, lugar:e.target.value }))} placeholder="Lugar (o escoge arriba)" style={{ ...iStyle, marginTop:0 }} />
          {f.tipo === 'partido' && <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>{FORMATOS.map(x => chip(x, f.detalle === x, () => setF(p => ({ ...p, detalle:x }))))}</div>}
          <input value={f.notas} onChange={e => setF(p => ({ ...p, notas:e.target.value }))} placeholder={f.tipo === 'partido' ? 'Notas: con quién, torneo, amistoso…' : 'Notas: con quién, distancia que quieres hacer…'} style={{ ...iStyle, marginTop:0 }} />
          <div style={{ display:'flex', gap:8 }}>
            <button id="ag-guardar" className="btn-gold" onClick={guardar} style={{ flex:1 }}>Agendar</button>
            <button className="btn" onClick={() => setF(null)} style={{ width:'auto' }}>Cancelar</button>
          </div>
        </div>
      )}
      {proximos.length > 0 && <div style={{ marginTop:10 }}><div style={{ fontSize:11, color:'var(--text4)', marginBottom:2 }}>Próximos</div>{proximos.map(fila)}</div>}
    </div>
  )
}

// ─── Running: 3 días por semana ───────────────────────────────────────────────
function Running({ run, evento, esHoy, hoy, running, guardarRunning, carreras, recargarMarcas, semana, cooper }) {
  const [dias, setDias] = useState(running?.dias || 'MJS')
  const [editar, setEditar] = useState(false)
  const [km, setKm] = useState(''), [min, setMin] = useState(''), [msg, setMsg] = useState('')
  const [min5k, setMin5k] = useState(running?.min5k || '')
  const rt = ritmos({ min5k: running?.min5k, cooper })
  const zona = run ? (run.titulo.startsWith('Rodaje') ? rt?.facil : rt?.[run.tipo === 'fondo' ? 'facil' : run.tipo]) : null
  const ritmo = (k, m) => k > 0 && m > 0 ? `${Math.floor(m / k)}:${String(Math.round((m / k % 1) * 60)).padStart(2, '0')} min/km` : ''
  if (!running?.dias || editar) return (
    <Seccion t="🏃 Running · 3 días por semana" color="#4FC3F7">
      <div style={{ fontSize:13.5, color:'var(--text2)', marginBottom:10 }}>Escoge tus 3 días. Se reparten solos: <b>intervalos</b> (velocidad), <b>tempo</b> (ritmo fuerte) y <b>fondo</b> (resistencia), y cada semana sube un poco.</div>
      <Dias valor={dias} onChange={setDias} id="run-dia" />
      <div style={{ marginTop:12, fontSize:13, color:'var(--text2)' }}>Tu ritmo: ¿en cuántos minutos corres <b>5 km</b>? (si no sabes, déjalo vacío y uso tu prueba de Cooper de Récords)</div>
      <input id="run-5k" inputMode="decimal" value={min5k} onChange={e => setMin5k(e.target.value)} placeholder="Ej: 30" style={{ ...iStyle, maxWidth:140 }} />
      <button id="run-guardar-dias" className="btn-gold" disabled={dias.length !== 3} onClick={async () => { await guardarRunning({ dias, inicio: running?.inicio || hoy, min5k: Number(String(min5k).replace(',', '.')) || null }); setEditar(false) }} style={{ marginTop:10, opacity: dias.length === 3 ? 1 : 0.5 }}>{dias.length === 3 ? 'Guardar mis 3 días' : `Escoge 3 días (llevas ${dias.length})`}</button>
    </Seccion>
  )
  if (!run) return null
  const guardar = async () => {
    const k = Number(String(km).replace(',', '.')), m = Number(String(min).replace(',', '.'))
    if (!(k > 0) || !(m > 0)) return setMsg('Pon los km y los minutos')
    const { error } = await supabase.from('my_space_marcas').insert({ fecha: hoy, tipo:'ejercicio', clave:`Running · ${RUNNING[run.tipo].l}`, valor:k, reps:Math.round(m), nota: ritmo(k, m) })
    if (error) return setMsg('No se guardó: ' + error.message)
    const p = m / k, enZona = zona ? (p >= zona[0] - 0.05 && p <= zona[1] + 0.05 ? ' · ✅ en tu zona' : p < zona[0] ? ' · ⚡ más rápido que el objetivo' : ' · un poco más lento que el objetivo') : ''
    setKm(''); setMin(''); setMsg(`✓ ${k} km en ${m} min · ${ritmo(k, m)}${enZona}`); recargarMarcas()
  }
  const yaHoy = carreras.find(c => c.fecha === hoy)
  const inp = { flex:1, padding:'10px', borderRadius:10, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontFamily:'inherit', fontSize:15, textAlign:'center', minWidth:0 }
  return (
    <Seccion t={`🏃 Running · ${RUNNING[run.tipo].e} ${RUNNING[run.tipo].l}`} sub={`Semana ${semana} · ~${Math.round(run.minutos)} min`} color="#4FC3F7">
      <div style={{ fontSize:17, fontWeight:800, color:'var(--text)' }}>{run.titulo}</div>
      <div style={{ fontSize:12.5, color:'var(--text3)', marginTop:2 }}>{RUNNING[run.tipo].foco}</div>
      {evento && <div style={{ fontSize:14, color:ORO, fontWeight:700, marginTop:6 }}>📍 {evento.lugar || 'Running'} · {hora12(evento.hora)}{evento.notas ? ` · ${evento.notas}` : ''}</div>}
      {zona ? <div style={{ display:'flex', gap:10, flexWrap:'wrap', marginTop:8 }}>
          <div style={{ padding:'6px 10px', borderRadius:10, background:'#4FC3F71f', border:'1px solid #4FC3F766', fontSize:13, color:'#4FC3F7', fontWeight:800 }}>🎯 {run.tipo === 'intervalos' && !run.titulo.startsWith('Rodaje') ? 'En lo fuerte' : 'Ritmo'}: {pace(zona[0])}–{pace(zona[1])} min/km</div>
          {run.tipo === 'intervalos' && rt && !run.titulo.startsWith('Rodaje') && <div style={{ padding:'6px 10px', borderRadius:10, background:'rgba(255,255,255,0.04)', border:'1px solid var(--border)', fontSize:12.5, color:'var(--text2)' }}>Recuperación: {pace(rt.facil[1])} o caminando</div>}
        </div>
        : <div style={{ fontSize:12, color:'var(--text4)', marginTop:6 }}>Pon tu tiempo de 5 km (o haz la prueba de Cooper) para ver tu ritmo objetivo.</div>}
      <ol style={{ margin:'10px 0 0', paddingLeft:20, fontSize:13.5, color:'var(--text2)', lineHeight:1.7 }}>{run.pasos.map(p => <li key={p}>{p}</li>)}</ol>
      {esHoy && (yaHoy ? <div style={{ fontSize:13, color:'var(--green)', marginTop:10 }}>✓ Hoy corriste {Number(yaHoy.valor)} km en {yaHoy.reps} min · {yaHoy.nota}</div> : (
        <div style={{ display:'flex', gap:8, marginTop:12, flexWrap:'wrap' }}>
          <input id="run-km" inputMode="decimal" placeholder="km" value={km} onChange={e => setKm(e.target.value)} style={inp} />
          <input id="run-min" inputMode="numeric" placeholder="minutos" value={min} onChange={e => setMin(e.target.value)} style={inp} />
          <button id="run-guardar" className="btn-gold" onClick={guardar} style={{ width:'auto', padding:'10px 16px' }}>Guardar carrera</button>
        </div>
      ))}
      {msg && <div style={{ fontSize:12.5, marginTop:8, color: msg.startsWith('✓') ? 'var(--green)' : 'var(--red)' }}>{msg}</div>}
      {carreras.length > 0 && <div style={{ fontSize:12, color:'var(--text3)', marginTop:10 }}>Últimas: {carreras.slice(0, 4).map(c => `${fechaCorta(c.fecha)} ${Number(c.valor)} km (${c.nota || c.reps + ' min'})`).join(' · ')}</div>}
      <button onClick={() => setEditar(true)} className="btn" style={{ width:'auto', fontSize:11.5, marginTop:10, padding:'5px 10px' }}>Cambiar días y ritmo</button>
    </Seccion>
  )
}

// ─── Récords: pruebas por tiempo o al máximo ──────────────────────────────────
function Records({ marcas, hoy, recargar }) {
  const [valores, setValores] = useState({})
  const [msg, setMsg] = useState('')
  const guardar = async p => {
    const v = Number(String(valores[p.id] || '').replace(',', '.'))
    if (!(v > 0)) return
    const prev = marcas.filter(m => m.tipo === 'prueba' && m.clave === p.id)
    const mejorAntes = prev.reduce((m, x) => m == null || cmpPrueba(p, Number(x.valor), m) ? Number(x.valor) : m, null)
    const { error } = await supabase.from('my_space_marcas').insert({ fecha: hoy, tipo:'prueba', clave: p.id, valor: v })
    if (error) return setMsg('No se guardó: ' + error.message)
    setValores(x => ({ ...x, [p.id]: '' }))
    setMsg(mejorAntes == null ? `✓ Marca base de ${p.l}: ${v} ${p.u}` : cmpPrueba(p, v, mejorAntes) ? `🏆 ¡NUEVO RÉCORD en ${p.l}! ${v} ${p.u} (antes ${mejorAntes})` : `✓ ${p.l}: ${v} ${p.u}. Tu récord sigue en ${mejorAntes}. ¡A romperlo!`)
    recargar()
  }
  return (
    <>
      <div className="panel">
        <div style={{ fontSize:17, fontWeight:800, color:'var(--text)' }}>Tus marcas</div>
        <div style={{ fontSize:12.5, color:'var(--text3)', marginTop:4 }}>Mídete cada 3 semanas, descansado y después de calentar. Lo que no se mide no mejora.</div>
        {msg && <div style={{ fontSize:13.5, marginTop:10, color: msg.startsWith('🏆') ? ORO : msg.startsWith('✓') ? 'var(--green)' : 'var(--red)', fontWeight: msg.startsWith('🏆') ? 800 : 500 }}>{msg}</div>}
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(240px, 1fr))', gap:10 }}>
        {PRUEBAS.map(p => {
          const h = marcas.filter(m => m.tipo === 'prueba' && m.clave === p.id)
          const mejor = h.reduce((m, x) => !m || cmpPrueba(p, Number(x.valor), Number(m.valor)) ? x : m, null)
          const ult = h[0], primera = h[h.length - 1]
          const avance = h.length > 1 ? Number(ult.valor) - Number(primera.valor) : null
          return (
            <div key={p.id} className="panel" style={{ padding:14 }}>
              <div style={{ display:'flex', justifyContent:'space-between', gap:8 }}>
                <div style={{ fontSize:13.5, fontWeight:700, color:'var(--text)' }}>{p.e} {p.l}</div>
                {avance != null && avance !== 0 && <div style={{ fontSize:11.5, fontWeight:800, color: (p.mejor === 'min' ? avance < 0 : avance > 0) ? 'var(--green)' : 'var(--red)' }}>{avance > 0 ? '+' : ''}{Math.round(avance * 100) / 100}</div>}
              </div>
              <div style={{ fontSize:24, fontWeight:900, color: mejor ? ORO : 'var(--text4)', margin:'4px 0' }}>{mejor ? `${Number(mejor.valor)} ${p.u}` : '—'}</div>
              <div style={{ fontSize:11.5, color:'var(--text3)', minHeight:16 }}>{ult ? `Última: ${Number(ult.valor)} · ${fechaCorta(ult.fecha)}` : 'Sin marca todavía'}</div>
              <div style={{ display:'flex', gap:6, marginTop:8 }}>
                <input id={`rec-${p.id}`} inputMode="decimal" placeholder={p.u} value={valores[p.id] || ''} onChange={e => setValores(x => ({ ...x, [p.id]: e.target.value }))} onKeyDown={e => e.key === 'Enter' && guardar(p)}
                  style={{ flex:1, padding:'7px 9px', borderRadius:8, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontFamily:'inherit', fontSize:14, minWidth:0 }} />
                <button id={`rec-guardar-${p.id}`} className="btn" style={{ width:'auto', fontSize:12 }} onClick={() => guardar(p)}>Anotar</button>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

// ─── Mi perfil: lo cargas tú; con esto se calculan las metas ─────────────────
export function calcularMetas(p) {
  const peso = Number(p.peso), est = Number(p.estatura), cin = Number(p.cintura), edad = Number(p.edad)
  if (!(peso > 0)) return null
  const imc = est > 0 ? peso / ((est / 100) ** 2) : null
  const ratio = est > 0 && cin > 0 ? cin / est : null
  const mantener = est > 0 && edad > 0 ? Math.round((10 * peso + 6.25 * est - 5 * edad + 5) * 1.55) : null
  const ajuste = p.meta === 'grasa' ? 0.85 : p.meta === 'musculo' ? 1.08 : 1
  return {
    imc, ratio,
    calorias: mantener ? Math.round(mantener * ajuste / 50) * 50 : null,
    proteina: Math.round(peso * (p.meta === 'musculo' ? 2 : 1.8)),
    agua: Math.round(peso * 35 / 250),             // vasos de 250 ml
    fibra: 30,
  }
}
function Perfil({ perfil, onGuardar, marcas, hoy, recargar }) {
  const [f, setF] = useState({ peso:'', estatura:'', cintura:'', edad:'', meta:'grasa', pesoMeta:'', comidas:'', ...perfil })
  const [ok, setOk] = useState('')
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }))
  const m = calcularMetas(f)
  const guardar = async () => {
    await onGuardar(f)
    if (Number(f.peso) > 0 && Number(f.peso) !== Number(perfil.peso)) { await supabase.from('my_space_marcas').insert({ fecha: hoy, tipo:'peso', clave:'peso', valor: Number(f.peso) }); recargar() }
    setOk('✓ Perfil guardado'); setTimeout(() => setOk(''), 2000)
  }
  const pesos = marcas.filter(x => x.tipo === 'peso').slice(0, 8)
  const campo = (k, l, u) => (
    <label style={{ flex:'1 1 130px' }}><span style={{ fontSize:11.5, color:'var(--text3)' }}>{l}</span>
      <div style={{ display:'flex', alignItems:'center', gap:6 }}><input id={`pf-${k}`} inputMode="decimal" value={f[k] || ''} onChange={set(k)} style={{ ...iStyle, marginTop:4 }} /><span style={{ fontSize:12, color:'var(--text3)' }}>{u}</span></div>
    </label>
  )
  return (
    <>
      <div className="panel">
        <div style={{ fontSize:17, fontWeight:800, color:'var(--text)', marginBottom:10 }}>Mi perfil</div>
        <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
          {campo('peso', 'Peso', 'kg')}{campo('estatura', 'Estatura', 'cm')}{campo('cintura', 'Cintura (a la altura del ombligo)', 'cm')}{campo('edad', 'Edad', 'años')}{campo('pesoMeta', 'Peso meta', 'kg')}
        </div>
        <div style={{ marginTop:10 }}>
          <div style={{ fontSize:11.5, color:'var(--text3)', marginBottom:6 }}>Meta principal</div>
          <Chips opciones={[['grasa', 'Bajar grasa y marcar'], ['atleta', 'Rendimiento atlético'], ['musculo', 'Ganar músculo']]} valor={f.meta} onChange={v => setF(p => ({ ...p, meta: v }))} id="pf-meta" />
        </div>
        <label style={{ display:'block', marginTop:10 }}><span style={{ fontSize:11.5, color:'var(--text3)' }}>Qué comes en un día normal (opcional)</span>
          <textarea value={f.comidas || ''} onChange={set('comidas')} rows={3} style={{ ...iStyle, resize:'vertical' }} placeholder="Desayuno… almuerzo… cena… meriendas" /></label>
        <button id="pf-guardar" className="btn-gold" onClick={guardar} style={{ marginTop:10 }}>Guardar perfil</button>
        {ok && <span style={{ marginLeft:10, fontSize:12.5, color:'var(--green)' }}>{ok}</span>}
      </div>
      {m && (
        <div className="panel">
          <div style={{ fontSize:12, fontWeight:800, letterSpacing:1.5, color:AZUL, textTransform:'uppercase', marginBottom:8 }}>Tus números</div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(140px, 1fr))', gap:10 }}>
            {m.imc && <div><div style={{ fontSize:11.5, color:'var(--text3)' }}>IMC</div><div style={{ fontSize:20, fontWeight:800, color:'var(--text)' }}>{m.imc.toFixed(1)}</div></div>}
            {m.ratio && <div><div style={{ fontSize:11.5, color:'var(--text3)' }}>Cintura / estatura</div><div style={{ fontSize:20, fontWeight:800, color: m.ratio < 0.5 ? 'var(--green)' : '#E8A23A' }}>{m.ratio.toFixed(2)}</div><div style={{ fontSize:11, color:'var(--text4)' }}>Meta: menos de 0,50</div></div>}
            {f.pesoMeta > 0 && <div><div style={{ fontSize:11.5, color:'var(--text3)' }}>Para tu meta</div><div style={{ fontSize:20, fontWeight:800, color:'var(--text)' }}>{(Number(f.peso) - Number(f.pesoMeta)).toFixed(1)} kg</div></div>}
          </div>
          {pesos.length > 1 && <div style={{ fontSize:12, color:'var(--text3)', marginTop:10 }}>Tu peso: {pesos.slice().reverse().map(x => `${Number(x.valor)} (${fechaCorta(x.fecha)})`).join(' → ')}</div>}
        </div>
      )}
    </>
  )
}

// ─── Alimentación: metas del día y chequeo ────────────────────────────────────
const CHEQUEO = [
  ['proteina', 'Proteína en cada comida (huevo, pollo, pescado, carne magra, atún, yogur griego)'],
  ['verduras', 'Verduras en almuerzo y cena (la mitad del plato)'],
  ['fruta', '2 frutas enteras (no en jugo)'],
  ['integral', 'Carbohidrato bueno y medido: arroz, papa, plátano, avena o arepa, ¼ del plato'],
  ['sinazucar', 'Sin gaseosa, jugos con azúcar ni postres'],
  ['sinfritos', 'Sin fritos ni comida rápida'],
  ['sal', 'Poca sal y nada de embutidos'],
  ['cena', 'Cena liviana antes de las 8 pm'],
  ['alcohol', 'Cero alcohol'],
]
function Alimentacion({ perfil, hoy, irA }) {
  const [dia, setDia] = useState({ checks:{}, agua:0 })
  const [semana, setSemana] = useState([])
  const m = calcularMetas(perfil)
  useEffect(() => {
    supabase.from('my_space_nutricion').select('*').gte('fecha', masDias(hoy, -6)).then(r => {
      const l = r.data || []; setSemana(l); const h = l.find(x => x.fecha === hoy); if (h) setDia({ checks: h.checks || {}, agua: h.agua || 0 })
    })
  }, [])
  const guardar = async nuevo => {
    setDia(nuevo)
    await supabase.from('my_space_nutricion').upsert({ fecha: hoy, checks: nuevo.checks, agua: nuevo.agua, updated_at: new Date().toISOString() })
    setSemana(s => [...s.filter(x => x.fecha !== hoy), { fecha: hoy, ...nuevo }])
  }
  const puntos = x => Object.values(x.checks || {}).filter(Boolean).length + ((m && x.agua >= m.agua) ? 1 : 0)
  const total = CHEQUEO.length + 1
  if (!m) return (
    <div className="panel" style={{ textAlign:'center', padding:24 }}>
      <div style={{ fontSize:15, color:'var(--text)', fontWeight:700 }}>Primero carga tu perfil</div>
      <div style={{ fontSize:13, color:'var(--text3)', margin:'6px 0 12px' }}>Con tu peso, estatura, edad y meta te calculo la proteína, el agua y las calorías del día.</div>
      <button className="btn-gold" style={{ width:'auto' }} onClick={() => irA('perfil')}>Ir a Mi perfil</button>
    </div>
  )
  return (
    <>
      <div className="panel">
        <div style={{ fontSize:17, fontWeight:800, color:'var(--text)' }}>Tu meta de hoy</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(130px, 1fr))', gap:10, marginTop:10 }}>
          <div><div style={{ fontSize:11.5, color:'var(--text3)' }}>Proteína</div><div style={{ fontSize:22, fontWeight:800, color:AZUL }}>{m.proteina} g</div></div>
          <div><div style={{ fontSize:11.5, color:'var(--text3)' }}>Agua</div><div style={{ fontSize:22, fontWeight:800, color:'#4FC3F7' }}>{m.agua} vasos</div></div>
          {m.calorias && <div><div style={{ fontSize:11.5, color:'var(--text3)' }}>Calorías (aprox.)</div><div style={{ fontSize:22, fontWeight:800, color:'var(--text)' }}>{m.calorias.toLocaleString('es-CO')}</div></div>}
          <div><div style={{ fontSize:11.5, color:'var(--text3)' }}>Fibra</div><div style={{ fontSize:22, fontWeight:800, color:'var(--green)' }}>{m.fibra} g</div></div>
        </div>
        <div style={{ fontSize:12.5, color:'var(--text2)', marginTop:10, lineHeight:1.6 }}>
          <b>El plato:</b> ½ verduras · ¼ proteína · ¼ carbohidrato. <b>Antes de entrenar o jugar</b> (2 h): carbohidrato + algo de proteína. <b>Después</b>: proteína + carbohidrato en la siguiente hora.
          {perfil.meta === 'grasa' && <> Para bajar grasa visceral, lo que más pesa es quitar azúcar, harinas blancas, fritos y alcohol, más la constancia del entreno.</>}
        </div>
        <div style={{ fontSize:11, color:'var(--text4)', marginTop:6 }}>Son metas de referencia. Con colesterol, presión o glicemia altos, revísalas con tu médico o nutricionista.</div>
      </div>

      <div className="panel">
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline' }}>
          <div style={{ fontSize:12, fontWeight:800, letterSpacing:1.5, color:AZUL, textTransform:'uppercase' }}>Chequeo de hoy</div>
          <div style={{ fontSize:13, fontWeight:800, color: puntos(dia) >= total - 1 ? 'var(--green)' : 'var(--text2)' }}>{puntos(dia)}/{total}</div>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:8, margin:'10px 0' }}>
          <span style={{ fontSize:13, color:'var(--text2)' }}>💧 Agua</span>
          <button className="btn" style={{ width:'auto', padding:'4px 10px' }} onClick={() => guardar({ ...dia, agua: Math.max(0, dia.agua - 1) })}>−</button>
          <span id="nu-agua" style={{ fontSize:16, fontWeight:800, color:'#4FC3F7', minWidth:60, textAlign:'center' }}>{dia.agua} / {m.agua}</span>
          <button id="nu-agua-mas" className="btn" style={{ width:'auto', padding:'4px 10px' }} onClick={() => guardar({ ...dia, agua: dia.agua + 1 })}>+</button>
        </div>
        {CHEQUEO.map(([k, l]) => (
          <div key={k} id={`nu-${k}`} onClick={() => guardar({ ...dia, checks: { ...dia.checks, [k]: !dia.checks[k] } })} style={{ display:'flex', gap:10, alignItems:'center', padding:'8px 0', borderTop:'1px solid var(--border)', cursor:'pointer' }}>
            <div style={{ width:24, height:24, flexShrink:0, borderRadius:7, display:'grid', placeItems:'center', background: dia.checks[k] ? 'var(--green)' : 'transparent', border: dia.checks[k] ? 'none' : '2px solid rgba(255,255,255,0.18)', color:'#0b0b0b', fontWeight:900 }}>{dia.checks[k] ? '✓' : ''}</div>
            <div style={{ fontSize:13.5, color: dia.checks[k] ? 'var(--text)' : 'var(--text2)' }}>{l}</div>
          </div>
        ))}
      </div>

      <div className="panel">
        <div style={{ fontSize:12, fontWeight:800, letterSpacing:1.5, color:AZUL, textTransform:'uppercase', marginBottom:8 }}>Tu semana</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(7, 1fr)', gap:6 }}>
          {Array.from({ length:7 }, (_, i) => masDias(hoy, i - 6)).map(f => { const x = semana.find(s => s.fecha === f); const p = x ? puntos(x) : 0; return (
            <div key={f} style={{ textAlign:'center' }}>
              <div style={{ fontSize:10.5, color:'var(--text3)' }}>{new Date(f + 'T12:00:00').toLocaleDateString('es-CO', { weekday:'short' })}</div>
              <div style={{ height:40, borderRadius:8, background:'rgba(255,255,255,0.05)', display:'flex', alignItems:'flex-end', overflow:'hidden', marginTop:4 }}><div style={{ width:'100%', height:`${(p / total) * 100}%`, background: p >= total - 1 ? 'var(--green)' : AZUL }} /></div>
              <div style={{ fontSize:11, color:'var(--text2)', marginTop:2 }}>{x ? p : '—'}</div>
            </div>
          ) })}
        </div>
      </div>
    </>
  )
}




// ─── Para la Matriz: lo deportivo de hoy y lo que viene ───────────────────────
export function DeporteHoy({ irA }) {
  const hoy = hoyISO()
  const [ev, setEv] = useState(null)
  const [coach, setCoach] = useState(null)
  const [entreno, setEntreno] = useState(null)
  useEffect(() => {
    supabase.from('my_space_agenda_deporte').select('*').gte('fecha', hoy).lte('fecha', masDias(hoy, 7)).order('fecha').order('hora').then(r => setEv(r.error ? [] : (r.data || [])))
    supabase.from('my_space_ajustes').select('valor').eq('clave', 'coach').maybeSingle().then(r => setCoach(r.data?.valor || null))
    supabase.from('my_space_entrenos').select('sesion').eq('fecha', hoy).limit(1).then(r => setEntreno(r.data?.[0] || null))
  }, [])
  if (ev === null) return null
  const plan = coach?.plan, l = letraDe(hoy), dia = plan?.dias?.[l]
  const partidoHoy = ev.find(e => e.fecha === hoy && e.tipo === 'partido')
  const runHoy = ev.find(e => e.fecha === hoy && e.tipo === 'running') || (coach?.running?.dias?.includes(l) && !partidoHoy ? { tipo:'running' } : null)
  const gym = !partidoHoy && dia?.tipo === 'gym' ? SESION_GRUPOS[dia.id]?.titulo : null
  const proximos = ev.filter(e => e.fecha !== hoy).slice(0, 3)
  if (!plan && !ev.length) return null
  const linea = (ic, t, sub, color = 'var(--text)') => (
    <div style={{ display:'flex', gap:10, alignItems:'center', padding:'7px 0', borderTop:'1px solid var(--border)' }}>
      <div style={{ fontSize:20 }}>{ic}</div>
      <div style={{ flex:1, minWidth:0 }}><div style={{ fontSize:14, fontWeight:700, color }}>{t}</div>{sub && <div style={{ fontSize:12, color:'var(--text3)' }}>{sub}</div>}</div>
    </div>
  )
  return (
    <div className="panel" id="matriz-deporte" onClick={() => irA?.('fitness')} style={{ cursor:'pointer' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:4 }}>
        <div style={{ fontSize:12, fontWeight:800, letterSpacing:1.5, color:AZUL, textTransform:'uppercase' }}>💪 Deporte · hoy</div>
        <div style={{ fontSize:11.5, color:'var(--text3)' }}>Abrir Coach →</div>
      </div>
      {partidoHoy && linea('⚽', `${partidoHoy.detalle || 'Partido'} · ${hora12(partidoHoy.hora)}`, [partidoHoy.lugar, partidoHoy.duracion && `${partidoHoy.duracion} min`].filter(Boolean).join(' · '), ORO)}
      {gym && linea('🏋️', `Gym: ${gym}`, entreno ? '✓ Ya entrenaste hoy' : 'Fuerza + core', entreno ? 'var(--green)' : 'var(--text)')}
      {runHoy && linea('🏃', `Running${runHoy.hora ? ` · ${hora12(runHoy.hora)}` : ''}`, runHoy.lugar || 'Según tu plan de la semana')}
      {!partidoHoy && !gym && !runHoy && linea('🧘', 'Recuperación activa', '20 min de movilidad y core suave')}
      {proximos.length > 0 && <div style={{ fontSize:12, color:'var(--text3)', marginTop:8 }}>Próximos: {proximos.map(e => `${e.tipo === 'partido' ? '⚽' : '🏃'} ${fechaCorta(e.fecha)} ${hora12(e.hora)}${e.lugar ? ' · ' + e.lugar : ''}`).join('  ·  ')}</div>}
    </div>
  )
}


