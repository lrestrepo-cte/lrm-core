// @ts-nocheck
// LRM Trade Consulting · Cargas y guías
// Recibos de bodega (warehouse receipt) tal cual llegan de RD Star u otra bodega,
// piezas con medidas, cálculo de cobro/costo/margen y trazabilidad con un clic por etapa.
// Tablas: lrm_bodegas, lrm_cargas, lrm_carga_piezas, lrm_carga_eventos, lrm_movimientos (SQL 06)
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { hoyISO, fechaCorta, NICHOS_LRM, nichoPrincipal } from './LRMClientes'
import { ETAPAS } from './Dashboard'
import { useDivisas } from '../../lib/divisas'
import Documentos from '../../components/Documentos'
import { ESTADOS_GUIA, NOMBRE_TRANSP, transportadoraDe, linkPrueba, horasSinBodega, enAlerta, actualizarRastreo, refrescarPendientes } from './rastreoGuias'
import { BODEGA_POR_DEFECTO, useDatosLRM, AVISOS_LRM, DIAS_TRANSITO, logoDocumentoHTML, linkRastreo } from './datosLRM'
import { linkWhatsApp } from './LRMClientes'
import { clientePorCasillero } from './casillero'
import { useTarifas, escaleraPara, costoPara, escalonDe, tramoTexto, cobroCarga, cantidadCobro, unidadCobro, costoCarga, UNIDAD_CORTA, PULG3_POR_PIE3, pulg3Carga } from './tarifasLRM'

const cop = n => '$' + Math.round(Math.abs(n || 0)).toLocaleString('es-CO')
const n2 = v => Number(String(v ?? '').replace(',', '.')) || 0
const fmt = (v, d = 1) => Number(v || 0).toLocaleString('es-CO', { maximumFractionDigits: d })
const LB_A_KG = 0.45359237
const PIE3_A_M3 = 0.0283168
// Cómo se lee la base del costo: kg/lb reales, m³ (CBM) o unidades
const UNI_COSTO_TXT = { kg:'kg reales', lb:'lb reales', cbm:'m³ (CBM)', unidad:'u' }
const OPCIONES_COSTO = [['kg','kg real'],['lb','lb real'],['cbm','CBM (m³)'],['unidad','unidad']]
const pies3Pieza = p => (n2(p.largo) * n2(p.ancho) * n2(p.alto)) / 1728

const iStyle = {
  width:'100%', padding:'8px 10px', borderRadius:8, background:'rgba(255,255,255,0.06)',
  border:'1px solid var(--border)', color:'var(--text)', fontSize:13, fontFamily:'inherit', outline:'none', marginTop:4,
}
const Etiqueta = ({ children }) => <div style={{ fontSize:11, color:'var(--text3)' }}>{children}</div>
const Vacio = ({ children }) => <div style={{ fontSize:12, color:'var(--text4)', padding:'30px 0', textAlign:'center' }}>{children}</div>
const etapaDe = id => ETAPAS.find(e => e.id === id) || ETAPAS[0]
const siguiente = id => ETAPAS[ETAPAS.findIndex(e => e.id === id) + 1]
const anterior  = id => ETAPAS[ETAPAS.findIndex(e => e.id === id) - 1]

// Costo de la bodega en US$/kg según la categoría (ej. RD Star: Perfumes = 5)
export const usdDe = (bodega, categoria) => Number(bodega?.tarifas_usd?.[categoria] || 0)

// De dónde sale el servicio según el país de la bodega
export const origenDe = (bodega) => { const p = (bodega?.pais || '').toLowerCase(); return p.includes('china') ? 'China' : p.includes('pan') ? 'Panamá' : 'Miami' }

export function totalesPiezas(piezas) {
  const piezasTot = piezas.reduce((s, p) => s + n2(p.cantidad), 0)
  const lb = piezas.reduce((s, p) => s + n2(p.cantidad) * n2(p.peso_lb), 0)
  const pies3 = piezas.reduce((s, p) => s + n2(p.cantidad) * (n2(p.pies3) || pies3Pieza(p)), 0)
  return { piezas: piezasTot, lb, kg: lb * LB_A_KG, pies3, m3: pies3 * PIE3_A_M3 }
}

