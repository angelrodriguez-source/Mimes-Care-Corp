/**
 * nucleo.ts — Lo comun a todos los formatos: la tarjeta vista desde un juego
 * (con su handicap), puestos, desempates y reparto. Funciones puras.
 *
 * Un golpe se apunta una vez en la partida; cada juego lo lee desde aqui con
 * los golpes de ventaja que le tocan a ese juego.
 */
import { repartirGolpes } from '../puntuacion'
import { claveGolpe, SIN_APUNTAR, type Extra, type Golpe, type Hoyo, type Juego, type Partida } from '../tipos'

// ------------------------------------------------------------
// Lo que declara un formato
// ------------------------------------------------------------

export interface Opcion {
  clave: string
  nombre: string
  /** Lista cerrada de valores; sin ella es un numero entre min y max */
  valores?: { valor: string | number | boolean; texto: string }[]
  min?: number
  max?: number
  defecto: string | number | boolean
  ayuda?: string
  /** Solo se pregunta si otra opcion tiene ese valor */
  si?: { clave: string; valor: string | number | boolean }
}

export type ModoVentaja = 'pleno' | 'diferencia'

export interface Ventaja {
  /** 'pleno': cada uno recibe lo suyo. 'diferencia': el mas bajo juega a cero */
  modo: ModoVentaja | ((juego: Juego) => ModoVentaja)
  /** Porcentaje recomendado del handicap de campo */
  pct(juego: Juego, bandos: string[][]): number
  /** Una sola bola: handicap del bando a partir de los de sus miembros, de menor a mayor */
  bando?(hcps: number[]): number
  /** De donde sale, para ensenarlo */
  explica: string
}

/** Lo que un formato necesita que se apunte ademas de los golpes */
export type Pide = 'putts' | 'lobo' | 'bbb' | 'borron' | 'salida'

export type Familia = 'individual' | 'duelo' | 'alianzas' | 'parejas' | 'equipos'

export interface Formato {
  id: string
  nombre: string
  familia: Familia
  /** La mecanica en una linea */
  mecanica: string
  /** Como se gana, cuanto vale y que pasa en caso de empate */
  reglas: string
  /** Minimo y maximo de jugadores en el juego */
  jugadores: [number, number]
  /** Se juega por bandos: cuantos bandos y de que tamano */
  bandos?: { n: [number, number]; tam: [number, number] }
  /** Cada bando juega una sola bola: la tarjeta es del bando */
  unaBola?: boolean
  pide?: Pide[]
  opciones?: Opcion[]
  ventaja: Ventaja
  calcular(c: Ctx): ResultadoJuego
}

// ------------------------------------------------------------
// Lo que devuelve un juego
// ------------------------------------------------------------

export interface Lado {
  /** Id del primer miembro: en una sola bola, su fila guarda la tarjeta del bando */
  id: string
  miembros: string[]
}

export interface Fila extends Lado {
  /** null = sin resultado todavia */
  puesto: number | null
  /** Lo que se lee de lejos: "38", "+3", "2 arriba", "3 y 2" */
  marcador: string
  /** La letra pequena: "86 golpes", "Hoyos 3 y 7" */
  detalle: string
  /** Unidades que gana o pierde CADA miembro en el reparto. Suman cero */
  saldo: number
}

export interface ResultadoJuego {
  filas: Fila[]
  /** Que mide el marcador: "puntos", "skins", "neto"... */
  unidad: string
  /** La situacion en una frase */
  estado: string
  /** Que paso en cada hoyo cerrado, por numero de hoyo */
  hoyos: Record<number, string>
  /** Que hay en juego en el primer hoyo sin cerrar */
  siguiente: string | null
  /** Algo que falta por apuntar para poder calcular */
  pendiente: string | null
  terminado: boolean
}

// ------------------------------------------------------------
// La tarjeta vista desde un juego
// ------------------------------------------------------------

