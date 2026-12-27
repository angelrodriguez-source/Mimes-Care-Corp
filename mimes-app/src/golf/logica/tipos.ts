/** tipos.ts — Los datos de MimesGolf, tal como viajan y se guardan en el movil. */

export interface Hoyo {
  n: number
  par: number
  /** Handicap del hoyo: 1 = el mas dificil */
  hcp: number
}

export interface Barra {
  nombre: string
  slope: number | null
  /** Valor de campo */
  valor: number | null
}

/** [latitud, longitud] */
export type Punto = [number, number]

export interface Campo {
  id: string
  nombre: string
  hoyos: Hoyo[]
  barras: Barra[]
  lat?: number | null
  lon?: number | null
  /** Centro de cada green, por numero de hoyo: del mapa, tecleado o marcado por quien pasa por alli */
  greens?: Record<string, Punto>
  /** Quien lo dio de alta y quien lo toco por ultima vez (id de jugador) */
  creadoPor?: string
  /** Sin fecha en los campos anteriores a que se apuntara */
  creadoEn?: string | null
  editadoPor?: string
  editadoEn?: string
  /** Repetido o dado de alta por error: no se ofrece, pero las partidas jugadas en el siguen igual */
  retirado?: boolean
}

/** Un cambio apuntado en el historial de un campo */
export interface CambioCampo {
  id: number
  por: string
  que: 'creado' | 'tarjeta' | 'greens' | 'retirado' | 'recuperado'
  cuando: string
  /** 'tarjeta': lo que habia antes. 'greens': los hoyos tocados */
  detalle?: { nombre?: string; hoyos?: Hoyo[] | number[]; barras?: Barra[] } | null
}

/** Una partida guardada para repetirla con un toque */
export interface Plantilla {
  id: string
  nombre: string
  campoId: string | null
  recorrido: string
  jugadores: string[]
  juegos: Juego[]
  ajustes?: Ajustes
}

/** Lo que cada jugador ajusta de si mismo. Lo ven los demas del grupo */
export interface Perfil {
  /** Color de su ficha */
  color?: string
  /** Barras desde las que suele salir */
  barra?: string
  lema?: string
  /** Numero de licencia federativa, tal como viene en el carne (letras y cifras, sin espacios) */
  licencia?: string
  /** Cuanto detalle apunta de cada hoyo */
  detalle?: 'rapido' | 'normal' | 'completo'
  /** Metros que hace con cada palo (por id de palo): con ellos recomienda el caddy */
  distancias?: Record<string, number>
  /** Los palos que lleva en la bolsa (por id). Sin decirlo, los que tiene medidos o un juego corriente */
  palos?: string[]
  plantillas?: Plantilla[]
}

export interface JugadorBasico {
  id: string
  apodo: string
  activo: boolean
  indice: number | null
  perfil?: Perfil
  /** Sin cuenta: otro le apunta los golpes */
  invitado?: boolean
  /** Version de su foto de perfil; sin ella, no tiene. La imagen se pide aparte */
  foto?: number | null
}

/** Una meta para la pena o para uno mismo. El progreso se calcula con las partidas */
export interface Reto {
  id: string
  nombre: string
  /** Que se cuenta: id en el catalogo de `logica/retos.ts` */
  tipo: string
  meta: number
  /** AAAA-MM-DD */
  desde: string
  hasta: string | null
  /** Solo lo ve quien lo creo */
  personal: boolean
  creadoPor: string
}

/** Una foto con su texto: de una partida (y quiza de un hoyo) o, sin partida, una publicacion del muro */
export interface Momento {
  id: string
  partida: string | null
  campo: string | null
  /** El dia de la partida; en una publicacion, el dia en que se colgo */
  fecha: string
  hoyo: number | null
  autor: string
  texto: string
  /** Cuando se subio */
  en: string
  /** Miniatura JPEG en base64 */
  mini: string
  /** A cuantos les gusta, y si a mi tambien. Solo lo trae el muro */
  gustan?: number
  meGusta?: boolean
}

