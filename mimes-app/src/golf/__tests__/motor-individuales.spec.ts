import { describe, expect, it } from 'vitest'
import { multiplicadorDe, redondear, saldoBote, saldoPuntos, premiosPorPuesto } from '../logica/motor/nucleo'
import { campo18, jugar, pares4, saldos } from './ayudas'

describe('piezas comunes', () => {
  it('redondea el handicap con la mitad hacia arriba, tambien en negativo', () => {
    expect(redondear(14.5)).toBe(15)
    expect(redondear(14.49)).toBe(14)
    expect(redondear(-0.5)).toBe(0)
    expect(redondear(-1.5)).toBe(-1)
    expect(redondear(18.45 * 100 / 100)).toBe(18)
  })

  it('el bote se reparte entre los primeros y suma cero', () => {
    const fila = (puesto: number, n = 1) => ({ puesto, miembros: Array(n).fill('x') })
    expect(saldoBote([fila(1), fila(2), fila(3), fila(4)])).toEqual([3, -1, -1, -1])
    expect(saldoBote([fila(1), fila(1), fila(3), fila(4)])).toEqual([1, 1, -1, -1])
    expect(saldoBote([fila(1), fila(1)])).toEqual([0, 0])
    // Por parejas: lo que gana cada miembro
    expect(saldoBote([fila(1, 2), fila(2, 2), fila(3, 2)])).toEqual([2, -1, -1])
  })

  it('por puntos cada uno cobra a cada rival la diferencia', () => {
    expect(saldoPuntos([17, 12, 7])).toEqual([15, 0, -15])
    expect(saldoPuntos([1, 0, 3])).toEqual([-1, -4, 5])
  })

  it('los empatados se reparten los premios de sus puestos', () => {
    expect(premiosPorPuesto([4, 5, 6], [5, 3, 1])).toEqual([5, 3, 1])
    expect(premiosPorPuesto([4, 4, 5], [5, 3, 1])).toEqual([4, 4, 1])
    expect(premiosPorPuesto([4, 5, 5], [5, 3, 1])).toEqual([5, 2, 2])
    expect(premiosPorPuesto([3, 3, 3], [5, 3, 1])).toEqual([3, 3, 3])
    // Una raya (infinito) empata con otra raya
    expect(premiosPorPuesto([4, Infinity, Infinity], [4, 2, 0])).toEqual([4, 1, 1])
  })

  it('el multiplicador es siempre el mismo para un hoyo y sale 1, 2 y 3', () => {
    const vistos = new Set<number>()
    for (let n = 1; n <= 18; n++) {
      const m = multiplicadorDe('partida', 'juego', n)
      expect(m).toBe(multiplicadorDe('partida', 'juego', n))
      vistos.add(m)
    }
    expect([...vistos].sort()).toEqual([1, 2, 3])
  })
})

describe('ventaja de cada juego', () => {
  const base = { jugadores: { ana: 10.2, luis: 20.4 }, tarjetas: { ana: [4], luis: [4] } }

  it('Stableford individual aplica el 95 % al handicap sin redondear', () => {
    // 20,4 x 0,95 = 19,38 -> 19: en un solo hoyo son 19 golpes
    const r = jugar({ ...base, juego: { formato: 'stableford' } })
    expect(r.de('luis').marcador).toBe('21')
    expect(r.de('ana').marcador).toBe('12') // 9,69 -> 10
  })

  it('en match play el mas bajo juega a cero y el otro recibe la diferencia', () => {
    const r = jugar({
      hoyos: pares4(18), jugadores: { ana: 10.2, luis: 20.4 },
      tarjetas: { ana: Array(18).fill(4), luis: Array(18).fill(5) },
      juego: { formato: 'matchplay' },
    })
    // 20 - 10 = 10 golpes: empatan los 10 hoyos dificiles y Ana gana los 8 restantes
    expect(r.estado).toBe('Gana ana, 5 y 3')
  })

  it('el porcentaje y los golpes puestos a mano mandan sobre lo recomendado', () => {
    const conPct = jugar({ ...base, juego: { formato: 'stableford', pct: 50 } })
    expect(conPct.de('luis').marcador).toBe('12') // 10,2 golpes -> 10
    const aMano = jugar({ ...base, juego: { formato: 'stableford', hcp: { luis: 1 } } })
    expect(aMano.de('luis').marcador).toBe('3')
  })

  it('reparte los golpes por el handicap de los hoyos', () => {
    const r = jugar({
      hoyos: campo18(), jugadores: { ana: 0, luis: 2 },
      tarjetas: { ana: [], luis: [5, 5, 3, 5, 5] }, juego: { formato: 'stableford', pct: 100 },
    })
    // Recibe en los hoyos 5 (hcp 1) y 14 (hcp 2): bogey en el 5 son 2 puntos
    expect(r.hoyos).toEqual({})
    expect(r.de('luis').marcador).toBe('8') // 1 + 1 + 2 + 2 + 2
  })
})

