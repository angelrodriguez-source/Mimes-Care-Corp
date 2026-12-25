import { describe, expect, it } from 'vitest'
import { campo18, jugar, pares4, saldos } from './ayudas'

const cero = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, 0]))

describe('Skins', () => {
  const jugadores = cero('ana', 'luis', 'eva')

  it('el empate acumula y cada skin se cobra a cada rival', () => {
    const r = jugar({
      jugadores, tarjetas: { ana: [4, 4, 4, 5], luis: [5, 4, 4, 5], eva: [5, 5, 4, 4] }, juego: { formato: 'skins' },
    })
    expect(r.hoyos).toEqual({
      1: 'ana se lleva 1 skin con 4 neto',
      2: 'Empate: se acumula 1 skin',
      3: 'Empate: se acumulan 2 skins',
      4: 'eva se lleva 3 skins con 4 neto',
    })
    expect(r.de('eva').marcador).toBe('3')
    expect(r.de('eva').detalle).toBe('Hoyo 4')
    expect(saldos(r)).toEqual({ ana: -1, luis: -4, eva: 5 })
  })

  it('el empate en el ultimo hoyo reparte lo acumulado entre los empatados', () => {
    const r = jugar({
      jugadores, tarjetas: { ana: [4, 4, 4, 4], luis: [5, 4, 4, 4], eva: [5, 5, 4, 5] }, juego: { formato: 'skins' },
    })
    expect(r.hoyos[4]).toBe('Empate final: ana y luis se reparten 3 skins')
    expect(r.de('ana').marcador).toBe('2,5')
    expect(saldos(r)).toEqual({ ana: 3.5, luis: 0.5, eva: -4 })
  })

  it('se puede acordar que lo acumulado al final se anule o que el empate no acumule', () => {
    const tarjetas = { ana: [4, 4, 4, 4], luis: [5, 4, 4, 4], eva: [5, 5, 4, 5] }
    const anulan = jugar({ jugadores, tarjetas, juego: { formato: 'skins', opciones: { final: 'anulan' } } })
    expect(anulan.hoyos[4]).toBe('Empate final: se anulan 3 skins')
    expect(saldos(anulan)).toEqual({ ana: 2, luis: -1, eva: -1 })
    const sinAcumular = jugar({ jugadores, tarjetas, juego: { formato: 'skins', opciones: { acumula: false } } })
    expect(sinAcumular.hoyos[2]).toBe('Empate: nadie se lleva el skin')
  })

  it('dice lo que hay en juego en el hoyo siguiente', () => {
    const r = jugar({ hoyos: pares4(9), jugadores, tarjetas: { ana: [4, 4], luis: [4, 4], eva: [4, 4] }, juego: { formato: 'skins' } })
    expect(r.siguiente).toBe('Hay 3 skins en juego.')
    expect(r.estado).toBe('Todos igualados')
  })

  it('sin recomendacion oficial: el mas bajo juega a cero y los demas reciben la diferencia', () => {
    // Luis recibe 2 golpes: en los hoyos 1 y 2
    const r = jugar({ jugadores: { ana: 5, luis: 7 }, tarjetas: { ana: [4, 4, 4], luis: [5, 4, 4] }, juego: { formato: 'skins' } })
    expect(r.hoyos[1]).toBe('Empate: se acumula 1 skin')
    expect(r.hoyos[2]).toBe('luis se lleva 2 skins con 3 neto')
  })
})