export interface Celda {
  /** Golpes; con raya, doble bogey neto */
  bruto: number
  neto: number
  par: number
  /** Golpes de ventaja en este hoyo (negativo si los da) */
  recibe: number
  raya: boolean
  /** Para comparar hoyo a hoyo: una raya pierde contra cualquier resultado */
  comp: number
  g: Golpe
}

export interface Ctx {
  partida: Partida
  juego: Juego
  /** Hoyos a la vista, en orden de juego (el final a ciegas los recorta) */
  hoyos: Hoyo[]
  /** Quienes compiten: jugadores sueltos o bandos */
  lados: Lado[]
  /** Jugadores del juego, en orden */
  jugadores: string[]
  /** Quienes tienen tarjeta: los jugadores, o los bandos si juegan una bola */
  tarjetas: string[]
  /** Cada bando juega una sola bola */
  unaBola: boolean
  /** Lo apuntado en un hoyo ademas de los golpes, aunque aun no haya resultado */
  extra(id: string, hoyo: Hoyo): Extra
  /** Apodo de un jugador (por id) o nombre de un lado con todos sus miembros */
  nombre(id: string | Lado): string
  /** Opcion elegida o la que trae el formato por defecto */
  op(clave: string): string | number | boolean
  /** Golpes de ventaja de una tarjeta en este juego */
  hcp(id: string): number
  /** Golpes que recibe en ese hoyo (negativo si los da) */
  recibe(id: string, hoyo: Hoyo): number
  celda(id: string, hoyo: Hoyo): Celda | null
  /** Hoyo completo para este juego */
  cerrado(hoyo: Hoyo): boolean
  cerrados: Hoyo[]
  /** Primer hoyo sin cerrar */
  proximo: Hoyo | undefined
  terminado: boolean
}

/** Redondeo del handicap: la mitad sube, y sin errores de coma flotante */
export const redondear = (n: number) => Math.round(Number(n.toFixed(6))) || 0

/** Un bando de varios pide el verbo en plural: "ganan Ana y Luis" */
export const esPlural = (lado: { miembros: string[] }) => lado.miembros.length > 1

export function lista(nombres: string[]): string {
  if (nombres.length < 2) return nombres[0] ?? ''
  return `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`
}

/** 4,5 y no 4.5; sin decimales si no hacen falta */
export const num = (n: number) =>
  (Number.isInteger(n) ? String(Math.abs(n)) : Math.abs(n).toLocaleString('es-ES', { maximumFractionDigits: 2 }))
/** Como num, pero con el signo menos delante de los negativos */
export const conMenos = (n: number) => (n < 0 ? `−${num(n)}` : num(n))
export const conMas = (n: number) => (n > 0 ? `+${num(n)}` : n < 0 ? `−${num(n)}` : '0')
export const plural = (n: number, uno: string, varios = `${uno}s`) => `${num(n)} ${n === 1 ? uno : varios}`

