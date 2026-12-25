import { describe, expect, it } from 'vitest'
import {
  calcularJuego, comprobarJuego, FORMATOS, formatoDe, formatosPara, juegosDe, pideLaPartida, repartirBandos, sugerir, ventajaDe,
} from '../logica/motor/catalogo'
import { concursosDe, cuentasDe, resultadosDe, saldar } from '../logica/motor/reparto'
import { multiplicadorDe } from '../logica/motor/nucleo'
import { apodo, campo18, jugar, pares4, partidaDe, saldos } from './ayudas'

const cero = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, 0]))
const PAREJAS = [['ana', 'luis'], ['eva', 'teo']]

describe('Mejor bola', () => {
  const jugadores = cero('ana', 'luis', 'eva', 'teo')

  it('por puntos cuenta el mejor resultado de la pareja en cada hoyo', () => {
    const r = jugar({
      jugadores, tarjetas: { ana: [4, 5], luis: [3, 'x'], eva: [4, 4], teo: [6, 4] },
      juego: { formato: 'mejorbola', bandos: PAREJAS, pct: 100 },
    })
    // Empate a 4: el desempate lo gana quien hizo mejor el ultimo hoyo
    expect(r.filas.map(f => [f.miembros.join('+'), f.marcador])).toEqual([['eva+teo', '4'], ['ana+luis', '4']])
    expect(r.hoyos[1]).toBe('ana y luis 3 · eva y teo 2')
    expect(saldos(r)).toEqual({ eva: 1, teo: 1, ana: -1, luis: -1 })
  })

  it('no hay resultado del hoyo hasta que acaban los dos', () => {
    const r = jugar({
      hoyos: pares4(9), jugadores, tarjetas: { ana: [4, 4], luis: [3], eva: [4, 4], teo: [6, 4] },
      juego: { formato: 'mejorbola', bandos: PAREJAS, pct: 100 },
    })
    expect(r.de('ana').detalle).toBe('1 hoyo')
    expect(r.de('eva').detalle).toBe('2 hoyos')
  })

  it('en match play gana el hoyo la mejor bola', () => {
    const r = jugar({
      jugadores, tarjetas: { ana: [4, 5, 4], luis: [3, 6, 4], eva: [4, 4, 4], teo: [6, 4, 3] },
      juego: { formato: 'mejorbola', bandos: PAREJAS, opciones: { modo: 'match' } },
    })
    expect(r.estado).toBe('Ganan eva y teo, 1 arriba')
    expect(saldos(r)).toEqual({ eva: 1, teo: 1, ana: -1, luis: -1 })
  })

  it('WHS: 85 % por puntos o golpes y 90 % en match, con el mas bajo a cero', () => {
    const p = partidaDe({ jugadores: { ana: 10, luis: 20, eva: 14, teo: 30 }, tarjetas: { ana: [4] } })
    const golpes = (opciones: Record<string, string>) =>
      ventajaDe(p, { id: 'j', formato: 'mejorbola', bandos: PAREJAS, opciones }, apodo).golpes.map(g => g.golpes)
    expect(golpes({ modo: 'stableford' })).toEqual([9, 17, 12, 26]) // 8,5 -> 9; 11,9; 25,5 -> 26
    expect(golpes({ modo: 'match' })).toEqual([0, 9, 4, 18]) // 9, 18, 12,6 -> 13 y 27, menos 9
  })
})