describe('Match Play', () => {
  it('se acaba cuando la ventaja es mayor que los hoyos que quedan', () => {
    const r = jugar({ hoyos: pares4(5), jugadores: cero('ana', 'luis'), tarjetas: { ana: [4, 4, 4], luis: [5, 5, 5] }, juego: { formato: 'matchplay' } })
    expect(r.estado).toBe('Gana ana, 3 y 2')
    expect(r.de('ana').marcador).toBe('3 y 2')
    expect(r.de('luis').marcador).toBe('Pierde')
    expect(saldos(r)).toEqual({ ana: 1, luis: -1 })
    expect(r.terminado).toBe(true)
  })

  it('cuenta lo que se juega el hoyo siguiente', () => {
    const base = { hoyos: pares4(5), jugadores: cero('ana', 'luis'), juego: { formato: 'matchplay' } }
    expect(jugar({ ...base, tarjetas: { ana: [4, 4], luis: [5, 5] } }).siguiente).toBe('Si ana gana este hoyo, gana el partido.')
    expect(jugar({ ...base, tarjetas: { ana: [4], luis: [4] } }).siguiente).toBe('Van igualados y quedan 4.')
    expect(jugar({ ...base, tarjetas: { ana: [4, 4, 4, 5], luis: [5, 4, 4, 5] } }).siguiente)
      .toBe('ana va 1 arriba y queda 1: le basta empatar un hoyo; luis tiene que ganarlo.')
  })

  it('llegar igualados al final es empate', () => {
    const r = jugar({ jugadores: cero('ana', 'luis'), tarjetas: { ana: [4, 5], luis: [5, 4] }, juego: { formato: 'matchplay' } })
    expect(r.estado).toBe('Partido empatado')
    expect(saldos(r)).toEqual({ ana: 0, luis: 0 })
  })

  it('una raya pierde el hoyo y dos rayas lo empatan', () => {
    const r = jugar({ jugadores: cero('ana', 'luis'), tarjetas: { ana: ['x', 'x', 9], luis: [9, 'x', 'x'] }, juego: { formato: 'matchplay' } })
    expect(r.hoyos[1]).toBe('Lo gana luis: luis 1 arriba')
    expect(r.hoyos[2]).toBe('Empatado: luis 1 arriba')
    expect(r.estado).toBe('Partido empatado')
  })

  it('quien se retira pierde los hoyos que le quedaban', () => {
    const r = jugar({
      hoyos: pares4(6), estado: 'cerrada', jugadores: cero('ana', 'luis'),
      tarjetas: { ana: [4, 4, null, null, null, null], luis: [5, 5, 5, 5, 5, 5] }, juego: { formato: 'matchplay' },
    })
    // Ana iba 2 arriba y se retira: pierde 3, 4, 5 y 6
    expect(r.estado).toBe('Gana luis, 2 arriba')
  })

  it('si la vuelta se acorta, vale lo jugado', () => {
    const r = jugar({
      hoyos: pares4(18), estado: 'cerrada', jugadores: cero('ana', 'luis'),
      tarjetas: { ana: [4, 4, 4], luis: [5, 4, 4] }, juego: { formato: 'matchplay' },
    })
    expect(r.estado).toBe('Gana ana, 1 arriba')
    expect(saldos(r)).toEqual({ ana: 1, luis: -1 })
  })
})

describe('Nassau', () => {
  const tarjetas = { ana: [4, 4, 4, 5, 5, 5], luis: [5, 5, 4, 4, 4, 4] }
  const bandos = [['ana'], ['luis']]

  it('son tres partidos: ida, vuelta y total', () => {
    const r = jugar({ jugadores: cero('ana', 'luis'), tarjetas, juego: { formato: 'nassau', bandos } })
    expect(r.estado).toBe('Ida: ana 2 y 1 · Vuelta: luis 2 y 1 · Total: luis 1 arriba. Gana luis')
    expect(saldos(r)).toEqual({ ana: -1, luis: 1 })
    expect(r.de('ana').detalle).toBe('Ida: 2 arriba · Vuelta: 2 abajo · Total: 1 abajo')
  })

  it('con press, quien va dos abajo abre otro partido hasta el final de la mitad', () => {
    const r = jugar({ jugadores: cero('ana', 'luis'), tarjetas, juego: { formato: 'nassau', bandos, opciones: { press: 2 } } })
    // Ida: gana Ana; su press (hoyo 3) se empata. Vuelta: gana Luis y tambien el press del 6
    expect(r.estado).toContain('Press del 3: empate')
    expect(r.estado).toContain('Press del 6: luis 1 arriba')
    expect(saldos(r)).toEqual({ ana: -2, luis: 2 })
  })

  it('por parejas se juega a mejor bola', () => {
    const r = jugar({
      jugadores: cero('ana', 'luis', 'eva', 'teo'),
      tarjetas: { ana: [4, 6], luis: [6, 4], eva: [5, 5], teo: [5, 5] },
      juego: { formato: 'nassau', bandos: [['ana', 'luis'], ['eva', 'teo']] },
    })
    expect(saldos(r)).toEqual({ ana: 3, luis: 3, eva: -3, teo: -3 })
  })
})

