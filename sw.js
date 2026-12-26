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
const CACHE = 'mimes-a531b8aefe'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-Cp5cCYun.js","assets/AdminView-DnaXBVyy.css","assets/AvisoRechazo-D8PgBpFR.css","assets/AvisoRechazo-uFZbiH06.js","assets/CampoView-CkFMBUPk.js","assets/CampoView-mU7-b1qP.css","assets/EditorJuegos-AjZwkwHz.js","assets/EditorJuegos-C65OJGsg.css","assets/EnDirectoView-4b6zRbv0.js","assets/EnDirectoView-C_ri6F_-.css","assets/EstrenoView-C8OE200q.css","assets/EstrenoView-CiUGGHXb.js","assets/FichaJugador-D3AwRFNJ.js","assets/FichaJugador-QeUcwVyb.css","assets/GolfLayout-CCMbEPDd.js","assets/GolfLayout-epQmUUmR.css","assets/GuiaView-Ce8XRu07.js","assets/GuiaView-CqEL2GIG.css","assets/IconoLinea-CrvI1m0i.js","assets/IconoLinea-cjmGs9p4.css","assets/InicioView-AteN0_lV.js","assets/InicioView-BGQq_zjG.css","assets/JugadoresView-CaDhVNK-.css","assets/JugadoresView-XWOeWkc0.js","assets/LigasView-BbgDw0ZS.js","assets/LigasView-BcNsVXJJ.css","assets/NuevaPartidaView-Di_XeUqD.js","assets/NuevaPartidaView-QdjVjntH.css","assets/NumerosView-CZPxSZP5.css","assets/NumerosView-CsapPLft.js","assets/PanelTarjeta-ClHuPOyr.css","assets/PanelTarjeta-DjrcZZX6.js","assets/PartidaView-BJKSIvhI.js","assets/PartidaView-NOyG9D-3.css","assets/PerfilView-BOjcJnz3.css","assets/PerfilView-CGu1-7Kj.js","assets/PortadaView-B_2q-U0y.js","assets/PortadaView-DIbly5AR.css","assets/_plugin-vue_export-helper-DNVsr0TF.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/catalogoCampos-yU-ZtbUk.js","assets/cercania-BsDvWp9p.js","assets/estadisticas-DZalZbU-.js","assets/golf-DOteCi3y.css","assets/index-BueSMEMQ.js","assets/index-Dp4litj5.css","assets/partida-Dm3lVZwD.js","assets/partidasStore-lTqsU72D.js","assets/reparto-BROOb3yo.js","assets/supabase-3TaY4K9L.js"]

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