export default function Cargas() {
  const [cargas, setCargas] = useState([])
  const [bodegas, setBodegas] = useState([])
  const [clientes, setClientes] = useState([])
  const [cargando, setCargando] = useState(true)
  const [faltaTabla, setFaltaTabla] = useState(false)
  const [filtroEtapa, setFiltroEtapa] = useState('activas')
  const [filtroBodega, setFiltroBodega] = useState('')
  const [buscar, setBuscar] = useState('')
  const [nuevo, setNuevo] = useState(false)
  const [detalle, setDetalle] = useState(null)
  const [verBodegas, setVerBodegas] = useState(false)
  const [avisar, setAvisar] = useState(null)            // { carga, etapa } para mandar el aviso al cliente
  const [relacion, setRelacion] = useState(null)        // ids de cargas con que arranca la relación de carga
  const [verCbm, setVerCbm] = useState(false)           // pasar cargas guardadas a costo por CBM
  const [prealertas, setPrealertas] = useState(null)    // avisos de compra de los clientes (null = falta el SQL 35)
  const [verPre, setVerPre] = useState(false)
  const [preInicial, setPreInicial] = useState(null)    // prealerta con la que arranca un recibo nuevo

  const cargar = async () => {
    const [ca, bo, cl] = await Promise.all([
      supabase.from('lrm_cargas').select('*').order('orden', { ascending:false }),
      supabase.from('lrm_bodegas').select('*').order('created_at'),
      supabase.from('lrm_clientes').select('*').order('nombre'),
    ])
    if ([ca, bo, cl].some(r => r.error)) { setFaltaTabla(true); setCargando(false); return }
    let bods = bo.data || []
    if (bods.length === 0) {   // sin bodegas: se crea RD Star 1 para poder trabajar de una vez
      const { data } = await supabase.from('lrm_bodegas').insert(BODEGA_POR_DEFECTO).select()
      bods = data || []
    }
    setCargas(ca.data || []); setBodegas(bods); setClientes(cl.data || []); setCargando(false)
    const pr = await supabase.from('lrm_prealertas').select('*').eq('estado', 'pendiente').order('created_at')
    setPrealertas(pr.error ? null : pr.data || [])
  }
  useEffect(() => { cargar() }, [])

  const nombreCliente = id => clientes.find(c => c.id === id)?.nombre
  const nombreBodega = id => bodegas.find(b => b.id === id)?.nombre || '—'

  const lista = useMemo(() => cargas.filter(c =>
    (filtroEtapa === 'todas' || (filtroEtapa === 'activas' ? c.etapa !== 'entregada' : c.etapa === filtroEtapa)) &&
    (!filtroBodega || c.bodega_id === filtroBodega) &&
    (!buscar || [c.guia, c.referencia, c.seguimiento, c.remitente, c.descripcion, nombreCliente(c.cliente_id), String(c.orden)].join(' ').toLowerCase().includes(buscar.toLowerCase()))
  ), [cargas, filtroEtapa, filtroBodega, buscar, clientes])

  const avanzar = async (c, etapa) => {
    if (!etapa) return
    setCargas(prev => prev.map(x => x.id === c.id ? { ...x, etapa } : x))
    const extra = etapa === 'entregada' ? { fecha_entrega: hoyISO() } : etapa === 'transito' ? { fecha_salida: hoyISO() } : {}
    await supabase.from('lrm_cargas').update({ etapa, ...extra }).eq('id', c.id)
    await supabase.from('lrm_carga_eventos').insert({ carga_id: c.id, etapa })
    cargar()
    setAvisar({ carga: { ...c, etapa }, etapa })        // al cambiar de etapa, se propone avisarle al cliente
  }

  if (faltaTabla) return (
    <div className="panel" style={{ maxWidth:560, border:'1px solid rgba(224,82,82,0.3)' }}>
      <div style={{ fontSize:15, fontWeight:700, color:'var(--text)', marginBottom:8 }}>Falta crear las tablas de Logística</div>
      <div style={{ fontSize:13, color:'var(--text3)', lineHeight:1.7 }}>Corre en Supabase (SQL Editor) el archivo <b>06_lrm_logistica.sql</b> y recarga la página.</div>
    </div>
  )
  if (cargando) return <div style={{ textAlign:'center', padding:'50px 0', color:'var(--text3)' }}>Cargando…</div>

  const activas = cargas.filter(c => c.etapa !== 'entregada')

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
      {/* Barra de acciones */}
      <div style={{ display:'flex', justifyContent:'space-between', gap:10, flexWrap:'wrap' }}>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap', alignItems:'center' }}>
          <button onClick={() => setFiltroBodega('')} className={!filtroBodega ? 'btn-gold' : 'btn'} style={{ fontSize:11 }}>Todas las bodegas</button>
          {bodegas.filter(b => b.activa).map(b => (
            <button key={b.id} onClick={() => setFiltroBodega(b.id)} className={filtroBodega === b.id ? 'btn-gold' : 'btn'} style={{ fontSize:11 }}>{b.nombre}</button>
          ))}
          <button onClick={() => setVerBodegas(true)} className="btn" style={{ fontSize:11 }}>⚙ Bodegas</button>
        </div>
        <div style={{ display:'flex', gap:8 }}>
          {prealertas && <button id="btn-prealertas" onClick={() => setVerPre(true)} className={prealertas.length ? 'btn-gold' : 'btn'} style={{ padding:'9px 14px', ...(prealertas.some(enAlerta) ? { background:'rgba(224,82,82,0.15)', borderColor:'var(--red)', color:'var(--red)' } : {}) }}>📬 Prealertas{prealertas.length ? ` (${prealertas.length})` : ''}{prealertas.some(enAlerta) ? ` · 🚨 ${prealertas.filter(enAlerta).length}` : ''}</button>}
          <button id="btn-cbm" onClick={() => setVerCbm(true)} className="btn" style={{ padding:'9px 14px' }}>📦 Costo por CBM</button>
          <button id="btn-relacion" onClick={() => setRelacion([])} className="btn" style={{ padding:'9px 14px' }}>📋 Relación de recibidos</button>
          <button onClick={() => setNuevo(true)} className="btn-gold" style={{ padding:'9px 18px' }}>+ Recibo de bodega</button>
        </div>
      </div>

      {/* Etapas */}
      <div className="panel" style={{ padding:'14px 16px' }}>
        <div style={{ display:'flex', gap:4 }}>
          {[{ id:'activas', label:'En camino', color:'var(--gold)', n: activas.length }, ...ETAPAS.map(e => ({ ...e, n: cargas.filter(c => c.etapa === e.id).length }))].map(e => (
            <button key={e.id} onClick={() => setFiltroEtapa(filtroEtapa === e.id ? 'todas' : e.id)}
              style={{ flex:1, background: filtroEtapa === e.id ? 'var(--bg4)' : 'transparent', border:'1px solid ' + (filtroEtapa === e.id ? 'var(--border2)' : 'transparent'), borderRadius:10, padding:'8px 4px', cursor:'pointer', fontFamily:'inherit' }}>
              <div style={{ height:4, borderRadius:2, background: e.n ? e.color : 'rgba(255,255,255,0.06)', marginBottom:6 }} />
              <div style={{ fontSize:18, fontWeight:800, color: e.n ? 'var(--text)' : 'var(--text4)' }}>{e.n}</div>
              <div style={{ fontSize:10, color:'var(--text3)', lineHeight:1.2 }}>{e.label}</div>
            </button>
          ))}
        </div>
      </div>

      <input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar por recibo, cliente, referencia o remitente…" style={{ ...iStyle, marginTop:0, padding:'10px 12px' }} />

      {/* Lista */}
      {lista.length === 0 ? <Vacio>{cargas.length === 0 ? 'Todavía no hay cargas. Dale a "+ Recibo de bodega" para registrar la primera.' : 'Ninguna carga coincide con el filtro.'}</Vacio> : (
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          {lista.map(c => {
            const e = etapaDe(c.etapa), sig = siguiente(c.etapa)
            const cobro = cobroCarga(c), costo = costoCarga(c)
            const idx = ETAPAS.findIndex(x => x.id === c.etapa)
            return (
              <div key={c.id} className="panel" style={{ padding:'14px 16px', borderLeft:`3px solid ${e.color}` }}>
                <div style={{ display:'flex', justifyContent:'space-between', gap:12, flexWrap:'wrap', cursor:'pointer' }} onClick={() => setDetalle(c)}>
                  <div style={{ minWidth:0 }}>
                    <div style={{ fontSize:11, color:'var(--text3)' }}>Orden #{c.orden} · WR {c.guia} · {nombreBodega(c.bodega_id)} · {fechaCorta(c.fecha_recibo)}</div>
                    <div style={{ fontSize:15, fontWeight:800, color:'var(--text)', marginTop:2 }}>{nombreCliente(c.cliente_id) || c.referencia || 'Sin cliente'}</div>
                    {c.seguimiento && <div style={{ fontSize:12, color:'var(--gold)', marginTop:2 }}>📌 {c.seguimiento}</div>}
                    <div style={{ fontSize:12, color:'var(--text3)', marginTop:2 }}>
                      {[c.descripcion, c.remitente && `de ${c.remitente}`].filter(Boolean).join(' · ')}
                    </div>
                    <div style={{ fontSize:12, color:'var(--text2)', marginTop:6 }}>
                      {c.piezas} pzs · {fmt(c.libras, 0)} lb · {fmt(c.peso_kg)} kg · {fmt(c.pies3, 2)} ft³ · {c.modalidad === 'aereo' ? 'Aéreo' : 'Marítimo'}
                    </div>
                  </div>
                  <div style={{ textAlign:'right' }}>
                    <div style={{ fontSize:14, fontWeight:800, color:'var(--gold)' }}>{cop(cobro)}</div>
                    <div style={{ fontSize:11, color:'var(--green)' }}>margen {cop(cobro - costo)}</div>
                    {!c.facturada && cobro > 0 && <div style={{ fontSize:10, color:'#E8A23A', marginTop:2 }}>sin pasar a Caja</div>}
                  </div>
                </div>
                {/* Trazabilidad */}
                <div style={{ display:'flex', alignItems:'center', gap:8, marginTop:12, flexWrap:'wrap' }}>
                  <div style={{ display:'flex', gap:3, flex:1, minWidth:200 }}>
                    {ETAPAS.map((x, i) => (
                      <div key={x.id} title={x.label} style={{ flex:1 }}>
                        <div style={{ height:5, borderRadius:3, background: i <= idx ? e.color : 'rgba(255,255,255,0.07)' }} />
                        <div style={{ fontSize:9, color: i === idx ? e.color : 'var(--text4)', marginTop:3, textAlign:'center', fontWeight: i === idx ? 700 : 400 }}>{x.label}</div>
                      </div>
                    ))}
                  </div>
                  {sig && <button onClick={() => avanzar(c, sig.id)} className="btn" style={{ fontSize:11, borderColor:sig.color, color:sig.color }}>→ {sig.label}</button>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {nuevo && <ModalRecibo bodegas={bodegas.filter(b => b.activa)} clientes={clientes} prealertas={prealertas || []} preInicial={preInicial} onCerrar={() => { setNuevo(false); setPreInicial(null) }} onGuardado={() => { setNuevo(false); setPreInicial(null); cargar() }} />}
      {verPre && <ModalPrealertas lista={prealertas || []} clientes={clientes} onCerrar={() => setVerPre(false)} onCambio={cargar} onRecibir={x => { setVerPre(false); setPreInicial(x); setNuevo(true) }} />}
      {detalle && <ModalDetalle carga={detalle} cliente={nombreCliente(detalle.cliente_id)} clienteFicha={clientes.find(x => x.id === detalle.cliente_id)} bodega={bodegas.find(b => b.id === detalle.bodega_id)}
        onAvanzar={avanzar} onAvisar={(c) => { setDetalle(null); setAvisar({ carga:c, etapa:c.etapa }) }} onRelacion={(c) => { setDetalle(null); setRelacion([c.id]) }} onCerrar={() => setDetalle(null)} onCambio={() => { setDetalle(null); cargar() }} />}
      {verCbm && <ModalCostoCBM cargas={cargas} bodegas={bodegas} clientes={clientes} bodegaInicial={filtroBodega} onCerrar={() => setVerCbm(false)} onGuardado={() => { setVerCbm(false); cargar() }} />}
      {relacion && <RelacionCarga cargas={cargas} clientes={clientes} bodegas={bodegas} inicial={relacion} onCerrar={() => setRelacion(null)} />}
      {avisar && <ModalAviso carga={avisar.carga} etapa={avisar.etapa} cliente={clientes.find(x => x.id === avisar.carga.cliente_id)}
        bodega={bodegas.find(b => b.id === avisar.carga.bodega_id)} onCerrar={() => setAvisar(null)} />}
      {verBodegas && <ModalBodegas bodegas={bodegas} onCerrar={() => setVerBodegas(false)} onCambio={cargar} />}
    </div>
  )
}

// ── Pegar datos: convierte el bloque de texto (sacado de la foto con Claude) en el formulario ──
// Formato:
//   WR: 191360
//   Fecha: 2026-09-10            (también 9/10/2026 como viene en el recibo)
//   Bodega: RD Star 1
//   Referencia: MOHAMED ANKA / 608
//   Remitente: ORIENTAL AROMA PERFUMERIA
//   Consignatario: SPC SERVICIOS LOGISTICOS SAS
//   Descripcion: 6 CRTN CON PERFUMES
//   Modalidad: Maritimo          (o Aereo)
//   Flete: Collect               (o Prepaid)
//   Piezas:
//   4 | CART | 24 | 18 | 13 | 48     (cantidad | tipo | largo | ancho | alto | peso lb por pieza)
const sinTildes = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
export function leerBloqueRecibo(texto) {
  const datos = {}, piezas = []
  let enPiezas = false
  for (const linea of String(texto || '').split(/\r?\n/)) {
    const l = linea.trim()
    if (!l) continue
    const m = l.match(/^([A-Za-zÁÉÍÓÚáéíóúñÑ .()º°#]+?)\s*:\s*(.*)$/)
    if (m && !/^\d/.test(l)) {
      const clave = sinTildes(m[1]).replace(/[^a-z]/g, '')
      enPiezas = clave.startsWith('pieza')
      if (!enPiezas) datos[clave] = m[2].trim()
      continue
    }
    if (enPiezas) {
      const partes = l.split(/\s*[|;,\t]\s*|\s+x\s+|\s{2,}/i).map(x => x.trim()).filter(Boolean)
      const numeros = partes.map(x => (x.match(/^[\d.,]+/) || [])[0]).filter(Boolean)
      const tipo = (partes.find(x => /^[a-z]+$/i.test(x)) || 'CART').toUpperCase()
      if (numeros.length >= 5) {
        const [cantidad, largo, ancho, alto, peso_lb] = numeros.map(x => x.replace(',', '.'))
        piezas.push({ cantidad, tipo: ['CART','BOX','PALLET','BAG'].includes(tipo) ? tipo : 'OTRO', largo, ancho, alto, peso_lb })
      }
    }
  }
  let fecha = datos.fecha || ''
  const us = fecha.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (us) fecha = `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`
  else fecha = (fecha.match(/\d{4}-\d{2}-\d{2}/) || [''])[0]
  const mod = sinTildes(datos.modalidad || '')
  return {
    guia: datos.wr || datos.recibo || datos.numero || datos.warehousereceipt || '',
    fecha_recibo: fecha,
    bodega: datos.bodega || '',
    referencia: datos.referencia || datos.reference || '',
    remitente: datos.remitente || datos.receivedfrom || '',
    consignatario: datos.consignatario || datos.receivedfor || '',
    descripcion: datos.descripcion || datos.description || '',
    modalidad: mod.startsWith('aer') || mod.startsWith('air') ? 'aereo' : mod ? 'maritimo' : '',
    flete: sinTildes(datos.flete || '').startsWith('pre') ? 'prepaid' : datos.flete ? 'collect' : '',
    piezas,
  }
}

// ── Prealertas: las compras que un cliente te avisa (te manda la guía por WhatsApp y tú la anotas aquí) ──
const TIENDAS_PRE = ['Amazon', 'eBay', 'Walmart', 'Best Buy', 'Apple', 'Shein', 'Temu', 'Otra']
const textoPrealerta = x => [x.tienda, x.tracking ? `tracking ${x.tracking}` : null, x.valor_usd ? `US$${fmt(x.valor_usd, 2)}` : null].filter(Boolean).join(' · ')
function ModalPrealertas({ lista, clientes, onCerrar, onCambio, onRecibir }) {
  const vacio = { cliente_id:'', tienda:'Amazon', tracking:'', descripcion:'', categoria:'', unidades:'', valor_usd:'', notas:'' }
  const [nueva, setNueva] = useState(null)
  const [error, setError] = useState('')
  const setN = k => e => setNueva(p => ({ ...p, [k]: e.target.value }))
  const guardar = async () => {
    if (!nueva.cliente_id) return setError('Elige el cliente.')
    if (!nueva.descripcion.trim() && !nueva.tracking.trim()) return setError('Pon la guía (tracking) o qué es.')
    const tn = nueva.tracking.replace(/\s/g, '').toUpperCase()
    const { data: creada, error: e } = await supabase.from('lrm_prealertas').insert({
      transportadora: tn ? NOMBRE_TRANSP[transportadoraDe(tn, nueva.tienda)] : null,
      cliente_id: nueva.cliente_id, tienda: nueva.tienda || null, tracking: nueva.tracking.replace(/\s/g, '').toUpperCase() || null,
      descripcion: nueva.descripcion.trim() || 'Compra ' + (nueva.tienda || ''), categoria: nueva.categoria || null,
      unidades: n2(nueva.unidades) || null, valor_usd: n2(nueva.valor_usd) || null, notas: nueva.notas || null,
    }).select().single()
    if (e) return setError('No se pudo guardar: ' + e.message)
    setNueva(null); setError(''); onCambio()
    if (creada?.tracking) { await actualizarRastreo(creada); onCambio() }
  }
  const nombre = id => clientes.find(c => c.id === id)?.nombre || '—'
  const casillero = id => clientes.find(c => c.id === id)?.casillero
  const cancelar = async x => { await supabase.from('lrm_prealertas').update({ estado:'cancelada' }).eq('id', x.id); onCambio() }
  const dias = iso => Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
  const [abierta, setAbierta] = useState(null)
  const [rastreando, setRastreando] = useState({})
  const [aviso, setAviso] = useState('')
  // Al abrir: refresca solas las guías que no se han mirado en 3 horas
  useEffect(() => { refrescarPendientes(lista).then(n => { if (n) onCambio() }) }, [])
  const rastrear = async x => {
    setRastreando(p => ({ ...p, [x.id]: true })); setAviso('')
    const r = await actualizarRastreo(x)
    setRastreando(p => ({ ...p, [x.id]: false })); if (r.error) setAviso(r.error); onCambio()
  }
  const alertas = lista.filter(enAlerta)
  const orden = [...lista].sort((a, b) => (enAlerta(b) - enAlerta(a)) || String(a.created_at).localeCompare(String(b.created_at)))
  const hora = iso => iso ? new Date(iso).toLocaleString('es-CO', { day:'numeric', month:'short', hour:'numeric', minute:'2-digit' }) : ''
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, padding:12 }}>
      <div style={{ background:'var(--bg2)', borderRadius:16, padding:22, width:'100%', maxWidth:720, border:'1px solid var(--gold-border)', maxHeight:'94vh', overflowY:'auto' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10 }}>
          <div style={{ fontSize:18, fontWeight:800, color:'var(--text)' }}>📬 Prealertas</div>
          {!nueva && <button id="pre-nueva" onClick={() => setNueva(vacio)} className="btn-gold" style={{ width:'auto', fontSize:12, padding:'6px 14px' }}>+ Anotar guía</button>}
        </div>
        <div style={{ fontSize:12, color:'var(--text3)', marginBottom:14 }}>Cuando un cliente te mande la guía de su compra, anótala aquí: la app la rastrea sola (USPS, UPS, FedEx, DHL, Amazon, China…). Al llegar a bodega dale <b>Llegó → recibo</b> y se abre el recibo con todo lleno.</div>
        {alertas.length > 0 && (
          <div id="pre-alerta" style={{ padding:'10px 12px', borderRadius:10, background:'rgba(224,82,82,0.12)', border:'1px solid var(--red)', marginBottom:12, fontSize:12.5, color:'var(--text)', lineHeight:1.5 }}>
            🚨 <b>{alertas.length} {alertas.length === 1 ? 'guía aparece entregada' : 'guías aparecen entregadas'} pero no {alertas.length === 1 ? 'ha llegado' : 'han llegado'} a bodega</b> (más de {24} h). Descarga la prueba de entrega, súbela a la prealerta y reclama hoy a la bodega o a la transportadora.
          </div>
        )}
        {aviso && <div style={{ fontSize:12, color:'#E8A23A', marginBottom:10 }}>{aviso}</div>}
        {nueva && (
          <div id="pre-form" style={{ padding:'12px 14px', borderRadius:10, background:'var(--bg4)', marginBottom:14 }}>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap:10 }}>
              <div><Etiqueta>Cliente</Etiqueta><select id="pre-cliente" value={nueva.cliente_id} onChange={e => { const c = clientes.find(x => x.id === e.target.value); setNueva(p => ({ ...p, cliente_id: e.target.value, categoria: p.categoria || nichoPrincipal(c, NICHOS_LRM) || '' })) }} style={iStyle}><option value="">Elegir…</option>{clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}{c.casillero ? ` · ${c.casillero}` : ''}</option>)}</select></div>
              <div><Etiqueta>Guía / tracking</Etiqueta><input id="pre-tracking" value={nueva.tracking} onChange={setN('tracking')} placeholder="1Z999AA1… / TBA…" style={iStyle} /></div>
              <div><Etiqueta>Tienda</Etiqueta><select id="pre-tienda" value={nueva.tienda} onChange={setN('tienda')} style={iStyle}>{TIENDAS_PRE.map(t => <option key={t}>{t}</option>)}</select></div>
              <div><Etiqueta>Qué es</Etiqueta><input id="pre-descripcion" value={nueva.descripcion} onChange={setN('descripcion')} placeholder="2 iPhone 16 Pro" style={iStyle} /></div>
              <div><Etiqueta>Categoría</Etiqueta><select id="pre-categoria" value={nueva.categoria} onChange={setN('categoria')} style={iStyle}><option value="">—</option>{NICHOS_LRM.map(n => <option key={n}>{n}</option>)}</select></div>
              <div><Etiqueta>Unidades</Etiqueta><input id="pre-unidades" inputMode="numeric" value={nueva.unidades} onChange={setN('unidades')} style={iStyle} /></div>
              <div><Etiqueta>Valor (US$)</Etiqueta><input id="pre-valor" inputMode="decimal" value={nueva.valor_usd} onChange={setN('valor_usd')} style={iStyle} /></div>
              <div><Etiqueta>Nota</Etiqueta><input id="pre-notas" value={nueva.notas} onChange={setN('notas')} placeholder="Llega el martes" style={iStyle} /></div>
            </div>
            {error && <div style={{ fontSize:12, color:'var(--red)', marginTop:8 }}>{error}</div>}
            <div style={{ display:'flex', gap:8, marginTop:10 }}>
              <button id="pre-guardar" onClick={guardar} className="btn-green" style={{ flex:1 }}>Guardar prealerta</button>
              <button onClick={() => { setNueva(null); setError('') }} className="btn">Cancelar</button>
            </div>
          </div>
        )}
        {lista.length === 0 ? <Vacio>No hay guías pendientes por llegar.</Vacio> : orden.map(x => {
          const st = ESTADOS_GUIA[x.rastreo_estado] || null
          const hsb = horasSinBodega(x), alerta = enAlerta(x)
          return (
          <div key={x.id} className="pre-fila" style={{ padding:'10px 0', borderTop:'1px solid var(--border)', ...(alerta ? { background:'rgba(224,82,82,0.06)', borderLeft:'3px solid var(--red)', paddingLeft:10 } : {}) }}>
            <div style={{ display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' }}>
              <div style={{ flex:1, minWidth:220 }}>
                <div style={{ fontSize:13.5, fontWeight:700, color:'var(--text)' }}>{x.descripcion}</div>
                <div style={{ fontSize:11.5, color:'var(--text3)' }}>{nombre(x.cliente_id)}{casillero(x.cliente_id) ? ` · ${casillero(x.cliente_id)}` : ''} · {[x.tienda, x.tracking, x.categoria, x.unidades ? `${fmt(x.unidades, 0)} u` : null, x.valor_usd ? `US$${fmt(x.valor_usd, 2)}` : null].filter(Boolean).join(' · ')}</div>
                <div style={{ fontSize:11, color: dias(x.created_at) > 10 ? '#E8A23A' : 'var(--text4)' }}>Anotada {fechaCorta(String(x.created_at).slice(0, 10))}{dias(x.created_at) > 10 ? ` · hace ${dias(x.created_at)} días, revisa con la bodega` : ''}{x.notas ? ` · ${x.notas}` : ''}</div>
              </div>
              <button onClick={() => onRecibir(x)} className="btn-green" style={{ width:'auto', fontSize:12, padding:'6px 12px' }}>Llegó → recibo</button>
              <button onClick={() => cancelar(x)} className="btn" style={{ width:'auto', fontSize:11, padding:'6px 10px' }}>Cancelar</button>
            </div>
            {x.tracking && (
              <div className="pre-rastreo" style={{ marginTop:8, padding:'8px 10px', borderRadius:8, background:'var(--bg4)', fontSize:12 }}>
                <div style={{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
                  <span style={{ fontWeight:800, color: st?.c || 'var(--text3)' }}>{st ? `${st.i} ${st.l}` : '⏳ Sin rastrear'}</span>
                  {x.transportadora && <span style={{ color:'var(--text3)' }}>· {x.transportadora}</span>}
                  {x.rastreo_detalle && <span style={{ color:'var(--text2)', flex:'1 1 200px', minWidth:0 }}>· {x.rastreo_detalle}{x.rastreo_lugar ? ` (${x.rastreo_lugar})` : ''}</span>}
                </div>
                {x.rastreo_estado === 'delivered' && (
                  <div style={{ marginTop:4, color: alerta ? 'var(--red)' : 'var(--text2)' }}>
                    Entregada {hora(x.rastreo_entregado_at)}{x.rastreo_firmado ? ` · firmó: ${x.rastreo_firmado}` : ' · sin firma registrada'}
                    {hsb != null && ` · lleva ${Math.floor(hsb)} h sin aparecer en bodega`}
                  </div>
                )}
                {x.rastreo_estimada && x.rastreo_estado !== 'delivered' && <div style={{ marginTop:4, color:'var(--text3)' }}>Llega aprox. {fechaCorta(String(x.rastreo_estimada).slice(0, 10))}</div>}
                {x.rastreo_error && <div style={{ marginTop:4, color:'#E8A23A' }}>{x.rastreo_error}</div>}
                <div style={{ display:'flex', gap:6, marginTop:8, flexWrap:'wrap', alignItems:'center' }}>
                  <button className="btn pre-actualizar" disabled={rastreando[x.id]} onClick={() => rastrear(x)} style={{ width:'auto', fontSize:11, padding:'4px 10px' }}>{rastreando[x.id] ? 'Rastreando…' : '🔄 Actualizar'}</button>
                  <a className="btn" href={linkPrueba(x.tracking, x.transportadora || x.tienda)} target="_blank" rel="noreferrer" style={{ width:'auto', fontSize:11, padding:'4px 10px', textDecoration:'none', ...(x.rastreo_estado === 'delivered' ? { color:'var(--gold)', borderColor:'var(--gold-border)' } : {}) }}>📄 {x.rastreo_estado === 'delivered' ? 'Prueba de entrega' : 'Ver en la transportadora'}</a>
                  <button className="btn" onClick={() => setAbierta(abierta === x.id ? null : x.id)} style={{ width:'auto', fontSize:11, padding:'4px 10px' }}>{abierta === x.id ? 'Ocultar' : `Historial${(x.rastreo_eventos || []).length ? ` (${x.rastreo_eventos.length})` : ''} y archivos`}</button>
                  {x.rastreo_at && <span style={{ fontSize:10.5, color:'var(--text4)' }}>Revisado {hora(x.rastreo_at)}</span>}
                </div>
                {abierta === x.id && (
                  <div style={{ marginTop:10 }}>
                    {(x.rastreo_eventos || []).length === 0 ? <div style={{ color:'var(--text3)' }}>Todavía no hay movimientos.</div> : (x.rastreo_eventos || []).map((e, i) => (
                      <div key={i} style={{ display:'flex', gap:8, padding:'5px 0', borderBottom:'1px solid var(--border)' }}>
                        <span style={{ color: (ESTADOS_GUIA[e.estado] || {}).c || 'var(--text3)', flexShrink:0 }}>{(ESTADOS_GUIA[e.estado] || {}).i || '•'}</span>
                        <span style={{ color:'var(--text3)', width:96, flexShrink:0 }}>{hora(e.fecha)}</span>
                        <span style={{ color:'var(--text2)' }}>{e.texto}{e.lugar ? ` · ${e.lugar}` : ''}</span>
                      </div>
                    ))}
                    <div style={{ marginTop:10 }}><Documentos entidad="prealerta" entidadId={x.id} clienteId={x.cliente_id} titulo="Prueba de entrega y soportes" compacto /></div>
                  </div>
                )}
              </div>
            )}
          </div>
        )})}
        <button onClick={onCerrar} className="btn" style={{ marginTop:14 }}>Cerrar</button>
      </div>
    </div>
  )
}

// ── Nuevo recibo de bodega ─────────────────────────────────────────────────
const PIEZA_VACIA = { cantidad:'1', tipo:'CART', largo:'', ancho:'', alto:'', peso_lb:'' }

function ModalRecibo({ bodegas: bodegasIniciales, clientes: clientesIniciales, prealertas = [], preInicial = null, onCerrar, onGuardado }) {
  const [bodegas, setBodegas] = useState(bodegasIniciales)
  const [nuevaBod, setNuevaBod] = useState(null)          // { nombre, operador, usd, aiu } mientras se crea una bodega aquí
  const [clientes, setClientes] = useState(clientesIniciales)
  const [nuevoCli, setNuevoCli] = useState(null)          // nombre del cliente que se está creando aquí mismo
  const [f, setF] = useState({
    bodega_id: bodegas[0]?.id || '', guia:'', fecha_recibo: hoyISO(), cliente_id:'', referencia:'', seguimiento:'', remitente:'', consignatario:'',
    descripcion:'', categoria:'Perfumes', modalidad:'maritimo', flete:'collect', peso_cobrable_kg:'',
    aiu_lb_pieza: String(bodegas[0]?.aiu_lb_pieza ?? 2), trm:'',
    costo_valor:'', costo_moneda:'USD', costo_unidad:'kg',
    cobro_por:'kg', unidades:'', tarifa_cliente:'', notas:'',
    ...(preInicial && { cliente_id: preInicial.cliente_id, descripcion: preInicial.descripcion || '', categoria: preInicial.categoria || 'Perfumes',
      unidades: preInicial.unidades ? String(preInicial.unidades) : '', notas: textoPrealerta(preInicial) }),
  })
  const [usadas, setUsadas] = useState(preInicial ? [preInicial.id] : [])   // prealertas que trae este recibo
  const preDelCliente = prealertas.filter(x => x.cliente_id === f.cliente_id)
  const usarPrealerta = x => {
    if (usadas.includes(x.id)) return setUsadas(u => u.filter(i => i !== x.id))
    setUsadas(u => [...u, x.id])
    setF(p => ({ ...p,
      descripcion: p.descripcion ? p.descripcion : (x.descripcion || ''),
      categoria: x.categoria && NICHOS_LRM.includes(x.categoria) && !usadas.length ? x.categoria : p.categoria,
      unidades: x.unidades ? String((n2(p.unidades) || 0) + n2(x.unidades)) : p.unidades,
      notas: [p.notas, textoPrealerta(x)].filter(Boolean).join(' · '),
    }))
  }
  const { escaleras, costos, listo: tarifasListas } = useTarifas()
  const [tarifaAuto, setTarifaAuto] = useState(true)     // la tarifa al cliente la pone la escalera hasta que la cambies a mano
  const [costoAuto, setCostoAuto] = useState(true)
  const divisas = useDivisas()
  const trmHoy = divisas?.find(d => d.id === 'USD')?.hoy
  useEffect(() => { if (trmHoy && !f.trm) setF(p => ({ ...p, trm: String(Math.round(trmHoy * 100) / 100) })) }, [trmHoy])
  const [piezas, setPiezas] = useState([{ ...PIEZA_VACIA }])
  const [pasarACaja, setPasarACaja] = useState(true)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }))

  // AIU interno: solo perfumes, X lb por pieza. Va en el peso que se le cobra al cliente, nunca se le muestra.
  const tot = totalesPiezas(piezas)
  const conAiu = f.categoria === 'Perfumes'
  const aiuPieza = conAiu ? n2(f.aiu_lb_pieza) : 0
  const aiuLb = aiuPieza * tot.piezas
  const lbConAiu = tot.lb + aiuLb
  const kgCliente = f.peso_cobrable_kg !== '' ? n2(f.peso_cobrable_kg) : Math.round(lbConAiu * LB_A_KG * 10) / 10
  // Cuánto se cobra: por kg (con AIU), por lb o por unidad, según la escalera del cliente
  const pulg3 = Math.round(tot.pies3 * PULG3_POR_PIE3)   // cubicaje: largo × ancho × alto en pulgadas
  const cantCliente = f.cobro_por === 'unidad' ? n2(f.unidades) : f.cobro_por === 'in3' ? pulg3 : f.cobro_por === 'lb' ? kgCliente / LB_A_KG : kgCliente
  const cobro = cantCliente * n2(f.tarifa_cliente)
  // Lo que te cobra la bodega: peso real (kg o lb) o unidades, en US$ o pesos
  const baseCosto = f.costo_unidad === 'unidad' ? n2(f.unidades) : f.costo_unidad === 'cbm' ? tot.m3 : f.costo_unidad === 'lb' ? tot.lb : tot.kg
  const costoMoneda = baseCosto * n2(f.costo_valor)
  const costo = f.costo_moneda === 'USD' ? costoMoneda * n2(f.trm) : costoMoneda
  const textoCosto = `${fmt(baseCosto, f.costo_unidad === 'cbm' ? 3 : 1)} ${UNI_COSTO_TXT[f.costo_unidad] || f.costo_unidad} × ${f.costo_moneda === 'USD' ? 'US$' + fmt(f.costo_valor, 2) : cop(f.costo_valor)}${f.costo_moneda === 'USD' ? ` = US$${fmt(costoMoneda, 2)}` : ''}`

  // Precio del cliente según su escalera (la propia o la general) y el escalón que alcanza
  const cliSel = clientes.find(c => c.id === f.cliente_id)
  const { esc, fuente } = escaleraPara(cliSel, escaleras, f.categoria)
  const cantEsc = esc.unidad === 'unidad' ? n2(f.unidades) : esc.unidad === 'in3' ? pulg3 : esc.unidad === 'lb' ? kgCliente / LB_A_KG : kgCliente
  const escalon = escalonDe(esc, cantEsc)
  const precioEsc = esc.moneda === 'USD' ? escalon.precio * n2(f.trm) : escalon.precio
  useEffect(() => {
    if (!tarifasListas || !tarifaAuto) return
    setF(p => ({ ...p, cobro_por: esc.unidad, tarifa_cliente: precioEsc ? String(Math.round(precioEsc)) : (cliSel?.tarifa_kg ? String(cliSel.tarifa_kg) : p.tarifa_cliente) }))
  }, [tarifasListas, tarifaAuto, f.cliente_id, f.categoria, esc, escalon?.precio, precioEsc])
  const bodegaSel = bodegas.find(b => b.id === f.bodega_id)
  useEffect(() => {
    if (!tarifasListas || !costoAuto) return
    const c = costoPara(costos, bodegaSel, f.categoria)
    setF(p => ({ ...p, costo_valor: String(c.valor || ''), costo_moneda: c.moneda, costo_unidad: c.unidad }))
  }, [tarifasListas, costoAuto, f.bodega_id, f.categoria, costos])

  // La referencia es el nombre que trae el recibo (quien envía). NO es el cliente LRM: ese se elige a mano.
  const alCambiarReferencia = (e) => setF(p => ({ ...p, referencia: e.target.value }))
  const alCambiarCliente = (e) => {
    const cli = clientes.find(c => c.id === e.target.value)
    const categoria = nichoPrincipal(cli, NICHOS_LRM) || f.categoria
    setTarifaAuto(true)
    setF(p => ({ ...p, cliente_id: e.target.value, categoria }))
  }
  const alCambiarBodega = (e) => {
    const b = bodegas.find(x => x.id === e.target.value)
    setCostoAuto(true)
    setF(p => ({ ...p, bodega_id: e.target.value, aiu_lb_pieza: String(b?.aiu_lb_pieza ?? p.aiu_lb_pieza) }))
  }
  const crearBodega = async () => {
    if (!nuevaBod?.nombre.trim()) return
    const { data, error: e } = await supabase.from('lrm_bodegas').insert({
      nombre: nuevaBod.nombre.trim(), operador: nuevaBod.operador.trim() || nuevaBod.nombre.trim(),
      tarifas_usd: { Perfumes: n2(nuevaBod.usd) }, aiu_lb_pieza: n2(nuevaBod.aiu),
    }).select().single()
    if (e) return setError('No se pudo crear la bodega: ' + e.message)
    setBodegas(prev => [...prev, data])
    setF(p => ({ ...p, bodega_id: data.id, aiu_lb_pieza: String(data.aiu_lb_pieza ?? p.aiu_lb_pieza) }))
    setNuevaBod(null)
  }
  const crearCliente = async () => {
    if (!nuevoCli?.trim()) return
    const { data, error: e } = await supabase.from('lrm_clientes').insert({ nombre: nuevoCli.trim(), nicho: f.categoria, estado:'activo', tarifa_kg: n2(f.tarifa_cliente) }).select().single()
    if (e) return setError('No se pudo crear el cliente: ' + e.message)
    setClientes(prev => [...prev, data].sort((a, b) => a.nombre.localeCompare(b.nombre)))
    setF(p => ({ ...p, cliente_id: data.id })); setNuevoCli(null)
  }
  const setPieza = (i, k) => e => setPiezas(prev => prev.map((p, j) => j === i ? { ...p, [k]: e.target.value } : p))
  const [bloque, setBloque] = useState('')
  const [aviso, setAviso] = useState('')
  const llenarDesdeBloque = () => {
    const d = leerBloqueRecibo(bloque)
    if (!d.guia && d.piezas.length === 0) return setAviso('No reconocí el formato. Pega el bloque tal cual te lo entregó Claude.')
    // Si el recibo trae el código de casillero (en la referencia o en el consignatario), el cliente se escoge solo
    const dueno = clientePorCasillero(`${d.referencia || ''} ${d.consignatario || ''}`, clientes)
    const bod = d.bodega && bodegas.find(b => sinTildes(b.nombre).includes(sinTildes(d.bodega)) || sinTildes(d.bodega).includes(sinTildes(b.nombre)))
    setF(p => ({
      ...p,
      ...(d.guia && { guia: d.guia }), ...(d.fecha_recibo && { fecha_recibo: d.fecha_recibo }),
      ...(d.referencia && { referencia: d.referencia }), ...(d.remitente && { remitente: d.remitente }),
      ...(d.consignatario && { consignatario: d.consignatario }), ...(d.descripcion && { descripcion: limpiarDescripcion(d.descripcion) }),
      ...(d.modalidad && { modalidad: d.modalidad }), ...(d.flete && { flete: d.flete }),
      ...(bod && { bodega_id: bod.id, aiu_lb_pieza: String(bod.aiu_lb_pieza ?? p.aiu_lb_pieza) }),
      ...(dueno && { cliente_id: dueno.id, categoria: nichoPrincipal(dueno, NICHOS_LRM) || p.categoria }),
    }))
    if (dueno) setTarifaAuto(true)
    if (d.piezas.length) setPiezas(d.piezas)
    if (d.bodega && !bod) setNuevaBod({ nombre: d.bodega, operador:'', usd:'5', aiu:'2' })   // la bodega del recibo no existe: se propone crearla
    setAviso(dueno ? `Listo: ${d.piezas.length} renglón(es) de piezas. Casillero ${dueno.casillero}: es de ${dueno.nombre}. Revisa los totales contra el papel.` : `Listo: ${d.piezas.length} renglón(es) de piezas. Ahora elige tu cliente LRM (quien te paga) y revisa los totales contra el papel.`)
    setBloque('')
  }

  const guardar = async () => {
    if (!f.guia.trim()) return setError('Escribe el número del recibo (WR).')
    if (!f.bodega_id) return setError('Elige la bodega.')
    if (tot.piezas === 0) return setError('Agrega al menos una pieza.')
    if (!f.cliente_id) return setError('Elige o crea el cliente LRM antes de guardar.')
    if ((f.cobro_por === 'unidad' || f.costo_unidad === 'unidad') && !n2(f.unidades)) return setError('Escribe cuántas unidades trae la carga.')
    setGuardando(true)
    const bodega = bodegas.find(b => b.id === f.bodega_id)
    const { data: carga, error: e } = await supabase.from('lrm_cargas').insert({
      guia: f.guia.trim(), bodega_id: f.bodega_id, fecha_recibo: f.fecha_recibo, cliente_id: f.cliente_id || null,
      referencia: f.referencia || null, seguimiento: f.seguimiento.trim() || null, remitente: f.remitente || null, consignatario: f.consignatario || null,
      descripcion: f.descripcion || null, categoria: f.categoria, modalidad: f.modalidad, flete: f.flete,
      proveedor: bodega?.operador || bodega?.nombre, origen: bodega?.ciudad || null,
      piezas: tot.piezas, libras: Math.round(tot.lb * 100) / 100, peso_kg: Math.round(tot.kg * 10) / 10,
      pies3: Math.round(tot.pies3 * 1000) / 1000, cbm: Math.round(tot.m3 * 1000) / 1000,
      aiu_lb: aiuLb, libras_aiu: Math.round(lbConAiu * 100) / 100, peso_cobrable_kg: kgCliente,
      tarifa_cliente: n2(f.tarifa_cliente), trm: n2(f.trm),
      tarifa_costo_usd: f.costo_moneda === 'USD' && f.costo_unidad === 'kg' ? n2(f.costo_valor) : null,
      costo_cbm: f.costo_unidad === 'cbm' ? Math.round(n2(f.costo_valor) * (f.costo_moneda === 'USD' ? n2(f.trm) : 1)) : null,
      tarifa_costo: Math.round(costo / Math.max(kgCliente, 0.0001)),
      cobro_por: f.cobro_por, unidades: f.cobro_por === 'in3' ? pulg3 : (n2(f.unidades) || null), costo_total: Math.round(costo),
      etapa:'bodega', facturada: pasarACaja && (cobro > 0 || costo > 0), notas: f.notas || null,
    }).select().single()
    if (e) { setGuardando(false); return setError('No se pudo guardar: ' + e.message) }

    await supabase.from('lrm_carga_piezas').insert(piezas.filter(p => n2(p.cantidad) > 0).map(p => ({
      carga_id: carga.id, cantidad: n2(p.cantidad), tipo: p.tipo || 'CART', largo: n2(p.largo), ancho: n2(p.ancho), alto: n2(p.alto),
      peso_lb: n2(p.peso_lb), pies3: Math.round(pies3Pieza(p) * 1000) / 1000,
    })))
    await supabase.from('lrm_carga_eventos').insert({ carga_id: carga.id, etapa:'bodega', nota:`Recibida en ${bodega?.nombre || 'bodega'}` })
    if (usadas.length) await supabase.from('lrm_prealertas').update({ estado:'recibida', carga_id: carga.id, recibida_at: new Date().toISOString() }).in('id', usadas)

    // Pasa a Caja: cuenta de cobro al cliente y factura del proveedor
    if (pasarACaja && (cobro > 0 || costo > 0)) {
      const ref = `WR ${f.guia.trim()}`
      // Nota para el cliente: solo kilos × tarifa (el AIU no se menciona)
      const movs = [{ tipo:'cobro_cliente', concepto:'flete', cliente_id: f.cliente_id || null, carga_id: carga.id, monto: Math.round(cobro), fecha: hoyISO(), referencia: ref, notas: `${fmt(cantCliente)} ${UNIDAD_CORTA[f.cobro_por]} × ${cop(f.tarifa_cliente)}` }]
      if (costo > 0) movs.push({ tipo:'costo_proveedor', concepto:'flete', proveedor: bodega?.operador || bodega?.nombre, carga_id: carga.id, monto: Math.round(costo), fecha: hoyISO(), referencia: ref, notas: `${textoCosto}${f.costo_moneda === 'USD' ? ` · TRM ${fmt(f.trm, 2)}` : ''}` })
      await supabase.from('lrm_movimientos').insert(movs)
    }
    setGuardando(false); onGuardado(carga)
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, padding:12 }}>
      <div style={{ background:'var(--bg2)', borderRadius:16, padding:22, width:'100%', maxWidth:760, border:'1px solid var(--border)', maxHeight:'94vh', overflowY:'auto' }}>
        <div style={{ fontSize:17, fontWeight:800, color:'var(--text)' }}>Recibo de bodega</div>
        <div style={{ fontSize:12, color:'var(--text3)', marginBottom:14 }}>Pega el bloque que te entrega Claude con la foto del recibo, o llénalo a mano.</div>
        <div style={{ padding:12, borderRadius:10, background:'var(--gold-dim)', border:'1px solid var(--gold-border)', marginBottom:16 }}>
          <div style={{ fontSize:12, fontWeight:700, color:'var(--gold)', marginBottom:6 }}>📋 Pegar datos del recibo</div>
          <textarea id="wr-bloque" value={bloque} onChange={e => setBloque(e.target.value)} placeholder={'WR: 191360\nFecha: 9/10/2026\nReferencia: MOHAMED ANKA / 608\n…\nPiezas:\n4 | CART | 24 | 18 | 13 | 48'}
            style={{ ...iStyle, minHeight:70, resize:'vertical', fontFamily:'ui-monospace, Menlo, monospace', fontSize:12 }} />
          <div style={{ display:'flex', gap:10, alignItems:'center', marginTop:8, flexWrap:'wrap' }}>
            <button id="wr-llenar" onClick={llenarDesdeBloque} disabled={!bloque.trim()} className="btn-gold" style={{ fontSize:12 }}>Llenar formulario</button>
            {aviso && <span style={{ fontSize:11, color:'var(--text2)' }}>{aviso}</span>}
          </div>
        </div>

        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(160px, 100%), 1fr))', gap:10, marginBottom:10 }}>
          <div><Etiqueta>Bodega</Etiqueta>
            <div style={{ display:'flex', gap:6 }}>
              <select id="wr-bodega" value={f.bodega_id} onChange={alCambiarBodega} style={{ ...iStyle, borderColor: f.bodega_id ? 'var(--border)' : 'rgba(232,162,58,0.6)' }}>
                <option value="">Elegir bodega…</option>
                {bodegas.map(b => <option key={b.id} value={b.id}>{b.nombre}</option>)}
              </select>
              <button type="button" onClick={() => setNuevaBod({ nombre:'', operador:'', usd:'5', aiu:'2' })} className="btn" style={{ marginTop:4, fontSize:11 }} title="Crear bodega">+</button>
            </div>
            {!f.bodega_id && <div style={{ fontSize:10, marginTop:3, color:'#E8A23A' }}>{bodegas.length ? 'Elige la bodega.' : 'No hay bodegas: créala con +'}</div>}
          </div>
          <div><Etiqueta>N.º recibo (WR)</Etiqueta><input id="wr-numero" value={f.guia} onChange={set('guia')} placeholder="191360" style={iStyle} autoFocus /></div>
          <div><Etiqueta>Fecha</Etiqueta><input type="date" value={f.fecha_recibo} onChange={set('fecha_recibo')} style={iStyle} /></div>
          <div><Etiqueta>Modalidad</Etiqueta><select value={f.modalidad} onChange={set('modalidad')} style={iStyle}><option value="maritimo">Marítimo (Ocean)</option><option value="aereo">Aéreo (Air)</option></select></div>
        </div>
        {nuevaBod && (
          <div style={{ padding:12, borderRadius:10, background:'var(--bg4)', border:'1px solid var(--gold-border)', marginBottom:10 }}>
            <div style={{ fontSize:12, fontWeight:700, color:'var(--gold)', marginBottom:6 }}>Nueva bodega</div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap:8 }}>
              <div><Etiqueta>Nombre</Etiqueta><input id="wr-bod-nombre" value={nuevaBod.nombre} onChange={e => setNuevaBod(p => ({ ...p, nombre:e.target.value }))} placeholder="Ej: RD Star 1" style={iStyle} autoFocus /></div>
              <div><Etiqueta>A quién se le paga</Etiqueta><input value={nuevaBod.operador} onChange={e => setNuevaBod(p => ({ ...p, operador:e.target.value }))} placeholder="Ej: RD Star - Ok Cargo" style={iStyle} /></div>
              <div><Etiqueta>Costo perfumes (US$/kg)</Etiqueta><input inputMode="decimal" value={nuevaBod.usd} onChange={e => setNuevaBod(p => ({ ...p, usd:e.target.value }))} style={iStyle} /></div>
              <div><Etiqueta>AIU (lb por caja)</Etiqueta><input inputMode="decimal" value={nuevaBod.aiu} onChange={e => setNuevaBod(p => ({ ...p, aiu:e.target.value }))} style={iStyle} /></div>
            </div>
            <div style={{ display:'flex', gap:8, marginTop:8 }}>
              <button type="button" onClick={crearBodega} disabled={!nuevaBod.nombre.trim()} className="btn-gold" style={{ fontSize:12 }}>Crear bodega</button>
              <button type="button" onClick={() => setNuevaBod(null)} className="btn" style={{ fontSize:12 }}>Cancelar</button>
              <span style={{ fontSize:11, color:'var(--text3)', alignSelf:'center' }}>Dirección y teléfono los completas luego en ⚙ Bodegas.</span>
            </div>
          </div>
        )}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap:10, marginBottom:10 }}>
          <div><Etiqueta>Nombre en el recibo (Reference)</Etiqueta><input id="wr-referencia" value={f.referencia} onChange={alCambiarReferencia} placeholder="MOHAMED ANKA / 608" style={iStyle} /></div>
          <div><Etiqueta>Seguimiento (nombre tuyo para esta carga)</Etiqueta><input id="wr-seguimiento" value={f.seguimiento} onChange={set('seguimiento')} placeholder="Ej: Andrés · perfumes pedido 3" style={iStyle} /></div>
          <div><Etiqueta>Cliente LRM · quien te paga</Etiqueta>
            {nuevoCli === null ? (
              <div style={{ display:'flex', gap:6 }}>
                <select id="wr-cliente" value={f.cliente_id} onChange={alCambiarCliente} style={{ ...iStyle, borderColor: f.cliente_id ? 'var(--border)' : 'rgba(232,162,58,0.6)' }}>
                  <option value="">Elegir cliente…</option>
                  {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}{c.casillero ? ` · ${c.casillero}` : c.codigo ? ` · ${c.codigo}` : ''}</option>)}
                </select>
                <button type="button" onClick={() => setNuevoCli('')} className="btn" style={{ marginTop:4, whiteSpace:'nowrap', fontSize:11 }}>+ Nuevo</button>
              </div>
            ) : (
              <div style={{ display:'flex', gap:6 }}>
                <input id="wr-nuevo-cliente" value={nuevoCli} onChange={e => setNuevoCli(e.target.value)} placeholder="Nombre del cliente" style={iStyle} autoFocus />
                <button type="button" onClick={crearCliente} className="btn-gold" style={{ marginTop:4, fontSize:11 }}>Crear</button>
                <button type="button" onClick={() => setNuevoCli(null)} className="btn" style={{ marginTop:4, fontSize:11 }}>✕</button>
              </div>
            )}
            <div style={{ fontSize:10, marginTop:3, color: f.cliente_id ? 'var(--green)' : '#E8A23A' }}>
              {f.cliente_id ? '✓ A este cliente le sale la cuenta de cobro y los avisos.' : 'Elige quién te paga (ej. Andrés Restrepo) o créalo con + Nuevo.'}
            </div>
            {preDelCliente.length > 0 && (
              <div id="wr-prealertas" style={{ marginTop:6, padding:'8px 10px', borderRadius:8, background:'rgba(201,168,76,0.08)', border:'1px solid var(--gold-border)' }}>
                <div style={{ fontSize:11, color:'var(--gold)', fontWeight:700, marginBottom:4 }}>📬 Tiene {preDelCliente.length === 1 ? 'una guía anotada' : `${preDelCliente.length} guías anotadas`} · toca las que llegaron en este recibo</div>
                {preDelCliente.map(x => (
                  <button key={x.id} type="button" className={usadas.includes(x.id) ? 'btn-gold' : 'btn'} onClick={() => usarPrealerta(x)} style={{ display:'block', width:'100%', textAlign:'left', fontSize:11, padding:'5px 8px', marginTop:4 }}>
                    {usadas.includes(x.id) ? '✓ ' : ''}{x.descripcion}{x.tracking ? ` · ${x.tracking}` : ''}{x.tienda ? ` · ${x.tienda}` : ''}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div><Etiqueta>Remitente (Received from)</Etiqueta><input id="wr-remitente" value={f.remitente} onChange={set('remitente')} placeholder="ORIENTAL AROMA PERFUMERIA" style={iStyle} /></div>
          <div><Etiqueta>Consignatario (Received for)</Etiqueta><input value={f.consignatario} onChange={set('consignatario')} placeholder="SPC SERVICIOS LOGISTICOS SAS" style={iStyle} /></div>
          <div><Etiqueta>Descripción</Etiqueta><input id="wr-descripcion" value={f.descripcion} onChange={set('descripcion')} onBlur={() => setF(p => ({ ...p, descripcion: limpiarDescripcion(p.descripcion) }))} placeholder="6 cajas con perfumes" style={iStyle} /></div>
          <div className="grid-2" style={{ gap:10 }}>
            <div><Etiqueta>Categoría</Etiqueta><select id="wr-categoria" value={f.categoria} onChange={e => { const categoria = e.target.value; setTarifaAuto(true); setCostoAuto(true); setF(p => ({ ...p, categoria })) }} style={iStyle}>{NICHOS_LRM.map(n => <option key={n}>{n}</option>)}</select></div>
            <div><Etiqueta>Flete</Etiqueta><select value={f.flete} onChange={set('flete')} style={iStyle}><option value="collect">Collect</option><option value="prepaid">Prepaid</option></select></div>
          </div>
        </div>

        {/* Piezas */}
        <div style={{ fontSize:12, fontWeight:700, color:'var(--text)', margin:'16px 0 6px' }}>Piezas <span style={{ fontWeight:400, color:'var(--text3)' }}>· medidas en pulgadas, peso por pieza en libras</span></div>
        <div style={{ overflowX:'auto' }}>
          <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12, minWidth:560 }}>
            <thead><tr style={{ color:'var(--text3)', textAlign:'left' }}>
              {['Cant.','Tipo','Largo','Ancho','Alto','Peso lb', ...(conAiu ? ['+ AIU'] : []),'ft³ c/u',''].map(h => <th key={h} style={{ fontWeight:500, padding:'4px 4px' }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {piezas.map((p, i) => (
                <tr key={i}>
                  {['cantidad','tipo','largo','ancho','alto','peso_lb'].map(k => (
                    <td key={k} style={{ padding:'2px 4px' }}>
                      {k === 'tipo'
                        ? <select value={p.tipo} onChange={setPieza(i, k)} style={{ ...iStyle, marginTop:0, padding:'6px', minWidth:84 }}>{['CART','BOX','PALLET','BAG','OTRO'].map(t => <option key={t}>{t}</option>)}</select>
                        : <input className={`wr-pieza-${k}`} inputMode="decimal" value={p[k]} onChange={setPieza(i, k)} style={{ ...iStyle, marginTop:0, padding:'6px' }} />}
                    </td>
                  ))}
                  {conAiu && <td style={{ padding:'2px 6px', color:'#E8A23A', whiteSpace:'nowrap', fontSize:11 }}>+{fmt(aiuPieza)} = {fmt(n2(p.peso_lb) + aiuPieza)}</td>}
                  <td style={{ padding:'2px 6px', color:'var(--text2)' }}>{fmt(pies3Pieza(p), 3)}</td>
                  <td>{piezas.length > 1 && <button onClick={() => setPiezas(prev => prev.filter((_, j) => j !== i))} style={{ background:'none', border:'none', color:'var(--text3)', cursor:'pointer' }}>✕</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button id="wr-agregar-pieza" onClick={() => setPiezas(prev => [...prev, { ...PIEZA_VACIA }])} className="btn" style={{ fontSize:11, marginTop:6 }}>+ Pieza</button>

        {/* Totales como en el recibo */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100px, 100%), 1fr))', gap:8, margin:'14px 0' }}>
          {[['Piezas', fmt(tot.piezas, 0)], ['Libras', fmt(tot.lb, 1)], ['Kilos', fmt(tot.kg, 1)], ['Pies³', fmt(tot.pies3, 3)], ['m³', fmt(tot.m3, 3)], ...(f.cobro_por === 'in3' ? [['Cubicaje pulg³', fmt(pulg3, 0)]] : []), ...(conAiu ? [['Lb + AIU', fmt(lbConAiu, 1)], ['Kg + AIU', fmt(lbConAiu * LB_A_KG, 1)]] : [])].map(([l, v]) => (
            <div key={l} style={{ padding:'8px 10px', borderRadius:8, background:'var(--bg4)' }}>
              <div style={{ fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:1 }}>{l}</div>
              <div style={{ fontSize:15, fontWeight:800, color:'var(--text)' }}>{v}</div>
            </div>
          ))}
        </div>

        {/* Costo (bodega, peso real en US$) y cobro (cliente, peso con AIU interno) */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap:10, marginBottom:10 }}>
          {conAiu && <div><Etiqueta>AIU interno (lb por pieza)</Etiqueta><input id="wr-aiu" inputMode="decimal" value={f.aiu_lb_pieza} onChange={set('aiu_lb_pieza')} style={iStyle} /></div>}
          {(f.cobro_por === 'unidad' || f.costo_unidad === 'unidad') && <div><Etiqueta>Unidades en la carga</Etiqueta><input id="wr-unidades" inputMode="numeric" value={f.unidades} onChange={set('unidades')} placeholder="60" style={{ ...iStyle, borderColor: n2(f.unidades) ? 'var(--border)' : 'rgba(232,162,58,0.6)' }} /></div>}
          <div><Etiqueta>Costo bodega ({f.costo_moneda === 'USD' ? 'US$' : '$'}/{UNIDAD_CORTA[f.costo_unidad]})</Etiqueta><input id="wr-costo-usd" inputMode="decimal" value={f.costo_valor} onChange={e => { setCostoAuto(false); setF(p => ({ ...p, costo_valor: e.target.value })) }} placeholder={f.costo_unidad === 'cbm' ? '2800000' : '5'} style={iStyle} /></div>
          <div><Etiqueta>Te cobran por</Etiqueta><select id="wr-costo-unidad" value={f.costo_unidad} onChange={e => { setCostoAuto(false); const u = e.target.value; setF(p => ({ ...p, costo_unidad: u, ...(u === 'cbm' && p.costo_unidad !== 'cbm' ? { costo_moneda: 'COP', costo_valor: '' } : {}) })) }} style={iStyle}>{OPCIONES_COSTO.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div><Etiqueta>Moneda del costo</Etiqueta><select id="wr-costo-moneda" value={f.costo_moneda} onChange={e => { setCostoAuto(false); setF(p => ({ ...p, costo_moneda: e.target.value })) }} style={iStyle}><option value="USD">US$</option><option value="COP">Pesos</option></select></div>
          {f.costo_moneda === 'USD' && <div><Etiqueta>TRM</Etiqueta><input id="wr-trm" inputMode="decimal" value={f.trm} onChange={set('trm')} placeholder="3326.96" style={iStyle} /></div>}
          <div><Etiqueta>Cobras por</Etiqueta><select id="wr-cobro-por" value={f.cobro_por} onChange={e => { setTarifaAuto(false); setF(p => ({ ...p, cobro_por: e.target.value })) }} style={iStyle}><option value="kg">kg</option><option value="lb">lb</option><option value="unidad">unidad</option><option value="in3">cubicaje (pulg³)</option></select></div>
          {f.cobro_por !== 'unidad' && f.cobro_por !== 'in3' && <div><Etiqueta>Kg al cliente</Etiqueta><input id="wr-cobrable" inputMode="decimal" value={f.peso_cobrable_kg} onChange={set('peso_cobrable_kg')} placeholder={fmt(lbConAiu * LB_A_KG)} style={iStyle} /></div>}
          <div><Etiqueta>Le cobras (COP/{UNIDAD_CORTA[f.cobro_por]})</Etiqueta><input id="wr-tarifa-cliente" inputMode="numeric" value={f.tarifa_cliente} onChange={e => { setTarifaAuto(false); setF(p => ({ ...p, tarifa_cliente: e.target.value })) }} placeholder="20000" style={iStyle} /></div>
        </div>
        <div style={{ fontSize:11, color:'var(--text3)', marginBottom:10, display:'flex', gap:10, flexWrap:'wrap', alignItems:'center' }}>
          <span>{tarifaAuto
            ? <>Precio {fuente === 'cliente' ? <b style={{ color:'var(--gold)' }}>de {cliSel?.nombre}</b> : 'general'} · {f.categoria} · escalón {tramoTexto(esc, escalon)} {UNIDAD_CORTA[esc.unidad]}</>
            : <>Precio puesto a mano</>}</span>
          {!tarifaAuto && <button type="button" onClick={() => setTarifaAuto(true)} className="btn" style={{ fontSize:11, padding:'3px 9px', width:'auto' }}>↺ Usar la escalera</button>}
          {!costoAuto && <button type="button" onClick={() => setCostoAuto(true)} className="btn" style={{ fontSize:11, padding:'3px 9px', width:'auto' }}>↺ Costo de la tabla</button>}
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap:8, padding:'12px 14px', borderRadius:10, background:'var(--bg4)', marginBottom:12, fontSize:12, color:'var(--text2)' }}>
          <div>Costo bodega <b style={{ color:'var(--red)', fontSize:14 }}>{cop(costo)}</b><div style={{ fontSize:11, color:'var(--text3)' }}>{textoCosto}</div></div>
          <div>Cobro al cliente <b style={{ color:'var(--gold)', fontSize:14 }}>{cop(cobro)}</b><div style={{ fontSize:11, color:'var(--text3)' }}>{fmt(cantCliente)} {UNIDAD_CORTA[f.cobro_por]} × {cop(f.tarifa_cliente)}</div></div>
          <div>Margen <b style={{ color:'var(--green)', fontSize:14 }}>{cop(cobro - costo)}</b>{conAiu && aiuLb > 0 && <div style={{ fontSize:11, color:'#E8A23A' }}>incluye AIU interno: {fmt(aiuLb)} lb ({fmt(aiuLb * LB_A_KG)} kg)</div>}</div>
        </div>
        <label style={{ display:'flex', gap:8, alignItems:'center', fontSize:12, color:'var(--text2)', marginBottom:12, cursor:'pointer' }}>
          <input type="checkbox" checked={pasarACaja} onChange={e => setPasarACaja(e.target.checked)} />
          Crear en Caja la cuenta de cobro al cliente y la factura del proveedor
        </label>
        <div style={{ marginBottom:14 }}><Etiqueta>Notas</Etiqueta><input value={f.notas} onChange={set('notas')} style={iStyle} /></div>
        {error && <div style={{ fontSize:12, color:'var(--red)', marginBottom:10 }}>{error}</div>}
        <div style={{ display:'flex', gap:10 }}>
          <button id="wr-guardar" onClick={guardar} disabled={guardando} className="btn-green" style={{ flex:1 }}>{guardando ? 'Guardando…' : 'Guardar recibo'}</button>
          <button onClick={onCerrar} className="btn">Cancelar</button>
        </div>
      </div>
    </div>
  )
}

// ── Detalle: piezas, trazabilidad y borrar ─────────────────────────────────
function ModalDetalle({ carga, cliente, clienteFicha, bodega, onAvanzar, onAvisar, onRelacion, onCerrar, onCambio }) {
  const [verCuenta, setVerCuenta] = useState(!!carga._cuenta)
  const [piezas, setPiezas] = useState([])
  const [eventos, setEventos] = useState([])
  const [confirmar, setConfirmar] = useState(false)
  const [editar, setEditar] = useState(false)
  useEffect(() => {
    supabase.from('lrm_carga_piezas').select('*').eq('carga_id', carga.id).then(r => setPiezas(r.data || []))
    supabase.from('lrm_carga_eventos').select('*').eq('carga_id', carga.id).order('fecha').then(r => setEventos(r.data || []))
  }, [carga.id])
  const ant = anterior(carga.etapa), sig = siguiente(carga.etapa)

  const retroceder = async () => {
    await supabase.from('lrm_cargas').update({ etapa: ant.id }).eq('id', carga.id)
    await supabase.from('lrm_carga_eventos').insert({ carga_id: carga.id, etapa: ant.id, nota:'Corrección: se devolvió de etapa' })
    onCambio()
  }
  const borrar = async () => {
    if (!confirmar) return setConfirmar(true)
    await supabase.from('lrm_movimientos').delete().eq('carga_id', carga.id)
    await supabase.from('lrm_cargas').delete().eq('id', carga.id)
    onCambio()
  }

  if (verCuenta) return <CuentaCobro carga={carga} onVolver={() => setVerCuenta(false)} onCerrar={onCerrar} />
  if (editar) return <ModalEditarValores carga={carga} bodega={bodega} onCerrar={() => setEditar(false)} onGuardado={() => { setEditar(false); onCambio() }} />
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, padding:12 }}>
      <div style={{ background:'var(--bg2)', borderRadius:16, padding:22, width:'100%', maxWidth:620, border:'1px solid var(--border)', maxHeight:'94vh', overflowY:'auto' }}>
        <div style={{ fontSize:11, color:'var(--text3)' }}>Orden #{carga.orden} · {bodega?.nombre}</div>
        <div style={{ fontSize:18, fontWeight:800, color:'var(--text)' }}>WR {carga.guia} · {cliente || carga.referencia || 'Sin cliente'}</div>
        {carga.seguimiento && <div style={{ fontSize:13, color:'var(--gold)', marginTop:2 }}>📌 {carga.seguimiento}</div>}
        <div style={{ fontSize:12, color:'var(--text3)', marginBottom:14 }}>{[carga.referencia && `Casillero ${carga.referencia}`, carga.descripcion, carga.remitente && `de ${carga.remitente}`, carga.consignatario && `para ${carga.consignatario}`].filter(Boolean).join(' · ')}</div>

        <div style={{ fontSize:12, fontWeight:700, color:'var(--text)', marginBottom:6 }}>Piezas</div>
        <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12, marginBottom:6 }}>
          <thead><tr style={{ color:'var(--text3)', textAlign:'left' }}>{['Cant.','Tipo','Medidas (in)','Peso c/u','ft³ c/u'].map(h => <th key={h} style={{ fontWeight:500, padding:4 }}>{h}</th>)}</tr></thead>
          <tbody>{piezas.map(p => (
            <tr key={p.id} style={{ color:'var(--text2)', borderTop:'1px solid var(--border)' }}>
              <td style={{ padding:4 }}>{p.cantidad}</td><td style={{ padding:4 }}>{p.tipo}</td>
              <td style={{ padding:4 }}>{fmt(p.largo, 1)} × {fmt(p.ancho, 1)} × {fmt(p.alto, 1)}</td>
              <td style={{ padding:4 }}>{fmt(p.peso_lb, 1)} lb</td><td style={{ padding:4 }}>{fmt(p.pies3, 3)}</td>
            </tr>
          ))}</tbody>
        </table>
        <div style={{ fontSize:12, color:'var(--text2)', marginBottom:16 }}>Total: {carga.piezas} pzs · {fmt(carga.libras, 0)} lb · {fmt(carga.peso_kg)} kg · {fmt(carga.pies3, 3)} ft³ · {fmt(carga.cbm, 3)} m³ · al cliente {carga.cobro_por === 'unidad' ? `${fmt(carga.unidades, 0)} unidades` : carga.cobro_por === 'in3' ? `${fmt(pulg3Carga(carga), 0)} pulg³` : `${fmt(carga.peso_cobrable_kg)} kg`}{carga.aiu_lb ? ` (AIU interno ${fmt(carga.aiu_lb)} lb)` : ''}{carga.tarifa_costo_usd ? ` · costo US$${fmt(carga.tarifa_costo_usd, 2)}/kg, TRM ${fmt(carga.trm, 2)}` : carga.costo_cbm ? ` · costo ${cop(carga.costo_cbm)}/CBM` : ''}</div>

        <div style={{ fontSize:12, fontWeight:700, color:'var(--text)', marginBottom:8 }}>Trazabilidad</div>
        <div style={{ borderLeft:'2px solid var(--border2)', marginLeft:6, paddingLeft:14, marginBottom:14 }}>
          {eventos.map(ev => {
            const e = etapaDe(ev.etapa)
            return (
              <div key={ev.id} style={{ position:'relative', marginBottom:10 }}>
                <div style={{ position:'absolute', left:-20, top:4, width:10, height:10, borderRadius:'50%', background:e.color }} />
                <div style={{ fontSize:13, fontWeight:700, color:e.color }}>{e.label}</div>
                <div style={{ fontSize:11, color:'var(--text3)' }}>{new Date(ev.fecha).toLocaleString('es-CO', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })}{ev.nota ? ` · ${ev.nota}` : ''}</div>
              </div>
            )
          })}
        </div>

        <div className="panel" style={{ padding:12, marginBottom:14 }}><Documentos entidad="carga" entidadId={carga.id} clienteId={carga.cliente_id} compacto /></div>

        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          <button onClick={() => setVerCuenta(true)} className="btn-gold">🧾 Generar cuenta de cobro</button>
          <button id="det-editar" onClick={() => setEditar(true)} className="btn">✏️ Editar cobro y costo</button>
          <button onClick={() => onAvisar(carga)} className="btn">📣 Avisar al cliente</button>
          <button onClick={() => onRelacion(carga)} className="btn">📋 Relación de recibidos</button>
          {sig && <button onClick={async () => { await onAvanzar(carga, sig.id); onCambio() }} className="btn">→ {sig.label}</button>}
          {ant && <button onClick={retroceder} className="btn">← Devolver a {ant.label}</button>}
          <button onClick={borrar} onBlur={() => setConfirmar(false)} className="btn" style={{ color:'var(--red)', borderColor:'rgba(224,82,82,0.4)' }}>
            {confirmar ? '¿Seguro? Se borra con su cobro y costo' : 'Borrar carga'}
          </button>
          <button onClick={onCerrar} className="btn" style={{ marginLeft:'auto' }}>Cerrar</button>
        </div>
      </div>
    </div>
  )
}

