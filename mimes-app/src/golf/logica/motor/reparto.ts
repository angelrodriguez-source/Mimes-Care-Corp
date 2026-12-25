/**
 * reparto.ts — Las cuentas entre amigos: quien debe que a quien, con los
 * minimos pagos posibles. La app solo hace la cuenta; no mueve dinero.
 */
import { claveGolpe, type Hoyo, type Partida } from '../tipos'
import { calcularJuego, formatoDe, juegosDe } from './catalogo'
import type { ResultadoJuego } from './nucleo'

export interface Pago { de: string; a: string; cuanto: number }

export interface Cuentas {
  /** Lo que gana (o pierde) cada jugador sumando todos los juegos */
  saldos: Map<string, number>
  pagos: Pago[]
  /** De donde sale: una linea por juego con valor */
  porJuego: { juego: string; nombre: string; valor: number; saldos: Map<string, number> }[]
}

const centimos = (n: number) => Math.round(n * 100)

/** Minimos pagos: el que mas debe paga al que mas tiene que cobrar, y se repite */
export function saldar(saldos: Map<string, number>): Pago[] {
  // `resto` es lo que el redondeo se ha comido, en millonesimas de centimo para poder comparar
  const cuentas = [...saldos].map(([id, s]) => ({ id, s: centimos(s), resto: Math.round((s * 100 - centimos(s)) * 1e6) }))
  // El redondeo puede dejar centimos sueltos: cada uno se ajusta a quien mas se redondeo
  // y, a igualdad, a quien mas cobra (nadie paga de mas)
  const descuadre = cuentas.reduce((t, x) => t + x.s, 0)
  const paso = Math.sign(descuadre)
  const masRedondeados = [...cuentas].sort((x, y) => (x.resto - y.resto) * paso || y.s - x.s)
  for (const cuenta of masRedondeados.slice(0, Math.abs(descuadre))) cuenta.s -= paso

  const pagos: Pago[] = []
  for (;;) {
    const debe = cuentas.reduce((m, x) => (x.s < m.s ? x : m), { id: '', s: 0 })
    const cobra = cuentas.reduce((m, x) => (x.s > m.s ? x : m), { id: '', s: 0 })
    if (!debe.s || !cobra.s) break
    const cuanto = Math.min(-debe.s, cobra.s)
    pagos.push({ de: debe.id, a: cobra.id, cuanto: cuanto / 100 })
    debe.s += cuanto
    cobra.s -= cuanto
  }
  return pagos
}

/** Cuentas de una partida a partir de los resultados de sus juegos */
export function cuentasDe(partida: Partida, resultados: Map<string, ResultadoJuego>): Cuentas {
  const saldos = new Map(partida.jugadores.map(j => [j.id, 0]))
  const porJuego: Cuentas['porJuego'] = []
  for (const juego of juegosDe(partida)) {
    const valor = juego.valor ?? 0
    const r = resultados.get(juego.id)
    if (!valor || !r) continue
    const suyos = new Map<string, number>()
    for (const fila of r.filas) {
      for (const id of fila.miembros) {
        suyos.set(id, (suyos.get(id) ?? 0) + fila.saldo * valor)
        saldos.set(id, (saldos.get(id) ?? 0) + fila.saldo * valor)
      }
    }
    if ([...suyos.values()].some(Boolean)) porJuego.push({ juego: juego.id, nombre: formatoDe(juego.formato).nombre, valor, saldos: suyos })
  }
  return { saldos, pagos: saldar(saldos), porJuego }
}

/** Todos los juegos de la partida, calculados */
export function resultadosDe(partida: Partida, apodo: (id: string) => string): Map<string, ResultadoJuego> {
  return new Map(juegosDe(partida).map(j => [j.id, calcularJuego(partida, j, apodo)]))
}

// ------------------------------------------------------------
// Concursos: premios sueltos en hoyos concretos
// ------------------------------------------------------------

export const CONCURSOS: Record<string, string> = {
  cerca: 'Bola más cercana',
  largo: 'Drive más largo',
  recto: 'Drive más recto',
  putt: 'Putt más largo',
  bunker: 'Mejor salida de búnker',
}

export interface Concurso { hoyo: Hoyo; tipo: string; nombre: string; ganador: string | null }

export function concursosDe(partida: Partida): Concurso[] {
  return partida.hoyos.flatMap(hoyo => (partida.ajustes?.concursos?.[hoyo.n] ?? []).map(tipo => ({
    hoyo, tipo, nombre: CONCURSOS[tipo] ?? tipo,
    ganador: partida.jugadores.find(j => partida.golpes[claveGolpe(j.id, hoyo.n)]?.extra?.premios?.includes(tipo))?.id ?? null,
  })))
}
