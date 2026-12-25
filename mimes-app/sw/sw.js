/**
 * sw.js — Service Worker del sitio (MimesGolf + Mimes Care Corp)
 *
 * Plantilla: vite.config.ts sustituye __VERSION__ y __PRECACHE__ en cada
 * build. Asi el archivo cambia con cada version (y salta el aviso de
 * actualizar) y MimesGolf queda entero en el movil desde la primera
 * visita, aunque alguna pantalla no se haya abierto nunca con cobertura.
 *
 *  - Navegaciones (HTML): red primero, con limite de tiempo; si no, cache
 *  - Assets con hash de Vite (/assets/): cache primero (son inmutables)
 *  - Resto: red con fallback a cache
 */
const CACHE = 'mimes-__VERSION__'
const PRECACHE = __PRECACHE__
const LIMITE_RED_MS = 4000

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)))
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

  // Navegaciones y demas: red primero, cache si estamos offline. Con mala
  // cobertura la red no falla, se queda colgada: por eso el limite.
  const desdeRed = fetch(request).then((res) => {
    if (res.ok) {
      const copy = res.clone()
      caches.open(CACHE).then((cache) => cache.put(request, copy))
    }
    return res
  })
  const desdeCache = () =>
    caches.match(request, { ignoreSearch: request.mode === 'navigate', ignoreVary: true }).then((hit) => hit ?? caches.match('./'))

  event.respondWith(
    new Promise((resolver, rechazar) => {
      const reloj = setTimeout(() => desdeCache().then((hit) => hit && resolver(hit)), LIMITE_RED_MS)
      desdeRed
        .then(resolver)
        .catch(() => desdeCache().then((hit) => (hit ? resolver(hit) : rechazar(new Error('sin red')))))
        .finally(() => clearTimeout(reloj))
    }),
  )
})
