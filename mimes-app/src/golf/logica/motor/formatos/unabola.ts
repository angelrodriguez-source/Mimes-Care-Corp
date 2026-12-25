/**
 * unabola.ts — Formatos en los que el bando juega una sola bola: foursome,
 * greensome, Chapman y toda la familia del scramble. La tarjeta es del bando
 * y su handicap sale de mezclar los de sus miembros.
 */
import { conSigno } from '../../texto'
import { clasificacion, conMenos, lista, multiplicadorDe, type Ctx, type Formato, type Opcion, type Pide } from '../nucleo'
import { DESEMPATE, MODO_BANDO, MODO_EQUIPO, modoDe, puntosDe, TABLAS } from './comun'
import { comoPartido, mejorBola, sinRivales } from './duelos'
import { distancia } from './individuales'

interface DeUnaBola {
  id: string
  nombre: string
  familia: 'parejas' | 'equipos'
  mecanica: string
  reglas: string
  tam: [number, number]
  /** Handicap del bando a partir de los de sus miembros, de menor a mayor */
  bando(hcps: number[]): number
  explica: string
  /** Cada hoyo multiplica sus puntos por 1, 2 o 3 */
  multiplica?: boolean
  pide?: Pide[]
  opciones?: Opcion[]
  detalle?(c: Ctx, id: string): string
}

const hoyosJugados = (n: number) => `${n} ${n === 1 ? 'hoyo' : 'hoyos'}`

function deUnaBola(d: DeUnaBola): Formato {
  const parejas = d.familia === 'parejas'
  return {
    id: d.id, nombre: d.nombre, familia: d.familia, mecanica: d.mecanica, reglas: d.reglas,
    jugadores: [d.tam[0], 24],
    bandos: { n: [1, 8], tam: d.tam },
    unaBola: true,
    pide: d.pide,
    opciones: [...(d.multiplica ? [] : [parejas ? MODO_BANDO : MODO_EQUIPO]), ...(d.opciones ?? []), DESEMPATE],
    ventaja: {
      modo: juego => (!d.multiplica && modoDe(juego, 'stableford') === 'match' ? 'diferencia' : 'pleno'),
      pct: () => 100,
      bando: d.bando,
      explica: d.explica,
    },
    calcular: (c) => {
      const modo = d.multiplica ? 'stableford' : c.op('modo')
      if (modo === 'match') return c.lados.length === 2 ? comoPartido(c, mejorBola(c)) : sinRivales(c)
      const porGolpes = modo === 'golpes'
      const por = (n: number) => (d.multiplica ? multiplicadorDe(c.partida.id, c.juego.id, n) : 1)
      return clasificacion(c, {
        unidad: porGolpes ? 'neto' : 'puntos',
        valor: (lado, h) => {
          const celda = c.celda(lado.id, h)
          if (!celda) return null
          return porGolpes ? -(celda.neto - h.par) : puntosDe(TABLAS.regular!.tabla, celda) * por(h.n)
        },
        marcador: t => (porGolpes ? conSigno(-t.total) : conMenos(t.total)),
        detalle: t => [`Recibe ${c.hcp(t.id)}`, hoyosJugados(t.jugados), d.detalle?.(c, t.id)].filter(Boolean).join(' · '),
        enHoyo: v => (porGolpes ? conSigno(-v) : conMenos(v)),
        notaHoyo: d.multiplica ? h => `Valía ×${por(h.n)}` : undefined,
        siguiente: orden => [
          d.multiplica ? `El hoyo ${c.proximo!.n} vale ×${por(c.proximo!.n)}.` : '',
          distancia(porGolpes ? 'golpes' : 'puntos')(orden) ?? '',
        ].filter(Boolean).join(' ') || null,
      })
    },
  }
}

/** Reparto del WHS para scramble, del handicap mas bajo al mas alto */
const SCRAMBLE: Record<number, number[]> = { 1: [1], 2: [0.35, 0.15], 3: [0.3, 0.2, 0.1], 4: [0.25, 0.2, 0.15, 0.1] }
const scrambleHcp = (hcps: number[]) => {
  const pesos = SCRAMBLE[hcps.length] ?? [...SCRAMBLE[4]!, ...hcps.slice(4).map(() => 0.05)]
  return hcps.reduce((suma, h, i) => suma + h * pesos[i]!, 0)
}
const WHS_SCRAMBLE = 'WHS para scramble, del hándicap más bajo al más alto: 35 % y 15 % con dos jugadores; 30, 20 y 10 % con tres; 25, 20, 15 y 10 % con cuatro.'
const sesentaCuarenta = (hcps: number[]) => (hcps.length < 2 ? hcps[0] ?? 0 : 0.6 * hcps[0]! + 0.4 * hcps[1]!)

