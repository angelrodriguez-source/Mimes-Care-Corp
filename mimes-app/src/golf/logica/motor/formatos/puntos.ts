/**
 * puntos.ts — Juegos en los que cada hoyo reparte algo: skins, bingo bango
 * bongo, rabbit, snake, nueves, split sixes y defender.
 */
import type { Hoyo } from '../../tipos'
import {
  conMas, conPuestos, lista, num, plural, premiosPorPuesto, saldoPuntos,
  type Ctx, type Fila, type Formato, type ResultadoJuego,
} from '../nucleo'
import { diferencia, pleno, SIN_RECOMENDACION } from './comun'

interface Tabla {
  unidad: string
  /** Lo que lleva cada jugador, por id */
  puntos: Map<string, number>
  /** Reparto ya calculado; sin el, cada uno cobra a cada rival la diferencia */
  saldos?: Map<string, number>
  marcador?(id: string, puntos: number): string
  detalle?(id: string): string
  hoyos: Record<number, string>
  siguiente?: string | null
  pendiente?: string | null
  /** Frase de situacion si la de "va primero" no vale */
  estado?: string
}

function tabla(c: Ctx, t: Tabla): ResultadoJuego {
  const ids = c.jugadores
  const saldos = t.saldos ?? new Map(saldoPuntos(ids.map(id => t.puntos.get(id) ?? 0)).map((s, i) => [ids[i]!, s]))
  const valor = (id: string) => (t.saldos ? saldos.get(id) ?? 0 : t.puntos.get(id) ?? 0)
  const empezado = c.cerrados.length > 0
  const orden = conPuestos(ids.map(id => ({ id })), (a, b) => valor(b.id) - valor(a.id))
  const marcador = t.marcador ?? ((_id: string, p: number) => num(p))

  const filas: Fila[] = orden.map(f => ({
    id: f.id, miembros: [f.id], puesto: empezado ? f.puesto : null,
    marcador: empezado ? marcador(f.id, t.puntos.get(f.id) ?? 0) : '–',
    detalle: empezado ? (t.detalle?.(f.id) ?? '') : 'Sin empezar',
    saldo: saldos.get(f.id) ?? 0,
  }))

  let estado = t.estado ?? 'Sin empezar'
  if (empezado && !t.estado) {
    const primeros = orden.filter(f => f.puesto === 1)
    const lleva = t.puntos.get(primeros[0]!.id) ?? 0
    // Las unidades vienen en plural ("skins", "puntos"): con 1 se quita la s
    const unidad = lleva === 1 ? t.unidad.replace(/s$/, '') : t.unidad
    estado = primeros.length === ids.length
      ? 'Todos igualados'
      : `${primeros.length > 1 ? (c.terminado ? 'Empatan' : 'Van empatados') : (c.terminado ? 'Gana' : 'Va primero')} ${lista(primeros.map(f => c.nombre(f.id)))} con ${marcador(primeros[0]!.id, lleva)} ${unidad}`
  }

  return {
    filas, unidad: t.unidad, estado, hoyos: t.hoyos,
    siguiente: c.proximo ? (t.siguiente ?? null) : null,
    pendiente: t.pendiente ?? null,
    terminado: c.terminado,
  }
}

/** Quien hace el mejor neto del hoyo en solitario; null si hay empate o nadie acaba */
function ganadorUnico(c: Ctx, h: Hoyo): string | null {
  const comps = c.tarjetas.map(id => ({ id, comp: c.celda(id, h)?.comp ?? Infinity }))
  const mejor = Math.min(...comps.map(x => x.comp))
  const mejores = comps.filter(x => x.comp === mejor)
  return Number.isFinite(mejor) && mejores.length === 1 ? mejores[0]!.id : null
}

const sumar = (m: Map<string, number>, id: string, n: number) => m.set(id, (m.get(id) ?? 0) + n)

// ------------------------------------------------------------

