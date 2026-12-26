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
const CACHE = 'mimes-b8f5e69c15'
const PRECACHE = ["./","./manifest.webmanifest","./icon.svg","./icon-mimes.svg","assets/AdminView-DBe_Ehx5.js","assets/AdminView-ut3IeZaR.css","assets/AvisoRechazo-DS1qGoia.css","assets/AvisoRechazo-i3DRVSw7.js","assets/AvisosMovil-BF5Vs1GZ.js","assets/AvisosMovil-DOfHhIrV.css","assets/BotonFlotante-De5Ah5xb.js","assets/BotonFlotante-KY80Y0r2.css","assets/BotonMas-CRJDuDEn.js","assets/BotonMas-D3-TSwo6.css","assets/CampoView-A--JZ59r.js","assets/CampoView-BqeKUCoR.css","assets/CamposView-CQMr8GD2.css","assets/CamposView-sNlkrpog.js","assets/EditorJuegos-Cj8au-Lt.js","assets/EditorJuegos-Q64VgI8d.css","assets/ElegirFoto-CKcSzr5g.js","assets/ElegirFoto-DnyqtuZ8.css","assets/ElegirFrase-BWO9cP76.js","assets/ElegirFrase-YsV-RbVt.css","assets/EnDirectoView-1pksmN7D.js","assets/EnDirectoView-C_ri6F_-.css","assets/EstrenoView-C8OE200q.css","assets/EstrenoView-zdorqnT1.js","assets/FichaJugador-BArM93pf.css","assets/FichaJugador-BBAQqQTr.js","assets/FrasesView-C3_jqy8l.css","assets/FrasesView-CgRfVAZO.js","assets/GolfLayout-B8T2qEXX.css","assets/GolfLayout-CRk7Ww1E.js","assets/GuiaView-CnwAjiFx.js","assets/GuiaView-DSIA2com.css","assets/HojaInferior-DYyghOIK.css","assets/HojaInferior-d1UXBeec.js","assets/HojaJugador-B_v9KYJx.js","assets/HojaJugador-PQlgtpRH.css","assets/IconoLinea-DgpTeE6E.js","assets/IconoLinea-DliaTinf.css","assets/InicioView-C2ikM2JD.js","assets/InicioView-D4pzmjJR.css","assets/JugadoresView-uYIjDLQg.css","assets/JugadoresView-wmBc_WpH.js","assets/LigasView-8VeUwt-e.css","assets/LigasView-B2mqcjRb.js","assets/MensajesView-CdAdIb9-.js","assets/MensajesView-vkjUbboi.css","assets/NuevaPartidaView-Drqpgkqt.js","assets/NuevaPartidaView-ybTgTVqr.css","assets/NumerosView-C2dNAXnR.js","assets/NumerosView-xyiEONMG.css","assets/PanelTarjeta-ClHuPOyr.css","assets/PanelTarjeta-l3izcWNZ.js","assets/PartidaView-BCjx1f7L.css","assets/PartidaView-D4OS6qYs.js","assets/PerfilView-B-KNmhKV.js","assets/PerfilView-DCanINxg.css","assets/PortadaView-Bg6n8u4n.css","assets/PortadaView-BlDte9gn.js","assets/RecorridoGuiado-4zlQCslJ.js","assets/RecorridoGuiado-CRPHQZ8B.css","assets/RetosView-C_oW3jjv.css","assets/RetosView-CnEb5Zvp.js","assets/VisorMomento-IeIG2ixM.js","assets/VisorMomento-rx1j8QsN.css","assets/avisos-om7LIKhc.js","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/baul-PZYG20JI.js","assets/caddy-D0Eyp68c.js","assets/ejemplo-DiG54-d_.js","assets/estadisticas-Dmeg4Sxm.js","assets/golf-mSOxwZWS.css","assets/golfStore-CS_2osuD.js","assets/index-Dp4litj5.css","assets/index-ml1ZDb7A.js","assets/mensajesStore-Baus2wW6.js","assets/modo-DjBe5_5B.js","assets/momentosStore-qjfc9Vad.js","assets/partida-BsbdI1Bn.js","assets/partidasStore-CM7Z8Ilr.js","assets/perfil-gD65Ngz6.js","assets/pinia-Cd9yRmSC.js","assets/piques-BoSiY9Q1.js","assets/preload-helper-BrnjTagj.js","assets/recorrido-jOx8rsV5.js","assets/reparto-C21Ji2Bs.js","assets/rolldown-runtime-lhHHWwHU.js","assets/runtime-core.esm-bundler-N1m86hAF.js","assets/servidorFalso-CUJjB68G.js","assets/supabase-FwAd5LiP.js","assets/tiros-pbjuplJ_.js","assets/ubicacion-B8SGsRPQ.js"]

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