export const foursome = deUnaBola({
  id: 'foursome', nombre: 'Foursome', familia: 'parejas', tam: [2, 2],
  mecanica: 'Una bola y golpes alternos; se reparten las salidas pares e impares',
  reglas: 'Cada pareja juega una sola bola, pegando un golpe cada uno. Uno sale en los hoyos impares y el otro en los pares, sin importar quién embocó.',
  bando: hcps => hcps.reduce((a, b) => a + b, 0) / 2,
  explica: 'El WHS recomienda el 50 % de la suma de los dos hándicaps.',
})

export const greensome = deUnaBola({
  id: 'greensome', nombre: 'Greensome', familia: 'parejas', tam: [2, 2],
  mecanica: 'Salen los dos, eligen una bola y alternan',
  reglas: 'Los dos salen en cada hoyo, eligen la mejor salida y siguen con esa bola a golpes alternos: el segundo golpe lo da quien no la pegó.',
  bando: sesentaCuarenta,
  explica: 'El WHS recomienda el 60 % del hándicap más bajo más el 40 % del más alto.',
})

export const chapman = deUnaBola({
  id: 'chapman', nombre: 'Chapman', familia: 'parejas', tam: [2, 2],
  mecanica: 'Salen los dos, cambian de bola en el segundo golpe, eligen una y alternan',
  reglas: 'Los dos salen, cada uno pega el segundo golpe con la bola del compañero y entonces eligen una. Desde ahí alternan golpes hasta embocar.',
  bando: sesentaCuarenta,
  explica: 'El WHS recomienda el 60 % del hándicap más bajo más el 40 % del más alto.',
})

export const scramble2 = deUnaBola({
  id: 'scramble2', nombre: 'Scramble de 2', familia: 'parejas', tam: [2, 2],
  mecanica: 'Ambos pegan desde el mejor golpe',
  reglas: 'Los dos pegan cada golpe, eligen el mejor y vuelven a pegar los dos desde ahí, hasta embocar. Se apunta un solo resultado por pareja.',
  bando: scrambleHcp, explica: WHS_SCRAMBLE,
})

export const scramble = deUnaBola({
  id: 'scramble', nombre: 'Scramble', familia: 'equipos', tam: [2, 6],
  mecanica: 'Todos pegan desde el mejor golpe',
  reglas: 'Todos pegan cada golpe, el equipo elige el mejor y todos vuelven a pegar desde ahí, hasta embocar. Se apunta un solo resultado por equipo.',
  bando: scrambleHcp, explica: WHS_SCRAMBLE,
})

/** Salidas elegidas de cada miembro, segun lo apuntado en la fila del equipo */
function salidasDe(c: Ctx, id: string): Map<string, number> {
  const lado = c.lados.find(l => l.id === id)!
  const cuenta = new Map(lado.miembros.map(m => [m, 0]))
  for (const h of c.hoyos) {
    const de = c.extra(id, h).salidaDe
    if (de && cuenta.has(de)) cuenta.set(de, cuenta.get(de)! + 1)
  }
  return cuenta
}

export const texas = deUnaBola({
  id: 'texas', nombre: 'Texas Scramble', familia: 'equipos', tam: [2, 6],
  mecanica: 'Scramble con un mínimo de salidas de cada jugador',
  reglas: 'Como el scramble, pero hay que usar un mínimo de salidas de cada jugador. La app lleva la cuenta de las que faltan; no completarlas se resuelve entre vosotros.',
  bando: scrambleHcp, explica: WHS_SCRAMBLE,
  pide: ['salida'],
  opciones: [{ clave: 'minSalidas', nombre: 'Salidas mínimas de cada jugador', defecto: 3, min: 1, max: 6 }],
  detalle: (c, id) => {
    const minimo = Number(c.op('minSalidas'))
    const faltan = [...salidasDe(c, id)].filter(([, n]) => n < minimo).map(([m, n]) => `${c.nombre(m)} ${minimo - n}`)
    return faltan.length ? `Salidas que faltan: ${lista(faltan)}` : 'Salidas mínimas cumplidas'
  },
})

export const miami = deUnaBola({
  id: 'miami', nombre: 'Miami', familia: 'equipos', tam: [2, 6],
  mecanica: 'Quien aporta la salida elegida no vuelve a pegar hasta el green',
  reglas: 'Scramble en el que el jugador cuya salida se elige descansa: no pega más hasta que la bola está en green. Así todos tienen que aportar.',
  bando: scrambleHcp, explica: WHS_SCRAMBLE,
})

export const multscramble = deUnaBola({
  id: 'multscramble', nombre: 'Multiplicador Scramble', familia: 'equipos', tam: [2, 6],
  mecanica: 'Scramble en Stableford con multiplicador al azar',
  reglas: 'Scramble por puntos Stableford en el que cada hoyo multiplica sus puntos por 1, 2 o 3. El multiplicador es el mismo para todos y lo sortea la app antes de salir.',
  bando: scrambleHcp, explica: WHS_SCRAMBLE, multiplica: true,
})
