// ─── Pirámide de prioridades (estilo Maslow) ──────────────────────────────────
// La base sostiene todo: si dos cosas compiten por tu tiempo o tu plata, gana la de
// más abajo. Si un nivel está débil, ese es tu foco antes de subir.
import { useState } from 'react'
import { useAjuste } from './MiDia'

const BASE = [
  { id:'yo',       titulo:'Tú',                        desc:'Salud y cabeza: si te quiebras, se cae todo',        color:'#4FC3F7', items:['Dormir 7 h', 'Entrenar', 'Terapia', 'Fe'] },
  { id:'fijo',     titulo:'Responsabilidades fijas',   desc:'No admiten fallas',                                    color:'#66BB6A', items:['Lucía', 'Aporte a mis papás', 'Mis gastos básicos'] },
  { id:'orden',    titulo:'Orden financiero y legal',  desc:'Tiene fechas, multas y consecuencias irreversibles',  color:'#C9A84C', items:['Declaración de renta', 'Deudas y crédito', 'Separación'] },
  { id:'motor',    titulo:'Crecer el negocio',         desc:'El motor que paga todo lo de arriba',                  color:'#FF8A3D', items:['LRM Trade: celulares', 'Perfumes', 'Relojes y gafas'] },
  { id:'suenos',   titulo:'Sueños',                    desc:'Se construyen cuando la base aguanta',                 color:'#B57BFF', items:['Carro 2027', 'Mi casa', 'ZABÚ', 'RV Sports', 'Viajes'] },
]
const ESTADOS = { fuerte:{ l:'Fuerte', c:'var(--green)', e:'🟢' }, regular:{ l:'Regular', c:'#E8A23A', e:'🟡' }, debil:{ l:'Débil', c:'var(--red)', e:'🔴' } }

