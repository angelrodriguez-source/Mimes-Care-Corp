/**
 * duelos.ts — Partidos hoyo a hoyo entre dos lados: match play, Nassau y
 * Sixes. `partido` lo reutilizan tambien las parejas y los equipos.
 */
import type { Hoyo } from '../../tipos'
import { conMas, esPlural, type Ctx, type Fila, type Formato, type Lado, type ResultadoJuego } from '../nucleo'
import { diferencia, SIN_RECOMENDACION } from './comun'

/** El mejor neto de un lado en un hoyo (su unica bola, o la mejor de sus miembros) */
export type Comp = (lado: Lado, hoyo: Hoyo) => number

export const mejorBola = (c: Ctx): Comp => (lado, h) =>
  Math.min(...(c.unaBola ? [lado.id] : lado.miembros).map(id => c.celda(id, h)?.comp ?? Infinity))

export interface Partido {
  /** Hoyos de ventaja del lado A (negativo si va por detras) */
  dif: number
  jugados: number
  /** Hoyos que quedaban al decidirse o que quedan ahora */
  quedan: number
  decidido: boolean
  /** "3 y 2", "1 arriba", "Empate" */
  resultado: string
  /** 1 gana A, -1 gana B, 0 empate o sin acabar */
  ganador: number
  hoyos: Record<number, string>
  /** Ventaja de A despues de cada hoyo jugado, por numero de hoyo */
  trayecto: Map<number, number>
}

/**
 * Juega un partido sobre unos hoyos (todos los del tramo, tambien los que
 * el final a ciegas oculta: esos siguen por jugar). Se para cuando ya no se
 * puede remontar.
 */
export function partido(c: Ctx, a: Lado, b: Lado, hoyos: Hoyo[], comp: Comp): Partido {
  const p: Partido = { dif: 0, jugados: 0, quedan: hoyos.length, decidido: false, resultado: '', ganador: 0, hoyos: {}, trayecto: new Map() }
  for (const h of hoyos) {
    if (!c.hoyos.includes(h) || !c.cerrado(h)) continue
    if (p.decidido) break
    const [ca, cb] = [comp(a, h), comp(b, h)]
    const signo = ca === cb ? 0 : ca < cb ? 1 : -1
    p.dif += signo
    p.jugados++
    p.quedan--
    p.trayecto.set(h.n, p.dif)
    const marcha = p.dif ? `${c.nombre(p.dif > 0 ? a : b)} ${Math.abs(p.dif)} arriba` : 'igualados'
    const ganador = signo > 0 ? a : b
    p.hoyos[h.n] = signo ? `Lo ${esPlural(ganador) ? 'ganan' : 'gana'} ${c.nombre(ganador)}: ${marcha}` : `Empatado: ${marcha}`
    if (Math.abs(p.dif) > p.quedan) p.decidido = true
  }
  const acabado = p.decidido || p.quedan === 0 || (c.terminado && p.jugados > 0)
  p.ganador = acabado ? Math.sign(p.dif) : 0
  const ventaja = Math.abs(p.dif)
  if (p.decidido && p.quedan > 0) p.resultado = `${ventaja} y ${p.quedan}`
  else if (!p.jugados) p.resultado = 'Sin empezar'
  else if (!p.dif) p.resultado = acabado ? 'Empate' : 'Igualados'
  else p.resultado = `${ventaja} arriba`
  return p
}

