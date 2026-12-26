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
const CACHE = 'mimes-e3c5e8e743'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-Cg1TQsoe.js","assets/AdminView-DnaXBVyy.css","assets/AvisoRechazo-BAlPX85L.js","assets/AvisoRechazo-DS1qGoia.css","assets/CampoView-M4cEpJEx.js","assets/CampoView-SNANVADZ.css","assets/EditorJuegos-BDDgvD-C.js","assets/EditorJuegos-C65OJGsg.css","assets/ElegirFoto-BhT4f9sU.js","assets/ElegirFoto-CtaIpR_P.css","assets/EnDirectoView-C_ri6F_-.css","assets/EnDirectoView-YZcY-cTQ.js","assets/EstrenoView-BL2zFHLX.js","assets/EstrenoView-C8OE200q.css","assets/FichaJugador-C6ZzcMFN.js","assets/FichaJugador-D6_rtuWV.css","assets/GolfLayout-Dp_2IgpK.js","assets/GolfLayout-ibLtOkbV.css","assets/GuiaView-Cman_GD8.js","assets/GuiaView-DSIA2com.css","assets/IconoLinea-BJjget8r.css","assets/IconoLinea-BbiqMVXv.js","assets/InicioView-2rwcd0ly.js","assets/InicioView-BGQq_zjG.css","assets/JugadoresView-BW92vTtx.js","assets/JugadoresView-JIvMLjBO.css","assets/LigasView-BSz-xP1W.js","assets/LigasView-C8gnOV5m.css","assets/NuevaPartidaView-B6u93NO4.css","assets/NuevaPartidaView-DU8kRIHH.js","assets/NumerosView-Chf_MyAz.js","assets/NumerosView-DBxjx-k_.css","assets/PanelTarjeta-ClHuPOyr.css","assets/PanelTarjeta-Dep38hZS.js","assets/PartidaView-C-A-GNsH.css","assets/PartidaView-e0DvHcJ6.js","assets/PerfilView-C92EjbAo.css","assets/PerfilView-DAFnTPO4.js","assets/PortadaView-C4_Sm-ZN.js","assets/PortadaView-DIbly5AR.css","assets/RecorridoGuiado-C_71BzeY.js","assets/RecorridoGuiado-CcrEli2b.css","assets/RetosView-DefDrdSU.css","assets/RetosView-OBs4kbWX.js","assets/VisorMomento-DGuydHxJ.css","assets/VisorMomento-m4Pc4Glo.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/baul-hY9bmP13.js","assets/catalogo-VsX-O3B5.js","assets/catalogoCampos-DRPyP7Cm.js","assets/cercania-hwHl9SaP.js","assets/ejemplo-CJ1BlNjr.js","assets/estadisticas-9eFkBuaz.js","assets/golf-DOteCi3y.css","assets/golfStore-ZIMcMGBL.js","assets/index-Dp4litj5.css","assets/index-sLjrLF1d.js","assets/modo-D9nitChY.js","assets/momentosStore-Bu1Ou5Hq.js","assets/partida-Qd8EhCBl.js","assets/partidasStore-C_daEkc_.js","assets/preload-helper-BrnjTagj.js","assets/recorrido-CXLY84JI.js","assets/reparto-DyL0O0T1.js","assets/rolldown-runtime-lhHHWwHU.js","assets/runtime-core.esm-bundler-N1m86hAF.js","assets/servidorFalso-BQaSp6lW.js","assets/supabase-B8s4kTDl.js","assets/tiros-CR1MbyhO.js"]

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
