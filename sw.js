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
const CACHE = 'mimes-a59578089b'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-BC8VcVZN.css","assets/AdminView-JZlMkkQe.js","assets/AvisoRechazo-BWtM7KmP.js","assets/AvisoRechazo-D8PgBpFR.css","assets/CampoView-BAXKZrWh.js","assets/CampoView-C6-d9fc-.css","assets/EditorJuegos-PqBAn3Ok.css","assets/EditorJuegos-dwj7WlKk.js","assets/EstrenoView-BcEuw9qC.js","assets/EstrenoView-C8OE200q.css","assets/FichaJugador-DNCwWQg2.css","assets/FichaJugador-EjHZIlEB.js","assets/GolfLayout-BY1orHw0.css","assets/GolfLayout-FllQF3DE.js","assets/IconoLinea-BulvJGll.js","assets/IconoLinea-cjmGs9p4.css","assets/InicioView-S3pcF2hU.js","assets/InicioView-jGI2BRl5.css","assets/JugadoresView-CaDhVNK-.css","assets/JugadoresView-D9KnlmMR.js","assets/LigasView-Bg6CxzPJ.css","assets/LigasView-BnHcZB_r.js","assets/NuevaPartidaView-BXPWzaq7.css","assets/NuevaPartidaView-D_a83t7U.js","assets/NumerosView-DdfJtzrv.js","assets/NumerosView-DypPducQ.css","assets/PartidaView-BUa3CXTP.js","assets/PartidaView-I6MApKOW.css","assets/PerfilView-B9Yk_3v7.css","assets/PerfilView-BKPnTS6K.js","assets/PortadaView-CZKUN6Um.js","assets/PortadaView-DVAMFrLO.css","assets/_plugin-vue_export-helper-DNVsr0TF.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/catalogoCampos-Ad_el7xy.js","assets/cercania-dWUl9KC6.js","assets/estadisticas-DwFkGPjA.js","assets/golf-DhI0tZ4_.css","assets/index-CVv5wOAK.js","assets/index-Dp4litj5.css","assets/partida-BIijR4qF.js","assets/partidasStore-CgCxyyBY.js","assets/supabase-3TaY4K9L.js","assets/texto-CBNQFZFS.js"]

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
