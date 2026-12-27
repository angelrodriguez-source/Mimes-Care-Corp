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
const CACHE = 'mimes-a76199f39d'
const PRECACHE = ["./","./manifest.webmanifest","./icon-192.png","./icon-mimes.svg","assets/AdminView-CAy0Ycoz.js","assets/AdminView-DeUkLmtC.css","assets/AvisoRechazo-D53vyv4q.js","assets/AvisoRechazo-DpYKjWdr.css","assets/AvisosMovil-DOfHhIrV.css","assets/AvisosMovil-DruPtL47.js","assets/BotonFlotante-BQV64bsV.js","assets/BotonFlotante-mNnI0PBi.css","assets/BotonMas-5jakA7T6.js","assets/BotonMas-BGjsW1UI.css","assets/CampoView-D7Uq6Y7C.js","assets/CampoView-DJ2_oj7W.css","assets/CamposView-8ue5EEc6.css","assets/CamposView-CYMxIRA9.js","assets/DibujoCaddy-BIwo6K3E.js","assets/DibujoCaddy-CJHfxCbw.css","assets/EditorJuegos-BcALSb5_.css","assets/EditorJuegos-C6nmsnZm.js","assets/ElegirFoto-DnyqtuZ8.css","assets/ElegirFoto-f1PI8jGC.js","assets/ElegirFrase-CHXfLWcJ.js","assets/ElegirFrase-YsV-RbVt.css","assets/EnDirectoView-CByY5yAm.css","assets/EnDirectoView-CZB_r6Q7.js","assets/EstadoVacio-BoqIR5Uc.js","assets/EstadoVacio-D9ctZiQa.css","assets/EstrenoView-BvA_g3DQ.js","assets/EstrenoView-C8OE200q.css","assets/FichaJugador-CwD4p1s-.js","assets/FichaJugador-DunCn52y.css","assets/FrasesView-BHQFS37V.js","assets/FrasesView-Dj6SU4PW.css","assets/GolfLayout-BBurSoty.css","assets/GolfLayout-CKAWFKv6.js","assets/GuiaView-C0mNKvdn.css","assets/GuiaView-DPM7idWl.js","assets/HojaInferior-CArPJMvn.css","assets/HojaInferior-a8yhA2r6.js","assets/HojaJugador-Bsc2ggC1.js","assets/HojaJugador-Dii3luGV.css","assets/IconoLinea-CHqaNFVm.js","assets/IconoLinea-DliaTinf.css","assets/InicioView-CODlKE2y.js","assets/InicioView-CtEKPm5A.css","assets/JugadoresView-B4xXCBBk.css","assets/JugadoresView-KWx9toPZ.js","assets/LigasView-BmM-a_9Q.css","assets/LigasView-ci2F_czw.js","assets/MapaHoyo-8UVUJ2OP.js","assets/MapaHoyo-BLq2sViA.css","assets/MensajesView-CR6oSNmI.js","assets/MensajesView-sfwaE9zU.css","assets/NuevaPartidaView-Baa4S8XM.js","assets/NuevaPartidaView-BvRXTEiO.css","assets/NumerosView-BjXBeen3.js","assets/NumerosView-Cb2Ns3as.css","assets/PanelTarjeta-B7mGJwDo.js","assets/PanelTarjeta-BjkNSiSG.css","assets/PartidaView-B51jUo99.css","assets/PartidaView-DDXL28Rp.js","assets/PerfilView-BcJKbuKx.js","assets/PerfilView-CsH5wGTb.css","assets/PortadaView-CkIOatY6.js","assets/PortadaView-DeoiBGtE.css","assets/RecorridoGuiado-CGVqaokp.js","assets/RecorridoGuiado-Yjlt1x2L.css","assets/RetosView-Csn21xpC.js","assets/RetosView-D5M4QMIe.css","assets/VisorMomento-CjpgF_ga.js","assets/VisorMomento-rx1j8QsN.css","assets/avisos-ByPAyUWe.js","assets/baloo-2-latin-700-normal-Ci3j3mU8.woff2","assets/barlow-condensed-latin-700-normal-CFHEgImR.woff2","assets/barlow-latin-400-normal-DyBztEuM.woff2","assets/barlow-latin-600-normal-DtvI2-pW.woff2","assets/baul-PZYG20JI.js","assets/bola-Zr3iHINE.webp","assets/caddy-DZdmRipb.webp","assets/caddy-DauVFxHw.js","assets/caddy-cara-DxNu6YyI.webp","assets/campos-BNxeI6tI.webp","assets/dibujos-CmAKoCOs.js","assets/ejemplo-BOK4m8am.js","assets/estadisticas-DnuMU94B.js","assets/estadisticas-jhRLuZH_.webp","assets/golf-R9bY6KSa.css","assets/golfStore-DaU6uv0h.js","assets/index-BJ61G7EY.js","assets/index-Dp4litj5.css","assets/inicio-BU9e4D_r.webp","assets/ligas-Bo-f7axE.webp","assets/mensajesStore-Dznf0H1w.js","assets/modo-CfoFfopH.js","assets/momentosStore-CcsJZCj9.js","assets/partida-BsbdI1Bn.js","assets/partidasStore-DXGzqx9q.js","assets/pena-BkypTOtU.webp","assets/perfil-BvlVsUqe.js","assets/pinia-DebJUZXO.js","assets/piques-BoSiY9Q1.js","assets/preload-helper-BrnjTagj.js","assets/recorrido-B5ajUgoH.js","assets/reparto-w7z58BCw.js","assets/rolldown-runtime-lhHHWwHU.js","assets/runtime-core.esm-bundler-D7QqUhly.js","assets/servidorFalso-CcLZEAZv.js","assets/supabase-FwAd5LiP.js","assets/tiros-DeUF2YQh.js","assets/ubicacion-Cfdlru40.js","assets/yo-D36TBKFA.webp"]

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
