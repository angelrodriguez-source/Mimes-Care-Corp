/**
 * avisos.ts — Notificaciones push de mensajes nuevos en este navegador.
 *
 * El aviso que llega no trae contenido: solo despierta al service worker
 * (`sw/sw.js`), que pregunta al servidor que hay sin leer. Para eso, que
 * ocurre sin sesion, usa una «llave» que se le deja aqui guardada: un
 * secreto que solo conocen este navegador y el servidor.
 */
import * as servicio from '../services/golfService'

/** Como estan los avisos en este navegador */
export type Avisos =
  | 'sin-soporte' // el navegador no sabe
  | 'instalar' // iPhone: solo con la app en la pantalla de inicio
  | 'bloqueado' // el usuario dijo que no; se cambia en los ajustes del navegador
  | 'sin-clave' // el servidor aun no esta listo para enviarlos
  | 'apagado'
  | 'encendido'

/** La etiqueta de nuestras notificaciones: hay una sola, que se va renovando */
export const ETIQUETA = 'mensajes'

// ---------- La llave que lee el service worker ----------

interface Llave {
  secreto: string
  /** De quien es, para no dejarsela puesta a otra cuenta en el mismo navegador */
  jugador: string
  url: string
  clave: string
}

/** Lo que se espera al servidor al apagar los avisos; cerrar sesion no se queda colgado */
const ESPERA_BAJA_MS = 3000
/** Lo que se espera a que el service worker este en marcha (recien abierta la app aun se esta instalando) */
const ESPERA_SW_MS = 5000
const tras = (ms: number) => new Promise<null>(r => setTimeout(() => r(null), ms))

const BD = 'mimesgolf-avisos'
const ALMACEN = 'datos'
const LLAVE = 'llave'

function conAlmacen<T>(modo: IDBTransactionMode, hacer: (almacen: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((resolve) => {
    const abrir = indexedDB.open(BD, 1)
    abrir.onupgradeneeded = () => abrir.result.createObjectStore(ALMACEN)
    abrir.onerror = () => resolve(null)
    abrir.onsuccess = () => {
      try {
        const pedido = hacer(abrir.result.transaction(ALMACEN, modo).objectStore(ALMACEN))
        pedido.onsuccess = () => resolve(pedido.result ?? null)
        pedido.onerror = () => resolve(null)
      } catch {
        resolve(null)
      }
    }
  })
}
const leerLlave = () => conAlmacen<Llave | undefined>('readonly', a => a.get(LLAVE))
const guardarLlave = (llave: Llave) => conAlmacen('readwrite', a => a.put(llave, LLAVE))
const borrarLlave = () => conAlmacen('readwrite', a => a.delete(LLAVE))

// ---------- El navegador ----------

const sabe = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
/** En iPhone y iPad solo hay avisos con la app puesta en la pantalla de inicio */
const esIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)

const registro = async () => (sabe() ? (await navigator.serviceWorker.getRegistration()) ?? null : null)
/** El registro con su service worker ya en marcha: sin el no hay a quien suscribir */
const registroListo = async () => (sabe() ? Promise.race([navigator.serviceWorker.ready, tras(ESPERA_SW_MS)]) : null)
const suscripcion = async () => (await registro())?.pushManager.getSubscription() ?? null

const aBase64 = (bytes: ArrayBuffer | null) =>
  (bytes ? btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : null)
