// @ts-nocheck
// RV Sports · Plan y decisiones (espacio de socios Luis + Ozzy)
// Lo que ya está decidido, lo que falta por decidir y el plan de trabajo con responsable.
// Tablas: rv_decisiones, rv_plan  (SQL 44)
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { iStyle, yoSoy, SOCIOS, COLOR_SOCIO, FaltaSQL } from './rvComun'

const ESTADOS = [
  { id:'pendiente', l:'Pendiente', c:'var(--text3)' },
  { id:'en_curso',  l:'En curso',  c:'var(--gold)'  },
  { id:'hecho',     l:'Hecho',     c:'var(--green)' },
]
const Chip = ({ children, color, activo, onClick, id }) => (
  <button id={id} type="button" onClick={onClick} style={{ padding:'4px 10px', borderRadius:20, fontSize:11, fontWeight:700, cursor: onClick ? 'pointer' : 'default', fontFamily:'inherit',
    background: activo ? color + '22' : 'transparent', color: activo ? color : 'var(--text3)', border:`1px solid ${activo ? color + '66' : 'var(--border)'}` }}>{children}</button>
)

function Modal({ titulo, children }) {
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, padding:16 }}>
      <div style={{ background:'var(--bg2)', borderRadius:16, padding:20, width:'100%', maxWidth:460, border:'1px solid var(--border)', maxHeight:'92vh', overflowY:'auto' }}>
        <div style={{ fontSize:16, fontWeight:800, marginBottom:14, color:'var(--text)' }}>{titulo}</div>
        {children}
      </div>
    </div>
  )
}
const Etq = ({ children }) => <div style={{ fontSize:11, color:'var(--text3)' }}>{children}</div>

