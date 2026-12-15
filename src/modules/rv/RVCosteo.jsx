// @ts-nocheck
// RV Sports · Costeo y precios
// Costo real puesto en bodega (fábrica en RMB → flete por CBM → arancel → IVA → empaque…),
// utilidad y margen por canal, margen que le queda al revendedor, metas de sueldos + reinversión
// y lo que rinde el capital inicial. Se guarda en rv_ajustes (clave 'costeo') para los dos socios.
import { useEffect, useMemo, useState } from 'react'
import { cop, pct, num, iStyle, yoSoy, SOCIOS, CANALES, calcularCosto, useCosteo, FaltaSQL } from './rvComun'

const CAMPOS_COSTO = [
  { k:'costo_rmb',            l:'Costo fábrica por par (RMB)', paso:'decimal' },
  { k:'trm_rmb',              l:'Pesos por 1 RMB' },
  { k:'pares_cbm',            l:'Pares por CBM' },
  { k:'flete_cbm',            l:'Flete por CBM (COP)', miles:true },
  { k:'arancel_pct',          l:'Arancel (%)', paso:'decimal', ojo:'Confirmar con el agente de aduanas' },
  { k:'iva_pct',              l:'IVA de importación (%)', paso:'decimal' },
  { k:'nacionalizacion_lote', l:'Agente / nacionalización por lote (COP)', miles:true, ojo:'Si el flete ya es puerta a puerta, deja 0' },
  { k:'pares_lote',           l:'Pares del lote' },
  { k:'empaque',              l:'Empaque por par (COP)', miles:true },
  { k:'etiqueta',             l:'Etiqueta por par (COP)', miles:true },
  { k:'otros_par',            l:'Otros por par (COP)', miles:true },
]
const CAMPOS_PRECIO = [
  { k:'precio_retail',       l:'Retail (COP)', miles:true },
  { k:'precio_mayorista',    l:'Mayorista (COP)', miles:true },
  { k:'precio_distribuidor', l:'Distribuidor (COP)', miles:true },
  { k:'comision_pct',        l:'Comisión vendedor (%)', paso:'decimal' },
]
const CAMPOS_META = [
  { k:'sueldo_socio',    l:'Sueldo por socio (COP)', miles:true },
  { k:'socios',          l:'Socios' },
  { k:'reinversion_pct', l:'Reinversión de la utilidad (%)' },
  { k:'capital',         l:'Capital para el lote (COP)', miles:true },
]
const verMiles = v => { const n = num(v); return n ? n.toLocaleString('es-CO') : (v === '' ? '' : '0') }

function Campo({ campo, valor, onCambio }) {
  const mostrar = campo.miles ? verMiles(valor) : String(valor ?? '')
  return (
    <div style={{ minWidth:0 }}>
      <div style={{ fontSize:11, color:'var(--text3)' }}>{campo.l}</div>
      <input id={'co-' + campo.k} inputMode={campo.paso === 'decimal' ? 'decimal' : 'numeric'} value={mostrar}
        onChange={e => onCambio(campo.miles ? String(num(e.target.value)) : e.target.value.replace(/\./g, ',').replace(/[^\d,]/g, ''))} style={iStyle} />
      {campo.ojo && <div style={{ fontSize:10.5, color:'#E8A23A', marginTop:3 }}>{campo.ojo}</div>}
    </div>
  )
}
const Fila = ({ l, v, fuerte, color, sub }) => (
  <div style={{ display:'flex', justifyContent:'space-between', gap:10, padding:'6px 0', borderTop: fuerte ? '1px solid var(--border)' : 'none', fontSize: fuerte ? 15 : 13 }}>
    <span style={{ color: fuerte ? 'var(--text)' : 'var(--text2)', fontWeight: fuerte ? 800 : 400 }}>{l}{sub && <span style={{ color:'var(--text3)', fontSize:11 }}> · {sub}</span>}</span>
    <span style={{ fontWeight: fuerte ? 800 : 600, color: color || 'var(--text)' }}>{v}</span>
  </div>
)

