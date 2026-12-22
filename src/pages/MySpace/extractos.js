// MySpace · Leer y clasificar extractos del banco (Bancolombia por ahora).
// Lee los dos formatos de Bancolombia:
//   · Extracto trimestral (Información Cliente / Movimientos: FECHA · DESCRIPCIÓN · … · VALOR · SALDO)
//   · "Movimientos de tus cuentas" de la app (Fecha · Descripción · Referencia · Valor)
// y propone para cada movimiento: gasto, ingreso, traslado (entre mis cuentas), negocio o ignorar.

export const MIS_NUMEROS = ['3017852567']   // mi Nequi: lo que va y viene de aquí es traslado

const n = x => {
  if (typeof x === 'number') return x
  const t = String(x ?? '').trim().replace(/,/g, '')
  if (!t || !/^-?\d*\.?\d+$/.test(t)) return null
  return parseFloat(t)
}
const limpio = s => String(s ?? '').replace(/\s+/g, ' ').trim()
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// Concepto para agrupar y para las reglas: sin números largos; en transferencias a/desde Nequi, con el número
export function concepto(m) {
  const base = limpio(m.descripcion).toUpperCase().replace(/\b\d{4,}\b/g, '').replace(/\s+/g, ' ').trim()
  const ref = String(m.referencia || '').trim()
  if (/NEQUI|CTA SUC VIRTUAL/.test(base) && /^\d{10,11}$/.test(ref)) return `${base} · ${ref}`
  return base
}

// ── Lectura de la hoja (filas = arreglo de arreglos de SheetJS) ──────────────
export function leerFilas(filas) {
  const plano = filas.map(f => (f || []).map(c => (c instanceof Date ? c : limpio(c))))
  const enc = plano.findIndex(f => f[0] === 'Fecha' && /Descripci/i.test(f[1] || ''))
  if (enc >= 0) return leerMovimientosApp(plano, enc)
  if (plano.some(f => f[0] === 'FECHA' && /DESCRIPCI/i.test(f[1] || ''))) return leerTrimestral(plano)
  return { movs: [], error: 'No reconozco este archivo. Sirven los extractos de Bancolombia (trimestral o "Movimientos de tus cuentas").' }
}