export function crearCtx(
  partida: Partida, juego: Juego, formato: Formato, apodo: (id: string) => string, hasta?: number,
): Ctx {
  const todos = partida.jugadores.map(j => j.id)
  const bandos = (juego.bandos ?? []).map(b => b.filter(id => todos.includes(id))).filter(b => b.length)
  const jugadores = formato.bandos ? bandos.flat() : (juego.quien?.filter(id => todos.includes(id)) ?? todos)
  const lados: Lado[] = formato.bandos
    ? bandos.map(miembros => ({ id: miembros[0]!, miembros }))
    : jugadores.map(id => ({ id, miembros: [id] }))
  const tarjetas = formato.unaBola ? lados.map(l => l.id) : jugadores

  // --- Golpes de ventaja de cada tarjeta en este juego ---
  const deCampo = (id: string) => {
    const j = partida.jugadores.find(x => x.id === id)
    return j ? (j.hcpCampo ?? j.hcp) : 0
  }
  const pct = juego.pct ?? formato.ventaja.pct(juego, bandos)
  const hcps = new Map<string, number>()
  for (const id of tarjetas) {
    const lado = lados.find(l => l.id === id)
    const calculado = formato.unaBola && formato.ventaja.bando && lado
      ? formato.ventaja.bando(lado.miembros.map(deCampo).sort((a, b) => a - b)) * (juego.pct ?? 100) / 100
      : deCampo(id) * pct / 100
    hcps.set(id, redondear(calculado))
  }
  const modo = typeof formato.ventaja.modo === 'function' ? formato.ventaja.modo(juego) : formato.ventaja.modo
  if (modo === 'diferencia' && hcps.size) {
    const minimo = Math.min(...hcps.values())
    for (const [id, h] of hcps) hcps.set(id, h - minimo)
  }
  // Lo puesto a mano manda sobre todo lo anterior: son los golpes que se reciben
  for (const id of tarjetas) if (juego.hcp?.[id] !== undefined) hcps.set(id, juego.hcp[id]!)
  // Los golpes se reparten sobre toda la vuelta, aunque parte este oculta
  const reparto = new Map([...hcps].map(([id, h]) => [id, repartirGolpes(h, partida.hoyos)]))

  const hoyos = hasta === undefined ? partida.hoyos : partida.hoyos.slice(0, hasta)

  const cerrada = partida.estado === 'cerrada'
  const apuntado = (id: string, hoyo: Hoyo) => {
    const g = partida.golpes[claveGolpe(id, hoyo.n)]
    return g && (g.raya || g.golpes !== null) ? g : undefined
  }
  /** Con la partida cerrada, un hoyo que otros jugaron y uno no es una raya suya */
  const NO_JUGADO: Golpe = { ...SIN_APUNTAR, raya: true, version: 0 }
  const celda = (id: string, hoyo: Hoyo): Celda | null => {
    const g = apuntado(id, hoyo) ?? (cerrada && tarjetas.some(t => apuntado(t, hoyo)) ? NO_JUGADO : undefined)
    if (!g) return null
    const recibe = reparto.get(id)?.get(hoyo.n) ?? 0
    const bruto = g.raya ? hoyo.par + 2 + recibe : g.golpes!
    const neto = bruto - recibe
    return { bruto, neto, par: hoyo.par, recibe, raya: g.raya, comp: g.raya ? Infinity : neto, g }
  }

  const cerrado = (hoyo: Hoyo) => tarjetas.length > 0 && tarjetas.every(id => celda(id, hoyo))
  const cerrados = hoyos.filter(cerrado)

  const opciones = new Map((formato.opciones ?? []).map(o => [o.clave, o.defecto]))
  const nombre = (x: string | Lado) => (typeof x === 'string' ? apodo(x) : lista(x.miembros.map(apodo)))

  return {
    partida, juego, hoyos, lados, jugadores, tarjetas, nombre, celda, cerrado, cerrados,
    unaBola: !!formato.unaBola,
    extra: (id, hoyo) => partida.golpes[claveGolpe(id, hoyo.n)]?.extra ?? {},
    op: clave => juego.opciones?.[clave] ?? opciones.get(clave) ?? false,
    hcp: id => hcps.get(id) ?? 0,
    recibe: (id, hoyo) => reparto.get(id)?.get(hoyo.n) ?? 0,
    proximo: cerrada ? undefined : hoyos.find(h => !cerrado(h)),
    terminado: hasta === undefined && tarjetas.length > 0 && (cerrada || cerrados.length === partida.hoyos.length),
  }
}

// ------------------------------------------------------------
// Puestos y reparto
// ------------------------------------------------------------

/** Ordena de mejor a peor. Los que comparan igual comparten puesto y el siguiente salta. */
export function conPuestos<T>(filas: T[], comparar: (a: T, b: T) => number): (T & { puesto: number })[] {
  const orden = [...filas].sort(comparar)
  return orden.map(f => ({ ...f, puesto: orden.findIndex(otra => comparar(otra, f) === 0) + 1 }))
}

