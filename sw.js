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
const CACHE = 'mimes-49f85a2579'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-B_Yr7a4h.js","assets/AdminView-Cpn42RL3.css","assets/AvisoRechazo-BNiC0f4Q.js","assets/AvisoRechazo-DS1qGoia.css","assets/CampoView-SNANVADZ.css","assets/CampoView-_0cmQkYF.js","assets/EditorJuegos-BsuhIXEa.js","assets/EditorJuegos-NGP4CpSm.css","assets/ElegirFoto-CtaIpR_P.css","assets/ElegirFoto-JkJKLmAG.js","assets/EnDirectoView-C_ri6F_-.css","assets/EnDirectoView-Dys-pLkH.js","assets/EstrenoView-C8OE200q.css","assets/EstrenoView-y1taWjCd.js","assets/FichaJugador-BHFQe2LZ.js","assets/FichaJugador-D6_rtuWV.css","assets/GolfLayout-BK5Lia7b.css","assets/GolfLayout-G3z9mzXt.js","assets/GuiaView-ByUhCFP7.js","assets/GuiaView-DSIA2com.css","assets/IconoLinea-BDRqDsQJ.js","assets/IconoLinea-CavUI1vW.css","assets/InicioView-BT3WtVpZ.js","assets/InicioView-Ckk6iE36.css","assets/JugadoresView-JIvMLjBO.css","assets/JugadoresView-wIKglttL.js","assets/LigasView-B9sto1id.js","assets/LigasView-C8gnOV5m.css","assets/NuevaPartidaView-C1uMtqWn.css","assets/NuevaPartidaView-CN6HZfDd.js","assets/NumerosView-C6d8ZnbE.js","assets/NumerosView-DBxjx-k_.css","assets/PanelTarjeta-CNm71H2z.js","assets/PanelTarjeta-ClHuPOyr.css","assets/PartidaView-BfTPciGg.css","assets/PartidaView-CXpruaps.js","assets/PerfilView-BHwGKJPQ.css","assets/PerfilView-CBb3AMJS.js","assets/PortadaView-Bg6n8u4n.css","assets/PortadaView-CAGR8vwF.js","assets/RecorridoGuiado-B81eBBSI.js","assets/RecorridoGuiado-CcrEli2b.css","assets/RetosView-BNoMZa-b.js","assets/RetosView-DefDrdSU.css","assets/VisorMomento-DGuydHxJ.css","assets/VisorMomento-Y3K59TkA.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/baul-DM0b2l54.js","assets/catalogoCampos-ibS6oVDo.js","assets/cercania-DB6tOSOm.js","assets/ejemplo-Y-zO-dss.js","assets/estadisticas-C2r2M-rk.js","assets/golf-DOteCi3y.css","assets/golfStore-ANNmGOqv.js","assets/index-BjnESG7G.js","assets/index-Dp4litj5.css","assets/modo-piYHz-Tk.js","assets/momentosStore-C00FB60s.js","assets/partida-CbKzLFV7.js","assets/partidasStore-u2feHBRq.js","assets/preload-helper-BrnjTagj.js","assets/recorrido-BRSReJMr.js","assets/reparto-Tt3zMPie.js","assets/rolldown-runtime-lhHHWwHU.js","assets/runtime-core.esm-bundler-N1m86hAF.js","assets/servidorFalso-Byn6X4Jc.js","assets/supabase-B8s4kTDl.js","assets/tiros-Co1P3OUn.js"]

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
