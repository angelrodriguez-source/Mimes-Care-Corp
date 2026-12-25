/** ubicacion.ts — Donde esta el movil. Lo que se lee aqui no sale del movil. */
import type { Punto } from '../logica/tipos'

export interface Lectura {
  punto: Punto
  /** Margen de error, en metros */
  precision: number
}

const OPCIONES: PositionOptions = { enableHighAccuracy: true, maximumAge: 5_000 }
const lecturaDe = (p: GeolocationPosition): Lectura => ({ punto: [p.coords.latitude, p.coords.longitude], precision: p.coords.accuracy })

/** Si el movil ya dio permiso de ubicacion a esta web: se puede mirar sin molestar */
export async function ubicacionPermitida(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'
  } catch {
    return false
  }
}

/** Donde esta el movil, o null si no se puede o no se quiere. La primera vez pregunta el navegador */
export function pedirUbicacion(limiteMs = 12_000): Promise<Punto | null> {
  return new Promise((resolver) => {
    if (!('geolocation' in navigator)) return resolver(null)
    navigator.geolocation.getCurrentPosition(
      p => resolver(lecturaDe(p).punto),
      () => resolver(null),
      { ...OPCIONES, timeout: limiteMs, maximumAge: 60_000 },
    )
  })
}

/**
 * Sigue al movil mientras se mueve. Avisa con cada lectura, y con null si no
 * hay permiso o no hay forma. Devuelve como dejar de seguirlo.
 */
export function seguirUbicacion(alCambiar: (lectura: Lectura | null) => void): () => void {
  if (!('geolocation' in navigator)) {
    alCambiar(null)
    return () => {}
  }
  const id = navigator.geolocation.watchPosition(
    p => alCambiar(lecturaDe(p)),
    // Solo la falta de permiso apaga: perder la senal un momento no es motivo
    (e) => { if (e.code === e.PERMISSION_DENIED) alCambiar(null) },
    OPCIONES,
  )
  return () => navigator.geolocation.clearWatch(id)
}
