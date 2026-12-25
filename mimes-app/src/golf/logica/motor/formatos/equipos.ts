/**
 * equipos.ts — Parejas y equipos en los que cada uno juega su bola y cuentan
 * las mejores: mejor bola, mejores bolas, cha cha cha, irish rumble, bruto
 * mas neto, shamble y Vegas.
 */
import { conSigno } from '../../texto'
import type { Hoyo } from '../../tipos'
import {
  clasificacion, conMas, conMenos, conPuestos, plural, type Celda, type Ctx, type Fila, type Formato, type Lado, type Opcion, type ResultadoJuego,
} from '../nucleo'
import { DESEMPATE, diferencia, modoDe, MODO_BANDO, MODO_EQUIPO, SIN_RECOMENDACION, TABLAS } from './comun'
import { comoPartido, mejorBola, sinRivales } from './duelos'
import { distancia } from './individuales'

const regular = TABLAS.regular!.tabla
const todas = (celdas: (Celda | null)[]): celdas is Celda[] => celdas.every(Boolean)

/** Cuantas bolas cuentan en un hoyo; nunca mas que el equipo mas pequeno */
type Bolas = (c: Ctx, hoyo: Hoyo, indice: number) => number
const tope = (c: Ctx, n: number) => Math.max(1, Math.min(n, ...c.lados.map(l => l.miembros.length)))

/**
 * Lo que aporta un equipo en un hoyo contando sus N mejores bolas. No hay
 * resultado hasta que acaban todos.
 */
function mejores(c: Ctx, lado: Lado, h: Hoyo, n: number, porGolpes: boolean): number | null {
  const celdas = lado.miembros.map(id => c.celda(id, h))
  if (!todas(celdas)) return null
  if (porGolpes) {
    const sobrePar = celdas.map(x => x.neto - h.par).sort((a, b) => a - b)
    return -sobrePar.slice(0, n).reduce((a, b) => a + b, 0)
  }
  const puntos = celdas.map(x => (x.raya ? 0 : regular(x.neto - h.par))).sort((a, b) => b - a)
  return puntos.slice(0, n).reduce((a, b) => a + b, 0)
}

function porBolas(c: Ctx, bolas: Bolas, nota?: (n: number) => string): ResultadoJuego {
  const porGolpes = c.op('modo') === 'golpes'
  return clasificacion(c, {
    unidad: porGolpes ? 'neto' : 'puntos',
    valor: (lado, h, i) => mejores(c, lado, h, tope(c, bolas(c, h, i)), porGolpes),
    marcador: t => (porGolpes ? conSigno(-t.total) : conMenos(t.total)),
    detalle: t => `${t.jugados} ${t.jugados === 1 ? 'hoyo' : 'hoyos'}`,
    enHoyo: v => (porGolpes ? conSigno(-v) : conMenos(v)),
    notaHoyo: nota && (h => nota(tope(c, bolas(c, h, c.hoyos.indexOf(h))))),
    siguiente: (orden) => {
      const n = tope(c, bolas(c, c.proximo!, c.partida.hoyos.indexOf(c.proximo!)))
      const cuentan = nota ? `${nota(n)}. ` : ''
      return cuentan + (distancia(porGolpes ? 'golpe' : 'punto')(orden) ?? '')
    },
  })
}

const cuentan = (n: number) => (n === 1 ? 'Cuenta 1 bola' : `Cuentan ${n} bolas`)

const WHS_BOLAS = 'WHS: con equipos de cuatro, 75 % si cuenta 1 bola, 85 % si cuentan 2 y 100 % si cuentan 3 o 4. Por parejas, 85 % si cuenta la mejor. Si cuentan todas, 100 %.'
/** Porcentaje segun cuantas bolas cuentan y de cuantos es el equipo mas grande */
function pctPorBolas(bolas: number, bandos: string[][]): number {
  const tam = Math.max(2, ...bandos.map(b => b.length))
  if (bolas >= tam || bolas >= 3) return 100
  if (tam === 2) return 85
  return bolas <= 1 ? 75 : 85
}

const BANDOS_PAREJAS = { n: [2, 6] as [number, number], tam: [2, 2] as [number, number] }
const BANDOS_EQUIPOS = { n: [1, 6] as [number, number], tam: [2, 6] as [number, number] }

// ------------------------------------------------------------

export const mejorbola: Formato = {
  id: 'mejorbola', nombre: 'Mejor bola', familia: 'parejas',
  mecanica: 'Cada uno juega su bola y cuenta la mejor',
  reglas: 'Por parejas: cada jugador juega su bola y en cada hoyo cuenta el mejor resultado neto de los dos. Por puntos o golpes gana la pareja con mejor total; en match play, la que gana más hoyos.',
  jugadores: [4, 12],
  bandos: BANDOS_PAREJAS,
  opciones: [MODO_BANDO, DESEMPATE],
  ventaja: {
    modo: juego => (modoDe(juego, 'stableford') === 'match' ? 'diferencia' : 'pleno'),
    pct: juego => (modoDe(juego, 'stableford') === 'match' ? 90 : 85),
    explica: 'El WHS recomienda el 85 % en mejor bola por golpes o Stableford y el 90 % en match play.',
  },
  calcular: c => (c.op('modo') === 'match'
    ? (c.lados.length === 2 ? comoPartido(c, mejorBola(c)) : sinRivales(c))
    : porBolas(c, () => 1)),
}

