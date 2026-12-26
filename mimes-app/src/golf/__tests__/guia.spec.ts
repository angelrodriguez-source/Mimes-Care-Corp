import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { CAPITULOS, marcasDe } from '../guia/contenido'

const pasos = CAPITULOS.flatMap(c => c.pasos)
const captura = (imagen: string) => fileURLToPath(new URL(`../../../public/guia/${imagen}.webp`, import.meta.url))

describe('la guia de uso', () => {
  it('cada paso tiene su captura', () => {
    expect(pasos.filter(p => !existsSync(captura(p.imagen))).map(p => p.imagen)).toEqual([])
  })

  it('cada numero de una captura tiene su explicacion, y al reves', () => {
    const descuadrados = pasos.filter((p) => {
      const numeros = marcasDe(p.imagen).map(m => m.n)
      return numeros.join() !== (p.marcas ?? []).map((_, i) => i + 1).join()
    })
    expect(descuadrados.map(p => p.imagen)).toEqual([])
  })

  it('las marcas caen dentro de la captura', () => {
    const fuera = pasos.flatMap(p => marcasDe(p.imagen).filter(m => m.x < 0 || m.x > 100 || m.y < 0 || m.y > 100).map(() => p.imagen))
    expect(fuera).toEqual([])
  })

  it('no se repiten capitulos ni capturas', () => {
    const repetidos = (lista: string[]) => lista.filter((x, i) => lista.indexOf(x) !== i)
    expect([repetidos(CAPITULOS.map(c => c.id)), repetidos(pasos.map(p => p.imagen))]).toEqual([[], []])
  })
})
