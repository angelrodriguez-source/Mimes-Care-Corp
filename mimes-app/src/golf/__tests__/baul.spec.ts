import { describe, expect, it, vi } from 'vitest'

// Un IndexedDB que abre y lee, pero no deja escribir: el movil sin sitio aborta la transaccion
const disco = new Map<string, unknown>([['vieja', 'en disco']])
const sitio = { hay: false }
function transaccion() {
  const tx: { oncomplete?: () => void; onabort?: () => void; objectStore?: () => object } = {}
  const acabar = (bien = true) => queueMicrotask(() => (bien ? tx.oncomplete : tx.onabort)?.())
  tx.objectStore = () => ({
    get: (k: string) => { acabar(); return { result: disco.get(k) } },
    put: (v: unknown, k: string) => { if (sitio.hay) disco.set(k, v); acabar(sitio.hay); return {} },
    delete: (k: string) => { disco.delete(k); acabar(); return {} },
    getAllKeys: () => { acabar(); return { result: [...disco.keys()] } },
  })
  return tx
}
vi.stubGlobal('IDBKeyRange', { bound: () => null })
vi.stubGlobal('indexedDB', {
  open: () => {
    const peticion: { result: object; onsuccess?: () => void } = { result: { transaction: transaccion } }
    queueMicrotask(() => peticion.onsuccess?.())
    return peticion
  },
})

import * as baul from '../utils/baul'

describe('baul sin sitio en el disco', () => {
  it('lo que no cabe se queda en memoria y se puede leer', async () => {
    await baul.guardar('nueva', 'valor')
    expect(disco.has('nueva')).toBe(false)
    expect(await baul.leer('nueva')).toBe('valor')
    expect(await baul.clavesDe('')).toEqual(expect.arrayContaining(['vieja', 'nueva']))
  })

  it('lo que ya estaba en el disco se sigue leyendo', async () => {
    expect(await baul.leer('vieja')).toBe('en disco')
  })

  it('si se guarda encima de algo del disco y no cabe, vale lo ultimo', async () => {
    await baul.guardar('vieja', 'cambiada')
    expect(await baul.leer('vieja')).toBe('cambiada')
    await baul.quitar('vieja')
    expect(await baul.leer('vieja')).toBeUndefined()
    disco.set('vieja', 'en disco')
  })

  it('cuando vuelve a haber sitio, pasa al disco y deja la memoria', async () => {
    sitio.hay = true
    await baul.guardar('nueva', 'otro valor')
    expect(disco.get('nueva')).toBe('otro valor')
    await baul.quitar('nueva')
    expect(await baul.leer('nueva')).toBeUndefined()
  })
})