describe('Stroke Play', () => {
  it('gana el menor neto y una raya cuenta doble bogey neto', () => {
    const r = jugar({
      jugadores: { ana: 0, luis: 0, eva: 0 },
      tarjetas: { ana: [4, 5, 4], luis: [5, 'x', 4], eva: [4, 4, 6] },
      juego: { formato: 'golpes', pct: 100 },
    })
    expect(r.filas.map(f => [f.id, f.puesto, f.marcador])).toEqual([['ana', 1, '+1'], ['eva', 2, '+2'], ['luis', 3, '+3']])
    expect(r.de('luis').detalle).toBe('9 golpes, 1 raya')
    expect(saldos(r)).toEqual({ ana: 2, eva: -1, luis: -1 })
    expect(r.terminado).toBe(true)
    expect(r.estado).toBe('Gana ana con +1')
  })

  it('en bruto no cuenta el handicap', () => {
    const tarjetas = { ana: [4, 4], luis: [5, 4] }
    const neto = jugar({ jugadores: { ana: 0, luis: 4 }, tarjetas, juego: { formato: 'golpes', pct: 100 } })
    const bruto = jugar({ jugadores: { ana: 0, luis: 4 }, tarjetas, juego: { formato: 'golpes', pct: 100, opciones: { neto: false } } })
    expect(neto.filas[0]!.id).toBe('luis')
    expect(bruto.filas[0]!.id).toBe('ana')
  })

  it('el empate final se deshace por los ultimos hoyos, salvo que se comparta', () => {
    const e = {
      hoyos: pares4(18), jugadores: { ana: 0, luis: 0 },
      // Mismo total; Luis hace mejor la segunda mitad
      tarjetas: { ana: [...Array(9).fill(4), ...Array(9).fill(5)], luis: [...Array(9).fill(5), ...Array(9).fill(4)] },
    }
    const r = jugar({ ...e, juego: { formato: 'golpes', pct: 100 } })
    expect(r.filas.map(f => [f.id, f.puesto])).toEqual([['luis', 1], ['ana', 2]])
    expect(r.estado).toBe('Gana luis con +9 (desempate por los últimos hoyos)')
    const compartido = jugar({ ...e, juego: { formato: 'golpes', pct: 100, opciones: { desempate: 'compartido' } } })
    expect(compartido.filas.map(f => f.puesto)).toEqual([1, 1])
    expect(saldos(compartido)).toEqual({ ana: 0, luis: 0 })
  })

  it('mientras se juega no hay desempate: van empatados', () => {
    const r = jugar({
      hoyos: pares4(18), jugadores: { ana: 0, luis: 0 },
      tarjetas: { ana: [4, 5], luis: [5, 4] }, juego: { formato: 'golpes', pct: 100 },
    })
    expect(r.estado).toBe('Van empatados ana y luis con +1')
    expect(r.siguiente).toBe('Los dos primeros van empatados.')
    expect(r.terminado).toBe(false)
  })
})

