// @ts-nocheck
// MySpace · Fiscal: tranquilidad con la DIAN.
// Cómo vas contra los topes para declarar renta (con lo que ya anotas en Plata y en LRM Trade),
// cuánto impuesto se te viene, cuánto apartar al mes y los papeles que tienes que guardar.
// Todo es un estimado para planear: el valor final lo confirma el contador.
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAjuste } from './MiDia'
import { useCuentas, cop } from './Cuentas'
import { esCredito } from './Finanzas'
import { CargarFacturas, USOS } from './Facturas'
import { Declaracion } from './Declaracion'

const AZUL = '#7B93FF'
const iStyle = { width:'100%', padding:'9px 11px', borderRadius:10, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontSize:15, fontFamily:'inherit', outline:'none', marginTop:5, boxSizing:'border-box' }
const num = v => Number(String(v ?? '').replace(/[^\d.-]/g, '')) || 0
const millones = n => (n < 0 ? '−' : '') + '$' + (Math.abs(n) / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' M'
const Etq = ({ children }) => <div style={{ fontSize:11.5, color:'var(--text3)', fontWeight:600 }}>{children}</div>

// UVT por año (2027 es el valor propuesto por la DIAN; cámbialo en ⚙ si sale otro)
export const UVT_BASE = { 2025: 49799, 2026: 52374, 2027: 55673 }
const TOPES = [
  { id:'ingresos', t:'Ingresos brutos',              uvt:1400, d:'Todo lo que te entró por tu trabajo y tus negocios: lo que le cobras a los clientes de LRM Trade, honorarios, dividendos…' },
  { id:'consig',   t:'Consignaciones y depósitos',   uvt:1400, d:'Toda la plata que entra a tus cuentas, sea tuya o no (también la de clientes).' },
  { id:'compras',  t:'Compras y consumos',           uvt:1400, d:'Todo lo que pagas: gastos personales y costos del negocio.' },
  { id:'tc',       t:'Consumos con tarjeta de crédito', uvt:1400, d:'Solo lo que pagas con tarjeta de crédito.' },
  { id:'patri',    t:'Patrimonio al 31 de diciembre', uvt:4500, d:'Lo que tienes: plata en cuentas, carro, mercancía, otros bienes.' },
]
const DOCS = [
  ['exogena', 'Exógena del año (DIAN → información reportada por terceros)'],
  ['retenciones', 'Certificados de ingresos y retenciones de quien te pagó'],
  ['bancos', 'Certificados bancarios con saldo al 31 de diciembre'],
  ['extractos', 'Extractos de todo el año de cada cuenta'],
  ['gmf', 'Certificado del 4x1000 pagado'],
  ['facturas', 'Facturas electrónicas de gastos del negocio (costos de LRM)'],
  ['poliza', 'Certificado de la póliza o prepagada de salud'],
  ['dependiente', 'Registro civil de tu hija (dependiente)'],
  ['ss', 'Planillas de salud y pensión (PILA) del año'],
  ['activos', 'Soportes de tus bienes: carro, mercancía, otros'],
  ['ventas', 'Soportes de lo que vendiste (precio y lo que te costó)'],
  ['rut', 'RUT actualizado'],
]

// Impuesto de renta (cédula general) según la tabla del art. 241, en UVT
function tabla241(u) {
  if (u <= 1090) return 0
  if (u <= 1700) return (u - 1090) * 0.19
  if (u <= 4100) return (u - 1700) * 0.28 + 116
  if (u <= 8670) return (u - 4100) * 0.33 + 788
  if (u <= 18970) return (u - 8670) * 0.35 + 2296
  if (u <= 31000) return (u - 18970) * 0.37 + 5901
  return (u - 31000) * 0.39 + 10352
}

// Estimado del impuesto: compara 25% exento contra costos del negocio y se queda con el menor
export function estimarRenta({ ingresos, costos, uvt, dependiente, poliza, aportaSS }) {
  if (!ingresos || !uvt) return { impuesto: 0, gravable: 0, via: '—' }
  const incr = aportaSS ? ingresos * 0.4 * 0.285 : 0            // salud + pensión de independiente (sobre el 40%)
  const calc = conCostos => {
    const neto = ingresos - incr - (conCostos ? costos : 0)
    const dep = dependiente === '72' ? 72 * uvt : Math.min(0.1 * ingresos, 384 * uvt)
    const pol = Math.min(poliza, 192 * uvt)
    const dentroLimite = (dependiente === '72' ? 0 : dep) + pol
    const exenta = conCostos ? 0 : Math.min(0.25 * Math.max(0, neto - dentroLimite), 790 * uvt)
    const limite = Math.min(0.4 * Math.max(0, neto), 1340 * uvt)
    const beneficios = Math.min(dentroLimite + exenta, limite) + (dependiente === '72' ? dep : 0)
    const gravable = Math.max(0, neto - beneficios)
    return { gravable, impuesto: tabla241(gravable / uvt) * uvt, via: conCostos ? 'restando los costos del negocio' : 'con el 25% exento' }
  }
  const a = calc(false), b = costos > 0 ? calc(true) : null
  return b && b.impuesto < a.impuesto ? b : a
}

function Barra({ v, meta, proy }) {
  const p = meta ? v / meta * 100 : 0, pp = meta ? proy / meta * 100 : 0
  const color = p >= 100 ? 'var(--red)' : pp >= 100 ? '#E8A23A' : p >= 60 ? '#E8A23A' : 'var(--green)'
  return (
    <div style={{ position:'relative', height:9, borderRadius:5, background:'rgba(255,255,255,0.07)', overflow:'hidden', margin:'6px 0 4px' }}>
      {proy > v && <div style={{ position:'absolute', inset:0, width:`${Math.min(100, pp)}%`, background:color, opacity:0.25 }} />}
      <div style={{ position:'absolute', inset:0, width:`${Math.min(100, p)}%`, background:color, borderRadius:5 }} />
    </div>
  )
}

export default function Fiscal() {
  const hoy = new Date()
  const [anio, setAnio] = useState(hoy.getFullYear())
  const { valor: cfgGuardada, guardar } = useAjuste('fiscal')
  const [datos, setDatos] = useState(null)
  const [editar, setEditar] = useState(false)
  const [cargar, setCargar] = useState(false)
  const [recarga, setRecarga] = useState(0)
  const { cuentas, saldo } = useCuentas()
  const [local, setLocal] = useState(null)              // lo último que guardaste (se ve al instante)
  const cfg = local || cfgGuardada || {}
  const uvt = num(cfg.uvt?.[anio]) || UVT_BASE[anio] || UVT_BASE[2027]
  const ajustes = cfg.ajustes?.[anio] || {}
  const activos = cfg.activos?.[anio] || []
  const docs = cfg.docs?.[anio] || {}
  const actualizar = cambio => { const nuevo = { ...cfg, ...cambio(cfg) }; setLocal(nuevo); return guardar(nuevo) }

  // Lo del año: ingresos y gastos de MySpace + cobros y costos de LRM Trade
  useEffect(() => {
    setDatos(null)
    const de = `${anio}-01-01`, a = `${anio}-12-31`
    Promise.all([
      supabase.from('my_space_ingresos_v2').select('fecha,fuente,monto,cuenta_id').gte('fecha', de).lte('fecha', a),
      supabase.from('my_space_gastos_v2').select('fecha,monto,cuenta_id,forma_pago').gte('fecha', de).lte('fecha', a),
      supabase.from('lrm_movimientos').select('fecha,tipo,monto').gte('fecha', de).lte('fecha', a).in('tipo', ['cobro_cliente', 'abono_cliente', 'costo_proveedor']),
      supabase.from('my_space_gastos_v2').select('monto,iva,uso_fiscal,cufe,numero_factura').gte('fecha', de).lte('fecha', a).not('numero_factura', 'is', null),
    ]).then(([i, g, m, f]) => setDatos({ ingresos: i.data || [], gastos: g.data || [], lrm: m.data || [], facturas: f.error ? null : f.data || [] }))
  }, [anio, recarga])

  const R = useMemo(() => {
    if (!datos) return null
    const sum = (xs, f = () => true) => xs.filter(f).reduce((s, x) => s + num(x.monto), 0)
    const credito = new Set(cuentas.filter(esCredito).map(c => c.id))
    const lrmCobros = sum(datos.lrm, x => x.tipo === 'cobro_cliente')
    const lrmAbonos = sum(datos.lrm, x => x.tipo === 'abono_cliente')
    const lrmCostos = sum(datos.lrm, x => x.tipo === 'costo_proveedor')
    // Los retiros de LRM Trade (fuente "inversiones") no se suman: ya están en lo que le cobras a los clientes
    const otrosIngresos = sum(datos.ingresos, x => x.fuente !== 'inversiones')
    const entradas = sum(datos.ingresos, x => x.fuente !== 'inversiones')
    const gastos = sum(datos.gastos)
    const tc = sum(datos.gastos, x => credito.has(x.cuenta_id) || /cr[eé]dito/i.test(x.forma_pago || ''))
    const saldosCuentas = cuentas.filter(c => !esCredito(c) && (c.dueno || 'luis') === 'luis').reduce((s, c) => s + (saldo[c.id]?.saldo || 0), 0)
    const bienes = activos.reduce((s, x) => s + num(x.valor), 0)
    const v = {
      ingresos: lrmCobros + otrosIngresos + num(ajustes.ingresos),
      consig: lrmAbonos + entradas + num(ajustes.consig),
      compras: gastos + lrmCostos + num(ajustes.compras),
      tc: tc + num(ajustes.tc),
      patri: (anio === hoy.getFullYear() ? saldosCuentas : 0) + bienes + num(ajustes.patri),
    }
    // Proyección al cierre del año con el ritmo que llevas (solo el año en curso)
    const ini = new Date(anio, 0, 1), fin = new Date(anio, 11, 31)
    const frac = anio < hoy.getFullYear() ? 1 : anio > hoy.getFullYear() ? 0 : Math.max(0.02, (hoy - ini) / (fin - ini))
    const proy = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'patri' || !frac ? x : x / frac]))
    const fac = datos.facturas || []
    const facPor = k => sum(fac, x => (x.uso_fiscal || 'personal') === k)
    const facturas = datos.facturas ? { n: fac.length, total: sum(fac), iva: fac.reduce((s, x) => s + num(x.iva), 0), personal: facPor('personal'), negocio: facPor('negocio'), salud: facPor('salud') } : null
    const porFuente = {}
    datos.ingresos.filter(x => !['inversiones', 'zabu', 'rv', 'bombas'].includes(x.fuente)).forEach(x => { porFuente[x.fuente || 'otro'] = (porFuente[x.fuente || 'otro'] || 0) + num(x.monto) })
    return { v, proy, frac, lrmCobros, lrmCostos, otrosIngresos, saldosCuentas, bienes, facturas, porFuente }
  }, [datos, cuentas, saldo, ajustes, activos, anio])

  if (!R) return <div className="panel" style={{ fontSize:13, color:'var(--text3)' }}>Cargando tu año fiscal…</div>

  const obliga = TOPES.filter(t => R.v[t.id] >= t.uvt * uvt)
  const obligaraProy = TOPES.filter(t => R.proy[t.id] >= t.uvt * uvt && R.v[t.id] < t.uvt * uvt)
  const costosNegocio = R.lrmCostos + (R.facturas?.negocio || 0)
  const polizaAnio = Math.max(num(cfg.poliza_anual), R.facturas?.salud || 0)
  const est = estimarRenta({ ingresos: R.proy.ingresos, costos: costosNegocio / (R.frac || 1), uvt, dependiente: cfg.dependiente || '10', poliza: polizaAnio, aportaSS: !!cfg.aporta_ss })
  const ivaTope = 3500 * uvt, ivaProy = R.lrmCobros / (R.frac || 1)
  const mesesRestantes = anio === hoy.getFullYear() ? 12 - hoy.getMonth() : 12
  const ssMes = (R.proy.ingresos / 12) * 0.4 * 0.285
  const docsListos = DOCS.filter(([k]) => docs[k]).length

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12, marginBottom:14, flexWrap:'wrap' }}>
        <div>
          <div style={{ fontSize:17, fontWeight:800, color:'var(--text)' }}>🧾 Fiscal</div>
          <div style={{ fontSize:12, color:'var(--text3)', marginTop:2 }}>Cómo vas con la DIAN en el año {anio}. Lo declaras entre agosto y octubre de {anio + 1}.</div>
        </div>
        <div style={{ display:'flex', gap:6 }}>
          {[hoy.getFullYear() - 1, hoy.getFullYear(), hoy.getFullYear() + 1].map(a => (
            <button key={a} id={`fis-anio-${a}`} type="button" onClick={() => setAnio(a)} className="btn" style={{ width:'auto', padding:'6px 12px', fontSize:12, ...(a === anio ? { background:`${AZUL}26`, color:AZUL, borderColor:`${AZUL}66` } : {}) }}>{a}</button>
          ))}
          <button id="fis-cargar" type="button" onClick={() => setCargar(true)} className="btn-gold" style={{ width:'auto', padding:'6px 12px', fontSize:12 }}>📎 Facturas</button>
          <button id="fis-editar" type="button" onClick={() => setEditar(e => !e)} className="btn" style={{ width:'auto', padding:'6px 12px', fontSize:12 }}>{editar ? 'Listo' : '⚙ Datos'}</button>
        </div>
      </div>

      {/* Veredicto */}
      <div id="fis-veredicto" className="panel" style={{ marginBottom:14, borderColor: obliga.length ? 'rgba(232,93,74,0.4)' : obligaraProy.length ? 'rgba(232,162,58,0.4)' : 'rgba(76,175,80,0.35)' }}>
        <div style={{ fontSize:15, fontWeight:800, color:'var(--text)' }}>
          {obliga.length ? `📌 Por el ${anio} te toca declarar renta` : obligaraProy.length ? `⚠️ A este ritmo te va a tocar declarar el ${anio}` : `✓ Por ahora no pasas ningún tope del ${anio}`}
        </div>
        <div style={{ fontSize:12.5, color:'var(--text2)', marginTop:4 }}>
          {obliga.length ? `Pasaste: ${obliga.map(t => t.t.toLowerCase()).join(', ')}. No es malo: solo significa que declaras. Lo importante es tener todo soportado y la plata del impuesto apartada.`
            : obligaraProy.length ? `Con lo que llevas, al cierre pasarías: ${obligaraProy.map(t => t.t.toLowerCase()).join(', ')}. Ve guardando los soportes desde ya.`
            : 'Sigue anotando todo en Plata y en LRM Trade para que este cálculo sea real.'}
        </div>
        <div style={{ fontSize:11, color:'var(--text4)', marginTop:6 }}>Basta con pasar uno de los topes. UVT {anio}: {cop(uvt)}{anio === 2027 && !cfg.uvt?.[2027] ? ' (valor propuesto por la DIAN)' : ''}.</div>
      </div>

      {/* Topes */}
      <div className="panel" style={{ marginBottom:14 }}>
        <div style={{ fontSize:11, letterSpacing:2, fontWeight:700, color:'var(--text3)', marginBottom:10 }}>LOS 5 TOPES</div>
        {TOPES.map(t => {
          const tope = t.uvt * uvt, v = R.v[t.id], p = R.proy[t.id]
          return (
            <div key={t.id} className="fis-tope" style={{ padding:'8px 0', borderTop:'1px solid var(--border)' }}>
              <div style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:13 }}>
                <span style={{ color:'var(--text)', fontWeight:700 }}>{v >= tope ? '🔴' : p >= tope ? '🟠' : '🟢'} {t.t}</span>
                <span style={{ color:'var(--text2)', whiteSpace:'nowrap' }}><b>{millones(v)}</b> de {millones(tope)}</span>
              </div>
              <Barra v={v} meta={tope} proy={p} />
              <div style={{ fontSize:11, color:'var(--text3)' }}>{t.d}{R.frac < 1 && t.id !== 'patri' && p > v ? ` · a este ritmo cierras en ${millones(p)}` : ''}{v < tope ? ` · te quedan ${millones(tope - v)}` : ''}</div>
            </div>
          )
        })}
        <div style={{ fontSize:11, color:'var(--text4)', marginTop:8 }}>De dónde sale: LRM Trade (cobros {millones(R.lrmCobros)}, costos {millones(R.lrmCostos)}) + Plata (ingresos {millones(R.otrosIngresos)}). Los retiros de LRM no se suman dos veces. Lo que no anotas en la app, súmalo en ⚙ Datos.</div>
      </div>

      {/* Facturas electrónicas del año */}
      <div className="panel" style={{ marginBottom:14 }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
          <div style={{ fontSize:11, letterSpacing:2, fontWeight:700, color:'var(--text3)' }}>FACTURAS ELECTRÓNICAS DEL {anio}</div>
          <button type="button" onClick={() => setCargar(true)} className="btn" style={{ width:'auto', fontSize:11.5, padding:'4px 10px' }}>📎 Cargar</button>
        </div>
        {!R.facturas ? <div style={{ fontSize:12, color:'#E8A23A' }}>Falta correr el SQL 36 en Supabase para guardar facturas.</div>
          : R.facturas.n === 0 ? <div style={{ fontSize:12.5, color:'var(--text3)' }}>Aún no has cargado facturas de este año. Cada vez que te llegue una al correo, sube el .zip o el .xml aquí: así llegas a la declaración con todo soportado.</div>
          : (
            <div id="fis-facturas" style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap:8 }}>
              {[['Facturas', `${R.facturas.n} · ${millones(R.facturas.total)}`], [USOS.negocio, millones(R.facturas.negocio)], [USOS.salud, millones(R.facturas.salud)], [USOS.personal, millones(R.facturas.personal)], ['IVA pagado', millones(R.facturas.iva)]].map(([l, v]) => (
                <div key={l} style={{ padding:'8px 10px', borderRadius:9, background:'var(--bg4)' }}>
                  <div style={{ fontSize:10, color:'var(--text4)', textTransform:'uppercase', letterSpacing:0.8 }}>{l}</div>
                  <div style={{ fontSize:14, fontWeight:800, color:'var(--text)' }}>{v}</div>
                </div>
              ))}
            </div>
          )}
        {R.facturas?.n > 0 && <div style={{ fontSize:11, color:'var(--text4)', marginTop:8 }}>Los costos de LRM Trade con factura y la salud ya cuentan en el impuesto estimado. Lo personal suma al 1% de compras con factura electrónica.</div>}
      </div>

      <Declaracion key={anio} anio={anio} uvt={uvt} uvtPresentacion={num(cfg.uvt?.[anio + 1]) || UVT_BASE[anio + 1] || uvt}
        guardada={cfg.declaracion?.[anio]} poliza={polizaAnio}
        desdeApp={{
          ingresos: [
            ...(R.lrmCobros ? [{ concepto:'LRM Trade Consulting · cobros a clientes', valor: Math.round(R.lrmCobros), cedula:'no_laboral' }] : []),
            ...Object.entries(R.porFuente).map(([f, v]) => ({ concepto: `Plata · ${f}`, valor: Math.round(v), cedula: ['honorarios', 'freelance'].includes(f) ? 'trabajo' : 'no_laboral' })),
          ],
          costos: costosNegocio, comprasFE: R.facturas ? R.facturas.personal + R.facturas.salud : 0,
        }}
        onGuardar={v => actualizar(c => ({ declaracion: { ...(c.declaracion || {}), [anio]: v } }))} />

      {cargar && <CargarFacturas cedula={cfg.cedula} onCerrar={() => setCargar(false)} onGuardado={() => { setCargar(false); setRecarga(x => x + 1) }} />}

      {/* IVA */}
      <div className="panel" style={{ marginBottom:14 }}>
        <div style={{ fontSize:11, letterSpacing:2, fontWeight:700, color:'var(--text3)', marginBottom:6 }}>IVA · NO RESPONSABLE</div>
        <div style={{ display:'flex', justifyContent:'space-between', fontSize:13, color:'var(--text2)' }}><span>Ingresos de LRM Trade en el año</span><b style={{ color:'var(--text)' }}>{millones(R.lrmCobros)} de {millones(ivaTope)}</b></div>
        <Barra v={R.lrmCobros} meta={ivaTope} proy={ivaProy} />
        <div style={{ fontSize:11.5, color:'var(--text3)' }}>
          {R.lrmCobros >= ivaTope ? '🔴 Pasaste 3.500 UVT: te toca volverte responsable de IVA. Habla con el contador ya.'
            : ivaProy >= ivaTope ? '🟠 A este ritmo pasas 3.500 UVT este año. Habla con el contador antes de que pase.'
            : `🟢 Sigues como no responsable de IVA (casilla 49 del RUT) mientras no pases ${millones(ivaTope)} en el año.`}
        </div>
      </div>

      {/* Lo que se viene */}
      <div className="panel" style={{ marginBottom:14 }}>
        <div style={{ fontSize:11, letterSpacing:2, fontWeight:700, color:'var(--text3)', marginBottom:10 }}>EL IMPUESTO QUE SE VIENE (ESTIMADO)</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(170px, 100%), 1fr))', gap:10 }}>
          {[['Ingresos del año (proyectado)', millones(R.proy.ingresos)], ['Renta gravable', millones(est.gravable)], ['Impuesto estimado', cop(est.impuesto)], [`Apartar al mes${anio === hoy.getFullYear() ? ` (${mesesRestantes} meses)` : ''}`, cop(est.impuesto / Math.max(1, mesesRestantes))]].map(([l, v], i) => (
            <div key={l} style={{ padding:'10px 12px', borderRadius:10, background:'var(--bg4)' }}>
              <div style={{ fontSize:10.5, color:'var(--text4)', textTransform:'uppercase', letterSpacing:1 }}>{l}</div>
              <div id={i === 2 ? 'fis-impuesto' : undefined} style={{ fontSize:17, fontWeight:800, color: i >= 2 ? 'var(--gold)' : 'var(--text)' }}>{v}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize:11.5, color:'var(--text3)', marginTop:8 }}>Calculado {est.via}, con tu hija como dependiente{polizaAnio ? ` y ${cop(polizaAnio)} de póliza de salud` : ''}{cfg.aporta_ss ? ' y tus aportes de salud y pensión' : ''}. Es para planear: el valor final lo confirma el contador.</div>
        {!cfg.aporta_ss && R.proy.ingresos / 12 >= 1750000 && (
          <div style={{ fontSize:11.5, color:'#E8A23A', marginTop:8 }}>⚠️ Como independiente que gana más de un salario mínimo, te toca cotizar salud y pensión: unos <b>{cop(ssMes)}</b> al mes (28,5% sobre el 40% de lo que ganas). Además te baja el impuesto y te sirve para el crédito.</div>
        )}
      </div>

      {/* Papeles */}
      <div className="panel" style={{ marginBottom:14 }}>
        <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
          <div style={{ fontSize:11, letterSpacing:2, fontWeight:700, color:'var(--text3)' }}>PAPELES DEL {anio}</div>
          <div style={{ fontSize:12, color: docsListos === DOCS.length ? 'var(--green)' : 'var(--text3)' }}>{docsListos} de {DOCS.length}</div>
        </div>
        {DOCS.map(([k, t]) => (
          <label key={k} className="fis-doc" style={{ display:'flex', gap:10, alignItems:'center', padding:'7px 0', borderTop:'1px solid var(--border)', fontSize:13, color: docs[k] ? 'var(--text3)' : 'var(--text)', cursor:'pointer' }}>
            <input type="checkbox" checked={!!docs[k]} onChange={e => actualizar(c => ({ docs: { ...(c.docs || {}), [anio]: { ...docs, [k]: e.target.checked } } }))} />
            <span style={{ textDecoration: docs[k] ? 'line-through' : 'none' }}>{t}</span>
          </label>
        ))}
        <div style={{ fontSize:11, color:'var(--text4)', marginTop:8 }}>Guárdalos en D:\Declaracion de renta\AG {anio} y en la nube. Consérvalos al menos 5 años.</div>
      </div>

      {/* Datos que no salen solos */}
      {editar && <DatosFiscales anio={anio} cfg={cfg} uvt={uvt} activos={activos} ajustes={ajustes} saldosCuentas={R.saldosCuentas} esActual={anio === hoy.getFullYear()} onGuardar={actualizar} />}
    </div>
  )
}

