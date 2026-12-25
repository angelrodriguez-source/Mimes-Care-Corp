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
const CACHE = 'mimes-e4858fd270'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-BC8VcVZN.css","assets/AdminView-ChGWX2Oq.js","assets/AvisoRechazo-D8PgBpFR.css","assets/AvisoRechazo-J0sMI9_g.js","assets/CampoView-C6-d9fc-.css","assets/CampoView-D7gSKN7u.js","assets/EditorJuegos-B3wRDjhc.js","assets/EditorJuegos-PqBAn3Ok.css","assets/EstrenoView-B2Qtb2W3.js","assets/EstrenoView-C8OE200q.css","assets/FichaJugador-C37EH4fO.js","assets/FichaJugador-DNCwWQg2.css","assets/GolfLayout-BY1orHw0.css","assets/GolfLayout-DhC2weLl.js","assets/IconoLinea-CgDsZ-XE.js","assets/IconoLinea-cjmGs9p4.css","assets/InicioView-Dkueno68.js","assets/InicioView-jGI2BRl5.css","assets/JugadoresView-CaDhVNK-.css","assets/JugadoresView-ClM4V-6z.js","assets/LigasView-8e7ImeQN.js","assets/LigasView-BcNsVXJJ.css","assets/NuevaPartidaView-BXPWzaq7.css","assets/NuevaPartidaView-Di8TWqyU.js","assets/NumerosView-CZPxSZP5.css","assets/NumerosView-DgtFx3gI.js","assets/PartidaView-Bo-LKw4C.css","assets/PartidaView-NrMrvHa0.js","assets/PerfilView-B9Yk_3v7.css","assets/PerfilView-CnHxIhpI.js","assets/PortadaView-DVAMFrLO.css","assets/PortadaView-DwsVuaeJ.js","assets/_plugin-vue_export-helper-DNVsr0TF.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/catalogoCampos-yU-ZtbUk.js","assets/cercania-BsDvWp9p.js","assets/estadisticas-DCwvc_yy.js","assets/golf-DhI0tZ4_.css","assets/index-Dp4litj5.css","assets/index-fxAH90TA.js","assets/partida-uEUhWjV7.js","assets/supabase-3TaY4K9L.js","assets/texto-B_PTeqkk.js"]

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
