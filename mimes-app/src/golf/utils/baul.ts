/**
 * baul.ts — Un almacen clave-valor en IndexedDB para lo que no cabe en el
 * almacen normal del navegador (las fotos). Si el movil no deja usarlo
 * (navegacion privada), vale la memoria: se pierde al cerrar, pero no falla.
 */
const BASE = 'mimesgolf'
const TABLA = 'baul'

const memoria = new Map<string, unknown>()
let abierta: Promise<IDBDatabase | null> | null = null

function abrir(): Promise<IDBDatabase | null> {
  abierta ??= new Promise((resolver) => {
    try {
      const peticion = indexedDB.open(BASE, 1)
      peticion.onupgradeneeded = () => peticion.result.createObjectStore(TABLA)
      peticion.onsuccess = () => resolver(peticion.result)
      peticion.onerror = () => resolver(null)
      peticion.onblocked = () => resolver(null)
    } catch {
      resolver(null)
    }
  })
  return abierta
}

async function pedir<T>(modo: IDBTransactionMode, hacer: (tabla: IDBObjectStore) => IDBRequest<T>): Promise<{ valor?: T; hecho: boolean }> {
  const base = await abrir()
  if (!base) return { hecho: false }
  return new Promise((resolver) => {
    try {
      const transaccion = base.transaction(TABLA, modo)
      const peticion = hacer(transaccion.objectStore(TABLA))
      transaccion.oncomplete = () => resolver({ valor: peticion.result, hecho: true })
      transaccion.onerror = transaccion.onabort = () => resolver({ hecho: false })
    } catch {
      resolver({ hecho: false })
    }
  })
}

export async function leer<T>(clave: string): Promise<T | undefined> {
  const { valor, hecho } = await pedir<T>('readonly', t => t.get(clave))
  // Lo que no cupo en el disco se quedo en memoria, y es lo ultimo que se guardo
  return memoria.has(clave) || !hecho ? (memoria.get(clave) as T | undefined) : valor
}

export async function guardar(clave: string, valor: unknown): Promise<void> {
  const { hecho } = await pedir('readwrite', t => t.put(valor, clave))
  if (hecho) memoria.delete(clave)
  else memoria.set(clave, valor)
}

export async function quitar(clave: string): Promise<void> {
  memoria.delete(clave)
  await pedir('readwrite', t => t.delete(clave))
}

/** Las claves que empiezan por `prefijo` */
export async function clavesDe(prefijo: string): Promise<string[]> {
  const { valor, hecho } = await pedir('readonly', t => t.getAllKeys(IDBKeyRange.bound(prefijo, `${prefijo}\uffff`)))
  const guardadas = hecho ? (valor ?? []).map(String) : []
  return [...new Set([...guardadas, ...[...memoria.keys()].filter(k => k.startsWith(prefijo))])]
}
