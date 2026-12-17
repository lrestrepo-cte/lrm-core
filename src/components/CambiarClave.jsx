// @ts-nocheck
// Cambiar la contraseña desde la app (dueño y socios que entran con usuario y contraseña).
// Primero confirma la contraseña actual y luego guarda la nueva en Supabase Auth.
import { useState } from 'react'
import { supabase } from '../lib/supabase'

const iStyle = {
  width:'100%', padding:'11px 12px', borderRadius:10, background:'rgba(255,255,255,0.06)', boxSizing:'border-box',
  border:'1px solid rgba(255,255,255,0.12)', color:'var(--text)', fontSize:14, fontFamily:'inherit', outline:'none', marginTop:4,
}

export default function CambiarClave({ usuario }) {
  const [abierto, setAbierto] = useState(false)
  if (!usuario?.email) return null   // los PIN de prueba no tienen contraseña
  return (
    <>
      <div id="clave-abrir" onClick={() => setAbierto(true)}
        style={{ width:'100%', padding:'7px 10px', borderRadius:8, background:'rgba(255,255,255,0.04)', border:'0.5px solid rgba(255,255,255,0.12)', color:'rgba(255,255,255,0.65)', fontSize:11, cursor:'pointer', textAlign:'center', fontWeight:600, boxSizing:'border-box' }}>
        🔑 Cambiar contraseña
      </div>
      {abierto && <Modal usuario={usuario} onCerrar={() => setAbierto(false)} />}
    </>
  )
}

function Modal({ usuario, onCerrar }) {
  const [f, setF] = useState({ actual:'', nueva:'', repetir:'' })
  const [ver, setVer] = useState(false)
  const [error, setError] = useState('')
  const [listo, setListo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const set = k => e => { setF(p => ({ ...p, [k]: e.target.value })); setError('') }
  const usuarioCorto = String(usuario.email).split('@')[0]

  const guardar = async () => {
    if (!f.actual) return setError('Escribe tu contraseña actual.')
    if (f.nueva.length < 6) return setError('La nueva debe tener mínimo 6 caracteres.')
    if (f.nueva !== f.repetir) return setError('La nueva contraseña no coincide en las dos casillas.')
    if (f.nueva === f.actual) return setError('La nueva es igual a la actual.')
    setGuardando(true)
    const r1 = await supabase.auth.signInWithPassword({ email: usuario.email, password: f.actual })
    if (r1.error) { setGuardando(false); return setError('La contraseña actual no es correcta.') }
    const r2 = await supabase.auth.updateUser({ password: f.nueva })
    setGuardando(false)
    if (r2.error) return setError('No se pudo cambiar: ' + r2.error.message)
    setListo(true)
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:200, padding:16 }}>
      <div style={{ background:'var(--bg2, #141414)', borderRadius:16, padding:22, width:'100%', maxWidth:380, border:'1px solid rgba(255,255,255,0.1)', color:'var(--text, #fff)' }}>
        <div style={{ fontSize:16, fontWeight:800, marginBottom:4 }}>Cambiar contraseña</div>
        <div style={{ fontSize:12, color:'rgba(255,255,255,0.5)', marginBottom:16 }}>Usuario: <b>{usuarioCorto}</b></div>
        {listo ? (
          <>
            <div id="clave-ok" style={{ fontSize:14, color:'var(--green, #4caf50)', lineHeight:1.5, marginBottom:16 }}>✓ Listo. Desde ahora entras con la contraseña nueva.</div>
            <button onClick={onCerrar} className="btn-green" style={{ width:'100%' }}>Cerrar</button>
          </>
        ) : (
          <>
            {[['actual', 'Contraseña actual'], ['nueva', 'Contraseña nueva'], ['repetir', 'Repite la nueva']].map(([k, l]) => (
              <div key={k} style={{ marginBottom:10 }}>
                <div style={{ fontSize:11, color:'rgba(255,255,255,0.5)' }}>{l}</div>
                <input id={'clave-' + k} type={ver ? 'text' : 'password'} value={f[k]} onChange={set(k)} autoComplete={k === 'actual' ? 'current-password' : 'new-password'} style={iStyle} />
              </div>
            ))}
            <label style={{ display:'flex', gap:8, alignItems:'center', fontSize:12, color:'rgba(255,255,255,0.6)', margin:'4px 0 14px', cursor:'pointer' }}>
              <input type="checkbox" checked={ver} onChange={e => setVer(e.target.checked)} /> Mostrar contraseñas
            </label>
            {error && <div style={{ fontSize:12, color:'#e05252', marginBottom:10 }}>{error}</div>}
            <div style={{ display:'flex', gap:8 }}>
              <button id="clave-guardar" onClick={guardar} disabled={guardando} className="btn-green" style={{ flex:1 }}>{guardando ? 'Guardando…' : 'Guardar'}</button>
              <button onClick={onCerrar} className="btn">Cancelar</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