export const skins: Formato = {
  id: 'skins', nombre: 'Skins', familia: 'individual',
  mecanica: 'Cada hoyo tiene un valor; el empate lo acumula o no',
  reglas: 'Cada hoyo vale un skin y se lo lleva quien hace el mejor neto en solitario. Si hay empate, el skin se acumula para el hoyo siguiente. Cada skin se cobra a cada rival.',
  jugadores: [2, 12],
  opciones: [
    { clave: 'acumula', nombre: 'Si se empata un hoyo', defecto: true, valores: [{ valor: true, texto: 'El skin se acumula' }, { valor: false, texto: 'Nadie se lo lleva' }] },
    {
      clave: 'final', nombre: 'Skins acumulados al acabar', defecto: 'reparten',
      valores: [{ valor: 'reparten', texto: 'Se reparten entre los empatados del último hoyo' }, { valor: 'anulan', texto: 'Se anulan' }],
    },
  ],
  ventaja: diferencia(100, SIN_RECOMENDACION),
  calcular: (c) => {
    const puntos = new Map<string, number>()
    const ganados = new Map<string, number[]>()
    const hoyos: Record<number, string> = {}
    let acumulados = 0
    // Lo que hay en juego en el primer hoyo sin apuntar, aunque despues haya otros apuntados
    let enElProximo = 1

    for (const h of c.hoyos) {
      if (h === c.proximo) enElProximo = 1 + acumulados
      if (!c.cerrado(h)) continue
      const enJuego = 1 + acumulados
      const ganador = ganadorUnico(c, h)
      if (ganador) {
        sumar(puntos, ganador, enJuego)
        ganados.set(ganador, [...(ganados.get(ganador) ?? []), h.n])
        hoyos[h.n] = `${c.nombre(ganador)} se lleva ${plural(enJuego, 'skin')} con ${c.celda(ganador, h)!.neto} neto`
        acumulados = 0
      } else if (c.op('acumula')) {
        acumulados = enJuego
        hoyos[h.n] = `Empate: ${enJuego === 1 ? 'se acumula 1 skin' : `se acumulan ${enJuego} skins`}`
      } else {
        hoyos[h.n] = 'Empate: nadie se lleva el skin'
      }
    }

    const ultimo = c.cerrados.at(-1)
    if (c.terminado && acumulados && ultimo) {
      const mejor = Math.min(...c.tarjetas.map(id => c.celda(id, ultimo)?.comp ?? Infinity))
      const empatados = c.tarjetas.filter(id => Number.isFinite(mejor) && c.celda(id, ultimo)?.comp === mejor)
      if (c.op('final') === 'reparten' && empatados.length) {
        empatados.forEach(id => sumar(puntos, id, acumulados / empatados.length))
        hoyos[ultimo.n] = `Empate final: ${lista(empatados.map(c.nombre))} se reparten ${plural(acumulados, 'skin')}`
      } else {
        hoyos[ultimo.n] = `Empate final: ${acumulados === 1 ? 'se anula 1 skin' : `se anulan ${acumulados} skins`}`
      }
    }

    return tabla(c, {
      unidad: 'skins', puntos, hoyos,
      detalle: (id) => {
        const suyos = ganados.get(id) ?? []
        if (suyos.length) return `${suyos.length === 1 ? 'Hoyo' : 'Hoyos'} ${lista(suyos.map(String))}`
        return puntos.get(id) ? 'Reparto del empate final' : c.terminado ? 'Sin skins' : 'Aún sin skins'
      },
      siguiente: enElProximo === 1 ? 'Hay 1 skin en juego.' : `Hay ${enElProximo} skins en juego.`,
    })
  },
}

export const bbb: Formato = {
  id: 'bbb', nombre: 'Bingo Bango Bongo', familia: 'individual',
  mecanica: 'Un punto al primero en green, al más cercano y al primero en embocar',
  reglas: 'Tres puntos por hoyo: bingo para el primero en llegar a green, bango para el más cercano a la bandera cuando todos están en green, bongo para el primero en embocar. No cuenta el hándicap: hay que jugar siempre el más alejado.',
  jugadores: [2, 12],
  pide: ['bbb'],
  ventaja: pleno(0, 'No usa hándicap: los puntos premian el orden de juego, no el resultado.'),
  calcular: (c) => {
    const PREMIOS = ['bingo', 'bango', 'bongo'] as const
    const puntos = new Map<string, number>()
    const hoyos: Record<number, string> = {}
    const sinDatos: number[] = []
    for (const h of c.cerrados) {
      const partes = PREMIOS.flatMap((premio) => {
        const quien = c.jugadores.find(id => c.extra(id, h)[premio])
        if (!quien) return []
        sumar(puntos, quien, 1)
        return `${premio} ${c.nombre(quien)}`
      })
      if (partes.length < 3) sinDatos.push(h.n)
      hoyos[h.n] = partes.length ? partes.join(', ').replace(/^b/, 'B') : 'Sin apuntar'
    }
    return tabla(c, {
      unidad: 'puntos', puntos, hoyos,
      siguiente: 'Hay 3 puntos en juego: bingo, bango y bongo.',
      pendiente: sinDatos.length ? `Falta apuntar bingo, bango o bongo en ${sinDatos.length === 1 ? 'el hoyo' : 'los hoyos'} ${lista(sinDatos.map(String))}.` : null,
    })
  },
}

