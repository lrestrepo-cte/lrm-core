import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/global.css'
import App from './App.jsx'
import Rastreo, { tokenDesdeHash } from './pages/Rastreo.jsx'
import PortalCliente from './pages/PortalCliente.jsx'
import { OrdenesProvider } from './context/OrdenesContext.jsx'

// Páginas públicas que no cargan el resto de la app:
//   #/rastreo/<código>  → link de rastreo sin clave
//   #/clientes          → portal de clientes con usuario y clave
// App instalada en el celular (pantalla completa): es solo LRM Trade Consulting
export const esAppInstalada = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)
// La app de clientes es otra app instalada: abre con ?app=clientes y siempre vuelve al portal
const appClientes = new URLSearchParams(window.location.search).get('app') === 'clientes'
let recordadaClientes = false
// Las apps instaladas comparten el almacenamiento: el recuerdo de "clientes" solo vale
// cuando el link no dice a dónde ir (sin ?app= y sin #/...). Así LRM Corp y LRM Trade no caen en el portal.
const sinDestino = !new URLSearchParams(window.location.search).get('app') && (!window.location.hash || window.location.hash === '#/' || window.location.hash === '#')
try { recordadaClientes = esAppInstalada() && sinDestino && localStorage.getItem('lrm_app') === 'clientes' } catch { /* sin almacenamiento */ }
// LRM Corp, la entrada de todo (las tres puertas): ?app=corp o #/corp. También se instala como su propia app.
const appCorp = new URLSearchParams(window.location.search).get('app') === 'corp' || /^#\/corp\b/.test(window.location.hash)
if (/^#\/corp\b/.test(window.location.hash)) window.history.replaceState(null, '', window.location.pathname + '?app=corp')
if ((appClientes || recordadaClientes) && !/^#\/(clientes|rastreo)/.test(window.location.hash)) window.location.hash = '#/clientes'
else if (appCorp) {
  document.querySelector('link[rel="manifest"]')?.setAttribute('href', '/manifest-corp.webmanifest')
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', 'LRM Corp')
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', '/corp/apple-touch-icon.png')
  document.title = 'LRM Corp'
}
// La app instalada ya no se fuerza a LRM Trade: sin destino abre LRM Corp (las tres puertas)
// La página es de LRM Corp por defecto (logo e ícono). El link directo de LRM Trade se instala como LRM Trade.
if (/^#\/lrm-trade\b/.test(window.location.hash) && !appCorp) {
  document.querySelector('link[rel="manifest"]')?.setAttribute('href', '/manifest.webmanifest')
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', 'LRM Trade')
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', '/apple-touch-icon.png')
  document.querySelector('link[rel="icon"]')?.setAttribute('href', '/favicon.png')
  document.title = 'LRM Trade Consulting'
}
// RV Sports es su propia app: ?app=rv o el link #/rv-sports se instalan con ícono y nombre de RV
const appRV = !appCorp && (new URLSearchParams(window.location.search).get('app') === 'rv' || /^#\/rv-sports\b/.test(window.location.hash))
if (appRV) {
  if (!/^#\/rv-sports\b/.test(window.location.hash)) window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/rv-sports')
  document.querySelector('link[rel="manifest"]')?.setAttribute('href', '/manifest-rv.webmanifest')
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', 'RV Sports')
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', '/rv/apple-touch-icon.png')
  document.querySelector('link[rel="icon"]')?.setAttribute('href', '/rv/favicon.png')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0A0A0A')
  document.title = 'RV Sports'
}
// En el portal, el "Agregar a inicio" instala la app de clientes (no la de LRM Trade)
if (/^#\/clientes\b/.test(window.location.hash)) {
  document.querySelector('link[rel="manifest"]')?.setAttribute('href', '/manifest-clientes.webmanifest')
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', 'LRM Clientes')
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', '/apple-touch-icon.png')   // los clientes ven el logo de LRM Trade
  document.title = 'LRM Trade · Clientes'
  try { if (esAppInstalada()) localStorage.setItem('lrm_app', 'clientes') } catch { /* sin almacenamiento */ }
}

// Para el botón "Instalar app": Chrome/Android avisa que se puede instalar
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__lrmInstalar = e; window.dispatchEvent(new Event('lrm-instalable')) })
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))

const token = tokenDesdeHash()
const portal = /^#\/clientes\b/.test(window.location.hash)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {token ? <Rastreo token={token} /> : portal ? <PortalCliente /> : (
      <OrdenesProvider>
        <App />
      </OrdenesProvider>
    )}
  </StrictMode>,
)



