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
const CACHE = 'mimes-f0bc7cf489'
const PRECACHE = ["./","./manifest.webmanifest","./icon-192.png","./icon-mimes.svg","assets/AdminView-B6judrKf.js","assets/AdminView-DeUkLmtC.css","assets/AvisoRechazo-BIn6Dthn.js","assets/AvisoRechazo-DpYKjWdr.css","assets/AvisosMovil-D0oEn85k.js","assets/AvisosMovil-DOfHhIrV.css","assets/BotonFlotante-BhbYnvNP.js","assets/BotonFlotante-mNnI0PBi.css","assets/BotonMas-BGjsW1UI.css","assets/BotonMas-Cb4sbF6S.js","assets/CampoView-CcqXOCHw.js","assets/CampoView-DJ2_oj7W.css","assets/CamposView-8ue5EEc6.css","assets/CamposView-BIVn_zEq.js","assets/DibujoCaddy-B1ZxNkR0.js","assets/DibujoCaddy-CJHfxCbw.css","assets/EditorJuegos-BcALSb5_.css","assets/EditorJuegos-DwVNQ9AP.js","assets/ElegirFoto-D6rq54-a.js","assets/ElegirFoto-DnyqtuZ8.css","assets/ElegirFrase-YsV-RbVt.css","assets/ElegirFrase-vPcJfR96.js","assets/EnDirectoView-BWrqW22Y.js","assets/EnDirectoView-CByY5yAm.css","assets/EstadoVacio-Bm8pCcIJ.js","assets/EstadoVacio-D9ctZiQa.css","assets/EstrenoView-C8OE200q.css","assets/EstrenoView-cSE2z3-i.js","assets/FichaJugador-CwIWZ4oH.js","assets/FichaJugador-DunCn52y.css","assets/FrasesView-CFyJwJzc.js","assets/FrasesView-Dj6SU4PW.css","assets/GolfLayout-BBurSoty.css","assets/GolfLayout-BjRywHFP.js","assets/GuiaView-C0mNKvdn.css","assets/GuiaView-Dd3-tPsv.js","assets/HojaInferior-0PtGpavI.js","assets/HojaInferior-CArPJMvn.css","assets/HojaJugador-BR6auobi.js","assets/HojaJugador-Dii3luGV.css","assets/IconoLinea-CuRMYFXp.js","assets/IconoLinea-DliaTinf.css","assets/InicioView-Cp3qvfDc.js","assets/InicioView-CtEKPm5A.css","assets/JugadoresView-B4xXCBBk.css","assets/JugadoresView-QqRJA6ZP.js","assets/LigasView-BmM-a_9Q.css","assets/LigasView-D3UXJzfS.js","assets/MapaHoyo-BLq2sViA.css","assets/MapaHoyo-BsXS_5yW.js","assets/MensajesView-Dk2nN_8c.js","assets/MensajesView-sfwaE9zU.css","assets/NuevaPartidaView-1DJ_g0z0.js","assets/NuevaPartidaView-BvRXTEiO.css","assets/NumerosView-DzJVJd9F.js","assets/NumerosView-S-pp4I_c.css","assets/PanelTarjeta-BjkNSiSG.css","assets/PanelTarjeta-DLqqS2CE.js","assets/PartidaView-D8-ACJu2.css","assets/PartidaView-DcNCbT0D.js","assets/PerfilView-Bbeq3_hb.css","assets/PerfilView-CPIIr7dg.js","assets/PortadaView-CrIvNnPA.js","assets/PortadaView-DeoiBGtE.css","assets/RecorridoGuiado-DDNMLTms.js","assets/RecorridoGuiado-Yjlt1x2L.css","assets/RetosView-BOduR5zt.js","assets/RetosView-D5M4QMIe.css","assets/VisorMomento-C6po2aqF.js","assets/VisorMomento-rx1j8QsN.css","assets/avisos-RcTxLm3y.js","assets/baloo-2-latin-700-normal-Ci3j3mU8.woff2","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/baul-PZYG20JI.js","assets/bola-Zr3iHINE.webp","assets/caddy-DZdmRipb.webp","assets/caddy-HJj_0c8F.js","assets/caddy-cara-DxNu6YyI.webp","assets/campos-BNxeI6tI.webp","assets/dibujos-CmAKoCOs.js","assets/ejemplo-ELC_j5Mo.js","assets/estadisticas-BVwuFoM8.js","assets/estadisticas-jhRLuZH_.webp","assets/golf-R9bY6KSa.css","assets/golfStore-CDq0g4h1.js","assets/index-CUc8OgOG.js","assets/index-Dp4litj5.css","assets/inicio-BU9e4D_r.webp","assets/ligas-Bo-f7axE.webp","assets/mensajesStore-OV816wo_.js","assets/modo-CbQYW2b1.js","assets/momentosStore-DcWMcwsO.js","assets/partida-BsbdI1Bn.js","assets/partidasStore-BD4lBV5i.js","assets/pena-BkypTOtU.webp","assets/perfil-BvlVsUqe.js","assets/pinia-DebJUZXO.js","assets/piques-BoSiY9Q1.js","assets/preload-helper-BrnjTagj.js","assets/recorrido-QSUsqNlJ.js","assets/reparto-w7z58BCw.js","assets/rolldown-runtime-lhHHWwHU.js","assets/runtime-core.esm-bundler-D7QqUhly.js","assets/servidorFalso-BnIMRlU7.js","assets/supabase-FwAd5LiP.js","assets/tiros-pbjuplJ_.js","assets/ubicacion-DWtSjq4S.js","assets/yo-D36TBKFA.webp"]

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