describe('juegos de tres', () => {
  const jugadores = cero('ana', 'luis', 'eva')

  it('Nueves: 5, 3 y 1, y los empatados se reparten sus puestos', () => {
    const r = jugar({ jugadores, tarjetas: { ana: [4, 4, 3, 4], luis: [5, 4, 3, 5], eva: [6, 5, 3, 5] }, juego: { formato: 'nueves' } })
    expect(r.filas.map(f => [f.id, f.marcador])).toEqual([['ana', '17'], ['luis', '12'], ['eva', '7']])
    expect(saldos(r)).toEqual({ ana: 15, luis: 0, eva: -15 })
    expect(r.hoyos[2]).toBe('ana 4 · luis 4 · eva 1')
  })

  it('Split Sixes: 4, 2 y 0', () => {
    const r = jugar({ jugadores, tarjetas: { ana: [4, 4], luis: [5, 4], eva: [6, 4] }, juego: { formato: 'splitsixes' } })
    expect(r.filas.map(f => [f.id, f.marcador])).toEqual([['ana', '6'], ['luis', '4'], ['eva', '2']])
  })

  it('Defender: el que defiende cobra o paga a los dos', () => {
    const r = jugar({ jugadores, tarjetas: { ana: [4, 4, 4], luis: [5, 5, 5], eva: [5, 6, 4] }, juego: { formato: 'defender' } })
    expect(r.hoyos).toEqual({
      1: 'Defendía ana: aguanta y cobra 2',
      2: 'Defendía luis: cae y paga 2',
      3: 'Defendía eva: empate',
    })
    expect(saldos(r)).toEqual({ ana: 3, luis: -3, eva: 0 })
  })

  it('Defender anuncia quien defiende el hoyo siguiente', () => {
    const r = jugar({ hoyos: pares4(9), jugadores, tarjetas: { ana: [4], luis: [4], eva: [4] }, juego: { formato: 'defender' } })
    expect(r.siguiente).toBe('Defiende luis.')
  })

  it('no se puede jugar con otro numero de jugadores', () => {
    const r = jugar({ jugadores: cero('ana', 'luis'), tarjetas: { ana: [4], luis: [4] }, juego: { formato: 'nueves' } })
    expect(r.pendiente).toBe('Nueves es para 3 jugadores y aquí hay 2.')
  })
})