export const rabbit: Formato = {
  id: 'rabbit', nombre: 'Rabbit', familia: 'individual',
  mecanica: 'Quien gana un hoyo en solitario captura el conejo; vale tenerlo al final',
  reglas: 'El conejo empieza suelto. Lo captura quien gana un hoyo en solitario, y se lo quita quien gane después otro hoyo en solitario. Quien lo tiene al acabar cada tramo cobra una unidad a cada rival.',
  jugadores: [2, 12],
  opciones: [
    {
      clave: 'tramos', nombre: 'Se cobra', defecto: 'mitades',
      valores: [{ valor: 'mitades', texto: 'Al acabar cada mitad de la vuelta' }, { valor: 'final', texto: 'Solo al final' }],
    },
    {
      clave: 'liberar', nombre: 'Si otro gana un hoyo', defecto: false,
      valores: [{ valor: false, texto: 'Le quita el conejo' }, { valor: true, texto: 'El conejo queda suelto' }],
    },
  ],
  ventaja: diferencia(100, SIN_RECOMENDACION),
  calcular: (c) => {
    const total = c.partida.hoyos.length
    const finDeTramo = new Set(c.op('tramos') === 'mitades' && total >= 4 ? [Math.ceil(total / 2) - 1, total - 1] : [total - 1])
    const patas = new Map<string, number>()
    const saldos = new Map(c.jugadores.map(id => [id, 0]))
    const hoyos: Record<number, string> = {}
    let dueno: string | null = null

    const cobrar = (quien: string) => {
      sumar(patas, quien, 1)
      for (const id of c.jugadores) sumar(saldos, id, id === quien ? c.jugadores.length - 1 : -1)
    }

    c.partida.hoyos.forEach((h, i) => {
      if (!c.cerrados.includes(h)) return
      const ganador = ganadorUnico(c, h)
      if (ganador && ganador !== dueno) {
        if (dueno && c.op('liberar')) {
          hoyos[h.n] = `${c.nombre(ganador)} gana el hoyo: ${c.nombre(dueno)} suelta el conejo`
          dueno = null
        } else {
          hoyos[h.n] = dueno ? `${c.nombre(ganador)} le quita el conejo a ${c.nombre(dueno)}` : `${c.nombre(ganador)} captura el conejo`
          dueno = ganador
        }
      } else {
        hoyos[h.n] = dueno ? `${c.nombre(dueno)} conserva el conejo` : 'El conejo sigue suelto'
      }
      if (finDeTramo.has(i)) {
        if (dueno) {
          cobrar(dueno)
          hoyos[h.n] += `. Fin de tramo: cobra ${c.nombre(dueno)}`
        } else {
          hoyos[h.n] += '. Fin de tramo sin dueño: nadie cobra'
        }
        dueno = null
      }
    })
    // Vuelta acortada: cobra quien lo tenga en el ultimo hoyo jugado
    if (c.terminado && dueno) cobrar(dueno)

    const tiene = dueno
    return tabla(c, {
      unidad: 'conejos', puntos: patas, saldos, hoyos,
      marcador: (_id, p) => num(p),
      detalle: id => (id === tiene && !c.terminado ? 'Tiene el conejo' : ''),
      estado: c.cerrados.length
        ? (tiene && !c.terminado ? `${c.nombre(tiene)} tiene el conejo` : c.terminado ? 'Conejos repartidos' : 'El conejo está suelto')
        : undefined,
      siguiente: tiene ? `${c.nombre(tiene)} tiene el conejo: se lo quita quien gane el hoyo en solitario.` : 'El conejo está suelto: lo captura quien gane el hoyo en solitario.',
    })
  },
}

export const snake: Formato = {
  id: 'snake', nombre: 'Snake', familia: 'individual',
  mecanica: 'El último en hacer tres putts se queda la serpiente',
  reglas: 'Quien hace tres putts o más se queda la serpiente hasta que otro los haga. Quien la tenga al acabar paga a cada rival. Si dos la hacen en el mismo hoyo, se la queda quien más putts dio.',
  jugadores: [2, 12],
  pide: ['putts'],
  opciones: [
    {
      clave: 'crece', nombre: 'Lo que paga la serpiente', defecto: false,
      valores: [{ valor: false, texto: 'Una unidad a cada rival' }, { valor: true, texto: 'Una unidad por cada tres putts de la vuelta' }],
    },
  ],
  ventaja: pleno(0, 'No usa hándicap: solo cuentan los putts.'),
  calcular: (c) => {
    const veces = new Map<string, number>()
    const hoyos: Record<number, string> = {}
    const sinPutts: number[] = []
    let dueno: string | null = null
    let total = 0

    for (const h of c.cerrados) {
      const celdas = c.jugadores.map(id => ({ id, g: c.celda(id, h)?.g }))
      if (celdas.some(x => x.g && !x.g.raya && x.g.putts === null)) sinPutts.push(h.n)
      const culpables = celdas.filter(x => (x.g?.putts ?? 0) >= 3)
      if (!culpables.length) continue
      culpables.forEach(x => sumar(veces, x.id, 1))
      total += culpables.length
      // El de mas putts; a igualdad, el ultimo en el orden de la partida
      dueno = culpables.reduce((peor, x) => (x.g!.putts! >= peor.g!.putts! ? x : peor)).id
      hoyos[h.n] = `${lista(culpables.map(x => c.nombre(x.id)))}: tres putts. La serpiente es de ${c.nombre(dueno)}`
    }

    const precio = c.op('crece') ? total : 1
    const saldos = new Map(c.jugadores.map(id => [id, dueno ? (id === dueno ? -precio * (c.jugadores.length - 1) : precio) : 0]))
    const tiene = dueno
    return tabla(c, {
      unidad: 'tres putts', puntos: veces, saldos, hoyos,
      detalle: id => (id === tiene ? 'Tiene la serpiente' : ''),
      estado: c.cerrados.length
        ? (tiene ? `${c.nombre(tiene)} ${c.terminado ? 'se queda' : 'tiene'} la serpiente` : 'Nadie ha hecho tres putts')
        : undefined,
      siguiente: tiene ? `${c.nombre(tiene)} tiene la serpiente: se la pasa a quien haga tres putts.` : 'La serpiente está libre: se la queda el primero que haga tres putts.',
      pendiente: sinPutts.length ? `Faltan putts en ${sinPutts.length === 1 ? 'el hoyo' : 'los hoyos'} ${lista(sinPutts.map(String))}.` : null,
    })
  },
}