describe('equipos con bola propia', () => {
  const jugadores = cero('ana', 'luis', 'eva', 'teo', 'leo', 'mar')
  const TRIOS = [['ana', 'luis', 'eva'], ['teo', 'leo', 'mar']]
  const tarjetas = { ana: [3, 4, 5], luis: [4, 4, 5], eva: [5, 5, 5], teo: [4, 4, 4], leo: [4, 4, 4], mar: [4, 6, 4] }

  it('Mejores bolas: se suman las N mejores del equipo', () => {
    const r = jugar({ jugadores, tarjetas, juego: { formato: 'mejoresbolas', bandos: TRIOS, pct: 100, opciones: { bolas: 2 } } })
    // Trio 1: 3+2, 2+2, 1+1 = 11. Trio 2: 4, 4, 4 = 12
    expect(r.filas.map(f => [f.id, f.marcador])).toEqual([['teo', '12'], ['ana', '11']])
  })

  it('Mejores bolas por golpes', () => {
    const r = jugar({ jugadores, tarjetas, juego: { formato: 'mejoresbolas', bandos: TRIOS, pct: 100, opciones: { bolas: 2, modo: 'golpes' } } })
    // Trio 1: -1, 0, +2 = +1. Trio 2: par
    expect(r.filas.map(f => [f.id, f.marcador])).toEqual([['teo', 'Par'], ['ana', '+1']])
  })

  it('equipos desiguales: cuentan las mismas bolas para todos', () => {
    const r = jugar({
      jugadores: cero('ana', 'luis', 'eva', 'teo', 'leo'),
      tarjetas: { ana: [4], luis: [4], eva: [4], teo: [4], leo: [4] },
      juego: { formato: 'mejoresbolas', bandos: [['ana', 'luis', 'eva'], ['teo', 'leo']], pct: 100, opciones: { bolas: 3 } },
    })
    expect(r.filas.map(f => f.marcador)).toEqual(['4', '4'])
  })

  it('WHS: de cuatro, 75 % con una bola, 85 % con dos y 100 % con tres o cuatro; por parejas, 85 %', () => {
    const p = partidaDe({ jugadores: { ana: 20, luis: 20, eva: 20, teo: 20 }, tarjetas: { ana: [4] } })
    const pct = (bandos: string[][]) => (bolas: number) => ventajaDe(p, { id: 'j', formato: 'mejoresbolas', bandos, opciones: { bolas } }, apodo).pct
    expect([1, 2, 3, 4].map(pct([['ana', 'luis', 'eva', 'teo']]))).toEqual([75, 85, 100, 100])
    expect([1, 2].map(pct(PAREJAS))).toEqual([85, 100])
    // Quien ya no esta en la partida no cambia el porcentaje
    expect(pct([['ana', 'luis', 'fantasma'], ['eva', 'teo']])(1)).toBe(85)
  })

  it('Cha Cha Cha: cuentan 1, 2 y 3 bolas, y vuelta a empezar', () => {
    const r = jugar({ jugadores, tarjetas, juego: { formato: 'chachacha', bandos: TRIOS, pct: 100 } })
    // Trio 1: 3 | 2+2 | 1+1+1 = 10. Trio 2: 2 | 2+2 | 2+2+2 = 12
    expect(r.filas.map(f => [f.id, f.marcador])).toEqual([['teo', '12'], ['ana', '10']])
    expect(r.hoyos[2]).toBe('Cuentan 2 bolas: ana, luis y eva 4 · teo, leo y mar 4')
  })

  it('Irish Rumble: 1 bola hasta el 6, 2 hasta el 11, 3 hasta el 17 y todas en el 18', () => {
    const cuatro = cero('ana', 'luis', 'eva', 'teo')
    const r = jugar({
      hoyos: campo18(), jugadores: cuatro,
      tarjetas: Object.fromEntries(Object.keys(cuatro).map(id => [id, campo18().map(h => h.par)])),
      juego: { formato: 'irishrumble', bandos: [Object.keys(cuatro)], pct: 100 },
    })
    // 6x2 + 5x4 + 6x6 + 1x8
    expect(r.filas[0]!.marcador).toBe('76')
  })

  it('Irish Rumble: en el ultimo hoyo cuentan todas tambien con 9 hoyos', () => {
    const cuatro = cero('ana', 'luis', 'eva', 'teo')
    const r = jugar({
      hoyos: pares4(9), jugadores: cuatro, tarjetas: Object.fromEntries(Object.keys(cuatro).map(id => [id, Array<number>(9).fill(4)])),
      juego: { formato: 'irishrumble', bandos: [Object.keys(cuatro)], pct: 100 },
    })
    // 3x2 + 3x4 + 2x6 + 1x8
    expect(r.filas[0]!.marcador).toBe('38')
  })

  it('Bruto mas neto: el mejor bruto y el mejor neto del equipo', () => {
    const r = jugar({
      jugadores: { ana: 0, luis: 2 }, tarjetas: { ana: [4, 3], luis: [5, 5] },
      juego: { formato: 'brutoneto', bandos: [['ana', 'luis']], pct: 100, opciones: { modo: 'golpes' } },
    })
    // Hoyo 1: bruto 4 (par) + neto 4 (par). Hoyo 2: bruto 3 (-1) + neto 3 (-1)
    expect(r.filas[0]!.marcador).toBe('−2')
  })

  it('Shamble se cuenta como las mejores bolas', () => {
    const r = jugar({ jugadores, tarjetas, juego: { formato: 'shamble', bandos: TRIOS, pct: 100 } })
    // Una bola por hoyo: 3 + 2 + 1 contra 2 + 2 + 2; desempata el ultimo hoyo
    expect(r.filas.map(f => [f.id, f.marcador])).toEqual([['teo', '6'], ['ana', '6']])
  })
})