export default function RVProyecto({ usuario }) {
  const yo = yoSoy(usuario)
  const quien = usuario?.nombre || SOCIOS[yo]
  const [decisiones, setDecisiones] = useState([])
  const [plan, setPlan] = useState([])
  const [cargando, setCargando] = useState(true)
  const [falta, setFalta] = useState(false)
  const [filtro, setFiltro] = useState('todos')        // todos | mios | abiertos
  const [editDec, setEditDec] = useState(null)
  const [editTarea, setEditTarea] = useState(null)

  const cargar = async () => {
    const [d, p] = await Promise.all([
      supabase.from('rv_decisiones').select('*').order('orden'),
      supabase.from('rv_plan').select('*').order('orden'),
    ])
    if (d.error || p.error) { setFalta(true); setCargando(false); return }
    setDecisiones(d.data || []); setPlan(p.data || []); setCargando(false)
  }
  useEffect(() => { cargar() }, [])

  const actualizar = async (tabla, id, cambios) => {
    const fila = { ...cambios, actualizado_por: quien, updated_at: new Date().toISOString() }
    const set = tabla === 'rv_plan' ? setPlan : setDecisiones
    set(prev => prev.map(x => x.id === id ? { ...x, ...fila } : x))
    await supabase.from(tabla).update(fila).eq('id', id)
  }
  const guardarDecision = async (f) => {
    const datos = { tema: f.tema.trim(), valor: f.valor?.trim() || null, estado: f.estado, notas: f.notas?.trim() || null, actualizado_por: quien, updated_at: new Date().toISOString() }
    if (!datos.tema) return
    if (f.id) await supabase.from('rv_decisiones').update(datos).eq('id', f.id)
    else await supabase.from('rv_decisiones').insert({ ...datos, orden: (decisiones.at(-1)?.orden || 0) + 1 })
    setEditDec(null); cargar()
  }
  const guardarTarea = async (f) => {
    const datos = { frente: f.frente.trim() || 'Otros', titulo: f.titulo.trim(), entregable: f.entregable?.trim() || null, responsable: f.responsable, estado: f.estado, notas: f.notas?.trim() || null, actualizado_por: quien, updated_at: new Date().toISOString() }
    if (!datos.titulo) return
    if (f.id) await supabase.from('rv_plan').update(datos).eq('id', f.id)
    else await supabase.from('rv_plan').insert({ ...datos, orden: (plan.at(-1)?.orden || 0) + 1 })
    setEditTarea(null); cargar()
  }
  const borrar = async (tabla, id) => {
    if (!window.confirm('¿Borrar este punto?')) return
    await supabase.from(tabla).delete().eq('id', id)
    setEditDec(null); setEditTarea(null); cargar()
  }

  if (cargando) return <div style={{ color:'var(--text3)', fontSize:13 }}>Cargando…</div>
  if (falta) return <FaltaSQL />

  const hechas = plan.filter(t => t.estado === 'hecho').length
  const avance = plan.length ? Math.round(hechas / plan.length * 100) : 0
  const porDecidir = decisiones.filter(d => d.estado === 'por_decidir')
  const decididas = decisiones.filter(d => d.estado === 'decidido')
  const mias = plan.filter(t => t.estado !== 'hecho' && (t.responsable === yo || t.responsable === 'ambos'))
  const visibles = plan.filter(t => filtro === 'mios' ? (t.responsable === yo || t.responsable === 'ambos') : filtro === 'abiertos' ? t.estado !== 'hecho' : true)
  const frentes = [...new Set(visibles.map(t => t.frente))]

  const Decision = ({ d }) => (
    <div className="rv-decision" onClick={() => setEditDec(d)} style={{ padding:'10px 0', borderTop:'1px solid var(--border)', cursor:'pointer' }}>
      <div style={{ display:'flex', justifyContent:'space-between', gap:10 }}>
        <div style={{ fontSize:12, color:'var(--text3)' }}>{d.tema}</div>
        {d.actualizado_por && <div style={{ fontSize:10, color:'var(--text4, var(--text3))', flexShrink:0 }}>{d.actualizado_por.split(' ')[0]}</div>}
      </div>
      <div style={{ fontSize:14, fontWeight:700, color:'var(--text)', marginTop:2 }}>{d.valor || '—'}</div>
      {d.notas && <div style={{ fontSize:11.5, color:'var(--text3)', marginTop:3, lineHeight:1.45 }}>{d.notas}</div>}
    </div>
  )

  return (
    <div>
      {/* Resumen */}
      <div className="grid-3" style={{ gap:10, marginBottom:16 }}>
        <div className="panel" style={{ padding:'14px 16px' }}>
          <div style={{ fontSize:11, color:'var(--text3)' }}>Avance del plan</div>
          <div style={{ fontSize:24, fontWeight:800, color:'var(--text)' }}>{avance}%</div>
          <div style={{ height:6, borderRadius:3, background:'rgba(255,255,255,0.08)', marginTop:6, overflow:'hidden' }}><div style={{ width: avance + '%', height:'100%', background:'var(--green)' }} /></div>
          <div style={{ fontSize:11, color:'var(--text3)', marginTop:4 }}>{hechas} de {plan.length} tareas</div>
        </div>
        <div className="panel" style={{ padding:'14px 16px' }}>
          <div style={{ fontSize:11, color:'var(--text3)' }}>Por decidir</div>
          <div style={{ fontSize:24, fontWeight:800, color: porDecidir.length ? '#E8A23A' : 'var(--green)' }}>{porDecidir.length}</div>
          <div style={{ fontSize:11, color:'var(--text3)', marginTop:4 }}>{decididas.length} ya decididas</div>
        </div>
        <div className="panel" style={{ padding:'14px 16px' }}>
          <div style={{ fontSize:11, color:'var(--text3)' }}>Mis tareas abiertas</div>
          <div style={{ fontSize:24, fontWeight:800, color: COLOR_SOCIO[yo] }}>{mias.length}</div>
          <div style={{ fontSize:11, color:'var(--text3)', marginTop:4 }}>{SOCIOS[yo]} + las de ambos</div>
        </div>
      </div>

      <div className="grid-2" style={{ gap:12, alignItems:'start' }}>
        {/* Decisiones */}
        <div className="panel">
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
            <div className="panel-title" style={{ margin:0 }}>Decisiones</div>
            <button id="dec-nueva" className="btn" onClick={() => setEditDec({ tema:'', valor:'', estado:'por_decidir', notas:'' })}>＋ Agregar</button>
          </div>
          {porDecidir.length > 0 && <div style={{ fontSize:11, fontWeight:700, color:'#E8A23A', letterSpacing:1, margin:'10px 0 2px' }}>POR DECIDIR</div>}
          {porDecidir.map(d => <Decision key={d.id} d={d} />)}
          <div style={{ fontSize:11, fontWeight:700, color:'var(--green)', letterSpacing:1, margin:'14px 0 2px' }}>DECIDIDO</div>
          {decididas.map(d => <Decision key={d.id} d={d} />)}
        </div>

        {/* Plan de trabajo */}
        <div className="panel">
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, flexWrap:'wrap', marginBottom:8 }}>
            <div className="panel-title" style={{ margin:0 }}>Plan de trabajo</div>
            <button id="tarea-nueva" className="btn" onClick={() => setEditTarea({ frente:'', titulo:'', entregable:'', responsable: yo, estado:'pendiente', notas:'' })}>＋ Tarea</button>
          </div>
          <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:6 }}>
            {[['todos', 'Todas'], ['mios', 'Mías'], ['abiertos', 'Abiertas']].map(([id, l]) => <Chip key={id} id={'plan-' + id} color="var(--gold)" activo={filtro === id} onClick={() => setFiltro(id)}>{l}</Chip>)}
          </div>
          {frentes.map(fr => (
            <div key={fr}>
              <div style={{ fontSize:11, fontWeight:700, color:'var(--text3)', letterSpacing:1, margin:'14px 0 4px' }}>{fr.toUpperCase()}</div>
              {visibles.filter(t => t.frente === fr).map(t => {
                const e = ESTADOS.find(x => x.id === t.estado) || ESTADOS[0]
                const siguiente = ESTADOS[(ESTADOS.indexOf(e) + 1) % ESTADOS.length]
                return (
                  <div key={t.id} className="rv-tarea" style={{ display:'flex', gap:10, padding:'9px 0', borderTop:'1px solid var(--border)', alignItems:'flex-start' }}>
                    <button title={'Pasar a ' + siguiente.l} onClick={() => actualizar('rv_plan', t.id, { estado: siguiente.id })}
                      style={{ width:22, height:22, borderRadius:6, flexShrink:0, cursor:'pointer', marginTop:1, fontSize:12, fontWeight:800, fontFamily:'inherit',
                        background: t.estado === 'hecho' ? 'var(--green)' : 'transparent', color: t.estado === 'hecho' ? '#0b0b0b' : e.c, border:`1.5px solid ${e.c}` }}>
                      {t.estado === 'hecho' ? '✓' : t.estado === 'en_curso' ? '•' : ''}
                    </button>
                    <div style={{ flex:1, minWidth:0, cursor:'pointer' }} onClick={() => setEditTarea(t)}>
                      <div style={{ fontSize:13, fontWeight:600, color:'var(--text)', textDecoration: t.estado === 'hecho' ? 'line-through' : 'none', opacity: t.estado === 'hecho' ? 0.6 : 1 }}>{t.titulo}</div>
                      <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
                        <span style={{ color: COLOR_SOCIO[t.responsable], fontWeight:700 }}>{SOCIOS[t.responsable]}</span>
                        {t.entregable ? ' · ' + t.entregable : ''} · <span style={{ color:e.c }}>{e.l}</span>
                      </div>
                      {t.notas && <div style={{ fontSize:11.5, color:'var(--text2)', marginTop:3, lineHeight:1.45 }}>{t.notas}</div>}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
          {!visibles.length && <div style={{ fontSize:13, color:'var(--text3)', padding:'10px 0' }}>Nada por aquí.</div>}
        </div>
      </div>

      {editDec && <EditarDecision d={editDec} onGuardar={guardarDecision} onBorrar={id => borrar('rv_decisiones', id)} onCerrar={() => setEditDec(null)} />}
      {editTarea && <EditarTarea t={editTarea} frentes={[...new Set(plan.map(x => x.frente))]} onGuardar={guardarTarea} onBorrar={id => borrar('rv_plan', id)} onCerrar={() => setEditTarea(null)} />}
    </div>
  )
}

function EditarDecision({ d, onGuardar, onBorrar, onCerrar }) {
  const [f, setF] = useState({ ...d, valor: d.valor || '', notas: d.notas || '' })
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }))
  return (
    <Modal titulo={d.id ? 'Decisión' : 'Nueva decisión'}>
      <div style={{ marginBottom:10 }}><Etq>Tema</Etq><input id="dec-tema" value={f.tema} onChange={set('tema')} placeholder="Ej: Precio retail" style={iStyle} /></div>
      <div style={{ marginBottom:10 }}><Etq>Qué se decidió (o la propuesta)</Etq><input id="dec-valor" value={f.valor} onChange={set('valor')} style={iStyle} /></div>
      <div style={{ marginBottom:10 }}><Etq>Estado</Etq>
        <div style={{ display:'flex', gap:6, marginTop:4 }}>
          <Chip id="dec-por" color="#E8A23A" activo={f.estado === 'por_decidir'} onClick={() => setF(p => ({ ...p, estado:'por_decidir' }))}>Por decidir</Chip>
          <Chip id="dec-ok" color="#4caf50" activo={f.estado === 'decidido'} onClick={() => setF(p => ({ ...p, estado:'decidido' }))}>Decidido</Chip>
        </div>
      </div>
      <div style={{ marginBottom:14 }}><Etq>Notas</Etq><textarea value={f.notas} onChange={set('notas')} rows={3} style={{ ...iStyle, resize:'vertical' }} /></div>
      <div style={{ display:'flex', gap:8 }}>
        <button id="dec-guardar" className="btn-green" onClick={() => onGuardar(f)} style={{ flex:1 }}>Guardar</button>
        {d.id && <button className="btn" onClick={() => onBorrar(d.id)} style={{ color:'var(--red)' }}>Borrar</button>}
        <button className="btn" onClick={onCerrar}>Cancelar</button>
      </div>
    </Modal>
  )
}

function EditarTarea({ t, frentes, onGuardar, onBorrar, onCerrar }) {
  const [f, setF] = useState({ ...t, entregable: t.entregable || '', notas: t.notas || '' })
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }))
  return (
    <Modal titulo={t.id ? 'Tarea' : 'Nueva tarea'}>
      <div style={{ marginBottom:10 }}><Etq>Tarea</Etq><input id="tarea-titulo" value={f.titulo} onChange={set('titulo')} style={iStyle} /></div>
      <div style={{ marginBottom:10 }}><Etq>Frente</Etq>
        <input list="rv-frentes" value={f.frente} onChange={set('frente')} placeholder="Ej: 4. Estudio de mercado" style={iStyle} />
        <datalist id="rv-frentes">{frentes.map(x => <option key={x} value={x} />)}</datalist></div>
      <div style={{ marginBottom:10 }}><Etq>Entregable</Etq><input value={f.entregable} onChange={set('entregable')} style={iStyle} /></div>
      <div style={{ marginBottom:10 }}><Etq>Responsable</Etq>
        <div style={{ display:'flex', gap:6, marginTop:4 }}>
          {Object.keys(SOCIOS).map(k => <Chip key={k} id={'tarea-resp-' + k} color={COLOR_SOCIO[k]} activo={f.responsable === k} onClick={() => setF(p => ({ ...p, responsable:k }))}>{SOCIOS[k]}</Chip>)}
        </div>
      </div>
      <div style={{ marginBottom:10 }}><Etq>Estado</Etq>
        <div style={{ display:'flex', gap:6, marginTop:4 }}>
          {ESTADOS.map(e => <Chip key={e.id} color={e.c} activo={f.estado === e.id} onClick={() => setF(p => ({ ...p, estado:e.id }))}>{e.l}</Chip>)}
        </div>
      </div>
      <div style={{ marginBottom:14 }}><Etq>Notas / avance</Etq><textarea id="tarea-notas" value={f.notas} onChange={set('notas')} rows={3} style={{ ...iStyle, resize:'vertical' }} /></div>
      <div style={{ display:'flex', gap:8 }}>
        <button id="tarea-guardar" className="btn-green" onClick={() => onGuardar(f)} style={{ flex:1 }}>Guardar</button>
        {t.id && <button className="btn" onClick={() => onBorrar(t.id)} style={{ color:'var(--red)' }}>Borrar</button>}
        <button className="btn" onClick={onCerrar}>Cancelar</button>
      </div>
    </Modal>
  )
}