describe('Bingo Bango Bongo, Rabbit y Snake', () => {
  const jugadores = cero('ana', 'luis', 'eva')

  it('Bingo Bango Bongo: un punto por premio, y avisa si falta apuntar', () => {
    const r = jugar({
      jugadores, tarjetas: { ana: [4, 4], luis: [5, 4], eva: [6, 4] },
      extra: { 'ana:1': { bingo: true, bongo: true }, 'eva:1': { bango: true }, 'luis:2': { bingo: true } },
      juego: { formato: 'bbb' },
    })
    expect(r.hoyos[1]).toBe('Bingo ana, bango eva, bongo ana')
    expect(r.filas.map(f => [f.id, f.marcador])).toEqual([['ana', '2'], ['luis', '1'], ['eva', '1']])
    expect(r.pendiente).toBe('Falta apuntar bingo, bango o bongo en el hoyo 2.')
    // 4 puntos repartidos: Ana cobra 1 a cada uno
    expect(saldos(r)).toEqual({ ana: 2, luis: -1, eva: -1 })
  })

  it('Rabbit: cobra quien tiene el conejo al acabar cada mitad', () => {
    const r = jugar({ jugadores, tarjetas: { ana: [3, 4, 4, 4], luis: [4, 4, 3, 4], eva: [4, 4, 4, 3] }, juego: { formato: 'rabbit' } })
    expect(r.hoyos).toEqual({
      1: 'ana captura el conejo',
      2: 'ana conserva el conejo. Fin de tramo: cobra ana',
      3: 'luis captura el conejo',
      4: 'eva le quita el conejo a luis. Fin de tramo: cobra eva',
    })
    expect(saldos(r)).toEqual({ ana: 1, luis: -2, eva: 1 })
  })

  it('Rabbit: con el conejo suelto al acabar el tramo, nadie cobra', () => {
    const r = jugar({ jugadores, tarjetas: { ana: [4, 4], luis: [4, 4], eva: [4, 4] }, juego: { formato: 'rabbit', opciones: { tramos: 'final' } } })
    expect(r.hoyos[2]).toBe('El conejo sigue suelto. Fin de tramo sin dueño: nadie cobra')
    expect(saldos(r)).toEqual({ ana: 0, luis: 0, eva: 0 })
  })

  it('Rabbit: se puede acordar que ganar un hoyo solo suelte el conejo', () => {
    const r = jugar({
      hoyos: pares4(9), jugadores, tarjetas: { ana: [3, 4], luis: [4, 3], eva: [4, 4] },
      juego: { formato: 'rabbit', opciones: { liberar: true } },
    })
    expect(r.hoyos[2]).toBe('luis gana el hoyo: ana suelta el conejo')
    expect(r.siguiente).toBe('El conejo está suelto: lo captura quien gane el hoyo en solitario.')
  })

  it('Snake: paga quien hizo el ultimo tres putts', () => {
    const e = {
      jugadores, tarjetas: { ana: [5, 4, 4], luis: [4, 5, 4], eva: [4, 6, 4] },
      putts: { 'ana:1': 3, 'luis:1': 2, 'eva:1': 2, 'ana:2': 1, 'luis:2': 3, 'eva:2': 4, 'ana:3': 2, 'luis:3': 2, 'eva:3': 2 },
    }
    const r = jugar({ ...e, juego: { formato: 'snake' } })
    expect(r.hoyos[2]).toBe('luis y eva: tres putts. La serpiente es de eva')
    expect(r.estado).toBe('eva se queda la serpiente')
    expect(saldos(r)).toEqual({ ana: 1, luis: 1, eva: -2 })
    expect(r.pendiente).toBeNull()
    const crece = jugar({ ...e, juego: { formato: 'snake', opciones: { crece: true } } })
    expect(saldos(crece)).toEqual({ ana: 3, luis: 3, eva: -6 })
  })

  it('Snake: avisa si faltan putts', () => {
    const r = jugar({ jugadores, tarjetas: { ana: [5], luis: [4], eva: [4] }, putts: { 'ana:1': 2 }, juego: { formato: 'snake' } })
    expect(r.pendiente).toBe('Faltan putts en el hoyo 1.')
    expect(saldos(r)).toEqual({ ana: 0, luis: 0, eva: 0 })
  })
})

