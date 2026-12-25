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
const CACHE = 'mimes-a0c0c99ce9'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AvisoRechazo-D8PgBpFR.css","assets/AvisoRechazo-Dg50Z_9e.js","assets/CampoView-Bw8JUbsI.css","assets/CampoView-DtwT66bM.js","assets/ContadorGolpes-CrbArcl-.css","assets/ContadorGolpes-DYv4ISWh.js","assets/EstrenoView-C1y6P8wS.js","assets/EstrenoView-C8OE200q.css","assets/GolfLayout-CIsCIJ4y.js","assets/GolfLayout-bR-G3gq2.css","assets/InicioView-DiiwmeP9.js","assets/InicioView-YedNSPXh.css","assets/JugadoresView-CPu7rin2.js","assets/JugadoresView-ChxwRRKL.css","assets/LigasView-DvXw_EmD.css","assets/LigasView-t3CiJSS7.js","assets/NuevaPartidaView-CSxeNW2R.js","assets/NuevaPartidaView-Cx8NkBFD.css","assets/NumerosView-C2VXykwB.css","assets/NumerosView-CaD6fdTI.js","assets/PartidaView-Cj4hkv61.js","assets/PartidaView-DidpNi21.css","assets/PortadaView-DVAMFrLO.css","assets/PortadaView-DWtR4qeL.js","assets/_plugin-vue_export-helper-DNVsr0TF.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/golf-4EQif0Mk.css","assets/index-Dp4litj5.css","assets/index-LiUfP4jO.js","assets/partidasStore-CCbEIEAd.js","assets/supabase-3TaY4K9L.js","assets/texto-BtI4-Kmw.js"]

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
