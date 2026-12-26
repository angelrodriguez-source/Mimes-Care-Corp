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
const CACHE = 'mimes-aab98af09c'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-CiIyFV3k.js","assets/AdminView-Cpn42RL3.css","assets/AvisoRechazo-BSPREBJw.js","assets/AvisoRechazo-DS1qGoia.css","assets/CampoView-BqeKUCoR.css","assets/CampoView-C5FQTaVR.js","assets/CamposView-CI4G5ODC.js","assets/CamposView-CnnXzhld.css","assets/EditorJuegos-BjO65fp_.js","assets/EditorJuegos-NGP4CpSm.css","assets/ElegirFoto-CtaIpR_P.css","assets/ElegirFoto-DGR_w44D.js","assets/EnDirectoView-C_ri6F_-.css","assets/EnDirectoView-DjZce6-B.js","assets/EstrenoView-683ymn7K.js","assets/EstrenoView-C8OE200q.css","assets/FichaJugador-D6_rtuWV.css","assets/FichaJugador-H78XKHOX.js","assets/GolfLayout-BOTOQaBG.js","assets/GolfLayout-DvvjG6rq.css","assets/GuiaView-D8TuJ1im.js","assets/GuiaView-DSIA2com.css","assets/IconoLinea-CavUI1vW.css","assets/IconoLinea-DYhkUvJy.js","assets/InicioView-C9YUO0AM.js","assets/InicioView-Cgazs55i.css","assets/JugadoresView-9H91jGQK.js","assets/JugadoresView-JIvMLjBO.css","assets/LigasView-C8gnOV5m.css","assets/LigasView-K0p52kIF.js","assets/NuevaPartidaView-CL7-jCZO.js","assets/NuevaPartidaView-ybTgTVqr.css","assets/NumerosView-D9k7sSjx.js","assets/NumerosView-DBxjx-k_.css","assets/PanelTarjeta-ClHuPOyr.css","assets/PanelTarjeta-cA3gJ1yi.js","assets/PartidaView-BrIV8L1x.css","assets/PartidaView-C8v0qoJa.js","assets/PerfilView-CXPfwwMh.css","assets/PerfilView-CnQ8_byb.js","assets/PortadaView-Bg6n8u4n.css","assets/PortadaView-CTakzy3Q.js","assets/RecorridoGuiado-CcrEli2b.css","assets/RecorridoGuiado-kYkdtk_A.js","assets/RetosView-CKXc10zi.js","assets/RetosView-DefDrdSU.css","assets/VisorMomento-DGuydHxJ.css","assets/VisorMomento-fgtzh3kp.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/baul-DM0b2l54.js","assets/ejemplo-CZH8eTLv.js","assets/estadisticas-BpTaORnP.js","assets/golf-DOteCi3y.css","assets/golfStore-B1LjcJcy.js","assets/index-BO_HVFx4.js","assets/index-Dp4litj5.css","assets/modo-t2ccPIf-.js","assets/momentosStore-D4aGsk4d.js","assets/partida-BwiqrWIM.js","assets/partidasStore-BRAyqgXg.js","assets/preload-helper-BrnjTagj.js","assets/recorrido-DVNJ7dOT.js","assets/reparto-C0EMB7-W.js","assets/rolldown-runtime-lhHHWwHU.js","assets/runtime-core.esm-bundler-N1m86hAF.js","assets/servidorFalso-BpiBPuca.js","assets/supabase-B8s4kTDl.js","assets/tiros-CrvQ84pl.js","assets/ubicacion-q5lvsQub.js"]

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