const OPCION_BOLAS = (defecto: number): Opcion => ({
  clave: 'bolas', nombre: 'Bolas que cuentan en cada hoyo', defecto,
  valores: [1, 2, 3, 4].map(n => ({ valor: n, texto: n === 1 ? 'La mejor' : `Las ${n} mejores` })),
})

export const mejoresbolas: Formato = {
  id: 'mejoresbolas', nombre: 'Mejores bolas', familia: 'equipos',
  mecanica: 'Cuentan las 1, 2, 3 o 4 mejores del hoyo',
  reglas: 'Por equipos: cada uno juega su bola y en cada hoyo se suman los mejores resultados netos del equipo, tantos como se haya acordado. Si un equipo tiene menos jugadores, cuentan las mismas bolas para todos.',
  jugadores: [2, 24],
  bandos: BANDOS_EQUIPOS,
  opciones: [OPCION_BOLAS(2), MODO_EQUIPO, DESEMPATE],
  ventaja: { modo: 'pleno', pct: (juego, bandos) => pctPorBolas(Number(juego.opciones?.bolas ?? 2), bandos), explica: WHS_BOLAS },
  calcular: c => porBolas(c, () => Number(c.op('bolas'))),
}

export const shamble: Formato = {
  id: 'shamble', nombre: 'Shamble', familia: 'equipos',
  mecanica: 'Se elige la mejor salida y cada uno termina con su bola',
  reglas: 'Todos salen, se elige la mejor salida y desde ahí cada uno juega su propia bola hasta embocar. En cada hoyo cuentan los mejores resultados netos del equipo.',
  jugadores: [2, 24],
  bandos: BANDOS_EQUIPOS,
  opciones: [OPCION_BOLAS(1), MODO_EQUIPO, DESEMPATE],
  ventaja: { modo: 'pleno', pct: (juego, bandos) => pctPorBolas(Number(juego.opciones?.bolas ?? 1), bandos), explica: `Se usa lo mismo que en mejores bolas. ${WHS_BOLAS}` },
  calcular: c => porBolas(c, () => Number(c.op('bolas'))),
}

export const chachacha: Formato = {
  id: 'chachacha', nombre: 'Cha Cha Cha', familia: 'equipos',
  mecanica: 'Cuentan 1, 2 y 3 bolas en hoyos sucesivos, y vuelta a empezar',
  reglas: 'Por equipos. En el primer hoyo cuenta la mejor bola, en el segundo las dos mejores, en el tercero las tres mejores, y se repite el ciclo hasta el final.',
  jugadores: [3, 24],
  bandos: { n: [1, 6], tam: [3, 6] },
  opciones: [MODO_EQUIPO, DESEMPATE],
  ventaja: { modo: 'pleno', pct: () => 85, explica: 'Sin recomendación oficial: se usa el 85 % de las dos mejores bolas, el caso intermedio.' },
  calcular: c => porBolas(c, (_c, _h, i) => (i % 3) + 1, cuentan),
}

export const irishrumble: Formato = {
  id: 'irishrumble', nombre: 'Irish Rumble', familia: 'equipos',
  mecanica: 'Cuentan cada vez más bolas según avanza la vuelta',
  reglas: 'Por equipos de cuatro. En los seis primeros hoyos cuenta la mejor bola; del 7 al 11, las dos mejores; del 12 al 17, las tres mejores; y en el último, todas.',
  jugadores: [3, 24],
  bandos: { n: [1, 6], tam: [3, 6] },
  opciones: [MODO_EQUIPO, DESEMPATE],
  ventaja: { modo: 'pleno', pct: () => 85, explica: 'Sin recomendación oficial: se usa el 85 % de las dos mejores bolas, el caso intermedio.' },
  calcular: c => porBolas(c, (ctx, _h, i) => {
    // El ultimo hoyo cuentan todas, se juegue la vuelta que se juegue
    const total = ctx.partida.hoyos.length
    if (i === total - 1) return 4
    const avance = i / total
    return avance < 6 / 18 ? 1 : avance < 11 / 18 ? 2 : 3
  }, cuentan),
}

