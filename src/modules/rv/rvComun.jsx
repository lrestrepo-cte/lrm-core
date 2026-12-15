// RV Sports · utilidades compartidas del espacio de socios (Plan, Costeo, Mercado)
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

export const cop = n => (n < 0 ? '−' : '') + '$' + Math.round(Math.abs(Number(n) || 0)).toLocaleString('es-CO')
export const pct = n => (Number.isFinite(n) ? Math.round(n * 10) / 10 : 0) + '%'
export const num = v => { const t = String(v ?? '').replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, ''); const n = parseFloat(t); return Number.isFinite(n) ? n : 0 }
export const hoyISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
export const fechaCorta = iso => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('es-CO', { day:'numeric', month:'short' }) : ''

export const iStyle = {
  width:'100%', padding:'9px 12px', borderRadius:8, background:'rgba(255,255,255,0.06)', boxSizing:'border-box',
  border:'1px solid var(--border)', color:'var(--text)', fontSize:13, fontFamily:'inherit', outline:'none', marginTop:4,
}

// Quién soy dentro del proyecto: 'ozzy' si entra como socio, 'luis' si es el dueño
export const yoSoy = usuario => usuario?.rol === 'socio' ? 'ozzy' : 'luis'
export const SOCIOS = { luis:'Luis', ozzy:'Ozzy', ambos:'Ambos' }
export const COLOR_SOCIO = { luis:'#C9A84C', ozzy:'#378ADD', ambos:'#8E8E93' }

export const COSTEO_BASE = {
  costo_rmb: 5.5, trm_rmb: 560, pares_cbm: 2500, flete_cbm: 2200000,
  arancel_pct: 0, iva_pct: 19, empaque: 0, etiqueta: 0, otros_par: 0,
  nacionalizacion_lote: 0, pares_lote: 1200,
  precio_retail: 16000, precio_mayorista: 12000, precio_distribuidor: 9000, comision_pct: 0,
  sueldo_socio: 3000000, socios: 2, reinversion_pct: 50, capital: 5000000,
}

// Costo puesto en bodega por par, paso a paso
export function calcularCosto(c) {
  const fabrica   = c.costo_rmb * c.trm_rmb
  const flete     = c.pares_cbm > 0 ? c.flete_cbm / c.pares_cbm : 0
  const cif       = fabrica + flete
  const arancel   = cif * c.arancel_pct / 100
  const iva       = (cif + arancel) * c.iva_pct / 100
  const nacional  = c.pares_lote > 0 ? c.nacionalizacion_lote / c.pares_lote : 0
  const total     = cif + arancel + iva + nacional + c.empaque + c.etiqueta + c.otros_par
  return { fabrica, flete, cif, arancel, iva, nacional, empaque: c.empaque, etiqueta: c.etiqueta, otros: c.otros_par, total }
}

export const CANALES = [
  { id:'retail',       l:'Retail',       desc:'Consumidor final',             clave:'precio_retail' },
  { id:'mayorista',    l:'Mayorista',    desc:'Caja de 500 · tiendas',        clave:'precio_mayorista' },
  { id:'distribuidor', l:'Distribuidor', desc:'Volumen · zona',               clave:'precio_distribuidor' },
]

// Lee y guarda los ajustes del costeo (tabla rv_ajustes, clave 'costeo')
export function useCosteo() {
  const [c, setC] = useState(COSTEO_BASE)
  const [estado, setEstado] = useState('cargando')   // cargando | listo | falta
  useEffect(() => {
    supabase.from('rv_ajustes').select('*').eq('clave', 'costeo').maybeSingle().then(({ data, error }) => {
      if (error) return setEstado('falta')
      setC({ ...COSTEO_BASE, ...(data?.valor || {}) }); setEstado('listo')
    })
  }, [])
  const guardar = async (nuevo, quien) => {
    setC(nuevo)
    const { error } = await supabase.from('rv_ajustes').upsert({ clave:'costeo', valor: nuevo, actualizado_por: quien, updated_at: new Date().toISOString() })
    return error?.message || null
  }
  return { c, estado, guardar }
}

export function FaltaSQL() {
  return <div className="panel" style={{ fontSize:13, color:'var(--text2)', lineHeight:1.6 }}>Falta crear las tablas del proyecto. Corre el SQL <b>44_rv_proyecto_socio.sql</b> en Supabase y recarga.</div>
}