/** Nueves y Split Sixes: cada hoyo reparte unos puntos fijos segun el puesto */
function porPuestos(id: string, nombre: string, premios: number[], mecanica: string): Formato {
  const total = premios.reduce((a, b) => a + b, 0)
  return {
    id, nombre, familia: 'duelo', mecanica,
    reglas: `Tres jugadores y ${total} puntos por hoyo: ${premios.join(', ')} según el resultado neto. Los empatados se reparten los puntos de sus puestos. Al final cada uno cobra a cada rival la diferencia.`,
    jugadores: [3, 3],
    ventaja: diferencia(100, SIN_RECOMENDACION),
    calcular: (c) => {
      const puntos = new Map<string, number>()
      const hoyos: Record<number, string> = {}
      for (const h of c.cerrados) {
        const reparto = premiosPorPuesto(c.jugadores.map(j => c.celda(j, h)?.comp ?? Infinity), premios)
        c.jugadores.forEach((j, i) => sumar(puntos, j, reparto[i]!))
        hoyos[h.n] = c.jugadores.map((j, i) => `${c.nombre(j)} ${num(reparto[i]!)}`).join(' · ')
      }
      return tabla(c, { unidad: 'puntos', puntos, hoyos, siguiente: `Hay ${total} puntos en juego: ${premios.join(', ')}.` })
    },
  }
}

export const nueves = porPuestos('nueves', 'Nueves', [5, 3, 1], '9 puntos por hoyo: 5, 3 y 1')
export const splitsixes = porPuestos('splitsixes', 'Split Sixes', [4, 2, 0], '6 puntos por hoyo repartidos según resultado')

export const defender: Formato = {
  id: 'defender', nombre: 'Defender', familia: 'duelo',
  mecanica: 'Dos atacan el hoyo y uno, por turno, lo defiende',
  reglas: 'Tres jugadores. En cada hoyo defiende uno, por turno. Si su neto es mejor que el de los dos atacantes, cobra un punto a cada uno; si alguno le gana, paga un punto a cada uno; si empata con el mejor, nadie cobra.',
  jugadores: [3, 3],
  ventaja: diferencia(100, SIN_RECOMENDACION),
  calcular: (c) => {
    const saldos = new Map(c.jugadores.map(id => [id, 0]))
    const hoyos: Record<number, string> = {}
    const defensor = (h: Hoyo) => c.jugadores[c.partida.hoyos.indexOf(h) % 3]!
    for (const h of c.cerrados) {
      const quien = defensor(h)
      const suyo = c.celda(quien, h)?.comp ?? Infinity
      const ataque = Math.min(...c.jugadores.filter(j => j !== quien).map(j => c.celda(j, h)?.comp ?? Infinity))
      const signo = Math.sign(ataque - suyo) // 1 = aguanta, -1 = cae
      if (Number.isNaN(signo) || signo === 0) {
        hoyos[h.n] = `Defendía ${c.nombre(quien)}: empate`
        continue
      }
      for (const j of c.jugadores) sumar(saldos, j, j === quien ? 2 * signo : -signo)
      hoyos[h.n] = `Defendía ${c.nombre(quien)}: ${signo > 0 ? 'aguanta y cobra 2' : 'cae y paga 2'}`
    }
    return tabla(c, {
      unidad: 'puntos', puntos: saldos, saldos, hoyos,
      marcador: (_id, p) => conMas(p),
      siguiente: c.proximo ? `Defiende ${c.nombre(defensor(c.proximo))}.` : null,
    })
  },
}
