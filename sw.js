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
const CACHE = 'mimes-40c7e0f677'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-BJUIjrFU.js","assets/AdminView-ut3IeZaR.css","assets/AvisoRechazo-BkiM8VtV.js","assets/AvisoRechazo-DS1qGoia.css","assets/AvisosMovil-DOfHhIrV.css","assets/AvisosMovil-TC14ItZT.js","assets/BotonFlotante-CvU3CbRn.js","assets/BotonFlotante-oeKla8YG.css","assets/BotonMas-BphMcAEn.js","assets/BotonMas-HsYvGN2K.css","assets/CampoView-BqeKUCoR.css","assets/CampoView-DbdQ1s44.js","assets/CamposView-CPxknfE2.js","assets/CamposView-CQMr8GD2.css","assets/EditorJuegos-ClV7a4el.js","assets/EditorJuegos-DWLBeex3.css","assets/ElegirFoto-Dmwei6RK.js","assets/ElegirFoto-DnyqtuZ8.css","assets/ElegirFrase-C2wqGqJU.js","assets/ElegirFrase-YsV-RbVt.css","assets/EnDirectoView-BHmAz3cG.js","assets/EnDirectoView-C_ri6F_-.css","assets/EstrenoView-B-cprpbR.js","assets/EstrenoView-C8OE200q.css","assets/FichaJugador-BArM93pf.css","assets/FichaJugador-Dwt0MjiZ.js","assets/FrasesView-C3_jqy8l.css","assets/FrasesView-l89pGDNv.js","assets/GolfLayout-Bcbpnlcb.js","assets/GolfLayout-INvIICUD.css","assets/GuiaView-D9F7Jl1W.js","assets/GuiaView-DSIA2com.css","assets/HojaInferior-D6t8i2Fa.js","assets/HojaInferior-DYyghOIK.css","assets/HojaJugador-Bez8575W.js","assets/HojaJugador-DeHpqUE0.css","assets/IconoLinea-DliaTinf.css","assets/IconoLinea-Z_q_4D8-.js","assets/InicioView-BtxQYYxg.js","assets/InicioView-D4pzmjJR.css","assets/JugadoresView-C2nUwAn1.css","assets/JugadoresView-DfJUck7r.js","assets/LigasView-8VeUwt-e.css","assets/LigasView-Ghb_Tywb.js","assets/MensajesView-CZCwa6oQ.js","assets/MensajesView-vkjUbboi.css","assets/NuevaPartidaView-4BeCidOT.js","assets/NuevaPartidaView-ybTgTVqr.css","assets/NumerosView-D8pPabdD.js","assets/NumerosView-Dsu0iBop.css","assets/PanelTarjeta-BdnY7ohi.js","assets/PanelTarjeta-ClHuPOyr.css","assets/PartidaView-BAny05dt.css","assets/PartidaView-Djgy2jfe.js","assets/PerfilView-DAL21Syt.js","assets/PerfilView-R2BF6UJF.css","assets/PortadaView-Bg6n8u4n.css","assets/PortadaView-CJd31MI6.js","assets/RecorridoGuiado-Breq06TC.js","assets/RecorridoGuiado-CRPHQZ8B.css","assets/RetosView-CKr3Ixc2.js","assets/RetosView-C_oW3jjv.css","assets/VisorMomento-B0lRdbUK.js","assets/VisorMomento-rx1j8QsN.css","assets/avisos-om7LIKhc.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/baul-PZYG20JI.js","assets/caddy-D0Eyp68c.js","assets/caddy-DZdmRipb.webp","assets/caddy-cara-DxNu6YyI.webp","assets/campos-BNxeI6tI.webp","assets/ejemplo-DiG54-d_.js","assets/estadisticas-Dmeg4Sxm.js","assets/estadisticas-jhRLuZH_.webp","assets/golf-mSOxwZWS.css","assets/golfStore-CS_2osuD.js","assets/index-BKKNGBk_.js","assets/index-Dp4litj5.css","assets/inicio-BU9e4D_r.webp","assets/ligas-Bo-f7axE.webp","assets/mensajesStore-D4ewMZD7.js","assets/modo-DjBe5_5B.js","assets/momentosStore-qjfc9Vad.js","assets/partida-BsbdI1Bn.js","assets/partidasStore-CM7Z8Ilr.js","assets/pena-BkypTOtU.webp","assets/perfil-gD65Ngz6.js","assets/pinia-Cd9yRmSC.js","assets/piques-BoSiY9Q1.js","assets/preload-helper-BrnjTagj.js","assets/recorrido-s1unckX7.js","assets/reparto-C21Ji2Bs.js","assets/rolldown-runtime-lhHHWwHU.js","assets/runtime-core.esm-bundler-N1m86hAF.js","assets/servidorFalso-CUJjB68G.js","assets/supabase-FwAd5LiP.js","assets/tiros-pbjuplJ_.js","assets/ubicacion-B8SGsRPQ.js","assets/yo-D36TBKFA.webp"]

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