/**
 * Bote: cada jugador pone una unidad y los primeros se lo reparten.
 * Devuelve lo que gana o pierde cada MIEMBRO de cada lado.
 */
export function saldoBote(filas: { miembros: string[]; puesto: number | null }[]): number[] {
  const total = filas.reduce((n, f) => n + f.miembros.length, 0)
  const ganadores = filas.filter(f => f.puesto === 1).reduce((n, f) => n + f.miembros.length, 0)
  if (!ganadores || ganadores === total) return filas.map(() => 0)
  return filas.map(f => (f.puesto === 1 ? total / ganadores - 1 : -1))
}

/** Puntos: cada uno cobra a cada rival la diferencia de puntos entre los dos */
export function saldoPuntos(puntos: number[]): number[] {
  const total = puntos.reduce((a, b) => a + b, 0)
  return puntos.map(p => p * puntos.length - total)
}

/** Reparte premios por puesto en un hoyo; los empatados se reparten los suyos */
export function premiosPorPuesto(comps: number[], premios: number[]): number[] {
  const orden = comps.map((c, i) => ({ c, i })).sort((a, b) => a.c - b.c)
  const salida = comps.map(() => 0)
  for (let i = 0; i < orden.length;) {
    let j = i
    while (j < orden.length && orden[j]!.c === orden[i]!.c) j++
    const parte = premios.slice(i, j).reduce((a, b) => a + b, 0) / (j - i)
    for (let k = i; k < j; k++) salida[orden[k]!.i] = parte
    i = j
  }
  return salida
}

// ------------------------------------------------------------
// Clasificacion por suma de hoyos (golpes, Stableford y parecidos)
// ------------------------------------------------------------

export interface Tanteo extends Lado {
  /** Aportacion de cada hoyo de `c.hoyos`; null = no puntua */
  porHoyo: (number | null)[]
  total: number
  jugados: number
}

interface ConfigClasificacion {
  unidad: string
  /** Lo que aporta un lado en un hoyo, donde mas es mejor; null si no hay dato */
  valor(lado: Lado, hoyo: Hoyo, indice: number): number | null
  /** Con lo que parte cada lado (la cuota de Chicago) */
  base?(lado: Lado): number
  marcador(t: Tanteo): string
  detalle?(t: Tanteo): string
  /** Como se escribe la aportacion de un hoyo en el resumen */
  enHoyo?(valor: number, hoyo: Hoyo): string
  /** Prefijo del resumen de un hoyo ("Vale x3") */
  notaHoyo?(hoyo: Hoyo): string
  siguiente?(orden: (Tanteo & { puesto: number })[]): string | null
  pendiente?: string | null
}

/**
 * Mejores ultimos 9, 6, 3 y 1 hoyos (o su proporcion si se jugaron menos).
 * `jugados` son las posiciones de los hoyos completados, en orden de juego.
 */
function porUltimosHoyos(a: Tanteo, b: Tanteo, jugados: number[]): number {
  const n = jugados.length
  for (const tramo of [n / 2, n / 3, n / 6, 1]) {
    const ultimos = jugados.slice(n - Math.max(1, Math.ceil(tramo)))
    const suma = (t: Tanteo) => ultimos.reduce((s, i) => s + (t.porHoyo[i] ?? 0), 0)
    if (suma(a) !== suma(b)) return suma(b) - suma(a)
  }
  return 0
}