describe('Wolf', () => {
  const jugadores = cero('ana', 'luis', 'eva', 'teo')

  it('en pareja se juega 1 por cabeza; solo, 2 contra cada uno; a ciegas, 3', () => {
    const r = jugar({
      jugadores,
      tarjetas: { ana: [4, 4, 4, 4], luis: [5, 3, 4, 5], eva: [5, 4, 5, 5], teo: [5, 4, 4, 4] },
      extra: { 'ana:1': { lobo: 'luis' }, 'luis:2': { lobo: 'solo' }, 'eva:3': { lobo: 'ciego' }, 'teo:4': { lobo: 'ana' } },
      juego: { formato: 'wolf' },
    })
    expect(r.hoyos).toEqual({
      1: 'Lobo ana con luis: ganan (+1 cada uno)',
      2: 'Lobo luis va solo: gana (+6)',
      3: 'Lobo eva va solo a ciegas: pierde (−9)',
      4: 'Lobo teo con ana: ganan (+1 cada uno)',
    })
    expect(saldos(r)).toEqual({ ana: 3, luis: 9, eva: -13, teo: 1 })
  })

  it('el lobo rota y, sin eleccion apuntada, lo pide', () => {
    const r = jugar({
      hoyos: pares4(9), jugadores, tarjetas: { ana: [4, 4], luis: [5, 4], eva: [5, 4], teo: [5, 4] },
      extra: { 'ana:1': { lobo: 'solo' } }, juego: { formato: 'wolf' },
    })
    expect(r.hoyos[2]).toBe('Lobo luis: falta apuntar con quién fue')
    expect(r.pendiente).toBe('Falta apuntar la elección del lobo en el hoyo 2.')
    expect(r.siguiente).toBe('El lobo es eva.')
  })

  it('en los dos ultimos hoyos el lobo es el que va ultimo', () => {
    const tarjeta = (golpes: number) => Array(16).fill(golpes)
    const extra = Object.fromEntries(campo18().slice(0, 16).map((h, i) => [`${['ana', 'luis', 'eva', 'teo'][i % 4]}:${h.n}`, { lobo: 'solo' }]))
    const e = { hoyos: campo18(), jugadores, tarjetas: { ana: tarjeta(4), luis: tarjeta(4), eva: tarjeta(4), teo: [...tarjeta(4).slice(0, 15), 9] }, extra }
    // Todo empates hasta el 16, donde Teo va de lobo solo y pierde
    expect(jugar({ ...e, juego: { formato: 'wolf' } }).siguiente).toBe('El lobo es teo.')
    expect(jugar({ ...e, juego: { formato: 'wolf', opciones: { ultimos: 'rotacion' } } }).siguiente).toBe('El lobo es ana.')
  })
})

describe('Sixes', () => {
  it('tres partidos a mejor bola cambiando de pareja', () => {
    const r = jugar({
      hoyos: pares4(6), jugadores: cero('ana', 'luis', 'eva', 'teo'),
      // Ana gana todos los hoyos ella sola: gana sus tres partidos con cada pareja
      tarjetas: { ana: Array(6).fill(3), luis: Array(6).fill(4), eva: Array(6).fill(4), teo: Array(6).fill(4) },
      juego: { formato: 'sixes' },
    })
    expect(saldos(r)).toEqual({ ana: 3, luis: -1, eva: -1, teo: -1 })
  })

  it('dice con quien juegas el tercio que viene', () => {
    const r = jugar({
      hoyos: pares4(6), jugadores: cero('ana', 'luis', 'eva', 'teo'),
      tarjetas: { ana: [4, 4], luis: [4, 4], eva: [4, 4], teo: [4, 4] }, juego: { formato: 'sixes' },
    })
    expect(r.siguiente).toBe('Segundo tercio: ana y eva contra luis y teo; van igualados.')
  })
})

