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
const CACHE = 'mimes-c505cc5e92'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-B5-hbpsR.js","assets/AdminView-BC8VcVZN.css","assets/AvisoRechazo-COL_sIYV.js","assets/AvisoRechazo-D8PgBpFR.css","assets/CampoView-DLZq5shU.css","assets/CampoView-IoSSL7cd.js","assets/EditorJuegos-0ByDdmO7.js","assets/EditorJuegos-PqBAn3Ok.css","assets/EstrenoView-Bgm2b8YD.js","assets/EstrenoView-C8OE200q.css","assets/FichaJugador-DNCwWQg2.css","assets/FichaJugador-a9OAWPt9.js","assets/GolfLayout-BY1orHw0.css","assets/GolfLayout-D8M-8cKd.js","assets/IconoLinea-BulvJGll.js","assets/IconoLinea-cjmGs9p4.css","assets/InicioView-776aRIQv.js","assets/InicioView-jGI2BRl5.css","assets/JugadoresView-CaDhVNK-.css","assets/JugadoresView-I3YX6F05.js","assets/LigasView-Bg6CxzPJ.css","assets/LigasView-CgG0OmY_.js","assets/NuevaPartidaView-BY_otkMy.js","assets/NuevaPartidaView-I7d55gxd.css","assets/NumerosView-BgTv0Fyz.js","assets/NumerosView-DypPducQ.css","assets/PartidaView-B7qJnFFq.js","assets/PartidaView-WjRNHHlP.css","assets/PerfilView-B9Yk_3v7.css","assets/PerfilView-CIph6IyB.js","assets/PortadaView-CE_t6lSB.js","assets/PortadaView-DVAMFrLO.css","assets/_plugin-vue_export-helper-DNVsr0TF.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/cercania-CcwCSSUc.js","assets/estadisticas-CAJBLyC-.js","assets/golf-DhI0tZ4_.css","assets/index-Dp4litj5.css","assets/index-enTFsD1Y.js","assets/partida-DMey8GiZ.js","assets/partidasStore-BMJRe7UR.js","assets/supabase-3TaY4K9L.js","assets/texto-GP_J9h8h.js"]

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