export default function RVCosteo({ usuario }) {
  const { c, estado, guardar } = useCosteo()
  const [b, setB] = useState(null)              // borrador editable (strings)
  const [msg, setMsg] = useState('')
  useEffect(() => { if (estado === 'listo') setB(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, String(v).replace('.', ',')]))) }, [estado])

  const v = useMemo(() => b ? Object.fromEntries(Object.entries(b).map(([k, x]) => [k, num(x)])) : c, [b, c])
  const costo = calcularCosto(v)
  const cambiado = b && Object.keys(v).some(k => v[k] !== c[k])

  if (estado === 'cargando' || !b) return estado === 'falta' ? <FaltaSQL /> : <div style={{ color:'var(--text3)', fontSize:13 }}>Cargando…</div>

  const set = k => x => { setB(p => ({ ...p, [k]: x })); setMsg('') }
  const onGuardar = async () => {
    const e = await guardar(v, usuario?.nombre || SOCIOS[yoSoy(usuario)])
    setMsg(e ? 'No se pudo guardar: ' + e : 'Guardado. Lo ven los dos socios.')
  }

  // Por canal
  const retail = v.precio_retail
  const canales = CANALES.map(ca => {
    const precio = v[ca.clave]
    const comision = precio * v.comision_pct / 100
    const util = precio - costo.total - comision
    const margen = precio ? util / precio * 100 : 0
    const revendedor = ca.id !== 'retail' && retail ? (retail - precio) / retail * 100 : null
    return { ...ca, precio, comision, util, margen, revendedor }
  })

  // Metas
  const sueldos = v.sueldo_socio * v.socios
  const reinv = Math.min(95, Math.max(0, v.reinversion_pct))
  const utilMeta = reinv < 100 ? sueldos / (1 - reinv / 100) : 0
  const paresLote = costo.total > 0 ? Math.floor(v.capital / costo.total) : 0

  const alertas = []
  if (!v.arancel_pct) alertas.push('El arancel está en 0%. Confírmalo con el agente de aduanas antes de cerrar precios.')
  if (!v.empaque) alertas.push('Falta el costo del empaque.')
  canales.forEach(ca => { if (ca.util <= 0) alertas.push(`${ca.l}: a ${cop(ca.precio)} se pierde plata.`) })
  canales.forEach(ca => { if (ca.revendedor != null && ca.revendedor < 30) alertas.push(`${ca.l}: si revende a ${cop(retail)}, solo gana ${pct(ca.revendedor)}. Una tienda normalmente pide 35–50%.`) })

  return (
    <div>
      <div className="grid-4" style={{ gap:10, marginBottom:14 }}>
        <div className="panel" style={{ padding:'14px 16px' }}>
          <div style={{ fontSize:11, color:'var(--text3)' }}>Costo real por par</div>
          <div id="co-total" style={{ fontSize:22, fontWeight:800, color:'var(--text)' }}>{cop(costo.total)}</div>
          <div style={{ fontSize:11, color:'var(--text3)' }}>puesto en bodega</div>
        </div>
        {canales.map(ca => (
          <div key={ca.id} className="panel" style={{ padding:'14px 16px' }}>
            <div style={{ fontSize:11, color:'var(--text3)' }}>{ca.l} · {cop(ca.precio)}</div>
            <div style={{ fontSize:22, fontWeight:800, color: ca.util > 0 ? 'var(--green)' : 'var(--red)' }}>{cop(ca.util)}</div>
            <div style={{ fontSize:11, color:'var(--text3)' }}>por par · margen {pct(ca.margen)}</div>
          </div>
        ))}
      </div>

      {alertas.length > 0 && (
        <div className="panel" style={{ marginBottom:14, borderColor:'rgba(232,162,58,0.4)', background:'rgba(232,162,58,0.06)' }}>
          {alertas.map(a => <div key={a} style={{ fontSize:12.5, color:'#E8A23A', padding:'2px 0' }}>⚠ {a}</div>)}
        </div>
      )}

      <div className="grid-2" style={{ gap:12, alignItems:'start' }}>
        <div className="panel">
          <div className="panel-title">Datos del costeo</div>
          <div className="grid-2" style={{ gap:10 }}>{CAMPOS_COSTO.map(ca => <Campo key={ca.k} campo={ca} valor={b[ca.k]} onCambio={set(ca.k)} />)}</div>
          <div className="panel-title" style={{ marginTop:18 }}>Precios por canal</div>
          <div className="grid-2" style={{ gap:10 }}>{CAMPOS_PRECIO.map(ca => <Campo key={ca.k} campo={ca} valor={b[ca.k]} onCambio={set(ca.k)} />)}</div>
          <div className="panel-title" style={{ marginTop:18 }}>Metas</div>
          <div className="grid-2" style={{ gap:10 }}>{CAMPOS_META.map(ca => <Campo key={ca.k} campo={ca} valor={b[ca.k]} onCambio={set(ca.k)} />)}</div>
          <button id="co-guardar" className="btn-green" onClick={onGuardar} disabled={!cambiado} style={{ marginTop:16, opacity: cambiado ? 1 : 0.5 }}>{cambiado ? 'Guardar cambios' : 'Sin cambios'}</button>
          {msg && <div style={{ fontSize:12, color: msg.startsWith('No') ? 'var(--red)' : 'var(--green)', marginTop:8 }}>{msg}</div>}
        </div>

        <div>
          <div className="panel" style={{ marginBottom:12 }}>
            <div className="panel-title">Costo puesto en bodega · por par</div>
            <Fila l="Fábrica" sub={`${String(v.costo_rmb).replace('.', ',')} RMB × ${v.trm_rmb}`} v={cop(costo.fabrica)} />
            <Fila l="Flete" sub={`${cop(v.flete_cbm)} ÷ ${v.pares_cbm.toLocaleString('es-CO')} pares`} v={cop(costo.flete)} />
            <Fila l="Arancel" sub={pct(v.arancel_pct)} v={cop(costo.arancel)} />
            <Fila l="IVA importación" sub={pct(v.iva_pct)} v={cop(costo.iva)} />
            <Fila l="Agente / nacionalización" v={cop(costo.nacional)} />
            <Fila l="Empaque" v={cop(costo.empaque)} />
            <Fila l="Etiqueta" v={cop(costo.etiqueta)} />
            {costo.otros > 0 && <Fila l="Otros" v={cop(costo.otros)} />}
            <Fila l="Total por par" v={cop(costo.total)} fuerte />
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:6 }}>Docena: {cop(costo.total * 12)} · Caja de 500: {cop(costo.total * 500)}</div>
          </div>

          <div className="panel" style={{ marginBottom:12 }}>
            <div className="panel-title">Escalera por canal</div>
            <div style={{ overflowX:'auto' }}>
              <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12.5 }}>
                <thead><tr style={{ color:'var(--text3)', textAlign:'right' }}>
                  <th style={{ textAlign:'left', fontWeight:600, padding:'4px 0' }}>Canal</th><th style={{ fontWeight:600 }}>Precio</th><th style={{ fontWeight:600 }}>Ganamos</th><th style={{ fontWeight:600 }}>Margen</th><th style={{ fontWeight:600 }}>Revendedor</th>
                </tr></thead>
                <tbody>{canales.map(ca => (
                  <tr key={ca.id} style={{ borderTop:'1px solid var(--border)', textAlign:'right' }}>
                    <td style={{ textAlign:'left', padding:'7px 0' }}><b>{ca.l}</b><div style={{ fontSize:10.5, color:'var(--text3)' }}>{ca.desc}</div></td>
                    <td>{cop(ca.precio)}</td>
                    <td style={{ color: ca.util > 0 ? 'var(--green)' : 'var(--red)', fontWeight:700 }}>{cop(ca.util)}</td>
                    <td>{pct(ca.margen)}</td>
                    <td style={{ color: ca.revendedor == null ? 'var(--text3)' : ca.revendedor < 30 ? '#E8A23A' : 'var(--text)' }}>{ca.revendedor == null ? '—' : pct(ca.revendedor)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:6 }}>"Revendedor" = lo que gana la tienda si vende al precio retail.{v.comision_pct ? ` Incluye comisión de ${pct(v.comision_pct)}.` : ''}</div>
          </div>

          <div className="panel" style={{ marginBottom:12 }}>
            <div className="panel-title">Meta mensual</div>
            <Fila l="Sueldos" sub={`${v.socios} × ${cop(v.sueldo_socio)}`} v={cop(sueldos)} />
            <Fila l="Reinversión" sub={pct(reinv)} v={cop(utilMeta - sueldos)} />
            <Fila l="Utilidad que hay que dejar" v={cop(utilMeta)} fuerte />
            <div style={{ fontSize:11, fontWeight:700, color:'var(--text3)', letterSpacing:1, margin:'10px 0 2px' }}>PARES AL MES SI TODO VA POR…</div>
            {canales.map(ca => <Fila key={ca.id} l={ca.l} v={ca.util > 0 ? Math.ceil(utilMeta / ca.util).toLocaleString('es-CO') + ' pares' : 'no alcanza'} sub={ca.util > 0 ? `${Math.ceil(utilMeta / ca.util / 26)} al día` : ''} />)}
          </div>

          <div className="panel">
            <div className="panel-title">Primer lote con {cop(v.capital)}</div>
            <Fila l="Pares que alcanza a comprar" v={paresLote.toLocaleString('es-CO')} sub={`${Math.floor(paresLote / 12)} docenas`} />
            {canales.map(ca => <Fila key={ca.id} l={'Utilidad vendiendo todo ' + ca.l.toLowerCase()} v={cop(paresLote * ca.util)} color={ca.util > 0 ? 'var(--green)' : 'var(--red)'} />)}
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:6 }}>Sin gastos de operación (transporte local, publicidad, stands). Esos salen de la utilidad.</div>
          </div>
        </div>
      </div>
    </div>
  )
}