describe('hallazgos de la revision', () => {
  const dos = cero('ana', 'luis')
  const gana = (n: number) => ({ ana: Array<number>(n).fill(4), luis: Array<number>(n).fill(5) })

  it('con final a ciegas los hoyos ocultos siguen por jugar: el partido no se decide antes', () => {
    const tarjetas = { ana: [4, 4, 4, 4, ...Array<number>(8).fill(4)], luis: [5, 5, 5, 5, ...Array<number>(8).fill(4)] }
    const r = jugar({ hoyos: pares4(18), jugadores: dos, tarjetas, ciegos: 3, juego: { formato: 'matchplay' } })
    expect(r.terminado).toBe(false)
    expect(r.estado).toMatch(/^Va ganando ana, 4 arriba/)
    expect(saldos(r)).toEqual({ ana: 0, luis: 0 })
  })

  it('en Nassau el final a ciegas no paga la vuelta ni el total con hoyos ocultos', () => {
    const tarjetas = { ana: [...Array<number>(14).fill(4), 4], luis: [...Array<number>(14).fill(4), 5] }
    const r = jugar({ hoyos: pares4(18), jugadores: dos, tarjetas, ciegos: 3, juego: { formato: 'nassau', bandos: [['ana'], ['luis']] } })
    expect(saldos(r)).toEqual({ ana: 0, luis: 0 })
  })

  it('los golpes puestos a mano mandan tambien cuando se juega a la diferencia', () => {
    const r = jugar({
      jugadores: { ana: 10, luis: 20 }, tarjetas: { ana: [4], luis: [5] }, hoyos: pares4(18),
      juego: { formato: 'matchplay', hcp: { luis: 6 } },
    })
    // luis recibe 6 (uno en el hoyo 1) y ana ninguno: 4 contra 5 − 1
    expect(r.hoyos[1]).toBe('Empatado: igualados')
  })

  it('cerrada sin acabar, el juego ya no habla del hoyo siguiente', () => {
    for (const formato of ['matchplay', 'skins', 'rabbit', 'stableford']) {
      const r = jugar({ hoyos: pares4(18), estado: 'cerrada', jugadores: dos, tarjetas: gana(9), juego: { formato } })
      expect([formato, r.terminado, r.siguiente]).toEqual([formato, true, null])
    }
  })

  it('en Nassau los nombres de los hoyos conservan la mayuscula', () => {
    const r = jugar({ hoyos: pares4(18), jugadores: { Ana: 0, Luis: 0 }, tarjetas: { Ana: [4], Luis: [5] }, juego: { formato: 'nassau', bandos: [['Ana'], ['Luis']] } })
    expect(r.hoyos[1]).toBe('Ida: lo gana Ana: Ana 1 arriba · Total: lo gana Ana: Ana 1 arriba')
  })

  it('skins: con un hoyo sin apuntar en medio, dice lo que vale ese hoyo', () => {
    const r = jugar({ jugadores: dos, hoyos: pares4(6), tarjetas: { ana: [4, null, 4], luis: [4, null, 4] }, juego: { formato: 'skins' } })
    expect(r.siguiente).toBe('Hay 2 skins en juego.')
  })

  it('skins: quien solo cobra del reparto final no figura como sin skins', () => {
    const r = jugar({ jugadores: cero('ana', 'luis', 'eva'), tarjetas: { ana: [4, 4], luis: [4, 4], eva: [5, 5] }, estado: 'cerrada', juego: { formato: 'skins' } })
    expect([r.de('ana').marcador, r.de('ana').detalle, r.de('eva').detalle]).toEqual(['1', 'Reparto del empate final', 'Sin skins'])
    expect(r.estado).toBe('Empatan ana y luis con 1 skin')
  })

  it('bingo bango bongo: el premio vale aunque no se hayan apuntado los golpes de quien lo gana', () => {
    const r = jugar({
      jugadores: cero('ana', 'luis'), tarjetas: { ana: [4], luis: [null] }, estado: 'cerrada',
      extra: { 'luis:1': { bango: true }, 'ana:1': { bingo: true, bongo: true } }, juego: { formato: 'bbb' },
    })
    expect([r.de('ana').marcador, r.de('luis').marcador]).toEqual(['2', '1'])
  })
})