describe('Stableford', () => {
  const e = { jugadores: { ana: 0 }, tarjetas: { ana: [2, 3, 4, 5, 6, 'x'] as (number | 'x')[] } }

  it('tabla regular', () => {
    const r = jugar({ ...e, juego: { formato: 'stableford', pct: 100 } })
    expect(r.de('ana').marcador).toBe('10') // 4 + 3 + 2 + 1 + 0 + 0
    expect(r.hoyos[1]).toBe('ana 4')
  })

  it('tabla modificada de torneo, que resta en los hoyos malos', () => {
    const r = jugar({ ...e, juego: { formato: 'stableford', pct: 100, opciones: { tabla: 'torneo' } } })
    expect(r.de('ana').marcador).toBe('0') // 5 + 2 + 0 - 1 - 3 - 3
  })

  it('tabla a medida', () => {
    const r = jugar({ ...e, juego: { formato: 'stableford', pct: 100, opciones: { tabla: 'medida', pEagle: 10, pBirdie: 5, pPar: 1, pBogey: 0, pDoble: -2 } } })
    expect(r.de('ana').marcador).toBe('12') // 10 + 5 + 1 + 0 - 2 - 2
  })

  it('un solo jugador no reparte nada', () => {
    const r = jugar({ ...e, juego: { formato: 'stableford', pct: 100 } })
    expect(r.de('ana').saldo).toBe(0)
    expect(r.estado).toBe('ana: 10 puntos')
  })
})

describe('otros individuales', () => {
  it('Par/Bogey: cada hoyo se gana, se empata o se pierde contra el par', () => {
    const r = jugar({ jugadores: { ana: 0, luis: 0 }, tarjetas: { ana: [3, 4, 5, 'x'], luis: [3, 3, 4, 4] }, juego: { formato: 'parbogey', pct: 100 } })
    expect(r.de('ana').marcador).toBe('−1')
    expect(r.de('ana').detalle).toBe('1 ganado, 1 empatado, 2 perdidos')
    expect(r.de('luis').marcador).toBe('+2')
  })

  it('Resultado maximo: ningun hoyo cuenta mas que el tope', () => {
    const tarjetas = { ana: [9, 4, 'x'] as (number | 'x')[] }
    const dbn = jugar({ jugadores: { ana: 0 }, tarjetas, juego: { formato: 'maximo', pct: 100 } })
    expect(dbn.de('ana').marcador).toBe('+4') // 6 + 4 + 6
    const par3 = jugar({ jugadores: { ana: 0 }, tarjetas, juego: { formato: 'maximo', pct: 100, opciones: { tope: 3 } } })
    expect(par3.de('ana').marcador).toBe('+6') // 7 + 4 + 7
  })

  it('Resultado maximo: el doble bogey neto sube con los golpes recibidos', () => {
    // Un golpe por hoyo: el tope es 7 y el neto de ese hoyo, 6
    const r = jugar({ jugadores: { ana: 3 }, tarjetas: { ana: [9, 5, 5] }, juego: { formato: 'maximo', pct: 100 } })
    expect(r.de('ana').marcador).toBe('+2')
  })

  it('Borron: los hoyos borrados cuentan como par neto, hasta el maximo', () => {
    const r = jugar({
      jugadores: { ana: 0 }, tarjetas: { ana: [8, 4, 7, 6, 5] },
      extra: { 'ana:1': { borron: true }, 'ana:3': { borron: true }, 'ana:4': { borron: true } },
      juego: { formato: 'borron', pct: 100, opciones: { borrones: 2 } },
    })
    // Valen los dos primeros (hoyos 1 y 3): quedan +2 del 4 y +1 del 5
    expect(r.de('ana').marcador).toBe('+3')
    expect(r.de('ana').detalle).toBe('Le quedan 0 borrones')
  })

  it('Borron: avisa de lo que se ganaria borrando el peor hoyo', () => {
    const r = jugar({ jugadores: { ana: 0 }, tarjetas: { ana: [8, 4] }, juego: { formato: 'borron', pct: 100 } })
    expect(r.de('ana').detalle).toBe('Le quedan 3 borrones; borrar su peor hoyo le quitaría 4 golpes')
  })

  it('Multiplicador: los puntos del hoyo se multiplican igual para todos', () => {
    const r = jugar({ jugadores: { ana: 0, luis: 0 }, tarjetas: { ana: [4, 4, 4, 4], luis: [5, 5, 5, 5] }, juego: { formato: 'multiplicador', pct: 100 } })
    const total = [1, 2, 3, 4].reduce((s, n) => s + multiplicadorDe('p1', 'j1', n), 0)
    expect(r.de('ana').marcador).toBe(String(2 * total))
    expect(r.de('luis').marcador).toBe(String(total))
    expect(r.hoyos[1]).toMatch(/^Valía ×[123]: ana \d · luis \d$/)
  })

  it('Chicago: se parte de la cuota y gana quien mas la supera', () => {
    const r = jugar({
      hoyos: campo18(), jugadores: { ana: 10, luis: 30 },
      tarjetas: {
        ana: campo18().map(h => h.par), // 36 puntos contra una cuota de 29
        luis: campo18().map((h, i) => h.par + (i < 9 ? 1 : 2)), // 9 puntos contra una cuota de 9
      },
      juego: { formato: 'chicago' },
    })
    expect(r.de('ana').marcador).toBe('+7')
    expect(r.de('ana').detalle).toBe('36 puntos, cuota de 29')
    expect(r.de('luis').marcador).toBe('0')
  })

  it('Chicago a 9 hoyos: la cuota es la mitad', () => {
    const r = jugar({ hoyos: pares4(9), jugadores: { ana: 5 }, tarjetas: { ana: Array(9).fill(4) }, juego: { formato: 'chicago' } })
    expect(r.de('ana').detalle).toBe('18 puntos, cuota de 15') // 20 - 5
  })

  it('Escalera: un punto por cada rival al que superas en el hoyo', () => {
    const r = jugar({
      jugadores: { ana: 0, luis: 0, eva: 0 },
      tarjetas: { ana: [4, 4, 'x'], luis: [5, 5, 4], eva: [5, 6, 4] },
      juego: { formato: 'escalera', pct: 100 },
    })
    expect(r.filas.map(f => [f.id, f.marcador])).toEqual([['ana', '4'], ['luis', '2'], ['eva', '1']])
  })
})

