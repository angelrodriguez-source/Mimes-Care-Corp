/** comun.ts — Piezas que comparten varios formatos: opciones, ventajas y tablas de puntos. */
import type { Juego } from '../../tipos'
import type { Celda, Opcion, Ventaja } from '../nucleo'

export const DESEMPATE: Opcion = {
  clave: 'desempate', nombre: 'Si hay empate final', defecto: 'ultimos',
  valores: [
    { valor: 'ultimos', texto: 'Mejores últimos 9, 6, 3 y 1 hoyos' },
    { valor: 'compartido', texto: 'Victoria compartida' },
  ],
}

export const MODO_BANDO: Opcion = {
  clave: 'modo', nombre: 'Se cuenta por', defecto: 'stableford',
  valores: [
    { valor: 'stableford', texto: 'Puntos Stableford' },
    { valor: 'golpes', texto: 'Golpes' },
    { valor: 'match', texto: 'Match play (dos bandos)' },
  ],
}

export const MODO_EQUIPO: Opcion = {
  clave: 'modo', nombre: 'Se cuenta por', defecto: 'stableford',
  valores: [{ valor: 'stableford', texto: 'Puntos Stableford' }, { valor: 'golpes', texto: 'Golpes' }],
}

/** Cada uno recibe un porcentaje de su handicap */
export const pleno = (pct: number, explica: string): Ventaja => ({ modo: 'pleno', pct: () => pct, explica })

/** El de handicap mas bajo juega a cero y los demas reciben la diferencia */
export const diferencia = (pct: number, explica: string): Ventaja => ({ modo: 'diferencia', pct: () => pct, explica })

export const SIN_RECOMENDACION =
  'No hay recomendación oficial: el de hándicap más bajo juega a cero y los demás reciben la diferencia completa.'

/** Juegos por bandos que se pueden contar por golpes, puntos o match */
export const modoDe = (juego: Juego, defecto: string) => String(juego.opciones?.modo ?? defecto)

// ------------------------------------------------------------
// Tablas Stableford: puntos segun los golpes netos respecto al par
// ------------------------------------------------------------

type Tabla = (sobrePar: number) => number

/** [albatros o mejor, eagle, birdie, par, bogey, doble o peor] */
const porTramos = (p: number[]): Tabla => d => p[Math.min(5, Math.max(0, d + 3))]!

export const TABLAS: Record<string, { nombre: string; puntos: number[]; tabla: Tabla }> = {
  regular: { nombre: 'Regular', puntos: [5, 4, 3, 2, 1, 0], tabla: d => Math.max(0, 2 - d) },
  torneo: { nombre: 'Modificada de torneo', puntos: [8, 5, 2, 0, -1, -3], tabla: porTramos([8, 5, 2, 0, -1, -3]) },
  atrevida: { nombre: 'Atrevida: premia el birdie', puntos: [10, 7, 4, 2, 1, 0], tabla: porTramos([10, 7, 4, 2, 1, 0]) },
  severa: { nombre: 'Severa: castiga el bogey', puntos: [6, 4, 3, 2, 0, -1], tabla: porTramos([6, 4, 3, 2, 0, -1]) },
}

export function tablaDe(op: (clave: string) => string | number | boolean): Tabla {
  const elegida = String(op('tabla'))
  if (elegida === 'medida') {
    return porTramos(['pAlbatros', 'pEagle', 'pBirdie', 'pPar', 'pBogey', 'pDoble'].map(k => Number(op(k))))
  }
  return (TABLAS[elegida] ?? TABLAS.regular!).tabla
}

/** Puntos de una celda; una raya puntua como el peor resultado de la tabla */
export const puntosDe = (tabla: Tabla, celda: Celda) => tabla(celda.raya ? 99 : celda.neto - celda.par)

/** Nombre del resultado bruto respecto al par */
export function nombreResultado(bruto: number, par: number): string {
  if (bruto === 1) return 'hoyo en uno'
  const nombres: Record<number, string> = { [-3]: 'albatros', [-2]: 'eagle', [-1]: 'birdie', 0: 'par', 1: 'bogey', 2: 'doble bogey' }
  return nombres[bruto - par] ?? `${bruto} golpes`
}