/** Lo que se juega el siguiente hoyo de un partido en marcha */
export function tension(c: Ctx, a: Lado, b: Lado, p: Partido): string | null {
  if (p.decidido || !p.quedan) return null
  const quedan = p.quedan === 1 ? 'queda 1' : `quedan ${p.quedan}`
  if (!p.dif) return `Van igualados y ${quedan}.`
  const [delante, detras] = p.dif > 0 ? [a, b] : [b, a]
  const ventaja = Math.abs(p.dif)
  const [va, les, gana, ganan] = esPlural(delante) ? ['van', 'les', 'ganan', 'ganan'] : ['va', 'le', 'gana', 'gana']
  const tiene = esPlural(detras) ? 'tienen' : 'tiene'
  if (ventaja === p.quedan) {
    return `${c.nombre(delante)} ${va} ${ventaja} arriba y ${quedan}: ${les} basta empatar un hoyo; ${c.nombre(detras)} ${tiene} que ${p.quedan === 1 ? 'ganarlo' : 'ganarlos todos'}.`
  }
  if (ventaja + 1 > p.quedan - 1) return `Si ${c.nombre(delante)} ${gana} este hoyo, ${ganan} el partido.`
  return `${c.nombre(delante)} ${va} ${ventaja} arriba y ${quedan}.`
}

/** Resultado de un juego que es un unico partido entre dos lados */
export function comoPartido(c: Ctx, comp: Comp): ResultadoJuego {
  const [a, b] = c.lados
  if (!a || !b) return sinRivales(c)
  const p = partido(c, a, b, c.partida.hoyos, comp)
  const fila = (lado: Lado, signo: number): Fila => ({
    ...lado,
    puesto: p.jugados ? (p.dif * signo >= 0 ? 1 : 2) : null,
    marcador: !p.jugados ? '–' : !p.dif ? 'A/S' : p.dif * signo > 0 ? p.resultado : (p.decidido && p.quedan ? 'Pierde' : `${Math.abs(p.dif)} abajo`),
    detalle: p.jugados ? `${p.jugados} ${p.jugados === 1 ? 'hoyo jugado' : 'hoyos jugados'}` : 'Sin empezar',
    saldo: p.ganador * signo || 0,
  })
  const lider = p.dif > 0 ? a : b
  return {
    filas: [fila(a, 1), fila(b, -1)].sort((x, y) => (x.puesto ?? 9) - (y.puesto ?? 9)),
    unidad: 'match play',
    estado: !p.jugados ? 'Sin empezar'
      : !p.dif ? (p.ganador === 0 && (p.quedan === 0 || c.terminado) ? 'Partido empatado' : 'Van igualados')
      : `${p.ganador ? (esPlural(lider) ? 'Ganan' : 'Gana') : (esPlural(lider) ? 'Van ganando' : 'Va ganando')} ${c.nombre(lider)}, ${p.resultado}`,
    hoyos: p.hoyos,
    siguiente: c.proximo ? tension(c, a, b, p) : null,
    pendiente: null,
    terminado: c.terminado || p.decidido,
  }
}

export function sinRivales(c: Ctx): ResultadoJuego {
  return {
    filas: c.lados.map(l => ({ ...l, puesto: null, marcador: '–', detalle: '', saldo: 0 })),
    unidad: '', estado: 'Hacen falta dos bandos', hoyos: {}, siguiente: null,
    pendiente: 'Este juego necesita dos bandos.', terminado: false,
  }
}

// ------------------------------------------------------------

export const matchplay: Formato = {
  id: 'matchplay', nombre: 'Match Play', familia: 'duelo',
  mecanica: 'Se gana hoyo a hoyo',
  reglas: 'Dos jugadores. Cada hoyo lo gana el mejor neto; el partido acaba cuando uno lleva más hoyos de ventaja que hoyos quedan. Si se llega igualados al final, empate.',
  jugadores: [2, 2],
  ventaja: diferencia(100, 'El WHS recomienda el 100 % en match play individual: el de hándicap más bajo juega a cero y el otro recibe la diferencia.'),
  calcular: c => comoPartido(c, mejorBola(c)),
}

/** Varios partidos entre los mismos dos lados: se suma lo ganado en cada uno */
interface Tramo { nombre: string; p: Partido; a: Lado; b: Lado }