describe('hallazgos de la revision', () => {
  it('el desempate mira los ultimos hoyos jugados, no los de la vuelta entera', () => {
    const tarjetas = { ana: [5, 5, 5, 4, 4, 4, 3, 3, 3], luis: [3, 3, 3, 4, 4, 4, 5, 5, 5] }
    const r = jugar({ hoyos: pares4(18), estado: 'cerrada', jugadores: { ana: 0, luis: 0 }, tarjetas, juego: { formato: 'stableford', pct: 100 } })
    // Empatan a 18 puntos; en los ultimos 5 jugados ana hace 2+2+3+3+3
    expect(r.estado).toBe('Gana ana con 18 (desempate por los últimos hoyos)')
  })

  it('con tablas que restan, el resumen del hoyo conserva el signo', () => {
    const r = jugar({ jugadores: { ana: 0, luis: 0 }, tarjetas: { ana: [5], luis: [6] }, juego: { formato: 'stableford', pct: 100, opciones: { tabla: 'torneo' } } })
    expect(r.hoyos[1]).toBe('ana −1 · luis −3')
  })

  it('quien aun no ha empezado no paga el bote', () => {
    const r = jugar({ jugadores: { ana: 0, luis: 0, eva: 0 }, tarjetas: { ana: [4], luis: [5], eva: [null] }, juego: { formato: 'golpes', pct: 100 } })
    expect(saldos(r)).toEqual({ ana: 1, luis: -1, eva: 0 })
  })
})
