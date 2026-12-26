/** partida.ts — Montar una partida nueva, o repetir una que ya se jugo. Puro. */
import { bandosIniciales, comprobarJuego, comprobarMezcla, filasDe, formatoDe, juegoPrincipal, juegosDe } from './motor/catalogo'
import { redondear } from './motor/nucleo'
import { handicapDeCampo } from './puntuacion'
import { claveGolpe, type Ajustes, type Campo, type Hoyo, type Juego, type JugadorBasico, type Participante, type Partida } from './tipos'

export type PartidaNueva = Omit<Partida, 'id' | 'estado' | 'creadaPor' | 'creadaEn' | 'golpes'>

/** Lo que se elige de cada jugador al empezar */
export interface Alta {
  id: string
  indice: number | null
  barra: string | null
  /** Handicap de campo sin redondear */
  hcpCampo: number
}

const acotar = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

const esIndividual = (juego: Juego) => ['golpes', 'stableford'].includes(juego.formato)

/** Porcentaje del juego individual por golpes: el del juego principal si lo es, o el 95 % del WHS */
function porcentajeIndividual(principal: Juego): number {
  return esIndividual(principal) ? (principal.pct ?? 95) : 95
}

/**
 * Ficha de un jugador en la partida. `hcp` son sus golpes en juego
 * individual: es lo que usan las ligas y los numeros, juegue a lo que juegue.
 * Si el juego principal es individual, son los mismos que salen en el
 * marcador, tambien cuando se los han puesto a mano.
 */
export function participante(alta: Alta, principal: Juego): Participante {
  const hcpCampo = acotar(Math.round(alta.hcpCampo * 100) / 100, -20, 72)
  const aMano = esIndividual(principal) ? principal.hcp?.[alta.id] : undefined
  return {
    id: alta.id, indice: alta.indice, barra: alta.barra, hcpCampo,
    hcp: acotar(aMano ?? redondear(hcpCampo * porcentajeIndividual(principal) / 100), -20, 72),
  }
}

/**
 * El juego principal a efectos de dar golpes. En una partida de antes de los
 * juegos, el «a mano» del juego que se deduce es el propio handicap de cada
 * uno: no manda, o cambiarle el handicap de campo no cambiaria nada.
 */
export const principalParaGolpes = (partida: Partida): Juego =>
  (partida.juegos?.length ? juegoPrincipal(partida) : { ...juegoPrincipal(partida), hcp: undefined })

// ---------- Como va una partida abierta ----------

export const enPausa = (partida: Partida): boolean => partida.estado === 'en_juego' && !!partida.ajustes?.pausa
export const esADistancia = (partida: Partida): boolean => !!partida.ajustes?.aDistancia
/** Se esta jugando ahora mismo, todos juntos: es la que pide mirar a cada poco lo que apuntan los demas */
export const enMarcha = (partida: Partida): boolean => partida.estado === 'en_juego' && !enPausa(partida) && !esADistancia(partida)

const hecho = (partida: Partida, fila: string, hoyo: number) => {
  const g = partida.golpes[claveGolpe(fila, hoyo)]
  return !!g && (g.raya || g.golpes !== null)
}
/** Cuantos hoyos lleva apuntados cada fila de la tarjeta */
export const avanceDe = (partida: Partida): { id: string; miembros: string[]; hechos: number }[] =>
  filasDe(partida).map(f => ({ ...f, hechos: partida.hoyos.filter(h => hecho(partida, f.id, h.n)).length }))
/** Casillas (jugador y hoyo) que quedan por apuntar */
export const casillasQueFaltan = (partida: Partida): number =>
  avanceDe(partida).reduce((n, f) => n + partida.hoyos.length - f.hechos, 0)
/** Hoyos que tienen apuntados todos */
export const hoyosCompletos = (partida: Partida): number => {
  const filas = filasDe(partida)
  return partida.hoyos.filter(h => filas.every(f => hecho(partida, f.id, h.n))).length
}

