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
const CACHE = 'mimes-094ab5bdfb'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-Cpn42RL3.css","assets/AdminView-DwafRpQN.js","assets/AvisoRechazo-CKGNKcEz.js","assets/AvisoRechazo-DS1qGoia.css","assets/CampoView-BqeKUCoR.css","assets/CampoView-DwwW60nl.js","assets/CamposView-CnnXzhld.css","assets/CamposView-D5oWpc5h.js","assets/EditorJuegos-DjIE0P0t.js","assets/EditorJuegos-NGP4CpSm.css","assets/ElegirFoto-BKdi-V0Z.js","assets/ElegirFoto-CtaIpR_P.css","assets/EnDirectoView-B85G3sca.js","assets/EnDirectoView-C_ri6F_-.css","assets/EstrenoView-9bx9mC6S.js","assets/EstrenoView-C8OE200q.css","assets/FichaJugador-D6_rtuWV.css","assets/FichaJugador-zBU-3SpR.js","assets/GolfLayout-ChyHT-dB.js","assets/GolfLayout-Cx0ivim8.css","assets/GuiaView-BsDNxwVL.js","assets/GuiaView-DSIA2com.css","assets/IconoLinea-CRG4Icyu.js","assets/IconoLinea-CavUI1vW.css","assets/InicioView-Cgazs55i.css","assets/InicioView-DdFpahZ2.js","assets/JugadoresView-BduxBsT9.css","assets/JugadoresView-DrHnrA6l.js","assets/LigasView-C8gnOV5m.css","assets/LigasView-I3jupHbY.js","assets/MensajesView-CjAHu5RD.css","assets/MensajesView-CwRqK31D.js","assets/NuevaPartidaView-B-zUEWKv.js","assets/NuevaPartidaView-ybTgTVqr.css","assets/NumerosView-B_ookMYy.js","assets/NumerosView-DBxjx-k_.css","assets/PanelTarjeta-ClHuPOyr.css","assets/PanelTarjeta-bohziu1B.js","assets/PartidaView-BrIV8L1x.css","assets/PartidaView-BvnD1HRZ.js","assets/PerfilView-CXPfwwMh.css","assets/PerfilView-qy39Q26p.js","assets/PortadaView-Bg6n8u4n.css","assets/PortadaView-Dg0KUG6X.js","assets/RecorridoGuiado-CPZMAtDD.js","assets/RecorridoGuiado-CcrEli2b.css","assets/RetosView-BC1y5cwb.js","assets/RetosView-DefDrdSU.css","assets/VisorMomento-DGuydHxJ.css","assets/VisorMomento-DRAOJINo.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/baul-DM0b2l54.js","assets/ejemplo-B0x35mcf.js","assets/estadisticas-BUEUVWcx.js","assets/golf-DOteCi3y.css","assets/golfStore-tYBgiGPV.js","assets/index-8isJy04j.js","assets/index-Dp4litj5.css","assets/mensajesStore-BTC-nwE7.js","assets/modo-CymXunc2.js","assets/momentosStore-D0l0FN1c.js","assets/partida-BwiqrWIM.js","assets/partidasStore-f0UmBygu.js","assets/preload-helper-BrnjTagj.js","assets/recorrido-D1G5QgxM.js","assets/reparto-C0EMB7-W.js","assets/rolldown-runtime-lhHHWwHU.js","assets/runtime-core.esm-bundler-N1m86hAF.js","assets/servidorFalso-23nRNhFQ.js","assets/supabase-B8s4kTDl.js","assets/tiros-CrvQ84pl.js","assets/ubicacion-BkLNPpLG.js"]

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