function leerMovimientosApp(f, enc) {
  const cab = f[enc].map(x => String(x).toLowerCase())
  const iF = 0, iD = 1, iR = cab.findIndex(x => x.startsWith('referencia')), iV = cab.findIndex(x => x.startsWith('valor'))
  const movs = []
  for (let i = enc + 1; i < f.length; i++) {
    const r = f[i]; const v = n(r[iV]); if (v == null || !r[iD]) continue
    const fe = r[iF] instanceof Date ? iso(r[iF]) : String(r[iF]).slice(0, 10).replace(/\//g, '-')
    movs.push({ fecha: fe, descripcion: limpio(r[iD]), referencia: iR >= 0 ? limpio(r[iR]) : '', valor: v })
  }
  return { movs, formato: 'Movimientos de tus cuentas' }
}

function leerTrimestral(f) {
  let desde = null, hasta = null, cuenta = ''
  for (let i = 0; i < f.length; i++) {
    if (f[i][0] === 'DESDE' && f[i + 1]) {
      desde = String(f[i + 1][0]).replace(/\//g, '-'); hasta = String(f[i + 1][1]).replace(/\//g, '-')
      cuenta = f[i + 1].find(x => /^\d{8,}$/.test(String(x))) || ''
      break
    }
  }
  const y0 = desde ? +desde.slice(0, 4) : new Date().getFullYear(), y1 = hasta ? +hasta.slice(0, 4) : y0
  const movs = []; let abonos = 0, cargos = 0
  for (const r of f) {
    const m = String(r[0]).match(/^(\d{1,2})\/(\d{1,2})$/); if (!m) continue
    const nums = r.slice(2).map(n).filter(x => x != null)
    if (!nums.length || !r[1]) continue
    const valor = nums[0]
    let fecha = null
    for (let y = y0; y <= y1 && !fecha; y++) {
      const c = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
      if ((!desde || c >= desde) && (!hasta || c <= hasta)) fecha = c
    }
    movs.push({ fecha: fecha || `${y1}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, descripcion: limpio(r[1]), referencia: '', valor })
    if (valor > 0) abonos += valor; else cargos += valor
  }
  return { movs, formato: 'Extracto trimestral', desde, hasta, cuentaArchivo: cuenta, abonos, cargos }
}

// Huella única por cuenta + fecha + valor + descripción (+ número de repetición el mismo día)
export function ponerHuellas(movs, cuenta) {
  const vistos = {}
  return movs.map(m => {
    const base = `${cuenta}|${m.fecha}|${m.valor}|${limpio(m.descripcion).toUpperCase()}`
    vistos[base] = (vistos[base] || 0) + 1
    return { ...m, ref: `${base}|${vistos[base]}` }
  })
}

// ── Clasificación propuesta ──────────────────────────────────────────────────
const G = (persona, categoria, subcategoria = '', revisar = false) => ({ tipo: 'gasto', persona, categoria, subcategoria, revisar })
const I = (fuente, revisar = false) => ({ tipo: 'ingreso', fuente, revisar })
const T = (revisar = false) => ({ tipo: 'traslado', revisar })
const X = () => ({ tipo: 'ignorar', revisar: false })

const REGLAS = [
  [/INTERES|AJUSTE INTERES/, () => X()],
  [/4X1000/, () => G('Luis', 'Otro', '4x1000')],
  [/COMISION|CUOTA MANEJO/, () => G('Luis', 'Otro', 'Comisiones banco')],
  [/PAGO PSE NU |PAGO TARJETA|PAGO TC|ABONO TC/, () => T()],
  [/RETIRO (CAJERO|TARJETA|CORRESPONSAL)/, () => T(true)],
  [/PAGO DE PROV OH WOW/, () => I('honorarios')],
  [/REMITLY|WESTERN UNION/, () => I('ocasional', true)],
  [/PAGO DE PROV|CONSIG|PAGO INTERBANC/, () => I('ocasional', true)],
  [/\bEDS\b|ESTACION|ARCO \d|TEXACO|TERPEL|PRIMAX|BIOMAX|SUPER STAT|SHELL|CHEVRON|76 /, () => G('Luis', 'Gasolina')],
  [/PARQUEADER|PEAJE|UBER|DIDI|INDRIVE|CABIFY/, () => G('Luis', 'Transporte')],
  [/AVIANCA|LATAM|WINGO|JETSMART|AIRL/, () => G('Luis', 'Transporte', 'Tiquetes')],
  [/SEGUROS DE VIDA SUR|SURAMERICANA|SURA\b/, () => G('Luis', 'Salud', 'Póliza Sura')],
  [/DROG|FARMATODO|FARMACIA|CRUZ VERDE|PASTEUR|LOCATEL/, () => G('Luis', 'Salud', 'Droguería')],
  [/SMARTFIT|BODYTECH|GYM/, () => G('Luis', 'Gym')],
  [/BARBE|PELUQ|SPA\b|NAILS/, () => G('Luis', 'Cuidado personal')],
  [/NETFLI|DISNEY|SPOTIFY|YOUTUBE|HBO|MAX\b|PRIME VIDEO|PARAMOUNT|APPLE\.COM/, () => G('Luis', 'Streaming')],
  [/GOOGLE|WORKSPACE|CLAUDE|ANTHROPIC|OPENAI|CHATGPT|MICROSOFT|ADOBE|CANVA|VERCEL|SUPABASE|GITHUB/, () => G('Luis', 'Suscripciones')],
  [/COMUNICACION CELULA|CLARO|MOVISTAR|TIGO|WOM\b/, () => G('Luis', 'Celular')],
  [/AMAZON|ALIEXPRESS|TEMU|SHEIN|MERCADO ?LIBRE|MERPAGO/, () => G('Luis', 'Otro', 'Compras online', true)],
  [/ADIDAS|NIKE|PUMA|ZARA|KOAJ|ARTURO CALLE|TENNIS|PRICE ?SHOES|STUDIO F|FALABELLA/, () => G('Luis', 'Ropa')],
  [/HOTEL|HAMPTON|HAMP\b|IBIS|AIRBNB|BOOKING/, () => G('Luis', 'Salidas', 'Hotel')],
  [/CINE|ROYAL FILM|MULTICINES|PROCINAL|CINEMARK/, () => G('Luis', 'Salidas', 'Cine')],
  [/STARBUCKS|JUAN VALDE|CAFE|COFFEE|PANADER|PAN\b|BAGUETT|DONUT|GOYURT|YOGUR|HELAD|CRACKIN|MUNDO PAN|REFRESQ|POSTRE|DULCE/, () => G('Luis', 'Café y snacks')],
  [/MC ?DONALD|POLLO|PIZZA|SBARRO|BUFFALO|CREPES|BURGER|KFC|FRISBY|RESTAURANTE|AREPA|QUESSALES|BEYROUTH|BENITO|SALVATOR|SUSHI|WOK|ASADER|PARRILLA|COMIDA|GOURMET|RAISING CANE|TACO|MICHELADA|FRITOMAR|BAR\b/, () => G('Luis', 'Salidas', 'Restaurante')],
  [/D1\b|TIENDAS? AR|ARA\b|OLIMPICA|STO \d|SAO \d|EXITO|CARULLA|JUMBO|METRO\b|SUPERTIEND|MEGATIENDA|FRUVECOL|PORCICARNE|CARNES|PESQUERA|TIENDAJUAN|DOLLARCITY|DOLLAR TREE|MERCADO|MAKRO|PRICESMART|SURTI|MINIMERCADO|TIENDA/, () => G('Luis', 'Alimentación', 'Mercado')],
  [/DRUO|PEXTO CAPITAL|FIDUCIARIA|FIDEICOMISO|CREDI|PRESTAMO|SOLVENTA|LINEA DE CREDITO/, () => G('Luis', 'Cuota crédito', '', true)],
  [/WOMPI|PAYU|BOLD|EPAYCO|PAGO PSE/, () => G('Luis', 'Otro', '', true)],
  [/PAGO QR|PAGO LLAVE/, () => G('Luis', 'Salidas', 'QR', true)],
]

export function proponer(m, aprendidas = {}) {
  const c = concepto(m)
  const regla = aprendidas[c]
  if (regla) return { ...regla, revisar: false, aprendida: true }
  const d = limpio(m.descripcion).toUpperCase(), ref = String(m.referencia || '').trim()
  // Nequi y transferencias: si es mi número o no se sabe el destino
  if (/A NEQUI|TRANSF QR NEQUI/.test(d) && m.valor < 0) return MIS_NUMEROS.includes(ref) || !ref ? T(!ref) : G('Luis', 'Transferencias', ref, true)
  if (/DESDE NEQUI/.test(d) && m.valor > 0) return MIS_NUMEROS.includes(ref) || !ref ? T(!ref) : I('ocasional', true)
  if (/CTA SUC VIRTUAL|TC SUC VIRTUAL/.test(d)) return m.valor > 0 ? I('ocasional', true) : G('Luis', 'Transferencias', '', true)
  if (/^TRANSF (A|QR)/.test(d) && m.valor < 0) return G('Luis', 'Transferencias', limpio(m.descripcion).replace(/^TRANSF (QR )?(NEQUI )?A? ?/i, ''), true)
  if (/^TRANSF DE/.test(d) && m.valor > 0) return I('ocasional', true)
  for (const [re, f] of REGLAS) if (re.test(d)) {
    const p = f()
    if (p.tipo === 'gasto' && m.valor > 0) return { ...I('otro', true), subcategoria: 'Devolución' }   // devoluciones
    if (p.tipo === 'ingreso' && m.valor < 0) return G('Luis', 'Otro', '', true)
    return p
  }
  return m.valor > 0 ? I('ocasional', true) : G('Luis', 'Otro', '', true)
}