const fechaLarga = iso => { if (!iso) return '—'; const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-CO', { day:'numeric', month:'short', year:'numeric' }) }
// ── Relación de carga: lista de warehouse receipts SIN valores, a nombre de LRM Trade ──
// Informativa: lo que llegó a bodega para un cliente, agrupado por fecha de recibo.
function RelacionCarga({ cargas, clientes, bodegas, inicial, onCerrar }) {
  const { empresa } = useDatosLRM()
  const primera = cargas.find(c => c.id === inicial?.[0])
  const [sel, setSel] = useState(new Set(inicial || []))
  const [cliente, setCliente] = useState(primera?.cliente_id || '')
  const [etapa, setEtapa] = useState('activas')
  const [titulo, setTitulo] = useState('Relación de recibidos')
  const [para, setPara] = useState('')
  const [obs, setObs] = useState('')
  const [agrupar, setAgrupar] = useState(true)
  const [conValores, setConValores] = useState(false)     // formato de cobro: medidas, cubicaje, tarifa y valor por recibo
  const [piezasDe, setPiezasDe] = useState({})
  const [copiado, setCopiado] = useState(false)
  const nombreCli = id => clientes.find(c => c.id === id)?.nombre || ''
  const bod = id => bodegas.find(b => b.id === id)
  const visibles = cargas.filter(c => (!cliente || c.cliente_id === cliente) && (etapa === 'todas' || (etapa === 'activas' ? c.etapa !== 'entregada' : c.etapa === etapa)))
  const elegidas = cargas.filter(c => sel.has(c.id)).sort((a, b) => (a.fecha_recibo || '').localeCompare(b.fecha_recibo || '') || String(a.guia).localeCompare(String(b.guia)))
  const clientesSel = [...new Set(elegidas.map(c => c.cliente_id))]
  const destinatario = para.trim() || (clientesSel.length === 1 ? nombreCli(clientesSel[0]) : '')
  const toggle = id => setSel(p => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n })
  const tot = elegidas.reduce((t, c) => ({ pz: t.pz + n2(c.piezas), lb: t.lb + n2(c.libras), kg: t.kg + n2(c.peso_kg), ft: t.ft + n2(c.pies3), m3: t.m3 + n2(c.cbm) }), { pz:0, lb:0, kg:0, ft:0, m3:0 })
  const ahora = new Date()
  const numero = `REL-${hoyISO().replace(/-/g, '')}-${String(ahora.getHours()).padStart(2, '0')}${String(ahora.getMinutes()).padStart(2, '0')}`
  const fechaTxt = ahora.toLocaleDateString('es-CO', { day:'numeric', month:'long', year:'numeric' })
  const varios = clientesSel.length > 1
  const idsSel = elegidas.map(c => c.id).join(',')
  useEffect(() => {
    if (!conValores || !idsSel) return
    supabase.from('lrm_carga_piezas').select('*').in('carga_id', idsSel.split(',')).then(r => {
      const m = {}; (r.data || []).forEach(x => { (m[x.carga_id] ||= []).push(x) }); setPiezasDe(m)
    })
  }, [conValores, idsSel])
  const cliUno = clientesSel.length === 1 ? clientes.find(c => c.id === clientesSel[0]) : null
  const totVal = elegidas.reduce((t, c) => ({ b: t.b + n2(c.piezas), c3: t.c3 + pulg3Carga(c), v: t.v + Math.round(cobroCarga(c)) }), { b:0, c3:0, v:0 })
  const tarifaTxt = c => c.cobro_por === 'in3' ? fmt(c.tarifa_cliente, 2) : `${cop(c.tarifa_cliente)}/${UNIDAD_CORTA[unidadCobro(c)]}`
  const medidasDe = c => (piezasDe[c.id] || []).map(p => `${n2(p.cantidad) > 1 ? n2(p.cantidad) + ' × ' : ''}${fmt(p.largo, 0)} × ${fmt(p.ancho, 0)} × ${fmt(p.alto, 0)}`).join('<br>') || '—'
  const tablaValores = `<div class="cab">${esc((destinatario || '').toUpperCase())}${cliUno?.telefono ? ` · Tel: ${esc(cliUno.telefono)}` : ''}</div>
    <table class="val"><tr><th>Empresa</th><th>Artículo</th><th>Referencia</th><th>Medidas (pulg)</th><th class="n">Nº bultos</th><th class="n">Cubicaje</th><th class="n">Tarifa</th><th class="n">Valor</th></tr>
    ${elegidas.map(c => `<tr><td>${esc(c.remitente || '—')}</td><td>${esc(mercanciaCliente(c))}</td><td>${esc(c.guia)}</td><td>${medidasDe(c)}</td><td class="n">${fmt(c.piezas, 0)}</td><td class="n">${fmt(pulg3Carga(c), 0)}</td><td class="n">${tarifaTxt(c)}</td><td class="n">${cop(cobroCarga(c))}</td></tr>`).join('')}
    <tr class="tot"><td></td><td></td><td></td><td>Total</td><td class="n">${fmt(totVal.b, 0)}</td><td class="n">${fmt(totVal.c3, 0)}</td><td></td><td class="n">${cop(totVal.v)}</td></tr></table>`

  // Filas: se agrupan por fecha de recibo cuando llegan varios el mismo día
  const fechas = [...new Set(elegidas.map(c => c.fecha_recibo || ''))]
  const colspan = varios ? 11 : 10
  let n = 0
  const fila = c => `<tr><td>${++n}</td><td><b>${esc(c.guia)}</b></td><td>${fechaLarga(c.fecha_recibo)}</td>${varios ? `<td>${esc(nombreCli(c.cliente_id))}</td>` : ''}<td>${esc(origenDe(bod(c.bodega_id)))}</td><td>${esc(c.remitente || '—')}</td><td>${esc(mercanciaCliente(c))}</td><td class="n">${fmt(c.piezas, 0)}</td><td class="n">${fmt(c.libras, 1)}</td><td class="n">${fmt(c.peso_kg, 1)}</td><td class="n">${fmt(c.pies3, 2)}</td></tr>`
  const filasHtml = agrupar && fechas.length > 1
    ? fechas.map(fe => { const g = elegidas.filter(c => (c.fecha_recibo || '') === fe); const st = g.reduce((t, c) => ({ pz: t.pz + n2(c.piezas), kg: t.kg + n2(c.peso_kg) }), { pz:0, kg:0 })
        return `<tr class="grupo"><td colspan="${colspan}">Recibido el ${fechaLarga(fe)} · ${g.length} WR · ${fmt(st.pz, 0)} piezas · ${fmt(st.kg, 1)} kg</td></tr>` + g.map(fila).join('') }).join('')
    : elegidas.map(fila).join('')
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(titulo)} ${numero}</title><style>
    @page{size:letter;margin:10mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#1b1b1b;margin:0;padding:18px;background:#fff;font-size:11px;line-height:1.35}
    .doc{max-width:780px;margin:0 auto}.top{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #C9A84C;padding-bottom:8px}
    .marca{font-size:18px;font-weight:800}.marca small{display:block;font-size:10px;font-weight:400;color:#777;margin-top:1px}.emp{font-size:10px;color:#555;margin-top:4px}
    .num{text-align:right}.num .t{font-size:9.5px;letter-spacing:2px;color:#8a6d1f;font-weight:700;text-transform:uppercase}.num .n1{font-size:15px;font-weight:800;margin:1px 0 3px}.num div{font-size:10px;color:#555}
    h3{font-size:9.5px;letter-spacing:1.5px;color:#8a6d1f;margin:12px 0 4px;text-transform:uppercase}
    .d{display:flex;gap:8px;border-bottom:1px dotted #ddd;padding:2px 0}.d span{color:#777;min-width:90px}
    table{width:100%;border-collapse:collapse}th{background:#f6f1e3;text-align:left;font-size:9.5px;padding:5px;color:#5a4a1a}td{padding:5px;border-bottom:1px solid #eee;vertical-align:top}
    tr{page-break-inside:avoid}.n{text-align:right;white-space:nowrap}.tot td{font-weight:800;border-top:2px solid #1b1b1b;background:#fafafa}
    tr.grupo td{background:#faf7ee;color:#8a6d1f;font-weight:700;font-size:10px;letter-spacing:.3px;padding:6px 5px}
    .pie{margin-top:14px;font-size:9.5px;color:#888;text-align:center}
    .cab{text-align:center;font-weight:800;font-size:12px;border:1px solid #1b1b1b;border-bottom:none;padding:5px}
    table.val th,table.val td{border:1px solid #1b1b1b;text-align:center}table.val th{text-transform:uppercase}table.val td.n,table.val th.n{text-align:right}
    .obs{margin-top:10px;font-size:10.5px;background:#faf7ee;border-radius:6px;padding:7px 10px}
    @media print{body{padding:0}}@media screen and (max-width:620px){body{padding:12px!important;font-size:11px}.top{flex-direction:column;gap:8px}.num,.t{text-align:left!important}.ruta,.kpis,.k,.datos,.cats,.cols{grid-template-columns:1fr 1fr!important}table{font-size:10px}td,th{padding:5px 4px!important}img{max-width:100%}}</style></head><body><div class="doc">
    <div class="top"><div>${logoDocumentoHTML()}
      <div class="emp">${esc(empresa.responsable)} · ${esc(empresa.ciudad)} · ${esc(empresa.whatsapp)} · ${esc(empresa.correo)}</div></div>
      <div class="num"><div class="t">${esc(titulo)}</div><div class="n1">${numero}</div><div>${fechaTxt}</div></div></div>
    <h3>Datos</h3>
    ${destinatario ? `<div class="d"><span>Para</span><b>${esc(destinatario)}</b></div>` : ''}
    <div class="d"><span>Recibos</span><b>${elegidas.length} warehouse receipt${elegidas.length === 1 ? '' : 's'} · ${fmt(tot.pz, 0)} piezas</b></div>
    <h3>Relación de mercancía</h3>
    ${conValores ? tablaValores : `<table><tr><th>#</th><th>WR</th><th>Fecha de recibo</th>${varios ? '<th>Cliente</th>' : ''}<th>Origen</th><th>Proveedor</th><th>Mercancía</th><th class="n">Piezas</th><th class="n">Peso lb</th><th class="n">Peso kg</th><th class="n">ft³</th></tr>
    ${filasHtml}
    <tr class="tot"><td></td><td>Total</td><td></td>${varios ? '<td></td>' : ''}<td></td><td></td><td></td><td class="n">${fmt(tot.pz, 0)}</td><td class="n">${fmt(tot.lb, 1)}</td><td class="n">${fmt(tot.kg, 1)}</td><td class="n">${fmt(tot.ft, 2)}</td></tr></table>`}
    ${obs.trim() ? `<div class="obs"><b>Observaciones:</b> ${esc(obs)}</div>` : ''}
    <div class="pie">${conValores ? `Cubicaje = largo × ancho × alto (pulgadas) · ${esc(empresa.nombre)}` : `Documento informativo · ${esc(empresa.nombre)}`}</div>
    </div></body></html>`

  const texto = [
    `*${empresa.nombre}* · ${titulo} ${numero}`, `Fecha: ${fechaTxt}`, ...(destinatario ? [`Para: ${destinatario}`] : []), '',
    ...(conValores ? [
      ...elegidas.map((c, i) => `${i + 1}. ${c.remitente ? c.remitente + ' · ' : ''}${mercanciaCliente(c)} · Ref. ${c.guia} · ${(piezasDe[c.id] || []).map(p => `${fmt(p.largo, 0)}×${fmt(p.ancho, 0)}×${fmt(p.alto, 0)}`).join(', ')} · ${fmt(c.piezas, 0)} bulto${n2(c.piezas) === 1 ? '' : 's'} · ${fmt(pulg3Carga(c), 0)} pulg³ × ${tarifaTxt(c)} = ${cop(cobroCarga(c))}`),
      '', `*Total: ${fmt(totVal.b, 0)} bultos · ${fmt(totVal.c3, 0)} pulg³ · ${cop(totVal.v)}*`,
    ] : []),
    ...(conValores ? [] : elegidas).map((c, i) => `${i + 1}. WR ${c.guia} · ${fechaCorta(c.fecha_recibo)}${varios ? ' · ' + nombreCli(c.cliente_id) : ''}${c.remitente ? ' · ' + c.remitente : ''} · ${mercanciaCliente(c)} · ${fmt(c.piezas, 0)} pzs · ${fmt(c.peso_kg, 1)} kg`),
    ...(conValores ? [] : ['', `*Total: ${elegidas.length} WR · ${fmt(tot.pz, 0)} piezas · ${fmt(tot.kg, 1)} kg · ${fmt(tot.ft, 2)} ft³*`]), ...(obs.trim() ? ['', obs] : []),
  ].join('\n')
  const imprimir = () => { const w = window.open('', '_blank'); if (!w) return; w.document.write(html.replace('</body>', '<script>window.onload=()=>window.print()<\/script></body>')); w.document.close() }
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => setCopiado(false), 2000) } catch {} }
  const cliTel = clientesSel.length === 1 ? clientes.find(c => c.id === clientesSel[0])?.telefono : null
  const wa = cliTel ? linkWhatsApp(cliTel, destinatario, texto) : null

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, padding:12 }}>
      <div className="doc-split" style={{ background:'var(--bg2)', borderRadius:16, padding:16, width:'100%', maxWidth:1120, border:'1px solid var(--gold-border)', height:'94vh', display:'grid', gridTemplateColumns:'minmax(0, 340px) minmax(0, 1fr)', gap:14 }}>
        <div style={{ display:'flex', flexDirection:'column', gap:10, minHeight:0 }}>
          <div>
            <div style={{ fontSize:11, letterSpacing:3, color:'var(--gold)', fontWeight:700 }}>RELACIÓN DE RECIBIDOS</div>
            <div style={{ fontSize:12, color:'var(--text3)' }}>{conValores ? 'Con valores: medidas, cubicaje, tarifa y valor de cada recibo.' : 'Informativa y sin valores: recibos, proveedor, piezas y pesos.'}</div>
          </div>
          <div className="grid-2" style={{ gap:8 }}>
            <div><Etiqueta>Cliente</Etiqueta><select id="rel-cliente" value={cliente} onChange={e => setCliente(e.target.value)} style={iStyle}><option value="">Todos</option>{clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></div>
            <div><Etiqueta>Cargas</Etiqueta><select value={etapa} onChange={e => setEtapa(e.target.value)} style={iStyle}><option value="activas">Sin entregar</option><option value="todas">Todas</option>{ETAPAS.map(e => <option key={e.id} value={e.id}>{e.label}</option>)}</select></div>
          </div>
          <div style={{ display:'flex', gap:6 }}>
            <button onClick={() => setSel(p => new Set([...p, ...visibles.map(c => c.id)]))} className="btn" style={{ fontSize:11, padding:'4px 9px', width:'auto' }}>Marcar todas</button>
            <button onClick={() => setSel(new Set())} className="btn" style={{ fontSize:11, padding:'4px 9px', width:'auto' }}>Ninguna</button>
          </div>
          <div style={{ flex:1, overflowY:'auto', minHeight:120, border:'1px solid var(--border)', borderRadius:10, padding:6 }}>
            {visibles.length === 0 && <div style={{ fontSize:12, color:'var(--text4)', padding:10 }}>No hay cargas con ese filtro.</div>}
            {visibles.map(c => (
              <label key={c.id} style={{ display:'flex', gap:8, alignItems:'flex-start', padding:'6px 4px', cursor:'pointer', borderBottom:'1px solid var(--border)' }}>
                <input type="checkbox" className="rel-check" checked={sel.has(c.id)} onChange={() => toggle(c.id)} style={{ marginTop:3 }} />
                <span style={{ fontSize:12, color:'var(--text2)' }}><b style={{ color:'var(--text)' }}>WR {c.guia}</b> · {nombreCli(c.cliente_id) || c.referencia}<br /><span style={{ color:'var(--text3)' }}>{mercanciaCliente(c)} · {fmt(c.piezas, 0)} pzs · {fmt(c.peso_kg)} kg · {etapaDe(c.etapa).label}</span></span>
              </label>
            ))}
          </div>
          <div className="grid-2" style={{ gap:8 }}>
            <div><Etiqueta>Título</Etiqueta><select value={titulo} onChange={e => setTitulo(e.target.value)} style={iStyle}>{['Relación de recibidos','Relación de carga','Relación de cobro'].map(t => <option key={t}>{t}</option>)}</select></div>
            <div><Etiqueta>Para (opcional)</Etiqueta><input value={para} onChange={e => setPara(e.target.value)} placeholder={destinatario || 'Nombre'} style={iStyle} /></div>
          </div>
          <div><Etiqueta>Observaciones</Etiqueta><input value={obs} onChange={e => setObs(e.target.value)} placeholder="Ej: mercancía en buen estado, cajas selladas" style={iStyle} /></div>
          <label style={{ display:'flex', gap:8, fontSize:12, color:'var(--text2)', cursor:'pointer' }}><input id="rel-valores" type="checkbox" checked={conValores} onChange={e => { setConValores(e.target.checked); setTitulo(e.target.checked ? 'Relación de cobro' : 'Relación de recibidos') }} /> Con valores (medidas, cubicaje, tarifa y valor)</label>
          {!conValores && <label style={{ display:'flex', gap:8, fontSize:12, color:'var(--text2)', cursor:'pointer' }}><input type="checkbox" checked={agrupar} onChange={e => setAgrupar(e.target.checked)} /> Agrupar por fecha de recibo</label>}
          <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
            <button onClick={imprimir} disabled={!elegidas.length} className="btn-gold" style={{ width:'auto', flex:1 }}>Descargar PDF / Imprimir</button>
            {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn" style={{ textDecoration:'none', color:'#25D366', borderColor:'rgba(37,211,102,0.4)' }}>WhatsApp</a>}
            <button onClick={copiar} disabled={!elegidas.length} className="btn" style={{ width:'auto' }}>{copiado ? '✓ Copiado' : 'Copiar'}</button>
            <button onClick={onCerrar} className="btn" style={{ width:'auto' }}>Cerrar</button>
          </div>
        </div>
        {elegidas.length
          ? <iframe title="Relación" srcDoc={html} style={{ width:'100%', height:'100%', border:'none', borderRadius:10, background:'#fff' }} />
          : <div style={{ display:'flex', alignItems:'center', justifyContent:'center', color:'var(--text4)', fontSize:13, border:'1px dashed var(--border)', borderRadius:10 }}>Marca las cargas que van en la relación.</div>}
      </div>
    </div>
  )
}

// ── Editar lo que se cobra y lo que cuesta una carga ya guardada ───────────
// Actualiza la carga y sus movimientos en Caja (cuenta por cobrar y factura del proveedor).
function ModalEditarValores({ carga, bodega, onCerrar, onGuardado }) {
  const conTarifaUsd = !!n2(carga.tarifa_costo_usd)
  const porCbm = !conTarifaUsd && n2(carga.costo_cbm)
  const [f, setF] = useState({
    cobro_por: carga.cobro_por || 'kg', kg: String(carga.peso_cobrable_kg ?? ''), unidades: String(carga.unidades ?? ''), pulg3: String(pulg3Carga(carga) || ''),
    tarifa: String(carga.tarifa_cliente ?? ''), trm: String(carga.trm ?? ''),
    modo: conTarifaUsd || porCbm ? 'tarifa' : 'total',
    costo_valor: conTarifaUsd ? String(carga.tarifa_costo_usd) : porCbm ? String(carga.costo_cbm) : '', costo_moneda: porCbm ? 'COP' : 'USD', costo_unidad: porCbm ? 'cbm' : 'kg',
    costo_total: String(Math.round(costoCarga(carga)) || ''),
    proveedor: bodega?.operador || bodega?.nombre || carga.proveedor || '',
  })
  const [movs, setMovs] = useState([])
  const [cerrados, setCerrados] = useState([])
  const [tieneComision, setTieneComision] = useState(false)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }))
  useEffect(() => {
    supabase.from('lrm_movimientos').select('*').eq('carga_id', carga.id).then(r => setMovs(r.data || []))
    supabase.from('lrm_cierres').select('mes').then(r => setCerrados((r.data || []).map(x => x.mes)))
    supabase.from('lrm_comisiones').select('id').eq('carga_id', carga.id).then(r => setTieneComision(!!r.data?.length))
  }, [carga.id])

  const kgCli = n2(f.kg)
  const cant = f.cobro_por === 'unidad' ? n2(f.unidades) : f.cobro_por === 'in3' ? n2(f.pulg3) : f.cobro_por === 'lb' ? kgCli / LB_A_KG : kgCli
  const cobro = Math.round(cant * n2(f.tarifa))
  const base = f.costo_unidad === 'unidad' ? n2(f.unidades) : f.costo_unidad === 'cbm' ? (n2(carga.cbm) || n2(carga.pies3) * PIE3_A_M3) : f.costo_unidad === 'lb' ? n2(carga.libras) : n2(carga.peso_kg) || n2(carga.libras) * LB_A_KG
  const costo = f.modo === 'total' ? Math.round(n2(String(f.costo_total).replace(/\./g, '')))
    : Math.round(base * n2(f.costo_valor) * (f.costo_moneda === 'USD' ? n2(f.trm) : 1))
  const movCobro = movs.find(m => m.tipo === 'cobro_cliente'), movCosto = movs.find(m => m.tipo === 'costo_proveedor')
  const mesCerrado = [movCobro, movCosto].filter(Boolean).find(m => cerrados.includes((m.fecha || '').slice(0, 7)))

  const guardar = async () => {
    if (mesCerrado) return setError(`El mes ${mesCerrado.fecha.slice(0, 7)} está cerrado en Caja. Reábrelo para poder corregir.`)
    if (!n2(f.tarifa)) return setError('Escribe la tarifa al cliente.')
    if ((f.cobro_por === 'unidad' || (f.modo === 'tarifa' && f.costo_unidad === 'unidad')) && !n2(f.unidades)) return setError('Escribe las unidades.')
    if (f.cobro_por === 'in3' && !n2(f.pulg3)) return setError('Escribe el cubicaje en pulgadas³.')
    setGuardando(true); setError('')
    const ref = `WR ${carga.guia}`
    const notaCobro = `${fmt(cant)} ${UNIDAD_CORTA[f.cobro_por]} × ${cop(n2(f.tarifa))}`
    const notaCosto = f.modo === 'total' ? 'Costo corregido a mano'
      : `${fmt(base, f.costo_unidad === 'cbm' ? 3 : 1)} ${UNI_COSTO_TXT[f.costo_unidad] || f.costo_unidad} × ${f.costo_moneda === 'USD' ? 'US$' + fmt(f.costo_valor, 2) + ' · TRM ' + fmt(f.trm, 2) : cop(f.costo_valor)}`
    const { error: e } = await supabase.from('lrm_cargas').update({
      cobro_por: f.cobro_por, unidades: f.cobro_por === 'in3' ? Math.round(n2(f.pulg3)) : (n2(f.unidades) || null), peso_cobrable_kg: kgCli, tarifa_cliente: n2(f.tarifa), trm: n2(f.trm),
      costo_total: costo, tarifa_costo: Math.round(costo / Math.max(kgCli, 0.0001)),
      tarifa_costo_usd: f.modo === 'tarifa' && f.costo_moneda === 'USD' && f.costo_unidad === 'kg' ? n2(f.costo_valor) : null,
      costo_cbm: f.modo === 'tarifa' && f.costo_unidad === 'cbm' ? Math.round(n2(f.costo_valor) * (f.costo_moneda === 'USD' ? n2(f.trm) : 1)) : null,
    }).eq('id', carga.id)
    if (e) { setGuardando(false); return setError('No se pudo guardar: ' + e.message) }
    // Cuenta por cobrar al cliente
    if (movCobro) await supabase.from('lrm_movimientos').update({ monto: cobro, notas: notaCobro }).eq('id', movCobro.id)
    else if (cobro > 0) await supabase.from('lrm_movimientos').insert({ tipo:'cobro_cliente', concepto:'flete', cliente_id: carga.cliente_id || null, carga_id: carga.id, monto: cobro, fecha: hoyISO(), referencia: ref, notas: notaCobro })
    // Factura del proveedor (tu costo)
    if (movCosto && costo > 0) await supabase.from('lrm_movimientos').update({ monto: costo, notas: notaCosto, proveedor: f.proveedor || movCosto.proveedor }).eq('id', movCosto.id)
    else if (movCosto && costo <= 0) await supabase.from('lrm_movimientos').delete().eq('id', movCosto.id)
    else if (costo > 0) await supabase.from('lrm_movimientos').insert({ tipo:'costo_proveedor', concepto:'flete', proveedor: f.proveedor || null, carga_id: carga.id, monto: costo, fecha: hoyISO(), referencia: ref, notas: notaCosto })
    await supabase.from('lrm_carga_eventos').insert({ carga_id: carga.id, etapa: carga.etapa, nota: `Valores corregidos: cobro ${cop(cobro)} · costo ${cop(costo)}` })
    setGuardando(false); onGuardado()
  }

  const Caja2 = ({ titulo, children }) => <div style={{ padding:14, borderRadius:12, background:'var(--bg4)', marginBottom:12 }}><div style={{ fontSize:12, fontWeight:800, color:'var(--text)', marginBottom:8 }}>{titulo}</div>{children}</div>
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, padding:12 }}>
      <div style={{ background:'var(--bg2)', borderRadius:16, padding:22, width:'100%', maxWidth:620, border:'1px solid var(--gold-border)', maxHeight:'94vh', overflowY:'auto' }}>
        <div style={{ fontSize:11, color:'var(--text3)' }}>Orden #{carga.orden} · WR {carga.guia}</div>
        <div style={{ fontSize:18, fontWeight:800, color:'var(--text)', marginBottom:4 }}>Editar cobro y costo</div>
        <div style={{ fontSize:12, color:'var(--text3)', marginBottom:14 }}>Peso real: {fmt(carga.libras, 1)} lb · {fmt(carga.peso_kg)} kg. Al guardar se corrigen la cuenta de cobro, Caja y Cartera.</div>

        <Caja2 titulo="Lo que le cobras al cliente">
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(130px, 100%), 1fr))', gap:8 }}>
            <div><Etiqueta>Cobras por</Etiqueta><select id="ed-cobro-por" value={f.cobro_por} onChange={set('cobro_por')} style={iStyle}><option value="kg">kg</option><option value="lb">lb</option><option value="unidad">unidad</option><option value="in3">cubicaje (pulg³)</option></select></div>
            {f.cobro_por === 'in3' && <div><Etiqueta>Cubicaje (pulg³)</Etiqueta><input id="ed-pulg3" inputMode="numeric" value={f.pulg3} onChange={set('pulg3')} style={iStyle} /></div>}
            {f.cobro_por !== 'unidad' && f.cobro_por !== 'in3' && <div><Etiqueta>Kg al cliente</Etiqueta><input id="ed-kg" inputMode="decimal" value={f.kg} onChange={set('kg')} style={iStyle} /></div>}
            {(f.cobro_por === 'unidad' || f.costo_unidad === 'unidad') && <div><Etiqueta>Unidades</Etiqueta><input id="ed-unidades" inputMode="numeric" value={f.unidades} onChange={set('unidades')} style={iStyle} /></div>}
            <div><Etiqueta>Tarifa (COP/{UNIDAD_CORTA[f.cobro_por]})</Etiqueta><input id="ed-tarifa" inputMode="numeric" value={f.tarifa} onChange={set('tarifa')} style={iStyle} /></div>
          </div>
          <div style={{ fontSize:13, marginTop:8, color:'var(--text2)' }}>Total al cliente: <b style={{ color:'var(--gold)' }}>{cop(cobro)}</b> <span style={{ color:'var(--text4)' }}>(antes {cop(movCobro?.monto ?? cobroCarga(carga))})</span></div>
        </Caja2>

        <Caja2 titulo="Lo que te cuesta (flete de la bodega)">
          <div style={{ display:'flex', gap:6, marginBottom:8, flexWrap:'wrap' }}>
            {[['tarifa','Calcular con tarifa'],['total','Escribir el total en pesos']].map(([id, l]) => (
              <button key={id} type="button" onClick={() => setF(p => ({ ...p, modo:id }))} className={f.modo === id ? 'btn-gold' : 'btn'} style={{ fontSize:11, padding:'5px 10px', width:'auto' }}>{l}</button>
            ))}
          </div>
          {f.modo === 'tarifa' ? (
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(110px, 100%), 1fr))', gap:8 }}>
              <div><Etiqueta>Valor</Etiqueta><input id="ed-costo-valor" inputMode="decimal" value={f.costo_valor} onChange={set('costo_valor')} placeholder="5" style={iStyle} /></div>
              <div><Etiqueta>Moneda</Etiqueta><select value={f.costo_moneda} onChange={set('costo_moneda')} style={iStyle}><option>USD</option><option>COP</option></select></div>
              <div><Etiqueta>Por</Etiqueta><select id="ed-costo-unidad" value={f.costo_unidad} onChange={set('costo_unidad')} style={iStyle}>{OPCIONES_COSTO.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
              {f.costo_moneda === 'USD' && <div><Etiqueta>TRM</Etiqueta><input id="ed-trm" inputMode="decimal" value={f.trm} onChange={set('trm')} style={iStyle} /></div>}
            </div>
          ) : (
            <div><Etiqueta>Costo total (COP)</Etiqueta><input id="ed-costo-total" inputMode="numeric" value={f.costo_total} onChange={set('costo_total')} placeholder="1250000" style={iStyle} /></div>
          )}
          <div style={{ marginTop:8 }}><Etiqueta>Proveedor</Etiqueta><input value={f.proveedor} onChange={set('proveedor')} style={iStyle} /></div>
          <div style={{ fontSize:13, marginTop:8, color:'var(--text2)' }}>Tu costo: <b style={{ color:'var(--red)' }}>{cop(costo)}</b> <span style={{ color:'var(--text4)' }}>(antes {cop(movCosto?.monto ?? costoCarga(carga))})</span></div>
        </Caja2>

        <div style={{ fontSize:14, marginBottom:10, color:'var(--text2)' }}>Te queda: <b style={{ color: cobro - costo >= 0 ? 'var(--green)' : 'var(--red)' }}>{cop(cobro - costo)}</b></div>
        {tieneComision && <div style={{ fontSize:12, color:'#E8A23A', marginBottom:10 }}>Esta carga ya tiene comisión registrada en Red comercial: revísala, porque no se recalcula sola.</div>}
        {mesCerrado && <div style={{ fontSize:12, color:'var(--red)', marginBottom:10 }}>El mes {mesCerrado.fecha.slice(0, 7)} está cerrado en Caja. Reábrelo para corregir.</div>}
        {error && <div style={{ fontSize:12, color:'var(--red)', marginBottom:10 }}>{error}</div>}
        <div style={{ display:'flex', gap:10 }}>
          <button id="ed-guardar" onClick={guardar} disabled={guardando} className="btn-green" style={{ flex:1 }}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
          <button onClick={onCerrar} className="btn">Cancelar</button>
        </div>
      </div>
    </div>
  )
}

// ── Bodegas ───────────────────────────────────────────────────────────────
const BODEGA_VACIA = { nombre:'', operador:'', pais:'Estados Unidos', ciudad:'', direccion:'', telefono:'', email:'', usd_perfumes:'5', aiu_lb_pieza:'2', tarifas_usd:{} }
// ── Pasar cargas ya guardadas a costo por CBM ───────────────────────────────
// Recalcula el costo de cada carga con m³ × tarifa por CBM y corrige su factura de proveedor en Caja,
// así Caja, Reportes, Dashboard y la utilidad del mes quedan con el costo real.
function ModalCostoCBM({ cargas, bodegas, clientes, bodegaInicial, onCerrar, onGuardado }) {
  const [tarifa, setTarifa] = useState('2800000')
  const [bodegaId, setBodegaId] = useState(bodegaInicial || '')
  const [categoria, setCategoria] = useState('Perfumes')
  const [desde, setDesde] = useState(hoyISO().slice(0, 7) + '-01')
  const [movs, setMovs] = useState([])
  const [cerrados, setCerrados] = useState([])
  const [quitadas, setQuitadas] = useState({})
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    supabase.from('lrm_movimientos').select('*').eq('tipo', 'costo_proveedor').not('carga_id', 'is', null).then(r => setMovs(r.data || []))
    supabase.from('lrm_cierres').select('mes').then(r => setCerrados((r.data || []).map(x => x.mes)))
  }, [])
  const categorias = [...new Set(cargas.map(c => c.categoria).filter(Boolean))].sort()
  const m3De = c => n2(c.cbm) || n2(c.pies3) * PIE3_A_M3
  const t = n2(String(tarifa).replace(/\./g, ''))
  const filas = cargas
    .filter(c => (!bodegaId || c.bodega_id === bodegaId) && (!categoria || c.categoria === categoria) && (c.fecha_recibo || '') >= desde && m3De(c) > 0)
    .sort((a, b) => String(a.fecha_recibo).localeCompare(String(b.fecha_recibo)))
    .map(c => {
      const mov = movs.find(m => m.carga_id === c.id)
      const antes = mov ? n2(mov.monto) : Math.round(costoCarga(c))
      const ahora = Math.round(m3De(c) * t)
      const cobro = Math.round(cobroCarga(c))
      const cerrado = cerrados.includes(((mov?.fecha || c.fecha_recibo) || '').slice(0, 7))
      return { c, mov, m3: m3De(c), antes, ahora, cobro, utilidad: cobro - ahora, cerrado }
    })
  const elegidas = filas.filter(f => !f.cerrado && !quitadas[f.c.id])
  const tot = elegidas.reduce((s, f) => ({ m3: s.m3 + f.m3, antes: s.antes + f.antes, ahora: s.ahora + f.ahora, cobro: s.cobro + f.cobro }), { m3:0, antes:0, ahora:0, cobro:0 })
  const nombreCli = id => clientes.find(x => x.id === id)?.nombre || '—'

  const aplicar = async () => {
    if (!t) return setError('Escribe cuánto te cobran por CBM.')
    if (!elegidas.length) return setError('No hay cargas para recalcular.')
    setGuardando(true); setError('')
    for (const f of elegidas) {
      const { c, mov, m3, ahora } = f
      const nota = `${fmt(m3, 3)} m³ (CBM) × ${cop(t)}`
      const kgCli = n2(c.peso_cobrable_kg)
      const { error: e } = await supabase.from('lrm_cargas').update({
        costo_total: ahora, costo_cbm: t, tarifa_costo_usd: null, tarifa_costo: Math.round(ahora / Math.max(kgCli, 0.0001)),
      }).eq('id', c.id)
      if (e) { setGuardando(false); return setError(`No se pudo guardar WR ${c.guia}: ${e.message}`) }
      const bod = bodegas.find(b => b.id === c.bodega_id)
      if (mov) await supabase.from('lrm_movimientos').update({ monto: ahora, notas: nota }).eq('id', mov.id)
      else if (ahora > 0) await supabase.from('lrm_movimientos').insert({ tipo:'costo_proveedor', concepto:'flete', proveedor: bod?.operador || bod?.nombre || c.proveedor || null, carga_id: c.id, monto: ahora, fecha: c.fecha_recibo || hoyISO(), referencia: `WR ${c.guia}`, notas: nota })
      await supabase.from('lrm_carga_eventos').insert({ carga_id: c.id, etapa: c.etapa, nota: `Costo pasado a CBM: ${cop(f.antes)} → ${cop(ahora)}` })
    }
    setGuardando(false); onGuardado()
  }

  const th = { fontWeight:500, padding:'4px 6px', textAlign:'right' }, td = { padding:'4px 6px', textAlign:'right', whiteSpace:'nowrap' }
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, padding:12 }}>
      <div style={{ background:'var(--bg2)', borderRadius:16, padding:22, width:'100%', maxWidth:860, border:'1px solid var(--gold-border)', maxHeight:'94vh', overflowY:'auto' }}>
        <div style={{ fontSize:18, fontWeight:800, color:'var(--text)', marginBottom:4 }}>Costo por CBM</div>
        <div style={{ fontSize:12, color:'var(--text3)', marginBottom:14 }}>Recalcula el costo de las cargas con m³ × tarifa por CBM y corrige la factura del proveedor en Caja. Así Caja, Reportes, el Dashboard y la utilidad del mes quedan con el costo real. Lo que le cobras al cliente no cambia.</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap:10, marginBottom:12 }}>
          <div><Etiqueta>Te cobran por CBM (pesos)</Etiqueta><input id="cbm-tarifa" inputMode="numeric" value={tarifa} onChange={e => setTarifa(e.target.value)} style={iStyle} /></div>
          <div><Etiqueta>Bodega</Etiqueta><select id="cbm-bodega" value={bodegaId} onChange={e => setBodegaId(e.target.value)} style={iStyle}><option value="">Todas</option>{bodegas.map(b => <option key={b.id} value={b.id}>{b.nombre}</option>)}</select></div>
          <div><Etiqueta>Categoría</Etiqueta><select id="cbm-categoria" value={categoria} onChange={e => setCategoria(e.target.value)} style={iStyle}><option value="">Todas</option>{categorias.map(n => <option key={n}>{n}</option>)}</select></div>
          <div><Etiqueta>Recibidas desde</Etiqueta><input id="cbm-desde" type="date" value={desde} onChange={e => setDesde(e.target.value)} style={iStyle} /></div>
        </div>
        {filas.length === 0 ? <Vacio>No hay cargas con medidas en ese filtro.</Vacio> : (
          <div style={{ overflowX:'auto' }}>
            <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12, color:'var(--text2)' }}>
              <thead><tr style={{ color:'var(--text3)', fontSize:11 }}>
                <th style={{ ...th, textAlign:'left' }}></th><th style={{ ...th, textAlign:'left' }}>WR</th><th style={{ ...th, textAlign:'left' }}>Cliente</th><th style={th}>m³</th><th style={th}>Cobro</th><th style={th}>Costo antes</th><th style={th}>Costo CBM</th><th style={th}>Utilidad</th>
              </tr></thead>
              <tbody>
                {filas.map(f => (
                  <tr key={f.c.id} style={{ borderTop:'1px solid var(--border)', opacity: f.cerrado || quitadas[f.c.id] ? 0.45 : 1 }}>
                    <td style={{ padding:'4px 6px' }}><input type="checkbox" disabled={f.cerrado} checked={!f.cerrado && !quitadas[f.c.id]} onChange={e => setQuitadas(p => ({ ...p, [f.c.id]: !e.target.checked }))} /></td>
                    <td style={{ padding:'4px 6px' }}>{f.c.guia}<div style={{ fontSize:10, color:'var(--text4)' }}>{f.c.fecha_recibo}{f.cerrado ? ' · mes cerrado' : ''}</div></td>
                    <td style={{ padding:'4px 6px' }}>{nombreCli(f.c.cliente_id)}</td>
                    <td style={td}>{fmt(f.m3, 3)}</td>
                    <td style={td}>{cop(f.cobro)}</td>
                    <td style={td}>{cop(f.antes)}</td>
                    <td style={{ ...td, color:'var(--red)' }}>{cop(f.ahora)}</td>
                    <td style={{ ...td, color: f.utilidad >= 0 ? 'var(--green)' : 'var(--red)', fontWeight:700 }}>{f.utilidad < 0 ? '−' : ''}{cop(f.utilidad)}<div style={{ fontSize:10, fontWeight:400, color:'var(--text4)' }}>{f.cobro ? Math.round(f.utilidad / f.cobro * 100) + '%' : ''}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap:8, padding:'12px 14px', borderRadius:10, background:'var(--bg4)', margin:'12px 0', fontSize:12, color:'var(--text2)' }}>
          <div>{elegidas.length} cargas · <b>{fmt(tot.m3, 3)} m³</b></div>
          <div>Costo antes <b>{cop(tot.antes)}</b></div>
          <div>Costo por CBM <b style={{ color:'var(--red)' }}>{cop(tot.ahora)}</b></div>
          <div>Utilidad <b style={{ color: tot.cobro - tot.ahora >= 0 ? 'var(--green)' : 'var(--red)', fontSize:14 }}>{tot.cobro - tot.ahora < 0 ? '−' : ''}{cop(tot.cobro - tot.ahora)}</b><div style={{ fontSize:11, color: tot.antes - tot.ahora >= 0 ? 'var(--green)' : 'var(--red)' }}>{tot.antes - tot.ahora >= 0 ? '+' : '−'}{cop(tot.antes - tot.ahora)} frente a antes</div></div>
        </div>
        {filas.some(f => f.cerrado) && <div style={{ fontSize:11, color:'#E8A23A', marginBottom:10 }}>Las cargas de meses cerrados en Caja no se tocan. Reabre el mes si quieres corregirlas.</div>}
        {error && <div style={{ fontSize:12, color:'var(--red)', marginBottom:10 }}>{error}</div>}
        <div style={{ display:'flex', gap:10 }}>
          <button id="cbm-aplicar" onClick={aplicar} disabled={guardando || !elegidas.length} className="btn-green" style={{ flex:1 }}>{guardando ? 'Guardando…' : `Pasar ${elegidas.length} cargas a CBM`}</button>
          <button onClick={onCerrar} className="btn">Cancelar</button>
        </div>
      </div>
    </div>
  )
}

function ModalBodegas({ bodegas, onCerrar, onCambio }) {
  const [editando, setEditando] = useState(null)
  const guardar = async () => {
    const d = { ...editando, aiu_lb_pieza: n2(editando.aiu_lb_pieza), tarifas_usd: { ...(editando.tarifas_usd || {}), Perfumes: n2(editando.usd_perfumes) } }
    delete d.usd_perfumes; delete d.tarifa_costo
    delete d.id; delete d.created_at
    if (editando.id) await supabase.from('lrm_bodegas').update(d).eq('id', editando.id)
    else await supabase.from('lrm_bodegas').insert(d)
    setEditando(null); onCambio()
  }
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, padding:12 }}>
      <div style={{ background:'var(--bg2)', borderRadius:16, padding:22, width:'100%', maxWidth:520, border:'1px solid var(--border)', maxHeight:'94vh', overflowY:'auto' }}>
        <div style={{ fontSize:17, fontWeight:800, color:'var(--text)', marginBottom:14 }}>Bodegas</div>
        {!editando ? (
          <>
            {bodegas.map(b => (
              <div key={b.id} onClick={() => setEditando({ ...b, usd_perfumes: String(usdDe(b, 'Perfumes') || ''), aiu_lb_pieza: String(b.aiu_lb_pieza ?? 2) })} style={{ padding:'10px 12px', borderRadius:10, background:'var(--bg4)', marginBottom:6, cursor:'pointer', opacity: b.activa ? 1 : 0.5 }}>
                <div style={{ fontSize:14, fontWeight:700, color:'var(--text)' }}>{b.nombre}{!b.activa && ' (archivada)'}</div>
                <div style={{ fontSize:11, color:'var(--text3)' }}>{[b.operador, b.ciudad, b.pais, usdDe(b, 'Perfumes') && `perfumes US$${usdDe(b, 'Perfumes')}/kg`, b.aiu_lb_pieza && `AIU ${b.aiu_lb_pieza} lb/pza`].filter(Boolean).join(' · ')}</div>
              </div>
            ))}
            <div style={{ display:'flex', gap:8, marginTop:12 }}>
              <button onClick={() => setEditando({ ...BODEGA_VACIA })} className="btn-gold">+ Bodega</button>
              <button onClick={onCerrar} className="btn" style={{ marginLeft:'auto' }}>Cerrar</button>
            </div>
          </>
        ) : (
          <>
            {[['nombre','Nombre','Ej: Bodega Panamá'],['operador','A quién se le paga','Ej: RD Star - Ok Cargo'],['pais','País',''],['ciudad','Ciudad',''],['direccion','Dirección',''],['telefono','Teléfono',''],['email','Correo',''],['usd_perfumes','Costo perfumes (US$ por kg)','5'],['aiu_lb_pieza','AIU interno perfumes (lb por pieza)','2']].map(([k, l, ph]) => (
              <div key={k} style={{ marginBottom:8 }}><Etiqueta>{l}</Etiqueta><input value={editando[k] ?? ''} onChange={e => setEditando(p => ({ ...p, [k]: e.target.value }))} placeholder={ph} style={iStyle} /></div>
            ))}
            <div style={{ display:'flex', gap:8, marginTop:12 }}>
              <button onClick={guardar} disabled={!editando.nombre?.trim()} className="btn-green" style={{ flex:1 }}>Guardar</button>
              {editando.id && <button onClick={async () => { await supabase.from('lrm_bodegas').update({ activa: !editando.activa }).eq('id', editando.id); setEditando(null); onCambio() }} className="btn">{editando.activa ? 'Archivar' : 'Activar'}</button>}
              <button onClick={() => setEditando(null)} className="btn">Volver</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
// Pasa la descripción del recibo (en inglés y abreviada) a español claro:
// "6 CRTN CON PERFUMES" → "6 cajas con perfumes"
const DICCIONARIO = [
  [/\b(CRTNS?|CTNS?|CARTONS?|CARTS?|BOX(ES)?|BXS?|CAJAS?)\b/gi, 'cajas'], [/\b(PCS|PC|PIECES?|PZS?)\b/gi, 'piezas'],
  [/\b(PALLETS?|PLTS?)\b/gi, 'estibas'], [/\b(BAGS?)\b/gi, 'bolsas'], [/\bWITH\b/gi, 'con'], [/\bAND\b/gi, 'y'],
  [/\bPERF[UE]{1,3}M[EI]{0,2}S?\b/gi, 'perfumes'], [/\bFRAGRANCES?\b/gi, 'perfumes'], [/\bCOSMETICS?\b/gi, 'cosméticos'], [/\bMAKE ?UP\b/gi, 'maquillaje'],
  [/\b(CELL ?PHONES?|PHONES?|CELLULARS?)\b/gi, 'celulares'], [/\b(LAPTOPS?|COMPUTERS?)\b/gi, 'computadores'], [/\bTABLETS?\b/gi, 'tablets'],
  [/\bELECTRONICS?\b/gi, 'electrónica'], [/\bCLOTH(ES|ING)\b/gi, 'ropa'], [/\bSHOES?\b/gi, 'zapatos'], [/\b(AUTO )?PARTS?\b/gi, 'repuestos'],
  [/\bACCESSOR(Y|IES)\b/gi, 'accesorios'], [/\bGENERAL MERCHANDISE\b/gi, 'mercancía general'], [/\bTOYS?\b/gi, 'juguetes'],
]
export function limpiarDescripcion(txt) {
  let t = String(txt || '').trim()
  if (!t) return ''
  for (const [re, es] of DICCIONARIO) t = t.replace(re, es)
  t = t.toLowerCase().replace(/\s+/g, ' ')
  t = t.replace(/^1 cajas\b/, '1 caja').replace(/^1 piezas\b/, '1 pieza')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

// ── Cuenta de cobro al cliente ─────────────────────────────────────────────
// Documento completo: empresa, cliente, datos de la carga, piezas, liquidación y medios de pago.
// El AIU no se nombra: va incluido en el peso de cada pieza que ve el cliente.
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]))

// Cómo ve el cliente su mercancía: "Perfumes · 6 cajas" (no el texto en inglés del recibo)
export const mercanciaCliente = (carga) => carga.descripcion ? limpiarDescripcion(carga.descripcion)
  : `${carga.categoria && carga.categoria !== 'Otro' ? carga.categoria : 'Mercancía general'} · ${carga.piezas} ${Number(carga.piezas) === 1 ? 'caja' : 'cajas'}`

export function htmlCuentaCobro({ carga, piezas, cliente, bodega, empresa, medios, mercancia }) {
  mercancia = (mercancia || '').trim() || mercanciaCliente(carga)
  const numero = `LRM-${(carga.fecha_recibo || hoyISO()).slice(0, 4)}-${String(carga.orden || '').padStart(3, '0')}`
  const aiuPieza = n2(carga.piezas) ? n2(carga.aiu_lb) / n2(carga.piezas) : 0
  const kg = n2(carga.peso_cobrable_kg), tarifa = n2(carga.tarifa_cliente), total = Math.round(cobroCarga(carga))
  const cant = cantidadCobro(carga), uni = UNIDAD_CORTA[unidadCobro(carga)], uniLarga = unidadCobro(carga) === 'unidad' ? 'unidades' : uni
  const lbTotal = n2(carga.libras_aiu) || n2(carga.libras)
  const fechaHoy = new Date().toLocaleDateString('es-CO', { day:'numeric', month:'long', year:'numeric' })
  const modalidad = carga.modalidad === 'aereo' ? 'Aéreo' : 'Marítimo'
  const origen = origenDe(bodega)
  const ruta = `${origen} → Barranquilla`
  const porCubicaje = carga.cobro_por === 'in3'
  const filasPiezas = piezas.map(p => {
    const pesoUnit = n2(p.peso_lb) + aiuPieza
    if (porCubicaje) { const c3 = Math.round(n2(p.largo) * n2(p.ancho) * n2(p.alto)) * n2(p.cantidad); return `<tr><td>${p.cantidad}</td><td>${p.tipo === 'CART' ? 'Caja' : esc(p.tipo)}</td><td>${fmt(p.largo, 0)} × ${fmt(p.ancho, 0)} × ${fmt(p.alto, 0)}</td><td class="n">${fmt(c3, 0)}</td><td class="n">${fmt(pesoUnit * n2(p.cantidad), 1)}</td></tr>` }
    return `<tr><td>${p.cantidad}</td><td>${p.tipo === 'CART' ? 'Caja' : esc(p.tipo)}</td><td class="n">${fmt(pesoUnit, 1)}</td><td class="n">${fmt(pesoUnit * n2(p.cantidad), 1)}</td></tr>`
  }).join('')
  const mediosOk = (medios || []).filter(m => String(m.detalle || '').trim())
  const dato = (l, v) => v ? `<div class="d"><span>${l}</span><b>${esc(v)}</b></div>` : ''
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Cuenta de cobro ${numero}</title><style>
    @page{size:letter;margin:10mm}
    *{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#1b1b1b;margin:0;padding:18px;background:#fff;font-size:11px;line-height:1.35}
    .doc{max-width:780px;margin:0 auto}.top{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #C9A84C;padding-bottom:8px}
    .marca{font-size:18px;font-weight:800;color:#1b1b1b}.marca small{display:block;font-size:10px;font-weight:400;color:#777;margin-top:1px}
    .emp{font-size:10px;color:#555;line-height:1.45;margin-top:4px}.num{text-align:right}.num .t{font-size:9.5px;letter-spacing:2px;color:#8a6d1f;font-weight:700}
    .num .n1{font-size:16px;font-weight:800;margin:1px 0 3px}.num div{font-size:10px;color:#555}
    h3{font-size:9.5px;letter-spacing:1.5px;color:#8a6d1f;margin:10px 0 4px;text-transform:uppercase}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:0 20px}.d{display:flex;justify-content:space-between;gap:8px;border-bottom:1px dotted #ddd;padding:2px 0}.d span{color:#777}
    table{width:100%;border-collapse:collapse}th{background:#f6f1e3;text-align:left;font-size:9.5px;padding:4px 5px;color:#5a4a1a}td{padding:3px 5px;border-bottom:1px solid #eee}
    tr{page-break-inside:avoid}.n{text-align:right}.tot td{font-weight:700;background:#fafafa}.liq td{font-size:11.5px}
    .gran{font-size:15px;font-weight:800;text-align:right;padding:6px 5px;border-top:2px solid #1b1b1b}
    .cierre{page-break-inside:avoid;break-inside:avoid}
    .pago{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.m{border:1px solid #e5dcc3;border-radius:6px;padding:5px 8px}.m b{display:block;font-size:10.5px}.m span{color:#555;font-size:10px}
    .pie{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-top:10px}
    .cond{font-size:9.5px;color:#555;background:#faf7ee;border-radius:6px;padding:6px 10px;flex:1}.firma{font-size:10px;color:#555;text-align:center}.firma .l{border-top:1px solid #999;width:200px;padding-top:3px;margin-top:26px}
    @media print{body{padding:0}}@media screen and (max-width:620px){body{padding:12px!important;font-size:11px}.top{flex-direction:column;gap:8px}.num,.t{text-align:left!important}.ruta,.kpis,.k,.datos,.cats,.cols{grid-template-columns:1fr 1fr!important}table{font-size:10px}td,th{padding:5px 4px!important}img{max-width:100%}}</style></head><body><div class="doc">
    <div class="top"><div>${logoDocumentoHTML()}
      <div class="emp">${esc(empresa.responsable)} · ${esc(empresa.documento)}<br>${esc(empresa.ciudad)} · ${esc(empresa.whatsapp)} · ${esc(empresa.correo)}</div></div>
      <div class="num"><div class="t">CUENTA DE COBRO</div><div class="n1">${numero}</div><div>Fecha: ${fechaHoy}</div></div></div>
    <h3>Cliente</h3><div class="grid">${dato('Nombre', cliente?.nombre || '')}${dato('Empresa', cliente?.empresa)}${dato('Teléfono', cliente?.telefono)}</div>
    <h3>Servicio</h3><div class="grid">${dato('Servicio', 'Importación y entrega en Barranquilla')}${dato('Origen', origen)}
      ${dato('Modalidad', modalidad)}${dato('Mercancía', mercancia)}${dato('Ref. envío', 'WR ' + carga.guia)}${dato('Fecha de recepción', fechaCorta(carga.fecha_recibo) + ' ' + (carga.fecha_recibo || '').slice(0, 4))}</div>
    <h3>Detalle de la mercancía</h3>${porCubicaje
      ? `<table><tr><th>Bultos</th><th>Empaque</th><th>Medidas (pulg)</th><th class="n">Cubicaje (pulg³)</th><th class="n">Peso (lb)</th></tr>${filasPiezas}
      <tr class="tot"><td>${carga.piezas}</td><td>Total</td><td></td><td class="n">${fmt(cant, 0)}</td><td class="n">${fmt(lbTotal, 1)}</td></tr></table>`
      : `<table><tr><th>Cant.</th><th>Empaque</th><th class="n">Peso c/u (lb)</th><th class="n">Peso total (lb)</th></tr>${filasPiezas}
      <tr class="tot"><td>${carga.piezas}</td><td>Total</td><td></td><td class="n">${fmt(lbTotal, 1)} lb · ${fmt(kg, 1)} kg</td></tr></table>`}
    <div class="cierre"><h3>Liquidación</h3><table class="liq"><tr><th>Concepto</th><th class="n">Cantidad</th><th class="n">Tarifa</th><th class="n">Valor</th></tr>
      <tr><td>Servicio de importación ${esc(ruta)} · ${modalidad.toLowerCase()}</td><td class="n">${fmt(cant, porCubicaje ? 0 : 1)} ${uniLarga}</td><td class="n">${porCubicaje ? fmt(tarifa, 2) : cop(tarifa)} / ${uni}</td><td class="n">${cop(total)}</td></tr></table>
    <div class="gran">Total a pagar: ${cop(total)}</div>
    ${mediosOk.length ? `<h3>Medios de pago</h3><div class="pago">${mediosOk.map(m => `<div class="m"><b>${esc(m.tipo)}</b><span>${esc(m.detalle)}${m.titular ? '<br>' + esc(m.titular) : ''}</span></div>`).join('')}</div>` : ''}
    <div class="pie">${empresa.condiciones ? `<div class="cond"><b>Condiciones:</b> ${esc(empresa.condiciones)}</div>` : '<div></div>'}
    <div class="firma"><div class="l">${esc(empresa.responsable)}<br>${esc(empresa.nombre)}</div></div></div></div>
  </div></body></html>`

  const texto = [
    `*${empresa.nombre}* · Cuenta de cobro ${numero}`, `Fecha: ${fechaHoy}`, `Cliente: ${cliente?.nombre || ''}`, ``,
    `Servicio de importación ${ruta} (${modalidad.toLowerCase()})`, `Mercancía: ${mercancia}`,
    porCubicaje ? `${carga.piezas} ${n2(carga.piezas) === 1 ? 'bulto' : 'bultos'} · ${piezas.map(p => `${fmt(p.largo, 0)}×${fmt(p.ancho, 0)}×${fmt(p.alto, 0)}`).join(', ')} pulg` : `${carga.piezas} cajas · ${fmt(lbTotal, 1)} lb · *${fmt(kg, 1)} kg*`, ``,
    `${fmt(cant, porCubicaje ? 0 : 1)} ${uniLarga} × ${porCubicaje ? '$' + fmt(tarifa, 2) : cop(tarifa)} = *${cop(total)}*`, `*Total a pagar: ${cop(total)}*`, ``,
    ...(mediosOk.length ? ['*Medios de pago*', ...mediosOk.map(m => `• ${m.tipo}: ${m.detalle}${m.titular ? ' (' + m.titular + ')' : ''}`)] : []),
    ...(empresa.condiciones ? ['', empresa.condiciones] : []),
  ].join('\n')
  return { html, texto, numero, total }
}

export function CuentaCobro({ cargaId, carga: cargaInicial, onVolver, onCerrar }) {
  const { empresa, medios, cargado } = useDatosLRM()
  const [d, setD] = useState(null)
  const [copiado, setCopiado] = useState(false)
  const id = cargaId || cargaInicial?.id
  useEffect(() => {
    (async () => {
      const { data: carga } = await supabase.from('lrm_cargas').select('*').eq('id', id).single()
      if (!carga) return setD({ error:true })
      const [pz, cl, bo] = await Promise.all([
        supabase.from('lrm_carga_piezas').select('*').eq('carga_id', id),
        carga.cliente_id ? supabase.from('lrm_clientes').select('*').eq('id', carga.cliente_id).single() : Promise.resolve({ data:null }),
        carga.bodega_id ? supabase.from('lrm_bodegas').select('*').eq('id', carga.bodega_id).single() : Promise.resolve({ data:null }),
      ])
      setD({ carga, piezas: pz.data || [], cliente: cl.data, bodega: bo.data })
    })()
  }, [id])

  const [mercancia, setMercancia] = useState('')
  useEffect(() => { if (d?.carga) setMercancia(m => m || mercanciaCliente(d.carga)) }, [d])
  const doc = d && !d.error && cargado ? htmlCuentaCobro({ ...d, empresa, medios, mercancia }) : null
  const copiar = async () => { try { await navigator.clipboard.writeText(doc.texto); setCopiado(true); setTimeout(() => setCopiado(false), 2000) } catch {} }
  const wa = doc && d.cliente?.telefono ? (linkWhatsApp(d.cliente.telefono, d.cliente.nombre) || '').replace(/text=.*$/, 'text=' + encodeURIComponent(doc.texto)) : null
  const imprimir = () => {
    const w = window.open('', '_blank'); if (!w) return
    w.document.write(doc.html.replace('</body>', '<script>window.onload=()=>window.print()<\/script></body>')); w.document.close()
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100, padding:12 }}>
      <div style={{ background:'var(--bg2)', borderRadius:16, padding:18, width:'100%', maxWidth:880, border:'1px solid var(--gold-border)', height:'94vh', display:'flex', flexDirection:'column', gap:12 }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap' }}>
          <div>
            <div style={{ fontSize:11, letterSpacing:3, color:'var(--gold)', fontWeight:700 }}>CUENTA DE COBRO</div>
            <div style={{ fontSize:18, fontWeight:800, color:'var(--text)' }}>{doc ? `${doc.numero} · ${cop(doc.total)}` : 'Cargando…'}</div>
          </div>
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn" style={{ color:'#25D366', borderColor:'rgba(37,211,102,0.4)', textDecoration:'none' }}>WhatsApp</a>}
            <button onClick={copiar} disabled={!doc} className="btn">{copiado ? '✓ Copiado' : 'Copiar texto'}</button>
            <button onClick={imprimir} disabled={!doc} className="btn-gold">Imprimir / PDF</button>
            {onVolver && <button onClick={onVolver} className="btn">Ver carga</button>}
            <button onClick={onCerrar} className="btn">Cerrar</button>
          </div>
        </div>
        {doc && (
          <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
            <span style={{ fontSize:11, color:'var(--text3)' }}>Mercancía en la cuenta:</span>
            <input id="cc-mercancia" value={mercancia} onChange={e => setMercancia(e.target.value)} style={{ ...iStyle, marginTop:0, flex:1, minWidth:200, padding:'6px 10px' }} />
            <button onClick={() => setMercancia(mercanciaCliente(d.carga))} className="btn" style={{ fontSize:11 }}>Restablecer</button>
          </div>
        )}
        {d?.error ? <Vacio>No se encontró la carga.</Vacio>
          : doc ? <iframe title="Cuenta de cobro" srcDoc={doc.html} style={{ flex:1, width:'100%', border:'none', borderRadius:10, background:'#fff' }} />
          : <Vacio>Cargando…</Vacio>}
        <div style={{ fontSize:11, color:'var(--text4)' }}>Ya quedó en Caja como cuenta por cobrar. Medios de pago y datos de la empresa: LRM Trade → Ajustes.</div>
      </div>
    </div>
  )
}
// ── Aviso al cliente: mensaje listo para WhatsApp o correo según la etapa ───
export function ModalAviso({ carga, etapa, cliente, bodega, onCerrar }) {
  const { empresa } = useDatosLRM()
  const plantilla = AVISOS_LRM[etapa] || AVISOS_LRM.transito
  const kg = n2(carga.peso_cobrable_kg), total = Math.round(cobroCarga(carga))
  const vars = {
    nombre: (cliente?.nombre || '').split(' ')[0] || 'hola', mercancia: (carga.categoria && carga.categoria !== 'Otro' ? carga.categoria : 'mercancía').toLowerCase(),
    cajas: carga.piezas, origen: origenDe(bodega), dias: DIAS_TRANSITO[carga.modalidad] || 8, kg: fmt(kg, 1), total: cop(total), guia: carga.guia,
  }
  const llenar = t => t.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')
  const rastreo = etapa !== 'entregada' ? linkRastreo(cliente) : null
  const [texto, setTexto] = useState(llenar(plantilla.texto) + (rastreo ? `\n\nSigue tu carga aquí: ${rastreo}` : '') + `\n\n${empresa.nombre} · ${empresa.whatsapp}`)
  const [estado, setEstado] = useState('')
  const asunto = `${empresa.nombre} · ${plantilla.asunto} · Envío WR ${carga.guia}`
  const registrar = async (tipo) => { if (cliente?.id) await supabase.from('lrm_contactos').insert({ cliente_id: cliente.id, tipo, resumen: `${plantilla.asunto} (WR ${carga.guia})` }) }
  const wa = cliente?.telefono ? (linkWhatsApp(cliente.telefono, cliente.nombre) || '').replace(/text=.*$/, 'text=' + encodeURIComponent(texto)) : null
  const mail = cliente?.correo ? `mailto:${cliente.correo}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}` : null
  const e = etapaDe(etapa)

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:110, padding:12 }}>
      <div style={{ background:'var(--bg2)', borderRadius:16, padding:22, width:'100%', maxWidth:520, border:`1px solid ${e.color}66` }}>
        <div style={{ fontSize:11, letterSpacing:2, fontWeight:700, color:e.color }}>📣 AVISAR AL CLIENTE · {e.label.toUpperCase()}</div>
        <div style={{ fontSize:17, fontWeight:800, color:'var(--text)', margin:'4px 0 12px' }}>{cliente?.nombre || 'Carga sin cliente LRM'}</div>
        <textarea value={texto} onChange={ev => setTexto(ev.target.value)} style={{ width:'100%', minHeight:150, padding:12, borderRadius:10, background:'rgba(255,255,255,0.06)', border:'1px solid var(--border)', color:'var(--text)', fontSize:13, fontFamily:'inherit', lineHeight:1.5, resize:'vertical', outline:'none' }} />
        <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginTop:12 }}>
          {wa && <a href={wa} target="_blank" rel="noreferrer" onClick={() => { registrar('whatsapp'); setEstado('Abriendo WhatsApp…') }} className="btn" style={{ color:'#25D366', borderColor:'rgba(37,211,102,0.4)', textDecoration:'none' }}>WhatsApp</a>}
          {mail && <a href={mail} onClick={() => { registrar('correo'); setEstado('Abriendo el correo…') }} className="btn" style={{ textDecoration:'none' }}>Correo</a>}
          <button onClick={async () => { try { await navigator.clipboard.writeText(texto); setEstado('✓ Copiado') } catch {} }} className="btn">Copiar</button>
          <button onClick={onCerrar} className="btn" style={{ marginLeft:'auto' }}>{estado ? 'Listo' : 'Ahora no'}</button>
        </div>
        <div style={{ fontSize:11, color: estado ? 'var(--green)' : 'var(--text4)', marginTop:10 }}>
          {estado || (!wa && !mail ? 'Este cliente no tiene WhatsApp ni correo en su ficha (CRM). Puedes copiar el mensaje.' : 'Puedes editar el mensaje antes de enviarlo. Queda registrado en el CRM.')}
        </div>
      </div>
    </div>
  )
}