function sumaDePartidos(c: Ctx, tramos: Tramo[], unidad: string, siguiente: string | null): ResultadoJuego {
  const saldos = new Map(c.jugadores.map(id => [id, 0]))
  const frases = new Map(c.jugadores.map(id => [id, [] as string[]]))
  const hoyos: Record<number, string> = {}
  for (const t of tramos) {
    for (const [lado, signo] of [[t.a, 1], [t.b, -1]] as const) {
      for (const id of lado.miembros) {
        saldos.set(id, saldos.get(id)! + t.p.ganador * signo)
        if (t.p.jugados) frases.get(id)!.push(`${t.nombre}: ${!t.p.dif ? 'igualados' : `${Math.abs(t.p.dif)} ${t.p.dif * signo > 0 ? 'arriba' : 'abajo'}`}`)
      }
    }
    // Solo baja la primera letra: detras vienen nombres
    for (const [n, texto] of Object.entries(t.p.hoyos)) {
      hoyos[Number(n)] = [hoyos[Number(n)], `${t.nombre}: ${texto.charAt(0).toLowerCase()}${texto.slice(1)}`].filter(Boolean).join(' · ')
    }
  }
  const empezado = tramos.some(t => t.p.jugados)
  const orden = [...c.lados].sort((x, y) => saldos.get(y.id)! - saldos.get(x.id)!)
  const mejor = saldos.get(orden[0]?.id ?? '') ?? 0
  const lideres = orden.filter(l => saldos.get(l.id) === mejor)
  return {
    filas: orden.map(l => ({
      ...l,
      puesto: empezado ? orden.findIndex(o => saldos.get(o.id) === saldos.get(l.id)) + 1 : null,
      marcador: empezado ? conMas(saldos.get(l.id)!) : '–',
      detalle: frases.get(l.id)!.join(' · ') || 'Sin empezar',
      saldo: saldos.get(l.id)!,
    })),
    unidad,
    estado: !empezado ? 'Sin empezar'
      : tramos.filter(t => t.p.jugados).map(t => `${t.nombre}: ${t.p.dif ? `${c.nombre(t.p.dif > 0 ? t.a : t.b)} ${t.p.resultado}` : t.p.resultado.toLowerCase()}`).join(' · ')
        + (c.terminado && lideres.length === 1 && mejor > 0 ? `. ${esPlural(lideres[0]!) ? 'Ganan' : 'Gana'} ${c.nombre(lideres[0]!)}` : ''),
    hoyos, siguiente: c.proximo ? siguiente : null, pendiente: null, terminado: c.terminado,
  }
}