export default function Piramide() {
  const aj = useAjuste('piramide')
  const [sel, setSel] = useState(null)
  const [nuevo, setNuevo] = useState('')
  if (aj.valor === undefined) return <div style={{ color:'var(--text3)', fontSize:13 }}>Cargando…</div>
  const niveles = BASE.map(b => ({ ...b, ...(aj.valor?.niveles?.find(n => n.id === b.id) || {}) }))
  const guardar = n => aj.guardar({ niveles: n.map(({ id, items, estado, titulo, desc }) => ({ id, items, estado, titulo, desc })) })
  const cambiar = (id, cambios) => guardar(niveles.map(n => n.id === id ? { ...n, ...cambios } : n))
  // Foco: el primer nivel (de abajo hacia arriba) que no esté fuerte
  const foco = niveles.find(n => (n.estado || 'regular') !== 'fuerte')
  const actual = niveles.find(n => n.id === sel)
  const N = niveles.length

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
      <div className="panel" style={{ textAlign:'center' }}>
        <div style={{ fontSize:20, fontWeight:900, color:'var(--text)' }}>Mi pirámide de prioridades</div>
        <div style={{ fontSize:12.5, color:'var(--text3)', marginTop:4 }}>Cuando dos cosas compitan por tu tiempo o tu plata, <b>gana la de más abajo</b>. Si un nivel está débil, no subas al siguiente.</div>
        {foco && <div style={{ display:'inline-block', marginTop:10, padding:'6px 14px', borderRadius:999, fontSize:13, fontWeight:800, color:foco.color, background:`${foco.color}1f`, border:`1px solid ${foco.color}66` }}>🎯 Tu foco: {foco.titulo}</div>}

        <div id="piramide" style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:4, marginTop:18 }}>
          {[...niveles].reverse().map((n, i) => {
            const ancho = 34 + (i / (N - 1)) * 66            // de 34% (arriba) a 100% (base)
            const est = ESTADOS[n.estado || 'regular']
            return (
              <div key={n.id} id={`pir-${n.id}`} onClick={() => setSel(sel === n.id ? null : n.id)} style={{
                width:`${ancho}%`, minHeight:62, cursor:'pointer', display:'flex', flexDirection:'column', justifyContent:'center', alignItems:'center', padding:'8px 9%',
                clipPath: i === 0 ? 'polygon(50% 0, 100% 100%, 0 100%)' : 'polygon(7% 0, 93% 0, 100% 100%, 0 100%)',
                background: `linear-gradient(180deg, ${n.color}aa, ${n.color}55)`, outline: sel === n.id ? `2px solid ${n.color}` : 'none',
                opacity: foco && foco.id !== n.id && niveles.indexOf(n) > niveles.indexOf(foco) ? 0.55 : 1, transition:'opacity .2s', boxSizing:'border-box',
              }}>
                <div style={{ fontSize: i === 0 ? 12 : 14, fontWeight:900, color:'#fff', textAlign:'center', marginTop: i === 0 ? 18 : 0 }}>{est.e} {n.titulo}</div>
                {i > 0 && <div style={{ fontSize:11, color:'rgba(255,255,255,0.75)', textAlign:'center', lineHeight:1.3 }}>{n.items.slice(0, 3).join(' · ')}{n.items.length > 3 ? '…' : ''}</div>}
              </div>
            )
          })}
        </div>
        <div style={{ fontSize:11.5, color:'var(--text4)', marginTop:10 }}>Toca un nivel para editarlo y marcar cómo está.</div>
      </div>

      {actual && (
        <div className="panel" style={{ borderColor:`${actual.color}66` }}>
          <div style={{ fontSize:17, fontWeight:900, color:actual.color }}>{actual.titulo}</div>
          <div style={{ fontSize:12.5, color:'var(--text3)', marginTop:2 }}>{actual.desc}</div>
          <div style={{ fontSize:12, color:'var(--text2)', margin:'12px 0 6px', fontWeight:700 }}>¿Cómo está este nivel hoy?</div>
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            {Object.entries(ESTADOS).map(([k, e]) => (
              <button key={k} id={`pir-estado-${k}`} onClick={() => cambiar(actual.id, { estado:k })} className="btn" style={{ width:'auto', padding:'8px 14px', fontWeight:700, color:(actual.estado || 'regular') === k ? e.c : undefined, borderColor:(actual.estado || 'regular') === k ? e.c : undefined }}>{e.e} {e.l}</button>
            ))}
          </div>
          <div style={{ fontSize:12, color:'var(--text2)', margin:'14px 0 6px', fontWeight:700 }}>Lo que va en este nivel</div>
          <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
            {actual.items.map(it => (
              <span key={it} style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'6px 10px', borderRadius:999, fontSize:12.5, background:`${actual.color}1f`, border:`1px solid ${actual.color}55`, color:'var(--text)' }}>
                {it}<span onClick={() => cambiar(actual.id, { items: actual.items.filter(x => x !== it) })} style={{ cursor:'pointer', color:'var(--text4)' }}>×</span>
              </span>
            ))}
          </div>
          <div style={{ display:'flex', gap:8, marginTop:10 }}>
            <input id="pir-nuevo" value={nuevo} onChange={e => setNuevo(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && nuevo.trim()) { cambiar(actual.id, { items:[...actual.items, nuevo.trim()] }); setNuevo('') } }}
              placeholder="Agregar algo a este nivel" style={{ flex:1, padding:'9px 11px', borderRadius:9, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontFamily:'inherit', fontSize:14, minWidth:0 }} />
            <button id="pir-agregar" className="btn-gold" style={{ width:'auto' }} onClick={() => { if (nuevo.trim()) { cambiar(actual.id, { items:[...actual.items, nuevo.trim()] }); setNuevo('') } }}>Agregar</button>
          </div>
        </div>
      )}

      <div className="panel">
        <div style={{ fontSize:12, fontWeight:800, letterSpacing:1.5, color:'var(--text3)', textTransform:'uppercase', marginBottom:8 }}>Cómo decidir sin meter tanto sentimiento</div>
        <div style={{ fontSize:13, color:'var(--text2)', lineHeight:1.7 }}>
          Cuando algo nuevo te pida tiempo o plata, pregúntate:<br />
          <b>1.</b> ¿En qué nivel va? · <b>2.</b> ¿Hay algo más abajo que esté débil? Si sí, eso va primero. · <b>3.</b> ¿Tiene fecha o consecuencia que no se recupera? Sube su prioridad.<br />
          Revísala cada domingo: marca cada nivel como 🟢 fuerte, 🟡 regular o 🔴 débil.
        </div>
      </div>
    </div>
  )
}