/** Lo que una partida nueva hereda de otra: ni su pausa ni su plazo */
export function ajustesHeredados(ajustes: Ajustes | undefined): Ajustes {
  const { pausa: _pausa, hasta: _hasta, ...resto } = ajustes ?? {}
  return resto
}

/** Los ajustes que valen para ese recorrido: sin concursos de otros hoyos ni un final a ciegas que lo tape entero */
export function ajustesPara(ajustes: Ajustes, hoyos: Hoyo[]): Ajustes {
  const { ciegos, concursos, pausa: _pausa, ...resto } = ajustes
  const suyos = Object.entries(concursos ?? {}).filter(([n]) => hoyos.some(h => h.n === Number(n)))
  return {
    ...resto,
    ...(ciegos && ciegos < hoyos.length ? { ciegos } : {}),
    ...(suyos.length ? { concursos: Object.fromEntries(suyos) } : {}),
  }
}

export function montarPartida(o: {
  campo: Campo
  hoyos: Hoyo[]
  fecha: string
  ligaId: string | null
  altas: Alta[]
  juegos: Juego[]
  ajustes: Ajustes
}): PartidaNueva {
  const principal = o.juegos[0]!
  return {
    campoId: o.campo.id, campo: o.campo.nombre, fecha: o.fecha, hoyos: o.hoyos,
    // Para los moviles con la version anterior y para las ligas
    modalidad: principal.formato === 'golpes' ? 'medal' : 'stableford',
    porcentaje: porcentajeIndividual(principal),
    ligaId: o.ligaId,
    jugadores: o.altas.map(a => participante(a, principal)),
    juegos: o.juegos,
    ajustes: ajustesPara(o.ajustes, o.hoyos),
  }
}

/** Por que no se puede empezar con esos juegos; null si todo cuadra */
export function comprobarJuegos(juegos: Juego[], jugadores: string[]): string | null {
  if (!juegos.length) return 'Elige al menos un juego.'
  for (const j of juegos) {
    const fallo = comprobarJuego(j, jugadores)
    if (fallo) return fallo
  }
  return comprobarMezcla(juegos)
}

/** Juego recien anadido: un id que no este ya en la lista */
export function juegoNuevo(formato: string, juegos: Juego[]): Juego {
  let n = juegos.length + 1
  while (juegos.some(j => j.id === `j${n}`)) n++
  return { id: `j${n}`, formato }
}

/**
 * Deja un juego listo para otros jugadores: quita a quien ya no esta y, si
 * los bandos se quedan cojos, los vacia para que se vuelvan a hacer.
 */
export function adaptarJuego(juego: Juego, jugadores: string[]): Juego {
  const { hcp: _hcp, ...resto } = juego
  const formato = formatoDe(juego.formato)
  if (formato.bandos) {
    const bandos = (juego.bandos ?? []).map(b => b.filter(id => jugadores.includes(id))).filter(b => b.length)
    const completos = bandos.flat().length === (juego.bandos ?? []).flat().length
    return { ...resto, bandos: completos ? bandos : [] }
  }
  const quien = juego.quien?.filter(id => jugadores.includes(id))
  return { ...resto, quien: quien?.length ? quien : undefined }
}

/**
 * Los juegos tras cambiar quien juega. Si un juego por bandos llevaba a
 * todos, o se ha quedado cojo, los bandos se rehacen por handicap.
 */
export function ajustarJuegos(juegos: Juego[], antes: string[], ahora: { id: string; hcp: number }[]): Juego[] {
  const ids = ahora.map(j => j.id)
  // Solo ha cambiado el orden de salida: los equipos hechos a mano se respetan
  if (antes.length === ids.length && antes.every(id => ids.includes(id))) return juegos
  return juegos.map((juego) => {
    const formato = formatoDe(juego.formato)
    const adaptado = adaptarJuego(juego, ids)
    if (!formato.bandos) return adaptado
    const eranTodos = (juego.bandos ?? []).flat().length === antes.length
    const rehacer = !adaptado.bandos?.length || eranTodos || comprobarJuego(adaptado, ids) !== null
    return rehacer ? { ...adaptado, bandos: bandosIniciales(formato, ahora) } : adaptado
  })
}