export const nassau: Formato = {
  id: 'nassau', nombre: 'Nassau', familia: 'duelo',
  mecanica: 'Tres partidos: ida, vuelta y total, con «press»',
  reglas: 'Dos jugadores o dos parejas a mejor bola. Son tres partidos de match play: la primera mitad, la segunda y la vuelta entera; cada uno vale una unidad. Con «press», quien va dos abajo en una mitad abre un partido nuevo hasta el final de esa mitad.',
  jugadores: [2, 4],
  bandos: { n: [2, 2], tam: [1, 2] },
  opciones: [
    {
      clave: 'press', nombre: 'Press automático', defecto: 0,
      valores: [{ valor: 0, texto: 'Sin press' }, { valor: 2, texto: 'Al ir 2 abajo' }, { valor: 1, texto: 'Al ir 1 abajo' }],
      ayuda: 'El press abre otro partido, por otra unidad, desde el hoyo siguiente hasta el final de esa mitad.',
    },
  ],
  ventaja: {
    modo: 'diferencia',
    pct: (_j, bandos) => (bandos.some(b => b.length > 1) ? 90 : 100),
    explica: 'Como en match play: 100 % individual y 90 % por parejas a mejor bola; el más bajo juega a cero.',
  },
  calcular: (c) => {
    const [a, b] = c.lados
    if (!a || !b) return sinRivales(c)
    const comp = mejorBola(c)
    const todos = c.partida.hoyos
    const mitad = Math.ceil(todos.length / 2)
    const tramos: Tramo[] = []
    const abrir = (nombre: string, hoyos: Hoyo[], conPress: boolean) => {
      const p = partido(c, a, b, hoyos, comp)
      tramos.push({ nombre, p, a, b })
      const umbral = Number(c.op('press'))
      if (!conPress || !umbral) return
      // El press nace en el primer hoyo en que alguien va `umbral` abajo
      const desde = hoyos.findIndex(h => Math.abs(p.trayecto.get(h.n) ?? 0) >= umbral)
      if (desde >= 0 && desde < hoyos.length - 1) abrir(`Press del ${hoyos[desde + 1]!.n}`, hoyos.slice(desde + 1), true)
    }
    abrir('Ida', todos.slice(0, mitad), true)
    abrir('Vuelta', todos.slice(mitad), true)
    abrir('Total', todos, false)

    const vivo = tramos.filter(t => c.proximo && !t.p.decidido && t.p.quedan > 0 && t.p.jugados + t.p.quedan > 0)
      .filter(t => t.nombre !== 'Vuelta' || todos.indexOf(c.proximo!) >= mitad)
    const partes = vivo.filter(t => t.nombre !== 'Total' || vivo.length === 1 || t.p.jugados > 0)
      .map(t => `${t.nombre}: ${t.p.dif ? `${c.nombre(t.p.dif > 0 ? a : b)} ${Math.abs(t.p.dif)} arriba` : 'igualados'}`)
    return sumaDePartidos(c, tramos, 'partidos', partes.length ? `${partes.join(' · ')}.` : null)
  },
}

export const sixes: Formato = {
  id: 'sixes', nombre: 'Sixes', familia: 'alianzas',
  mecanica: 'Las parejas cambian cada seis hoyos',
  reglas: 'Cuatro jugadores y tres partidos a mejor bola, uno por cada tercio de la vuelta, cambiando de pareja: cada uno juega un tercio con cada compañero. Cada partido ganado vale una unidad.',
  jugadores: [4, 4],
  ventaja: diferencia(90, 'Como la mejor bola en match play: 90 %, y el más bajo juega a cero.'),
  calcular: (c) => {
    const [j1, j2, j3, j4] = c.jugadores as [string, string, string, string]
    const pareja = (x: string, y: string): Lado => ({ id: x, miembros: [x, y] })
    const cruces: [Lado, Lado][] = [
      [pareja(j1, j2), pareja(j3, j4)], [pareja(j1, j3), pareja(j2, j4)], [pareja(j1, j4), pareja(j2, j3)],
    ]
    const todos = c.partida.hoyos
    const tercio = Math.ceil(todos.length / 3)
    const comp: Comp = (lado, h) => Math.min(...lado.miembros.map(id => c.celda(id, h)?.comp ?? Infinity))
    const nombres = ['Primer tercio', 'Segundo tercio', 'Tercer tercio']
    const tramos = cruces.map(([a, b], i) => ({
      nombre: nombres[i]!, a, b,
      p: partido(c, a, b, todos.slice(i * tercio, (i + 1) * tercio), comp),
    }))
    const actual = c.proximo ? Math.min(2, Math.floor(todos.indexOf(c.proximo) / tercio)) : 0
    const [a, b] = cruces[actual]!
    const nombre = (l: Lado) => l.miembros.map(id => c.nombre(id)).join(' y ')
    const p = tramos[actual]!.p
    const marcha = p.decidido ? `ya lo han ganado ${nombre(p.dif > 0 ? a : b)}, ${p.resultado}`
      : p.dif ? `van ${Math.abs(p.dif)} arriba ${nombre(p.dif > 0 ? a : b)}` : 'van igualados'
    return sumaDePartidos(c, tramos.map(t => ({ ...t, a: { ...t.a }, b: { ...t.b } })), 'partidos',
      `${nombres[actual]}: ${nombre(a)} contra ${nombre(b)}; ${marcha}.`)
  },
}