export const brutoneto: Formato = {
  id: 'brutoneto', nombre: 'Bruto más neto', familia: 'equipos',
  mecanica: 'Se suman el mejor bruto y el mejor neto del equipo',
  reglas: 'Por equipos. En cada hoyo se suma el mejor resultado bruto del equipo y el mejor neto, que pueden ser del mismo jugador.',
  jugadores: [2, 24],
  bandos: BANDOS_EQUIPOS,
  opciones: [MODO_EQUIPO, DESEMPATE],
  ventaja: { modo: 'pleno', pct: () => 85, explica: 'Sin recomendación oficial: se usa el 85 %, como cuando cuentan dos bolas.' },
  calcular: (c) => {
    const porGolpes = c.op('modo') === 'golpes'
    return clasificacion(c, {
      unidad: porGolpes ? 'golpes' : 'puntos',
      valor: (lado, h) => {
        const celdas = lado.miembros.map(id => c.celda(id, h))
        if (!todas(celdas)) return null
        // Una raya ya vale doble bogey neto, tambien en bruto
        const brutos = celdas.map(x => (x.raya ? Math.max(2, x.bruto - h.par) : x.bruto - h.par))
        const netos = celdas.map(x => x.neto - h.par)
        return porGolpes
          ? -(Math.min(...brutos) + Math.min(...netos))
          : regular(Math.min(...brutos)) + regular(Math.min(...netos))
      },
      marcador: t => (porGolpes ? conSigno(-t.total) : conMenos(t.total)),
      detalle: t => `${t.jugados} ${t.jugados === 1 ? 'hoyo' : 'hoyos'}`,
      enHoyo: v => (porGolpes ? conSigno(-v) : conMenos(v)),
      siguiente: distancia(porGolpes ? 'golpe' : 'punto'),
    })
  },
}

export const vegas: Formato = {
  id: 'vegas', nombre: 'Vegas', familia: 'parejas',
  mecanica: 'Los dos resultados forman un número: 4 y 5 son 45; cuenta la diferencia',
  reglas: 'Dos parejas. Los dos resultados netos de cada pareja forman un número con el menor delante: 4 y 5 son 45. La diferencia entre los números de las dos parejas son los puntos del hoyo. Con un 10 o más, ese resultado va delante.',
  jugadores: [4, 4],
  bandos: { n: [2, 2], tam: [2, 2] },
  opciones: [
    {
      clave: 'giro', nombre: 'Birdie de una pareja', defecto: false,
      valores: [{ valor: false, texto: 'No cambia nada' }, { valor: true, texto: 'Da la vuelta al número de la otra (45 pasa a 54)' }],
    },
  ],
  ventaja: diferencia(100, SIN_RECOMENDACION),
  calcular: (c) => {
    const [a, b] = c.lados
    if (!a || !b) return sinRivales(c)
    const saldo = new Map([[a.id, 0], [b.id, 0]])
    const hoyos: Record<number, string> = {}
    for (const h of c.cerrados) {
      const numero = (lado: Lado, girado: boolean) => {
        // Un neto de cero o menos cuenta como 1: el numero se forma con cifras
        const [menor, mayor] = lado.miembros.map(id => Math.max(1, c.celda(id, h)!.neto)).sort((x, y) => x - y) as [number, number]
        // Se escriben uno detras de otro: 4 y 5 son 45; 10 y 11, 1110
        return Number(mayor >= 10 || girado ? `${mayor}${menor}` : `${menor}${mayor}`)
      }
      const birdie = (lado: Lado) => lado.miembros.some((id) => {
        const celda = c.celda(id, h)
        return !!celda && !celda.raya && celda.bruto < h.par
      })
      const giro = !!c.op('giro') && birdie(a) !== birdie(b)
      const [na, nb] = [numero(a, giro && birdie(b)), numero(b, giro && birdie(a))]
      saldo.set(a.id, saldo.get(a.id)! + nb - na)
      saldo.set(b.id, saldo.get(b.id)! + na - nb)
      hoyos[h.n] = na === nb ? `${na} contra ${nb}: empate` : `${na} contra ${nb}: ${Math.abs(na - nb)} para ${c.nombre(na < nb ? a : b)}`
    }
    const empezado = c.cerrados.length > 0
    const filas: Fila[] = conPuestos([a, b], (x, y) => saldo.get(y.id)! - saldo.get(x.id)!).map(l => ({
      id: l.id, miembros: l.miembros, puesto: empezado ? l.puesto : null,
      marcador: empezado ? conMas(saldo.get(l.id)!) : '–', detalle: empezado ? '' : 'Sin empezar', saldo: saldo.get(l.id)!,
    }))
    const dif = saldo.get(a.id)!
    return {
      filas, unidad: 'puntos', hoyos,
      estado: !empezado ? 'Sin empezar' : !dif ? 'Van igualados' : `${c.terminado ? 'Ganan' : 'Van ganando'} ${c.nombre(dif > 0 ? a : b)} por ${Math.abs(dif)}`,
      siguiente: c.proximo ? (dif ? `${c.nombre(dif > 0 ? a : b)} van ${plural(Math.abs(dif), 'punto')} por delante.` : 'Van igualados.') : null,
      pendiente: null, terminado: c.terminado,
    }
  },
}