// ---------- Avisos de mensajes nuevos (MimesGolf) ----------
//
// El aviso llega vacio: solo despierta. Que hay sin leer se le pregunta al
// servidor con la llave que dejo la app al activar los avisos
// (src/golf/utils/avisos.ts): un secreto que solo conocen este navegador y
// el servidor. Siempre se enseña algo: un aviso que no enseña nada hace
// que el navegador retire el permiso.
const ETIQUETA = 'mensajes'
const PENA = 'pena'

function leerLlave() {
  return new Promise((resolve) => {
    const abrir = indexedDB.open('mimesgolf-avisos', 1)
    abrir.onupgradeneeded = () => abrir.result.createObjectStore('datos')
    abrir.onerror = () => resolve(null)
    abrir.onsuccess = () => {
      try {
        const pedido = abrir.result.transaction('datos').objectStore('datos').get('llave')
        pedido.onsuccess = () => resolve(pedido.result ?? null)
        pedido.onerror = () => resolve(null)
      } catch {
        resolve(null)
      }
    }
  })
}

/** Lo que hay sin leer, o null si no se ha podido preguntar */
async function queHay() {
  const llave = await leerLlave()
  if (!llave) return null
  const res = await fetch(llave.url, {
    method: 'POST',
    headers: { apikey: llave.clave, Authorization: `Bearer ${llave.clave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_secreto: llave.secreto }),
    signal: AbortSignal.timeout(8000),
  })
  return res.ok ? res.json() : null
}

/** Titulo, texto y conversacion de la notificacion */
function redactar(hay) {
  if (hay?.prueba) return { titulo: 'MimesGolf', texto: 'Los avisos funcionan en este móvil 👍', hilo: PENA }
  // No se ha podido preguntar: algo hay, aunque no se sepa que
  if (!hay) return { titulo: 'MimesGolf', texto: 'Tienes mensajes nuevos', hilo: PENA }
  // Ya lo ha leido en otro movil, o lo han borrado: el aviso hay que ensenarlo igual
  if (!hay.n) return { titulo: 'MimesGolf', texto: 'Estás al día: no te queda nada por leer', hilo: PENA }
  const mas = hay.n > 1 ? `\n(y ${hay.n - 1} más sin leer)` : ''
  if (hay.clase) {
    const hace = hay.clase === 'insulto' ? 'insulta' : 'halaga'
    const titulo = hay.paraMi ? `${hay.de} te ${hace}` : `${hay.de} ${hace} en el chat`
    return { titulo, texto: `${hay.emoji ?? ''} ${hay.texto}${mas}`.trim(), hilo: hay.hilo }
  }
  const donde = hay.privado ? '' : hay.paraMi ? ' · Para ti' : ' · Chat de la peña'
  return { titulo: `${hay.de}${donde}`, texto: `${hay.texto}${mas}`, hilo: hay.hilo }
}

/** Las ventanas de esta app (en el mismo dominio puede haber otras webs) */
async function ventanasDeLaApp() {
  const todas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  return todas.filter((v) => v.url.startsWith(self.registration.scope))
}

async function avisar() {
  const hay = await queHay().catch(() => null)
  const ventanas = await ventanasDeLaApp()
  // Con la app abierta, que se ponga al dia ya
  ventanas.forEach((v) => v.postMessage('MENSAJES'))
  const delante = ventanas.some((v) => v.visibilityState === 'visible')
  if (hay && !hay.prueba) self.navigator.setAppBadge?.(hay.n).catch(() => {})
  const { titulo, texto, hilo } = redactar(hay)
  await self.registration.showNotification(titulo, {
    body: texto,
    tag: ETIQUETA,
    // Con la app delante no hace falta que suene: ya se esta viendo
    renotify: !delante,
    silent: delante || hay?.n === 0,
    icon: './icon-192.png',
    badge: './icon-192.png',
    lang: 'es',
    data: { hilo },
  })
}

self.addEventListener('push', (event) => {
  event.waitUntil(avisar())
})

/** Abre la conversacion de un aviso: en la app ya abierta, o en una nueva */
async function abrirAviso(hilo) {
  const [abierta] = await ventanasDeLaApp()
  if (!abierta) return self.clients.openWindow(`./#/golf/mensajes${hilo === PENA ? '' : `/${hilo}`}`)
  // La app cambia de pantalla ella sola, este en la que este: aqui no se sabe cual es
  // (la direccion que se ve de la ventana es la de cuando se cargo)
  await abierta.focus().catch(() => {})
  abierta.postMessage({ abrir: hilo })
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(abrirAviso(event.notification.data?.hilo ?? PENA))
})