describe('Vegas', () => {
  const jugadores = cero('ana', 'luis', 'eva', 'teo')

  it('con dos resultados de 10 o mas el numero tiene cuatro cifras', () => {
    const r = jugar({ jugadores, tarjetas: { ana: [10], luis: [11], eva: [4], teo: [13] }, juego: { formato: 'vegas', bandos: PAREJAS } })
    expect(r.hoyos[1]).toBe('1110 contra 134: 976 para eva y teo')
  })

  it('los dos resultados forman un numero y cuenta la diferencia', () => {
    const r = jugar({ jugadores, tarjetas: { ana: [4, 3], luis: [5, 5], eva: [4, 4], teo: [6, 5] }, juego: { formato: 'vegas', bandos: PAREJAS } })
    expect(r.hoyos).toEqual({ 1: '45 contra 46: 1 para ana y luis', 2: '35 contra 45: 10 para ana y luis' })
    expect(saldos(r)).toEqual({ ana: 11, luis: 11, eva: -11, teo: -11 })
  })

  it('con el giro, un birdie da la vuelta al numero de los otros', () => {
    const r = jugar({
      jugadores, tarjetas: { ana: [3], luis: [5], eva: [4], teo: [5] },
      juego: { formato: 'vegas', bandos: PAREJAS, opciones: { giro: true } },
    })
    expect(r.hoyos[1]).toBe('35 contra 54: 19 para ana y luis')
  })

  it('un 10 o mas va delante', () => {
    const r = jugar({ jugadores, tarjetas: { ana: [4], luis: [10], eva: [5], teo: [6] }, juego: { formato: 'vegas', bandos: PAREJAS } })
    expect(r.hoyos[1]).toBe('104 contra 56: 48 para eva y teo')
  })
})

describe('una sola bola', () => {
  const jugadores = { ana: 10.2, luis: 20.4, eva: 4, teo: 28 }
  const golpesDe = (formato: string, bandos: string[][], lista = jugadores) =>
    ventajaDe(partidaDe({ jugadores: lista, tarjetas: { ana: [4] } }), { id: 'j', formato, bandos }, apodo).golpes.map(g => g.golpes)

  it('Foursome: la mitad de la suma', () => {
    expect(golpesDe('foursome', PAREJAS)).toEqual([15, 16]) // 15,3 y 16
  })

  it('Greensome y Chapman: 60 % del bajo mas 40 % del alto', () => {
    expect(golpesDe('greensome', PAREJAS)).toEqual([14, 14]) // 14,28 y 13,6
    expect(golpesDe('chapman', PAREJAS)).toEqual([14, 14])
  })

  it('Scramble: 35/15 con dos, 30/20/10 con tres y 25/20/15/10 con cuatro', () => {
    const lista = { ana: 4, luis: 12, eva: 20, teo: 28 }
    expect(golpesDe('scramble2', [['ana', 'eva']], lista)).toEqual([4]) // 1,4 + 3
    expect(golpesDe('scramble', [['ana', 'luis', 'eva']], lista)).toEqual([6]) // 1,2 + 2,4 + 2
    expect(golpesDe('scramble', [['teo', 'eva', 'luis', 'ana']], lista)).toEqual([9]) // 1 + 2,4 + 3 + 2,8
  })

  it('la tarjeta es del bando: se apunta en la fila de su primer miembro', () => {
    const r = jugar({
      jugadores: cero('ana', 'luis', 'eva', 'teo'), tarjetas: { ana: [4, 3], eva: [5, 4] },
      juego: { formato: 'foursome', bandos: PAREJAS, opciones: { modo: 'golpes' } },
    })
    expect(r.filas.map(f => [f.miembros.join('+'), f.marcador])).toEqual([['ana+luis', '−1'], ['eva+teo', '+1']])
    expect(r.terminado).toBe(true)
    expect(saldos(r)).toEqual({ ana: 1, luis: 1, eva: -1, teo: -1 })
  })

  it('en match play el bando mas bajo juega a cero', () => {
    const r = jugar({
      hoyos: pares4(4), jugadores, tarjetas: { ana: [5, 5], eva: [5, 5] },
      juego: { formato: 'foursome', bandos: PAREJAS, opciones: { modo: 'match' } },
    })
    // 15 contra 16: Eva y Teo reciben 1, en el hoyo 1
    expect(r.hoyos[1]).toBe('Lo ganan eva y teo: eva y teo 1 arriba')
    expect(r.hoyos[2]).toBe('Empatado: eva y teo 1 arriba')
  })

  it('Texas Scramble lleva la cuenta de las salidas que faltan', () => {
    const r = jugar({
      jugadores: cero('ana', 'luis', 'eva'), tarjetas: { ana: [4, 4, 4] },
      extra: { 'ana:1': { salidaDe: 'ana' }, 'ana:2': { salidaDe: 'ana' }, 'ana:3': { salidaDe: 'luis' } },
      juego: { formato: 'texas', bandos: [['ana', 'luis', 'eva']], opciones: { minSalidas: 2 } },
    })
    expect(r.filas[0]!.detalle).toBe('Recibe 0 · 3 hoyos · Salidas que faltan: luis 1 y eva 2')
  })

  it('Multiplicador Scramble multiplica los puntos del hoyo', () => {
    const r = jugar({
      jugadores: cero('ana', 'luis'), tarjetas: { ana: [4, 4, 4] },
      juego: { formato: 'multscramble', bandos: [['ana', 'luis']] },
    })
    const total = [1, 2, 3].reduce((s, n) => s + multiplicadorDe('p1', 'j1', n), 0)
    expect(r.filas[0]!.marcador).toBe(String(2 * total))
  })
})