export function clasificacion(c: Ctx, cfg: ConfigClasificacion): ResultadoJuego {
  const tanteos: Tanteo[] = c.lados.map(lado => {
    const porHoyo = c.hoyos.map((h, i) => cfg.valor(lado, h, i))
    const jugados = porHoyo.filter(v => v !== null).length
    return { ...lado, porHoyo, jugados, total: porHoyo.reduce<number>((s, v) => s + (v ?? 0), cfg.base?.(lado) ?? 0) }
  })

  const conDesempate = c.terminado && c.op('desempate') !== 'compartido'
  const completados = c.hoyos.flatMap((h, i) => (c.cerrado(h) ? [i] : []))
  const comparar = (a: Tanteo, b: Tanteo) => b.total - a.total || (conDesempate ? porUltimosHoyos(a, b, completados) : 0)
  const conDatos = conPuestos(tanteos.filter(t => t.jugados), comparar)
  const sinDatos = tanteos.filter(t => !t.jugados)
  // Quien aun no ha empezado no entra en el bote hasta que tenga resultado
  const saldos = [...saldoBote(conDatos), ...sinDatos.map(() => 0)]

  const filas: Fila[] = [...conDatos, ...sinDatos.map(t => ({ ...t, puesto: null }))].map((t, i) => ({
    id: t.id, miembros: t.miembros, puesto: t.puesto,
    marcador: t.jugados ? cfg.marcador(t) : '–',
    detalle: t.jugados ? (cfg.detalle?.(t) ?? '') : 'Sin empezar',
    // Una clasificacion sin rivales no reparte nada
    saldo: c.lados.length > 1 ? saldos[i]! : 0,
  }))

  const hoyos: Record<number, string> = {}
  const escribir = cfg.enHoyo ?? (v => conMenos(v))
  c.hoyos.forEach((h, i) => {
    if (!c.cerrado(h)) return
    const partes = tanteos.filter(t => t.porHoyo[i] !== null).map(t => `${c.nombre(t)} ${escribir(t.porHoyo[i]!, h)}`)
    hoyos[h.n] = [cfg.notaHoyo?.(h), partes.join(' · ')].filter(Boolean).join(': ')
  })

  const primeros = conDatos.filter(t => t.puesto === 1)
  let estado = 'Sin empezar'
  if (primeros.length) {
    const quien = lista(primeros.map(t => c.nombre(t)))
    const cuanto = cfg.marcador(primeros[0]!)
    const varios = esPlural(primeros[0]!)
    if (c.lados.length === 1) estado = `${quien}: ${cuanto} ${cfg.unidad}`
    else if (primeros.length > 1) estado = `${c.terminado ? 'Empatan' : 'Van empatados'} ${quien} con ${cuanto}`
    else if (c.terminado) estado = `${varios ? 'Ganan' : 'Gana'} ${quien} con ${cuanto}`
    else estado = `${varios ? 'Van primeros' : 'Va primero'} ${quien} con ${cuanto}`
    // Si el empate a puntos se ha deshecho, hay que decir como
    const segundo = conDatos[1]
    if (conDesempate && primeros.length === 1 && segundo && segundo.total === primeros[0]!.total) {
      estado += ' (desempate por los últimos hoyos)'
    }
  }

  return {
    filas, unidad: cfg.unidad, estado, hoyos,
    siguiente: c.proximo && conDatos.length ? (cfg.siguiente?.(conDatos) ?? null) : null,
    pendiente: cfg.pendiente ?? null,
    terminado: c.terminado,
  }
}

/** Resumen de la tarjeta de alguien: "86 golpes" o "52 golpes, 2 rayas" */
export function golpesDe(c: Ctx, id: string): string {
  let golpes = 0
  let rayas = 0
  for (const h of c.hoyos) {
    const celda = c.celda(id, h)
    if (celda?.raya) rayas++
    else if (celda) golpes += celda.bruto
  }
  return [plural(golpes, 'golpe'), rayas ? plural(rayas, 'raya') : ''].filter(Boolean).join(', ')
}

/** Numero entre 1 y 3 que depende solo de la partida, el juego y el hoyo */
export function multiplicadorDe(partidaId: string, juegoId: string, hoyo: number): number {
  let h = 2166136261
  for (const ch of `${partidaId}|${juegoId}|${hoyo}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  h ^= h >>> 15
  h = Math.imul(h, 2246822519)
  h ^= h >>> 13
  return ((h >>> 0) % 3) + 1
}
