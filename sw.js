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
const CACHE = 'mimes-30c4919bfd'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-Cpn42RL3.css","assets/AdminView-Y5vlk7Fg.js","assets/AvisoRechazo-BdJ11vCz.js","assets/AvisoRechazo-DS1qGoia.css","assets/CampoView-9VGThg-O.js","assets/CampoView-CPTfISND.css","assets/EditorJuegos-NGP4CpSm.css","assets/EditorJuegos-kpCXpwSw.js","assets/ElegirFoto-CtaIpR_P.css","assets/ElegirFoto-DwqjhMx5.js","assets/EnDirectoView-C1RI8935.js","assets/EnDirectoView-C_ri6F_-.css","assets/EstrenoView-C8OE200q.css","assets/EstrenoView-CJ4L2s3-.js","assets/FichaJugador-D6_rtuWV.css","assets/FichaJugador-rOkTg0Rw.js","assets/GolfLayout-BK5Lia7b.css","assets/GolfLayout-CGdqsOve.js","assets/GuiaView-DSIA2com.css","assets/GuiaView-De7Nfz57.js","assets/IconoLinea-BfIu6AlL.js","assets/IconoLinea-CavUI1vW.css","assets/InicioView-BNjOA9lc.js","assets/InicioView-Ckk6iE36.css","assets/JugadoresView-D5DKf0SR.js","assets/JugadoresView-JIvMLjBO.css","assets/LigasView-C8gnOV5m.css","assets/LigasView-QrWNyvzr.js","assets/NuevaPartidaView-C1uMtqWn.css","assets/NuevaPartidaView-D8gFOP5C.js","assets/NumerosView-CFXLqmtn.js","assets/NumerosView-DBxjx-k_.css","assets/PanelTarjeta-ClHuPOyr.css","assets/PanelTarjeta-DWVkk9ph.js","assets/PartidaView-BrIV8L1x.css","assets/PartidaView-BsvgE1ui.js","assets/PerfilView-BHwGKJPQ.css","assets/PerfilView-CslP4Qy2.js","assets/PortadaView-Bg6n8u4n.css","assets/PortadaView-DXJR9dyB.js","assets/RecorridoGuiado-CcrEli2b.css","assets/RecorridoGuiado-Db8cXvRZ.js","assets/RetosView-CeYb0Nq9.js","assets/RetosView-DefDrdSU.css","assets/VisorMomento-DGuydHxJ.css","assets/VisorMomento-Dir6iaET.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/baul-DM0b2l54.js","assets/ejemplo-Y-zO-dss.js","assets/estadisticas-jukF6MwO.js","assets/golf-DOteCi3y.css","assets/golfStore-ANNmGOqv.js","assets/index-Dp4litj5.css","assets/index-Yj0JoGAo.js","assets/modo-piYHz-Tk.js","assets/momentosStore-BkEiv15h.js","assets/partida-CbKzLFV7.js","assets/partidasStore-u2feHBRq.js","assets/preload-helper-BrnjTagj.js","assets/recorrido-BRSReJMr.js","assets/reparto-C1cuxEf9.js","assets/rolldown-runtime-lhHHWwHU.js","assets/runtime-core.esm-bundler-N1m86hAF.js","assets/servidorFalso-Byn6X4Jc.js","assets/supabase-B8s4kTDl.js","assets/tiros-Co1P3OUn.js","assets/ubicacion-DkHCPF-o.js"]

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
