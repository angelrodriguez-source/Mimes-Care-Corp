/**
 * destino.ts — A que app se queria entrar antes de saltar a Google.
 *
 * El login con Google siempre vuelve a la raiz, y ahi conviven dos apps.
 * Se guarda en localStorage (no en sessionStorage: iOS puede volver en
 * otra pestana), sirve una sola vez y caduca, para que un login cancelado
 * no desvie al siguiente.
 */
export type Destino = 'golf' | 'mimes' | 'estreno'

const CONOCIDOS: unknown[] = ['golf', 'mimes', 'estreno'] satisfies Destino[]

const CLAVE = 'destino-login'
const CADUCA_MS = 10 * 60 * 1000

export function guardarDestino(destino: Destino, ahora = Date.now()) {
  localStorage.setItem(CLAVE, JSON.stringify({ destino, ahora }))
}

/** Devuelve el destino pendiente y lo borra. null si no hay o caduco. */
export function consumirDestino(ahora = Date.now()): Destino | null {
  const crudo = localStorage.getItem(CLAVE)
  localStorage.removeItem(CLAVE)
  if (!crudo) return null
  try {
    const guardado = JSON.parse(crudo)
    const vigente = ahora - guardado.ahora < CADUCA_MS
    const conocido = CONOCIDOS.includes(guardado.destino)
    return vigente && conocido ? guardado.destino : null
  } catch {
    return null
  }
}
