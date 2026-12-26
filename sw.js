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
const CACHE = 'mimes-718edd5711'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-CNUSQ9Ax.css","assets/AdminView-rCvc6AQ-.js","assets/AvisoRechazo-D8PgBpFR.css","assets/AvisoRechazo-Dn5xpTC2.js","assets/CampoView-BnkPODt0.js","assets/CampoView-mU7-b1qP.css","assets/EditorJuegos-NrJlePrT.js","assets/EditorJuegos-PqBAn3Ok.css","assets/EnDirectoView-0P3o1fDw.css","assets/EnDirectoView-Cw9bTNnW.js","assets/EstrenoView-C8OE200q.css","assets/EstrenoView-C90RUfnI.js","assets/FichaJugador-C5P1K39k.js","assets/FichaJugador-QeUcwVyb.css","assets/GolfLayout-ChLoTmHW.js","assets/GolfLayout-epQmUUmR.css","assets/GuiaView-BRsrJPjB.js","assets/GuiaView-CqEL2GIG.css","assets/IconoLinea-CrvI1m0i.js","assets/IconoLinea-cjmGs9p4.css","assets/InicioView-BGQq_zjG.css","assets/InicioView-Z0ZPsNp0.js","assets/JugadoresView-CaDhVNK-.css","assets/JugadoresView-ryi4Mch9.js","assets/LigasView-BcNsVXJJ.css","assets/LigasView-CaRogRJM.js","assets/NuevaPartidaView-CK2yBzpp.js","assets/NuevaPartidaView-CqVqe4oH.css","assets/NumerosView-CZPxSZP5.css","assets/NumerosView-CzU1k2HV.js","assets/PanelTarjeta-ClHuPOyr.css","assets/PanelTarjeta-DSkX--7L.js","assets/PartidaView-Cd5sjFL6.css","assets/PartidaView-DOI_e0nC.js","assets/PerfilView-BOjcJnz3.css","assets/PerfilView-ZPq6EKCj.js","assets/PortadaView-BVDstOIb.js","assets/PortadaView-DIbly5AR.css","assets/_plugin-vue_export-helper-DNVsr0TF.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/catalogoCampos-yU-ZtbUk.js","assets/cercania-BsDvWp9p.js","assets/estadisticas-BuVf4jMO.js","assets/golf-DOteCi3y.css","assets/index-Dp4litj5.css","assets/index-SI_Xn6ct.js","assets/partida-COZAIxe_.js","assets/partidasStore-B4LhTwQl.js","assets/reparto-B3oCH_gw.js","assets/supabase-3TaY4K9L.js"]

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
