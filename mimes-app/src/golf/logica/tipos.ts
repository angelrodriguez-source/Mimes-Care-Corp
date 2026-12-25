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

export interface Campo {
  id: string
  nombre: string
  hoyos: Hoyo[]
  barras: Barra[]
}

export interface JugadorBasico {
  id: string
  apodo: string
  activo: boolean
  indice: number | null
}

export interface Liga {
  id: string
  nombre: string
  /** Cuantas partidas cuentan por jugador; null = todas */
  mejores: number | null
  activa: boolean
}

export type Salida = 'recta' | 'izquierda' | 'derecha'

/** Lo que se apunta de un hoyo. Sin golpes y sin raya = pendiente. */
export interface Apunte {
  golpes: number | null
  raya: boolean
  putts: number | null
  salida: Salida | null
  penalidad: number | null
  bunker: boolean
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
  /** Golpes que recibe en la partida */
  hcp: number
}

export type Modalidad = 'stableford' | 'medal'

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
  /** Por clave `${jugador}:${hoyo}` */
  golpes: Record<string, Golpe>
}

export const claveGolpe = (jugador: string, hoyo: number) => `${jugador}:${hoyo}`
export const SIN_APUNTAR: Apunte = { golpes: null, raya: false, putts: null, salida: null, penalidad: null, bunker: false }
