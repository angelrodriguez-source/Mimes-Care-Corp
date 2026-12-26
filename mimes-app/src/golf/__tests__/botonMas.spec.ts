import { beforeEach, describe, expect, it, vi } from 'vitest'

const guardado = vi.hoisted(() => new Map<string, string>())
vi.mock('../guia/modo', () => ({
  almacen: { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v), removeItem: (k: string) => void guardado.delete(k) },
}))

import { guardarSitio, leerSitio, mover, sitioEn, SITIO_DE_SERIE } from '../utils/botonMas'

const HUECO = { left: 40, top: 60, width: 300, height: 500 }

describe('el sitio del (+) flotante', () => {
  beforeEach(() => guardado.clear())

  it('de serie esta abajo a la derecha', () => {
    expect(leerSitio()).toEqual(SITIO_DE_SERIE)
    expect(SITIO_DE_SERIE).toEqual({ x: 1, y: 1 })
  })

  it('un punto de la pantalla se guarda como proporcion del hueco', () => {
    expect(sitioEn({ x: 40, y: 60 }, HUECO)).toEqual({ x: 0, y: 0 })
    expect(sitioEn({ x: 190, y: 310 }, HUECO)).toEqual({ x: 0.5, y: 0.5 })
    expect(sitioEn({ x: 340, y: 560 }, HUECO)).toEqual({ x: 1, y: 1 })
  })

  it('arrastrarlo fuera lo deja en el borde, no fuera de la pantalla', () => {
    expect(sitioEn({ x: -500, y: 9999 }, HUECO)).toEqual({ x: 0, y: 1 })
    expect(sitioEn({ x: 9999, y: -500 }, HUECO)).toEqual({ x: 1, y: 0 })
  })

  it('con un hueco sin medida (pantalla aun sin pintar) se queda en su sitio de serie', () => {
    expect(sitioEn({ x: 10, y: 10 }, { left: 0, top: 0, width: 0, height: 0 })).toEqual(SITIO_DE_SERIE)
  })

  it('el teclado lo mueve sin sacarlo', () => {
    expect(mover({ x: 0.5, y: 0.5 }, -0.05, 0.05)).toEqual({ x: 0.45, y: 0.55 })
    expect(mover({ x: 0.98, y: 0.01 }, 0.05, -0.05)).toEqual({ x: 1, y: 0 })
  })

  it('se queda donde se dejo', () => {
    guardarSitio({ x: 0.1, y: 0.25 })
    expect(leerSitio()).toEqual({ x: 0.1, y: 0.25 })
  })

  it('el caddy tiene su sitio aparte: de serie abajo a la izquierda, y mover uno no mueve el otro', () => {
    expect(leerSitio('caddy')).toEqual({ x: 0, y: 1 })
    guardarSitio({ x: 0.3, y: 0.4 }, 'caddy')
    guardarSitio({ x: 0.9, y: 0.2 }, 'mas')
    expect(leerSitio('caddy')).toEqual({ x: 0.3, y: 0.4 })
    expect(leerSitio('mas')).toEqual({ x: 0.9, y: 0.2 })
    expect(leerSitio()).toEqual({ x: 0.9, y: 0.2 })
  })

  it('lo guardado que no se entiende no lo descoloca', () => {
    for (const malo of ['no es json', '{"x":"a","y":1}', '{"x":null}', '[]', 'null', '{"x":1e999,"y":0}']) {
      guardado.set('mimesgolf-mas', malo)
      expect(leerSitio(), malo).toEqual(SITIO_DE_SERIE)
    }
    guardado.set('mimesgolf-mas', '{"x":7,"y":-3}')
    expect(leerSitio()).toEqual({ x: 1, y: 0 })
  })
})