const deBase64 = (texto: string) => Uint8Array.from(atob(texto.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const secretoNuevo = () => aBase64(crypto.getRandomValues(new Uint8Array(32)).buffer)!

/** La suscripcion se hizo con la clave que hoy tiene el servidor */
const conClave = (s: PushSubscription, clave: string) => aBase64(s.options.applicationServerKey) === clave

/** Apunta la suscripcion en el servidor y deja la llave para el service worker */
async function apuntar(s: PushSubscription, jugador: string, soloMios: boolean): Promise<servicio.Fallo | null> {
  const guardada = await leerLlave()
  const llave: Llave = { secreto: guardada?.jugador === jugador ? guardada.secreto : secretoNuevo(), jugador, ...servicio.accesoAvisos() }
  await guardarLlave(llave)
  const { fallo } = await servicio.suscribirAvisos({
    endpoint: s.endpoint, secreto: llave.secreto, p256dh: aBase64(s.getKey('p256dh')), auth: aBase64(s.getKey('auth')), soloMios,
  })
  return fallo
}

async function soltar(s: PushSubscription | null) {
  await s?.unsubscribe().catch(() => false)
  await borrarLlave()
}

// ---------- Lo que usa la app ----------

export interface EstadoAvisos {
  avisos: Avisos
  soloMios: boolean
}

/** Como estan los avisos en este navegador para quien ha entrado */
export async function mirar(): Promise<EstadoAvisos> {
  const apagado = (avisos: Avisos): EstadoAvisos => ({ avisos, soloMios: false })
  if (!sabe()) return apagado(esIos() ? 'instalar' : 'sin-soporte')
  if (Notification.permission === 'denied') return apagado('bloqueado')
  const s = await suscripcion()
  const { datos } = await servicio.avisos(s?.endpoint ?? null)
  if (datos && !datos.clave) return apagado('sin-clave')
  if (!s || Notification.permission !== 'granted') return apagado('apagado')
  // Sin cobertura no se sabe lo que dice el servidor: vale lo que hay en el navegador
  return datos && !datos.activo ? apagado('apagado') : { avisos: 'encendido', soloMios: datos?.soloMios ?? false }
}

/**
 * Enciende los avisos. Hay que llamarla desde un toque del usuario: el
 * permiso se pide lo primero, antes de cualquier espera, o el navegador no lo enseña.
 */
export async function encender(jugador: string, soloMios: boolean): Promise<{ avisos: Avisos; fallo?: servicio.Fallo }> {
  if (!sabe()) return { avisos: esIos() ? 'instalar' : 'sin-soporte' }
  if (await Notification.requestPermission() !== 'granted') return { avisos: Notification.permission === 'denied' ? 'bloqueado' : 'apagado' }
  const reg = await registroListo()
  if (!reg) return { avisos: 'sin-soporte' }
  const { datos, fallo } = await servicio.avisos(null)
  if (fallo) return { avisos: 'apagado', fallo }
  if (!datos.clave) return { avisos: 'sin-clave' }

  let s = await reg.pushManager.getSubscription()
  if (s && !conClave(s, datos.clave)) {
    await s.unsubscribe().catch(() => false)
    s = null
  }
  try {
    s ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64(datos.clave) })
  } catch {
    return { avisos: Notification.permission === 'denied' ? 'bloqueado' : 'sin-soporte' }
  }
  const mal = await apuntar(s, jugador, soloMios)
  return mal ? { avisos: 'apagado', fallo: mal } : { avisos: 'encendido' }
}

/** Cambia que avisos quiere este navegador, sin volver a pedir permiso */
export async function ajustar(jugador: string, soloMios: boolean): Promise<servicio.Fallo | null> {
  const s = await suscripcion()
  return s ? apuntar(s, jugador, soloMios) : null
}

/**
 * Apaga los avisos de este navegador. Tambien al cerrar sesion, desde cualquiera
 * de las dos apps: el siguiente que entre no hereda los de otro.
 */
export async function apagar(): Promise<void> {
  if (!sabe()) return
  const s = await suscripcion().catch(() => null)
  // Sin cobertura no se espera al servidor: el navegador se da de baja igual y la direccion muere sola
  if (s) await Promise.race([servicio.quitarAvisos(s.endpoint), tras(ESPERA_BAJA_MS)])
  await soltar(s)
}

/**
 * La sesion se ha ido sin pasar por «Cerrar sesion» (caducada, o cerrada en otra
 * pestaña): ya no se puede avisar al servidor, pero este navegador deja de recibir.
 */
export async function soltarAqui(): Promise<void> {
  if (sabe()) await soltar(await suscripcion().catch(() => null))
}

/** Pide un aviso de prueba para este navegador. Devuelve si el servidor lo ha mandado */
export async function probar(): Promise<boolean> {
  const s = await suscripcion()
  return !!s && (await servicio.probarAviso(s.endpoint)).datos === true
}

/**
 * Al abrir la app: deja la suscripcion de este navegador como debe. Si es de
 * otra cuenta, se quita; si el servidor la ha perdido o ha cambiado de clave, se rehace.
 */
export async function repasar(jugador: string): Promise<void> {
  if (!sabe() || Notification.permission !== 'granted') return
  const reg = await registro()
  const s = await reg?.pushManager.getSubscription()
  if (!reg || !s) return
  const llave = await leerLlave()
  if (llave?.jugador !== jugador) return soltar(s)
  const { datos } = await servicio.avisos(s.endpoint)
  if (!datos?.clave) return
  if (!conClave(s, datos.clave)) {
    await s.unsubscribe().catch(() => false)
    const nueva = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64(datos.clave) }).catch(() => null)
    if (nueva) await apuntar(nueva, jugador, datos.soloMios)
    else await borrarLlave()
  } else if (!datos.activo) {
    await apuntar(s, jugador, false)
  }
}

/** Leido lo que habia: fuera las notificaciones, y el numero del icono al dia */
export async function recoger(sinLeer: number): Promise<void> {
  if (!sabe()) return
  if (sinLeer === 0) (await registro())?.getNotifications({ tag: ETIQUETA }).then(lista => lista.forEach(n => n.close())).catch(() => {})
  const icono = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
  void (sinLeer ? icono.setAppBadge?.(sinLeer) : icono.clearAppBadge?.())?.catch(() => {})
}

/** El service worker cuenta a la app abierta que hay mensajes (tocar un aviso lo atiende el router) */
export function escuchar(alLlegar: () => void): () => void {
  if (!('serviceWorker' in navigator)) return () => {}
  const oir = (e: MessageEvent) => {
    if (e.data === 'MENSAJES') alLlegar()
  }
  navigator.serviceWorker.addEventListener('message', oir)
  return () => navigator.serviceWorker.removeEventListener('message', oir)
}
