// Las tres puertas de LRM Corp: Business, MySpace y Capitán en Silencio.
// Se usa en la entrada (antes del login) y en el inicio (ya dentro).
import { ESPACIOS, NEGOCIOS } from '../lib/espacios'
import { useEffect, useState } from 'react'
import { LogoCorp, IconoNegocio } from './IconosMarca'

// Botón para instalar una app de LRM (PC o celular). Usa el aviso del navegador que guarda main.jsx;
// si no lo hay, muestra los pasos. Cada app se instala con su propio manifiesto (?app=corp, ?app=rv).
const APPS_INSTALABLES = {
  corp: { nombre:'LRM Corp', icono:'/corp/icon-192.png', link:'/?app=corp', borde:'var(--gold-border)', boton:'btn-gold' },
  rv:   { nombre:'RV Sports', icono:'/rv/icon-192.png', link:'/?app=rv', borde:'rgba(255,255,255,0.18)', boton:'btn' },
}
export function InstalarApp({ app = 'corp' }) {
  const cfg = APPS_INSTALABLES[app]
  const instalada = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
  const params = new URLSearchParams(location.search)
  const enSuApp = params.get('app') === app || (app === 'rv' && params.get('app') !== 'corp' && /^#\/rv-sports\b/.test(location.hash))
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  const movil = /android|iphone|ipad|ipod/i.test(navigator.userAgent)
  const [prompt, setPrompt] = useState(() => window.__lrmInstalar || null)
  const [ver, setVer] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const clave = `lrm_${app}_instalar_cerrado`
  const [cerrado, setCerrado] = useState(() => { try { return localStorage.getItem(clave) === '1' } catch { return false } })
  useEffect(() => { const f = () => setPrompt(window.__lrmInstalar); window.addEventListener('lrm-instalable', f); return () => window.removeEventListener('lrm-instalable', f) }, [])
  if (instalada || cerrado) return null
  const linkCompleto = location.origin + cfg.link
  const cerrar = () => { setCerrado(true); try { localStorage.setItem(clave, '1') } catch { /* nada */ } }
  const instalar = async () => {
    if (!enSuApp) { location.href = cfg.link; return }
    if (prompt) { prompt.prompt(); await prompt.userChoice.catch(() => {}); window.__lrmInstalar = null; setPrompt(null) } else setVer(true)
  }
  const copiar = async () => { try { await navigator.clipboard.writeText(linkCompleto); setCopiado(true); setTimeout(() => setCopiado(false), 2000) } catch { /* nada */ } }
  return (
    <div id={app + '-instalar'} style={{ marginTop:22, padding:'14px 16px', borderRadius:14, background:'rgba(255,255,255,0.04)', border:`1px solid ${cfg.borde}`, textAlign:'left' }}>
      <div style={{ display:'flex', gap:12, alignItems:'center' }}>
        <img src={cfg.icono} alt="" style={{ width:42, height:42, borderRadius:10, flexShrink:0 }} />
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:14, fontWeight:800, color:'var(--text)' }}>Instala {cfg.nombre}</div>
          <div style={{ fontSize:12, color:'var(--text3)' }}>Con su propio ícono {movil ? 'en tu celular' : 'en el escritorio y la barra de tareas'}, en su propia ventana.</div>
        </div>
        <button onClick={cerrar} aria-label="Cerrar" style={{ background:'none', border:'none', fontSize:18, color:'var(--text3)', cursor:'pointer', padding:4 }}>×</button>
      </div>
      {!ver ? (
        <div style={{ display:'flex', gap:8, marginTop:12 }}>
          <button id={app + '-instalar-btn'} type="button" onClick={instalar} className={cfg.boton} style={{ flex:1, fontWeight:700 }}>{movil ? '📲' : '💻'} Instalar la app</button>
          <button type="button" onClick={() => setVer(true)} className="btn" style={{ width:'auto', padding:'0 14px' }}>Pasos</button>
        </div>
      ) : (
        <div style={{ marginTop:12, fontSize:13, lineHeight:1.7, color:'var(--text2)' }}>
          {ios ? <>1. Abre <b>{linkCompleto.replace(/^https?:\/\//, '')}</b> en <b>Safari</b>.<br />2. Toca <b>Compartir</b> (el cuadro con la flecha hacia arriba).<br />3. Baja y toca <b>Agregar a inicio</b>.<br />4. Dale <b>Agregar</b>: queda el ícono de {cfg.nombre} en tu pantalla.</>
            : movil ? <>1. Abre <b>{linkCompleto.replace(/^https?:\/\//, '')}</b> en <b>Chrome</b>.<br />2. Toca el menú <b>⋮</b> (arriba a la derecha).<br />3. Toca <b>Instalar app</b> (o <b>Agregar a pantalla principal</b>).<br />4. Dale <b>Instalar</b>.</>
            : <>1. Abre <b>{linkCompleto.replace(/^https?:\/\//, '')}</b> en <b>Chrome</b> o <b>Edge</b>.<br />2. A la derecha de la barra de direcciones, toca el ícono de <b>instalar</b> (pantalla con flecha).<br />3. Si no está: menú <b>⋮ → Transmitir, guardar y compartir → Instalar página como app</b>.<br />4. Dale <b>Instalar</b>.</>}
          <div style={{ display:'flex', gap:8, marginTop:10 }}>
            <button id={app + '-copiar'} type="button" onClick={copiar} className="btn" style={{ flex:1, fontSize:12 }}>{copiado ? '✓ Link copiado' : 'Copiar link para compartir'}</button>
            {enSuApp && prompt && <button type="button" onClick={instalar} className={cfg.boton} style={{ flex:1, fontSize:12 }}>Instalar ahora</button>}
          </div>
        </div>
      )}
    </div>
  )
}
export const InstalarCorp = () => <InstalarApp app="corp" />

export function IconoEspacio({ tipo, size = 26 }) {
  const p = { width:size, height:size, viewBox:'0 0 24 24', fill:'none', stroke:'currentColor', strokeWidth:1.6, strokeLinecap:'round', strokeLinejoin:'round' }
  if (tipo === 'business') return (
    <svg {...p}><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8.5 7V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V7"/><path d="M3 12.5h18"/><path d="M10.5 12.5v1.5h3v-1.5"/></svg>
  )
  if (tipo === 'myspace') return (
    <svg {...p}><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle cx="12" cy="15.5" r="1.4"/></svg>
  )
  return (
    <svg {...p}><circle cx="12" cy="12" r="8.5"/><path d="M12 7.2l2.6 1.9-1 3.1h-3.2l-1-3.1z"/><path d="M12 3.5v3.7M14.6 9.1l3.5-1.2M13.6 12.2l2.2 3M10.4 12.2l-2.2 3M9.4 9.1L5.9 7.9"/></svg>
  )
}

export default function PuertasCore({ onElegir, subtitulo }) {
  return (
    <div className="core-wrap">
      <div className="core-glow" aria-hidden="true" />
      <div className="core-inner">
        <header className="core-head">
          <h1 style={{ display:'flex', justifyContent:'center', margin:'0 0 6px' }}><LogoCorp ancho={300} /></h1>
          {subtitulo && <p className="core-sub" style={{ marginTop:6 }}>{subtitulo}</p>}
        </header>

        <div className="core-puertas">
          {ESPACIOS.map((e, i) => (
            <button key={e.id} type="button" className="core-puerta" onClick={() => onElegir(e.id)}
              style={{ '--acento': e.color, animationDelay: `${i * 70}ms` }}>
              <span className="core-puerta-icono"><IconoEspacio tipo={e.icono} /></span>
              <span className="core-puerta-txt">
                <span className="core-puerta-nombre">{e.nombre}</span>
                <span className="core-puerta-desc">{e.desc}</span>
              </span>
              <span className="core-puerta-flecha" aria-hidden="true">→</span>
            </button>
          ))}
        </div>

        <InstalarCorp />
        <footer className="core-pie">Barranquilla · LRM Corp</footer>
      </div>
    </div>
  )
}
// Ya dentro: Business → elige el negocio (mismo listado de la entrada)
export function PuertasNegocios({ onElegir, onVolver }) {
  return (
    <div className="core-wrap">
      <div className="core-glow" aria-hidden="true" />
      <div className="core-inner">
        <button type="button" onClick={onVolver} className="btn" style={{ marginBottom:18, width:'auto', alignSelf:'flex-start' }}>← LRM Corp</button>
        <header className="core-head">
          <div className="core-eyebrow">LRM CORP</div>
          <h1 className="core-title">Business</h1>
          <p className="core-sub">Elige el negocio</p>
        </header>
        <div className="core-puertas">
          {NEGOCIOS.map((n, i) => (
            <button key={n.id} type="button" className="core-puerta" disabled={!n.activo} onClick={() => n.activo && onElegir(n.id)}
              style={{ '--acento': n.color, animationDelay: `${i * 50}ms`, ...(n.activo ? {} : { opacity:0.45, cursor:'default' }) }}>
              <span className="core-puerta-icono"><IconoNegocio id={n.id} size={24} color={n.color} /></span>
              <span className="core-puerta-txt">
                <span className="core-puerta-nombre">{n.nombre}</span>
                <span className="core-puerta-desc">{n.activo ? n.desc : 'Próximamente'}</span>
              </span>
              <span className="core-puerta-flecha" aria-hidden="true">{n.activo ? '→' : ''}</span>
            </button>
          ))}
        </div>
        <footer className="core-pie">Barranquilla · LRM Corp</footer>
      </div>
    </div>
  )
}

