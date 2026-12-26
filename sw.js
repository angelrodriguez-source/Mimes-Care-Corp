/**
 * sw.js — Service Worker del sitio (MimesGolf + Mimes Care Corp)
 *
 * Plantilla: vite.config.ts sustituye __VERSION__ y __PRECACHE__ en cada
 * build. Asi el archivo cambia con cada version (y salta el aviso de
 * actualizar) y MimesGolf queda entero en el movil desde la primera
 * visita, aunque alguna pantalla no se haya abierto nunca con cobertura.
 *
 *  - Navegaciones (HTML): siempre el guardado en esta version. El HTML y sus
 *    archivos van juntos: con mala cobertura podia llegar el HTML nuevo sin
 *    ellos y dejar la app en blanco. Se cambia de version entera, al aceptar
 *    el aviso o al cerrar la app
 *  - Assets con hash de Vite (/assets/): cache primero (son inmutables)
 *  - Resto: red con fallback a cache
 */
const CACHE = 'mimes-5d4df5a6f0'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-CNUSQ9Ax.css","assets/AdminView-Dh6Y_0BQ.js","assets/AvisoRechazo-BdPNR2Z8.js","assets/AvisoRechazo-D8PgBpFR.css","assets/CampoView-euMHsrUT.js","assets/CampoView-mU7-b1qP.css","assets/EditorJuegos-DCPyoGc4.js","assets/EditorJuegos-PqBAn3Ok.css","assets/EnDirectoView-0P3o1fDw.css","assets/EnDirectoView-CygMV1Ek.js","assets/EstrenoView-C8OE200q.css","assets/EstrenoView-TY2j257M.js","assets/FichaJugador-DlBcMA--.js","assets/FichaJugador-QeUcwVyb.css","assets/GolfLayout-cvxfpV7X.js","assets/GolfLayout-epQmUUmR.css","assets/IconoLinea--LkHoeZU.js","assets/IconoLinea-cjmGs9p4.css","assets/InicioView-Ba8eOK8E.js","assets/InicioView-wBzT9co2.css","assets/JugadoresView-CaDhVNK-.css","assets/JugadoresView-R6_0azD1.js","assets/LigasView-BcNsVXJJ.css","assets/LigasView-DpxJAvaq.js","assets/NuevaPartidaView-Cl4sajag.js","assets/NuevaPartidaView-CqVqe4oH.css","assets/NumerosView-BpMfzH9F.js","assets/NumerosView-CZPxSZP5.css","assets/PanelTarjeta-ClHuPOyr.css","assets/PanelTarjeta-Doz9qTsC.js","assets/PartidaView-CQs70ZKr.js","assets/PartidaView-Cd5sjFL6.css","assets/PerfilView-CDZRtOHY.js","assets/PerfilView-FwLS4f4a.css","assets/PortadaView-A11wF8C2.js","assets/PortadaView-DVAMFrLO.css","assets/_plugin-vue_export-helper-DNVsr0TF.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/catalogoCampos-BdUVYIVF.js","assets/cercania-CcGWN1VS.js","assets/estadisticas-Cs5aESzp.js","assets/golf-DOteCi3y.css","assets/index-Dp4litj5.css","assets/index-czQbGh6U.js","assets/partida-Df5u4fP2.js","assets/reparto-C4xT7mzW.js","assets/supabase-3TaY4K9L.js"]

self.addEventListener('install', (event) => {
  // 'reload': sin pasar por la cache HTTP, que podria dar el HTML anterior
  const peticiones = PRECACHE.map((ruta) => new Request(ruta, { cache: 'reload' }))
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(peticiones)))
})

// La app envia SKIP_WAITING cuando el usuario acepta actualizar
// (toast "version nueva" en App.vue)
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  // No interceptar llamadas a Supabase ni a otros origenes
  if (url.origin !== self.location.origin) return

  // Assets inmutables de Vite: cache primero.
  // Solo se cachean respuestas OK — un 404/500 transitorio (p.ej. durante
  // un deploy) no debe quedar congelado en la cache.
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      // ignoreVary: el nombre ya identifica el contenido, y un 'Vary: Origin'
      // del servidor haria fallar la busqueda justo sin cobertura
      caches.match(request, { ignoreVary: true }).then(
        (hit) => hit ?? fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((cache) => cache.put(request, copy))
          }
          return res
        }),
      ),
    )
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(caches.match('./', { ignoreVary: true }).then((hit) => hit ?? fetch(request)))
    return
  }

  // Resto: red primero, cache si estamos offline
  event.respondWith(fetch(request).catch(() => caches.match(request, { ignoreVary: true })))
})