/**
 * Lo que hay que guardar al cambiar los juegos con la partida empezada:
 *  - en una sola bola la tarjeta del bando cuelga de su primer miembro, asi
 *    que quien ya la lleva sigue el primero aunque se rehagan los equipos;
 *  - los golpes individuales de cada uno siguen al juego principal.
 */
export function cambiarJuegos(partida: Partida, juegos: Juego[]): { juegos: Juego[]; hcp?: Record<string, number> } {
  const [principal, ...resto] = juegos
  if (!principal) return { juegos }
  // Lleva la tarjeta quien tiene golpes de verdad; las rayas (que tambien se ponen solas) solo desempatan
  const peso = (id: string) => partida.hoyos.reduce((suma, h) => {
    const g = partida.golpes[claveGolpe(id, h.n)]
    return suma + (g?.golpes != null ? 100 : g?.raya ? 1 : 0)
  }, 0)
  const conTarjeta = (juego: Juego): Juego => (formatoDe(juego.formato).unaBola
    ? { ...juego, bandos: juego.bandos?.map(b => [...b].sort((x, y) => peso(y) - peso(x))) }
    : juego)
  const nuevo = conTarjeta(principal)

  // Solo se toca lo que cambia por el juego: un handicap de antes de que hubiera juegos se queda como esta
  const antes = juegoPrincipal(partida)
  const hcp: Record<string, number> = {}
  for (const j of partida.jugadores) {
    if (j.hcpCampo == null) continue
    const alta = { ...j, hcpCampo: j.hcpCampo }
    const suyo = participante(alta, nuevo).hcp
    if (suyo !== participante(alta, antes).hcp && suyo !== j.hcp) hcp[j.id] = suyo
  }
  return { juegos: [nuevo, ...resto.map(conTarjeta)], ...(Object.keys(hcp).length ? { hcp } : {}) }
}

/** Partida sin guardar, para ensenar los golpes de ventaja antes de empezar */
export const borradorDe = (nueva: PartidaNueva): Partida =>
  ({ ...nueva, id: 'borrador', estado: 'en_juego', creadaPor: '', creadaEn: '', golpes: {} })

/**
 * La misma partida, hoy: mismo campo, mismos jugadores y mismos juegos. Los
 * handicaps se recalculan con el indice que tenga ahora cada uno.
 */
export function repetir(partida: Partida, campo: Campo | undefined, jugadores: JugadorBasico[], fecha: string): PartidaNueva | null {
  const presentes = partida.jugadores.filter(p => jugadores.some(j => j.id === p.id && j.activo))
  if (!campo || !presentes.length) return null
  const ids = presentes.map(p => p.id)
  // El recorrido se toma del campo de hoy, por si se ha corregido la tarjeta
  const hoyos = partida.hoyos.map(h => campo.hoyos.find(x => x.n === h.n && campo.hoyos.length >= partida.hoyos.length) ?? h)
  const altas: Alta[] = presentes.map((p) => {
    const indice = jugadores.find(j => j.id === p.id)?.indice ?? p.indice
    const barra = campo.barras.find(b => b.nombre === p.barra) ?? campo.barras[0]
    return {
      id: p.id, indice, barra: barra?.nombre ?? null,
      hcpCampo: indice === null ? (p.hcpCampo ?? p.hcp) : handicapDeCampo(indice, barra, campo.hoyos, hoyos.length),
    }
  })
  const juegos = juegosDe(partida).map(j => adaptarJuego(j, ids))
  if (comprobarJuegos(juegos, ids)) return null
  return montarPartida({ campo, hoyos, fecha, ligaId: partida.ligaId, altas, juegos, ajustes: ajustesHeredados(partida.ajustes) })
}

/** Quien puede cambiar una partida: el admin, quien la creo y quien juega en ella */
export const puedeTocar = (p: Partida, yo: string | undefined, admin: boolean) =>
  admin || (!!yo && (p.creadaPor === yo || p.jugadores.some(j => j.id === yo)))