describe('catalogo', () => {
  it('tiene los 34 formatos de la definicion, sin repetir', () => {
    expect(FORMATOS).toHaveLength(34)
    expect(new Set(FORMATOS.map(f => f.id)).size).toBe(34)
    const porFamilia = (familia: string) => FORMATOS.filter(f => f.familia === familia).length
    expect(['individual', 'duelo', 'alianzas', 'parejas', 'equipos'].map(porFamilia)).toEqual([12, 5, 2, 6, 9])
  })

  it('todos se explican y ninguno usa nombres registrados', () => {
    for (const f of FORMATOS) {
      expect(f.mecanica.length, f.id).toBeGreaterThan(10)
      expect(f.reglas.length, f.id).toBeGreaterThan(40)
      expect(f.ventaja.explica.length, f.id).toBeGreaterThan(20)
      expect(`${f.nombre} ${f.reglas}`).not.toMatch(/erado|duplicate/i)
    }
  })

  it('todos calculan una partida a medias sin romperse y sus saldos suman cero', () => {
    const ids = ['ana', 'luis', 'eva', 'teo', 'leo', 'mar']
    for (const f of FORMATOS) {
      const n = Math.min(Math.max(f.jugadores[0], f.bandos ? f.bandos.tam[0] * 2 : 3), f.jugadores[1])
      const quien = ids.slice(0, n)
      const tam = f.bandos ? Math.max(f.bandos.tam[0], Math.min(f.bandos.tam[1], Math.floor(n / 2))) : 1
      const bandos = f.bandos ? [quien.slice(0, tam), quien.slice(tam, tam * 2)] : undefined
      for (const estado of ['en_juego', 'cerrada'] as const) {
        const r = jugar({
          hoyos: campo18(), estado, jugadores: Object.fromEntries(quien.map((id, i) => [id, 6 * i + 3.4])),
          tarjetas: Object.fromEntries(quien.map((id, i) => [id, campo18().slice(0, 7 - (i % 2)).map((h, k) => (k === 2 && i === 1 ? 'x' : h.par + ((i + k) % 3)))])),
          juego: { formato: f.id, bandos },
        })
        expect(r.pendiente === null || !/necesita|es para|cada/.test(r.pendiente), `${f.id}: ${r.pendiente}`).toBe(true)
        expect(r.filas.length, f.id).toBeGreaterThan(0)
        const suma = r.filas.reduce((s, fila) => s + fila.saldo * fila.miembros.length, 0)
        expect(Math.abs(suma), `${f.id} (${estado}) suma ${suma}`).toBeLessThan(1e-9)
        expect(r.estado, f.id).not.toMatch(/undefined|NaN|Infinity/)
        expect(JSON.stringify(r.hoyos), f.id).not.toMatch(/undefined|NaN|Infinity/)
        expect(String(r.siguiente), f.id).not.toMatch(/undefined|NaN|Infinity/)
      }
    }
  })

  it('una partida antigua es un solo juego con los golpes que ya tenia', () => {
    const p = { ...partidaDe({ jugadores: { ana: 12, luis: 3 }, tarjetas: { ana: [5], luis: [4] } }), modalidad: 'medal' as const, porcentaje: 95 }
    expect(juegosDe(p)).toEqual([{ id: 'principal', formato: 'golpes', pct: 95, hcp: { ana: 12, luis: 3 } }])
    expect(calcularJuego(p, juegosDe(p)[0]!, apodo).filas.map(f => f.id)).toEqual(['ana', 'luis'])
  })

  it('un formato que esta app no conoce se dice, no se inventa', () => {
    expect(comprobarJuego({ id: 'j', formato: 'del-futuro' }, ['ana'])).toMatch(/versión más nueva/)
    expect(formatoDe('del-futuro').id).toBe('stableford')
  })

  it('comprueba bandos y numero de jugadores', () => {
    const cuatro = ['ana', 'luis', 'eva', 'teo']
    expect(comprobarJuego({ id: 'j', formato: 'wolf' }, cuatro)).toBeNull()
    expect(comprobarJuego({ id: 'j', formato: 'wolf' }, cuatro.slice(0, 3))).toBe('Wolf es para 4 jugadores y aquí hay 3.')
    expect(comprobarJuego({ id: 'j', formato: 'vegas', bandos: PAREJAS }, cuatro)).toBeNull()
    expect(comprobarJuego({ id: 'j', formato: 'vegas', bandos: [['ana', 'luis']] }, cuatro)).toBe('Vegas necesita 2 parejas.')
    expect(comprobarJuego({ id: 'j', formato: 'mejorbola', bandos: [['ana'], ['eva', 'teo']] }, cuatro)).toBe('En Mejor bola cada pareja es de 2 jugadores.')
    expect(comprobarJuego({ id: 'j', formato: 'nassau', bandos: [['ana'], ['eva', 'teo']] }, cuatro)).toMatch(/tienen que ser iguales/)
    expect(comprobarJuego({ id: 'j', formato: 'scramble', bandos: [['ana', 'luis'], ['ana', 'teo']] }, cuatro)).toBe('Hay un jugador en dos bandos a la vez.')
    // Quien ya no esta en la partida no cuenta
    expect(comprobarJuego({ id: 'j', formato: 'matchplay', quien: ['ana', 'luis', 'fantasma'] }, cuatro)).toBeNull()
  })

  it('sabe lo que hay que apuntar ademas de los golpes', () => {
    const p = partidaDe({ jugadores: cero('ana', 'luis', 'eva', 'teo'), tarjetas: { ana: [4] }, juegos: [{ id: 'a', formato: 'wolf' }, { id: 'b', formato: 'snake' }, { id: 'c', formato: 'stableford' }] })
    expect([...pideLaPartida(p)].sort()).toEqual(['lobo', 'putts'])
  })

  it('propone tres formatos jugables segun cuantos sois y a que venis', () => {
    for (let n = 1; n <= 12; n++) {
      for (const animo of ['competir', 'relax'] as const) {
        for (const prisa of [false, true]) {
          const s = sugerir(n, animo, prisa)
          expect(s.length, `${n} ${animo}`).toBeGreaterThanOrEqual(n === 1 ? 2 : 3)
          expect(new Set(s.map(x => x.formato)).size).toBe(s.length)
          for (const x of s) expect(formatosPara(n).map(f => f.id), `${x.formato} con ${n}`).toContain(x.formato)
        }
      }
    }
    expect(sugerir(4, 'competir', false).map(s => s.formato)).toEqual(['wolf', 'mejorbola', 'sixes'])
    expect(sugerir(2, 'competir', false)[0]!.formato).toBe('matchplay')
    expect(sugerir(3, 'competir', false)[0]!.formato).toBe('nueves')
  })

  it('reparte equipos parejos en zigzag, o por sorteo', () => {
    const jugadores = [['a', 2], ['b', 8], ['c', 14], ['d', 20], ['e', 26], ['f', 32]].map(([id, hcp]) => ({ id: id as string, hcp: hcp as number }))
    expect(repartirBandos(jugadores, 2)).toEqual([['a', 'd', 'e'], ['b', 'c', 'f']])
    expect(repartirBandos(jugadores, 3)).toEqual([['a', 'f'], ['b', 'e'], ['c', 'd']])
    let semilla = 0.1
    const sorteo = repartirBandos(jugadores, 2, () => (semilla = (semilla * 7.3) % 1))
    expect(sorteo.flat().sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
    expect(sorteo.map(b => b.length)).toEqual([3, 3])
  })
})

describe('final a ciegas', () => {
  it('oculta los ultimos hoyos hasta que se cierra la partida', () => {
    const e = { hoyos: pares4(6), jugadores: cero('ana', 'luis'), tarjetas: { ana: [4, 4, 4, 4, 9, 9], luis: [5, 5, 5, 5, 4, 4] }, ciegos: 2 }
    const enJuego = jugar({ ...e, juego: { formato: 'golpes', pct: 100 } })
    expect(enJuego.filas[0]!.id).toBe('ana')
    expect(enJuego.hoyos[5]).toBeUndefined()
    expect(enJuego.estado).toBe('Va primero ana con Par · Final a ciegas: 2 hoyos sin descubrir')
    expect(enJuego.terminado).toBe(false)
    const cerrada = jugar({ ...e, estado: 'cerrada', juego: { formato: 'golpes', pct: 100 } })
    expect(cerrada.filas[0]!.id).toBe('luis')
    expect(cerrada.estado).toBe('Gana luis con +4')
  })
})

describe('cuentas entre amigos', () => {
  it('salda con los minimos pagos', () => {
    expect(saldar(new Map([['ana', 10], ['luis', -4], ['eva', -6]]))).toEqual([{ de: 'eva', a: 'ana', cuanto: 6 }, { de: 'luis', a: 'ana', cuanto: 4 }])
    expect(saldar(new Map([['a', 5], ['b', 5], ['c', -3], ['d', -7]]))).toHaveLength(3)
    expect(saldar(new Map([['a', 0], ['b', 0]]))).toEqual([])
  })

  it('un centimo suelto por redondeo no deja a nadie sin cuadrar', () => {
    const pagos = saldar(new Map([['a', 0.667], ['b', -0.333], ['c', -0.333]]))
    expect(pagos).toEqual([{ de: 'b', a: 'a', cuanto: 0.33 }, { de: 'c', a: 'a', cuanto: 0.33 }])
  })

  it('suma todos los juegos con valor y dice de donde sale', () => {
    const p = partidaDe({
      jugadores: cero('ana', 'luis', 'eva'),
      tarjetas: { ana: [4, 4, 4], luis: [5, 5, 5], eva: [5, 6, 5] },
      juegos: [
        { id: 'a', formato: 'skins', valor: 1 }, // Ana 3 skins: +6, -3, -3
        { id: 'b', formato: 'golpes', pct: 100, valor: 5 }, // Bote: Ana +10, -5, -5
        { id: 'c', formato: 'stableford', pct: 100 }, // Sin valor: solo por el honor
      ],
    })
    const cuentas = cuentasDe(p, resultadosDe(p, apodo))
    expect(Object.fromEntries(cuentas.saldos)).toEqual({ ana: 16, luis: -8, eva: -8 })
    expect(cuentas.pagos).toEqual([{ de: 'luis', a: 'ana', cuanto: 8 }, { de: 'eva', a: 'ana', cuanto: 8 }])
    expect(cuentas.porJuego.map(j => [j.nombre, j.saldos.get('ana')])).toEqual([['Skins', 6], ['Stroke Play', 10]])
  })
})

describe('concursos', () => {
  it('cada concurso lo gana quien lo tiene apuntado en ese hoyo', () => {
    const p = partidaDe({
      jugadores: cero('ana', 'luis'), tarjetas: { ana: [4, 4, 4], luis: [4, 4, 4] },
      extra: { 'luis:2': { premios: ['cerca'] } },
    })
    p.ajustes = { concursos: { 2: ['cerca'], 3: ['largo'] } }
    expect(concursosDe(p).map(c => [c.hoyo.n, c.nombre, c.ganador])).toEqual([[2, 'Bola más cercana', 'luis'], [3, 'Drive más largo', null]])
  })
})