function DatosFiscales({ anio, cfg, uvt, activos, ajustes, saldosCuentas, esActual, onGuardar }) {
  const [f, setF] = useState({
    cedula: cfg.cedula || '', uvt: String(cfg.uvt?.[anio] || ''), dependiente: cfg.dependiente || '10', poliza_anual: String(cfg.poliza_anual || ''), aporta_ss: !!cfg.aporta_ss,
    ingresos: String(ajustes.ingresos || ''), consig: String(ajustes.consig || ''), compras: String(ajustes.compras || ''), tc: String(ajustes.tc || ''), patri: String(ajustes.patri || ''),
  })
  const [bienes, setBienes] = useState(activos.length ? activos : [{ nombre:'', valor:'' }])
  const set = k => e => setF(p => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const guardar = () => onGuardar(c => ({
    uvt: { ...(c.uvt || {}), ...(num(f.uvt) ? { [anio]: num(f.uvt) } : {}) },
    cedula: String(f.cedula || '').replace(/\D/g, ''), dependiente: f.dependiente, poliza_anual: num(f.poliza_anual), aporta_ss: f.aporta_ss,
    ajustes: { ...(c.ajustes || {}), [anio]: { ingresos: num(f.ingresos), consig: num(f.consig), compras: num(f.compras), tc: num(f.tc), patri: num(f.patri) } },
    activos: { ...(c.activos || {}), [anio]: bienes.filter(b => b.nombre && num(b.valor)).map(b => ({ nombre: b.nombre, valor: num(b.valor) })) },
  }))
  const campo = (k, l, ph) => <div><Etq>{l}</Etq><input id={`fis-${k}`} inputMode="numeric" value={f[k]} onChange={set(k)} placeholder={ph} style={iStyle} /></div>
  return (
    <div className="panel" id="fis-datos">
      <div style={{ fontSize:11, letterSpacing:2, fontWeight:700, color:'var(--text3)', marginBottom:10 }}>DATOS DEL {anio}</div>
      <div style={{ fontSize:12.5, fontWeight:700, color:'var(--text)', margin:'4px 0 6px' }}>Tus bienes al 31 de diciembre (por lo que te costaron)</div>
      {bienes.map((b, i) => (
        <div key={i} style={{ display:'grid', gridTemplateColumns:'1fr 1fr auto', gap:8, marginBottom:6 }}>
          <input className="fis-bien-nombre" value={b.nombre} onChange={e => setBienes(x => x.map((y, j) => j === i ? { ...y, nombre: e.target.value } : y))} placeholder="Ej: Carro ZXU741" style={iStyle} />
          <input className="fis-bien-valor" inputMode="numeric" value={b.valor} onChange={e => setBienes(x => x.map((y, j) => j === i ? { ...y, valor: e.target.value } : y))} placeholder="27000000" style={iStyle} />
          <button type="button" onClick={() => setBienes(x => x.filter((_, j) => j !== i))} className="btn" style={{ width:'auto', marginTop:5 }}>✕</button>
        </div>
      ))}
      <button type="button" id="fis-bien-mas" onClick={() => setBienes(x => [...x, { nombre:'', valor:'' }])} className="btn" style={{ width:'auto', fontSize:12, padding:'5px 12px' }}>+ Bien</button>
      {esActual && <div style={{ fontSize:11, color:'var(--text4)', marginTop:6 }}>La plata de tus cuentas personales ({cop(saldosCuentas)}) ya se suma sola.</div>}

      <div style={{ fontSize:12.5, fontWeight:700, color:'var(--text)', margin:'14px 0 6px' }}>Para el impuesto</div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap:10 }}>
        <div><Etq>Tu hija como dependiente</Etq><select id="fis-dependiente" value={f.dependiente} onChange={set('dependiente')} style={iStyle}><option value="10">10% de los ingresos (lo que más te sirve)</option><option value="72">72 UVT fijos</option></select></div>
        {campo('poliza_anual', 'Póliza o prepagada de salud en el año ($)', '1608117')}
        <label style={{ display:'flex', gap:8, alignItems:'center', fontSize:13, color:'var(--text2)', marginTop:18 }}><input id="fis-ss" type="checkbox" checked={f.aporta_ss} onChange={set('aporta_ss')} /> Pago salud y pensión como independiente</label>
        {campo('uvt', `UVT ${anio} (si cambia)`, String(UVT_BASE[anio] || ''))}
        {campo('cedula', 'Tu cédula (para revisar que las facturas estén a tu nombre)', '')}
      </div>

      <div style={{ fontSize:12.5, fontWeight:700, color:'var(--text)', margin:'14px 0 2px' }}>Lo que no anotas en la app (se suma a cada tope)</div>
      <div style={{ fontSize:11, color:'var(--text4)', marginBottom:6 }}>Ej.: plata de terceros que pasó por tus cuentas, compras que no anotaste, otros bienes.</div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(170px, 100%), 1fr))', gap:10 }}>
        {campo('ingresos', 'Ingresos extra', '0')}
        {campo('consig', 'Consignaciones extra', '0')}
        {campo('compras', 'Compras extra', '0')}
        {campo('tc', 'Tarjeta de crédito extra', '0')}
        {campo('patri', 'Patrimonio extra', '0')}
      </div>
      <button id="fis-guardar" type="button" onClick={guardar} className="btn-gold" style={{ marginTop:14 }}>Guardar datos</button>
    </div>
  )
}


