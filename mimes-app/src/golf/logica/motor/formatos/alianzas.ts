/** alianzas.ts — Wolf: cuatro jugadores y parejas que cambian en cada hoyo. */
import type { Hoyo } from '../../tipos'
import { conMas, conPuestos, lista, type Fila, type Formato } from '../nucleo'
import { diferencia, SIN_RECOMENDACION } from './comun'

export const wolf: Formato = {
  id: 'wolf', nombre: 'Wolf', familia: 'alianzas',
  mecanica: 'El lobo rota; tras ver las salidas elige pareja o juega solo contra tres',
  reglas: 'Cuatro jugadores. El lobo rota en cada hoyo y, viendo las salidas, elige pareja o va solo. A mejor bola neta: en parejas, cada ganador cobra 1 a un rival; el lobo solo cobra o paga 2 a cada uno, y 3 si lo anunció antes de que nadie saliera. Los empates no cuentan.',
  jugadores: [4, 4],
  pide: ['lobo'],
  opciones: [
    {
      clave: 'ultimos', nombre: 'Lobo en los dos últimos hoyos', defecto: 'ultimo',
      valores: [{ valor: 'ultimo', texto: 'El que va último' }, { valor: 'rotacion', texto: 'Sigue la rotación' }],
    },
  ],
  ventaja: diferencia(100, SIN_RECOMENDACION),
  calcular: (c) => {
    const saldos = new Map(c.jugadores.map(id => [id, 0]))
    const hoyos: Record<number, string> = {}
    const sinElegir: number[] = []
    const total = c.partida.hoyos.length

    /** A quien le toca ser lobo, con lo que va ganando cada uno hasta ese hoyo */
    const leToca = (h: Hoyo) => {
      const i = c.partida.hoyos.indexOf(h)
      if (c.op('ultimos') === 'ultimo' && total > 4 && i >= total - 2) {
        const peor = Math.min(...saldos.values())
        return c.jugadores.find(id => saldos.get(id) === peor)!
      }
      return c.jugadores[i % c.jugadores.length]!
    }

    for (const h of c.partida.hoyos) {
      if (!c.hoyos.includes(h) || !c.cerrado(h)) continue
      // Manda lo que el grupo apunto: el lobo es quien tiene la eleccion en su fila
      const lobo = c.jugadores.find(id => c.extra(id, h).lobo) ?? leToca(h)
      const eleccion = c.extra(lobo, h).lobo
      if (!eleccion) {
        sinElegir.push(h.n)
        hoyos[h.n] = `Lobo ${c.nombre(lobo)}: falta apuntar con quién fue`
        continue
      }
      const solo = eleccion === 'solo' || eleccion === 'ciego' || !c.jugadores.includes(eleccion) || eleccion === lobo
      const manada = solo ? [lobo] : [lobo, eleccion]
      const resto = c.jugadores.filter(id => !manada.includes(id))
      const mejor = (ids: string[]) => Math.min(...ids.map(id => c.celda(id, h)?.comp ?? Infinity))
      const [suya, ajena] = [mejor(manada), mejor(resto)]
      const quien = solo ? `${c.nombre(lobo)} va solo${eleccion === 'ciego' ? ' a ciegas' : ''}` : `${c.nombre(lobo)} con ${c.nombre(eleccion)}`
      if (suya === ajena) {
        hoyos[h.n] = `Lobo ${quien}: empate`
        continue
      }
      const gana = suya < ajena
      // En parejas cada uno se juega 1; el lobo solo se juega 2 (o 3) contra cada rival
      const unidad = solo ? (eleccion === 'ciego' ? 3 : 2) : 1
      const paraManada = solo ? unidad * resto.length : unidad
      for (const id of manada) saldos.set(id, saldos.get(id)! + (gana ? paraManada : -paraManada))
      for (const id of resto) saldos.set(id, saldos.get(id)! + (gana ? -unidad : unidad))
      hoyos[h.n] = `Lobo ${quien}: ${gana ? `gana${solo ? '' : 'n'}` : `pierde${solo ? '' : 'n'}`} (${conMas(gana ? paraManada : -paraManada)}${solo ? '' : ' cada uno'})`
    }

    const empezado = c.cerrados.length > 0
    const orden = conPuestos(c.jugadores.map(id => ({ id })), (a, b) => saldos.get(b.id)! - saldos.get(a.id)!)
    const filas: Fila[] = orden.map(f => ({
      id: f.id, miembros: [f.id], puesto: empezado ? f.puesto : null,
      marcador: empezado ? conMas(saldos.get(f.id)!) : '–', detalle: empezado ? '' : 'Sin empezar', saldo: saldos.get(f.id)!,
    }))
    const primeros = orden.filter(f => f.puesto === 1)
    return {
      filas, unidad: 'puntos', hoyos,
      estado: !empezado ? 'Sin empezar'
        : primeros.length === c.jugadores.length ? 'Todos igualados'
        : `${c.terminado ? (primeros.length > 1 ? 'Ganan' : 'Gana') : (primeros.length > 1 ? 'Van primeros' : 'Va primero')} ${lista(primeros.map(f => c.nombre(f.id)))} con ${conMas(saldos.get(primeros[0]!.id)!)}`,
      siguiente: c.proximo ? `El lobo es ${c.nombre(leToca(c.proximo))}.` : null,
      pendiente: sinElegir.length ? `Falta apuntar la elección del lobo en ${sinElegir.length === 1 ? 'el hoyo' : 'los hoyos'} ${lista(sinElegir.map(String))}.` : null,
      terminado: c.terminado,
    }
  },
}

/** A quien le toca ser lobo en un hoyo, para proponerlo en la pantalla de apuntar */
export function loboDe(c: Parameters<Formato['calcular']>[0], hoyo: Hoyo): string {
  const yaElegido = c.jugadores.find(id => c.extra(id, hoyo).lobo)
  if (yaElegido) return yaElegido
  const i = c.partida.hoyos.indexOf(hoyo)
  const total = c.partida.hoyos.length
  if (c.op('ultimos') === 'ultimo' && total > 4 && i >= total - 2) {
    const filas = wolf.calcular(c).filas
    const peor = Math.min(...filas.map(f => f.saldo))
    return c.jugadores.find(id => filas.find(f => f.id === id)?.saldo === peor) ?? c.jugadores[0]!
  }
  return c.jugadores[i % c.jugadores.length]!
}
