import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { COLOR_BARRA, comoTema, modoDe, TEMA_DE_SERIE } from '../utils/tema'

const GOLF = join(__dirname, '..')

describe('modo claro y modo oscuro', () => {
  it('lo elegido manda; «Como el móvil» sigue al movil', () => {
    expect(modoDe('claro', true)).toBe('claro')
    expect(modoDe('oscuro', false)).toBe('oscuro')
    expect(modoDe('auto', true)).toBe('oscuro')
    expect(modoDe('auto', false)).toBe('claro')
  })

  it('lo guardado que no se entiende es el de serie', () => {
    for (const raro of [null, '', 'negro', 3, undefined]) expect(comoTema(raro)).toBe(TEMA_DE_SERIE)
    expect(comoTema('oscuro')).toBe('oscuro')
    expect(comoTema('auto')).toBe('auto')
  })

  it('la barra del sistema lleva el cielo de cada modo', () => {
    const css = readFileSync(join(GOLF, 'golf.css'), 'utf8')
    const [claro, oscuro] = css.split("html[data-tema='oscuro'] body.es-golf")
    expect(claro).toContain(`--g-cielo: ${COLOR_BARRA.claro};`)
    expect(oscuro).toContain(`--g-cielo: ${COLOR_BARRA.oscuro};`)
  })

  // Un color escrito a mano en una vista se ve bien en un modo y mal en el otro:
  // los colores viven en golf.css, con su valor de dia y su valor de noche.
  it('ninguna vista escribe colores: todas usan las variables de golf.css', () => {
    // El visor de fotos es negro siempre, como cualquier visor
    const SIEMPRE_IGUAL = ['VisorMomento.vue']
    const sueltos: string[] = []
    for (const carpeta of ['components', 'views']) {
      for (const archivo of readdirSync(join(GOLF, carpeta))) {
        if (!archivo.endsWith('.vue') || SIEMPRE_IGUAL.includes(archivo)) continue
        const estilos = readFileSync(join(GOLF, carpeta, archivo), 'utf8').match(/<style[^>]*>[\s\S]*?<\/style>/g) ?? []
        for (const color of estilos.join('\n').match(/#[0-9a-fA-F]{3,8}\b/g) ?? []) sueltos.push(`${archivo}: ${color}`)
      }
    }
    expect(sueltos).toEqual([])
  })
})