export interface Liga {
  id: string
  nombre: string
  /** Cuantas partidas cuentan por jugador; null = todas */
  mejores: number | null
  activa: boolean
}

export type Salida = 'recta' | 'izquierda' | 'derecha'

/**
 * Lo que algun juego necesita saber de un hoyo ademas de los golpes.
 * Va en la fila del jugador al que afecta y se sincroniza como un golpe mas.
 */
export interface Extra {
  /** En la fila del lobo: id de la pareja elegida, 'solo' o 'ciego' */
  lobo?: string
  /** Bingo Bango Bongo: primero en green, mas cerca, primero en embocar */
  bingo?: boolean
  bango?: boolean
  bongo?: boolean
  /** Borron: este hoyo no le cuenta */
  borron?: boolean
  /** Concursos ganados en este hoyo: 'cerca', 'largo', 'recto', 'putt', 'bunker' */
  premios?: string[]
  /** Scramble: de quien es la salida elegida (en la fila del equipo) */
  salidaDe?: string
  /** Golpe a golpe: cada golpe con su palo y donde acabo (ver `logica/tiros.ts`) */
  tiros?: string
}

/** Lo que se apunta de un hoyo. Sin golpes y sin raya = pendiente. */
export interface Apunte {
  golpes: number | null
  raya: boolean
  putts: number | null
  salida: Salida | null
  penalidad: number | null
  bunker: boolean
  extra?: Extra | null
}

export interface Golpe extends Apunte {
  /** Ultima version conocida del servidor; 0 = aun no ha subido */
  version: number
  /** Orden de la edicion: siempre crece, para descartar subidas atrasadas */
  marca?: number
  /** Cambiado aqui y pendiente de subir */
  sucio?: boolean
  /** Otro movil apunto algo distinto: hay que elegir */
  conflicto?: Apunte & { por: string; version: number }
}

export interface Participante {
  id: string
  indice: number | null
  barra: string | null
  /** Golpes que recibe en el juego principal */
  hcp: number
  /** Handicap de campo para los hoyos de la partida, sin redondear */
  hcpCampo?: number | null
}

export type Modalidad = 'stableford' | 'medal'

/** Uno de los juegos que se disputan sobre la tarjeta de la partida */
export interface Juego {
  /** Unico dentro de la partida */
  id: string
  /** Id del formato en el catalogo del motor */
  formato: string
  /** Quien lo juega; sin lista, todos los de la partida */
  quien?: string[]
  /** Parejas o equipos, por id de jugador */
  bandos?: string[][]
  /** Porcentaje de handicap; sin el, el recomendado para el formato */
  pct?: number
  /** Golpes puestos a mano para un jugador o bando: mandan sobre el calculo */
  hcp?: Record<string, number>
  /** Variantes y reglas de la casa */
  opciones?: Record<string, string | number | boolean>
  /** Lo que vale cada unidad en el reparto; 0 o nada = solo por el honor */
  valor?: number
}

export interface Ajustes {
  /** 'practica' y 'simulador' no cuentan para estadisticas ni ligas */
  tipo?: 'normal' | 'practica' | 'simulador'
  /** Final a ciegas: numero de hoyos finales cuyo resultado se oculta hasta cerrar */
  ciegos?: number
  /** Como se llama la unidad del reparto: 'puntos', '€', 'cañas'... */
  unidad?: string
  /** Concursos por hoyo: { 3: ['cerca'], 12: ['largo'] } */
  concursos?: Record<string, string[]>
  /** En pausa desde ese momento: sigue abierta, pero nadie la esta jugando */
  pausa?: string
  /** A distancia: cada uno juega sus hoyos cuando puede, y solo se apunta lo de quien juega */
  aDistancia?: boolean
  /** A distancia: ultimo dia para jugarla (AAAA-MM-DD). Solo informa: no la cierra */
  hasta?: string
}

