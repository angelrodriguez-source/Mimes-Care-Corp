/** ayudas.ts — Partidas de ejemplo para las pruebas del motor. */
import { claveGolpe, type Extra, type Golpe, type Hoyo, type Juego, type Partida } from '../logica/tipos'
import { calcularJuego } from '../logica/motor/catalogo'
import type { ResultadoJuego } from '../logica/motor/nucleo'

/** Par 72 corriente; el handicap de hoyo alterna impares en la ida y pares en la vuelta */
const PARES = [4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 5, 4]
const DIFICULTAD = [7, 3, 15, 11, 1, 9, 17, 13, 5, 8, 4, 16, 12, 2, 10, 18, 14, 6]

export const campo18 = (): Hoyo[] => PARES.map((par, i) => ({ n: i + 1, par, hcp: DIFICULTAD[i]! }))
/** N hoyos par 4, del mas dificil al mas facil */
export const pares4 = (n: number): Hoyo[] => Array.from({ length: n }, (_, i) => ({ n: i + 1, par: 4, hcp: i + 1 }))

/** Un resultado por hoyo: golpes, 'x' = raya, null = sin apuntar */
export type Tarjeta = (number | 'x' | null)[]

interface Ejemplo {
  hoyos?: Hoyo[]
  /** Handicap de campo de cada jugador, en orden de juego */
  jugadores: Record<string, number>
  tarjetas: Record<string, Tarjeta>
  juegos?: Juego[]
  estado?: Partida['estado']
  /** Por clave `jugador:hoyo` */
  extra?: Record<string, Extra>
  putts?: Record<string, number>
  ciegos?: number
}

export function partidaDe(e: Ejemplo): Partida {
  const hoyos = e.hoyos ?? pares4(Math.max(...Object.values(e.tarjetas).map(t => t.length)))
  const golpes: Record<string, Golpe> = {}
  const fila = (clave: string): Golpe =>
    (golpes[clave] ??= { golpes: null, raya: false, putts: null, salida: null, penalidad: null, bunker: false, extra: null, version: 1 })
  for (const [id, tarjeta] of Object.entries(e.tarjetas)) {
    tarjeta.forEach((v, i) => {
      if (v === null) return
      const g = fila(claveGolpe(id, hoyos[i]!.n))
      if (v === 'x') g.raya = true
      else g.golpes = v
    })
  }
  for (const [clave, extra] of Object.entries(e.extra ?? {})) fila(clave).extra = extra
  for (const [clave, putts] of Object.entries(e.putts ?? {})) fila(clave).putts = putts
  return {
    id: 'p1', campoId: null, campo: 'Campo de pruebas', fecha: '2027-01-01', hoyos,
    modalidad: 'stableford', porcentaje: 100, estado: e.estado ?? 'en_juego', ligaId: null,
    creadaPor: Object.keys(e.jugadores)[0]!, creadaEn: '2027-01-01T09:00:00Z',
    jugadores: Object.entries(e.jugadores).map(([id, hcp]) => ({ id, indice: hcp, barra: null, hcp: Math.round(hcp), hcpCampo: hcp })),
    juegos: e.juegos,
    ajustes: e.ciegos ? { ciegos: e.ciegos } : undefined,
    golpes,
  }
}

export const apodo = (id: string) => id

/** Calcula el primer juego de la partida de ejemplo */
export function jugar(e: Ejemplo & { juego: Omit<Juego, 'id'> }): ResultadoJuego & { de(id: string): ResultadoJuego['filas'][number] } {
  const juego = { id: 'j1', ...e.juego }
  const r = calcularJuego(partidaDe({ ...e, juegos: [juego] }), juego, apodo)
  return { ...r, de: id => r.filas.find(f => f.miembros.includes(id))! }
}

/** Saldo de cada jugador, por id */
export const saldos = (r: ResultadoJuego) =>
  Object.fromEntries(r.filas.flatMap(f => f.miembros.map(id => [id, f.saldo])))