export interface Partida {
  id: string
  campoId: string | null
  campo: string
  /** AAAA-MM-DD */
  fecha: string
  hoyos: Hoyo[]
  modalidad: Modalidad
  porcentaje: number
  estado: 'en_juego' | 'cerrada'
  ligaId: string | null
  creadaPor: string
  creadaEn: string
  jugadores: Participante[]
  /** Sin juegos = partida antigua: vale `modalidad` */
  juegos?: Juego[]
  ajustes?: Ajustes
  /** Hay un enlace vivo para seguirla desde fuera. Lo dice el servidor; el enlace no se guarda en el movil */
  compartida?: boolean
  /** Cuantas fotos tiene. Lo dice el servidor */
  fotos?: number
  /** Por clave `${jugador}:${hoyo}` */
  golpes: Record<string, Golpe>
}

/**
 * Lo que recibe quien sigue una partida con su enlace, sin ser del grupo:
 * esa partida y nada mas (ni correos, ni indices, ni otros jugadores, ni lo
 * que vale el punto). Van los golpes de ventaja de cada uno en esa partida,
 * que hacen falta para calcular el marcador.
 */
export interface PartidaVista extends Pick<Partida, 'campo' | 'fecha' | 'hoyos' | 'modalidad' | 'porcentaje' | 'estado'> {
  ahora: string
  juegos: Juego[] | null
  ajustes: Ajustes | null
  jugadores: { id: string; apodo: string; color: string | null; hcp: number; hcpCampo: number | null }[]
  golpes: { jugador: string; hoyo: number; golpes: number | null; raya: boolean; putts: number | null; extra: Extra | null }[]
}

export const claveGolpe = (jugador: string, hoyo: number) => `${jugador}:${hoyo}`
export const SIN_APUNTAR: Apunte = { golpes: null, raya: false, putts: null, salida: null, penalidad: null, bunker: false, extra: null }

const DE_GOLPES = ['golpes', 'raya', 'putts', 'salida', 'penalidad', 'bunker'] as const
const sinGolpes = (a: Apunte) => DE_GOLPES.every(k => !a[k])

/**
 * Dos moviles han tocado el mismo hoyo a la vez. Si uno solo puso lo extra
 * (el lobo, un premio) y el otro los golpes, o los golpes coinciden, se
 * juntan sin preguntar a nadie. null = no cuadran: hay que preguntar.
 */
export function fundir(mio: Apunte, suyo: Apunte): Apunte | null {
  const mismos = DE_GOLPES.every(k => mio[k] === suyo[k])
  if (!mismos && !sinGolpes(mio) && !sinGolpes(suyo)) return null
  const a = mio.extra ?? {}
  const b = suyo.extra ?? {}
  // Lo que solo admite una respuesta no se puede juntar si cada uno dio la suya
  if ((['lobo', 'salidaDe', 'tiros'] as const).some(k => a[k] && b[k] && a[k] !== b[k])) return null
  const { golpes, raya, putts, salida, penalidad, bunker } = sinGolpes(mio) ? suyo : mio
  return {
    golpes, raya, putts, salida, penalidad, bunker,
    extra: limpiarExtra({ ...b, ...a, premios: [...new Set([...(b.premios ?? []), ...(a.premios ?? [])])] }),
  }
}

/** Extra sin claves vacias y siempre en el mismo orden, para poder compararlo */
export function limpiarExtra(extra: Extra | null | undefined): Extra | null {
  const claves = Object.keys(extra ?? {}).sort() as (keyof Extra)[]
  const limpio: Record<string, unknown> = {}
  for (const k of claves) {
    const v = extra![k]
    if (v === undefined || v === null || v === false || v === '' || (Array.isArray(v) && !v.length)) continue
    limpio[k] = Array.isArray(v) ? [...v].sort() : v
  }
  return Object.keys(limpio).length ? (limpio as Extra) : null
}
