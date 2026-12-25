/**
 * individuales.ts — Formatos en los que cada uno suma lo suyo y gana quien
 * mas tiene: golpes, Stableford, par/bogey, resultado maximo, borron,
 * multiplicador, Chicago y escalera.
 */
import { conSigno } from '../../texto'
import { clasificacion, conMas, conMenos, golpesDe, multiplicadorDe, num, plural, redondear, type Formato, type Tanteo } from '../nucleo'
import { DESEMPATE, pleno, puntosDe, tablaDe, TABLAS } from './comun'

const WHS_INDIVIDUAL = 'El WHS recomienda el 95 % en juego individual por golpes, Stableford y par/bogey.'

/** "El segundo está a 2 puntos del primero" */
export const distancia = (uno: string) => (orden: (Tanteo & { puesto: number })[]) => {
  const [primero, segundo] = orden
  if (!primero || !segundo) return null
  const hueco = primero.total - segundo.total
  return hueco ? `El segundo está a ${plural(hueco, uno)} del primero.` : 'Los dos primeros van empatados.'
}

export const golpes: Formato = {
  id: 'golpes', nombre: 'Stroke Play', familia: 'individual',
  mecanica: 'Suma de golpes, bruto o neto',
  reglas: 'Gana quien menos golpes hace en total. Un hoyo sin terminar cuenta como doble bogey neto.',
  jugadores: [1, 12],
  opciones: [
    { clave: 'neto', nombre: 'Se cuenta', defecto: true, valores: [{ valor: true, texto: 'Neto (con hándicap)' }, { valor: false, texto: 'Bruto' }] },
    DESEMPATE,
  ],
  ventaja: pleno(95, WHS_INDIVIDUAL),
  calcular: c => clasificacion(c, {
    unidad: c.op('neto') ? 'neto' : 'bruto',
    valor: (lado, h) => {
      const celda = c.celda(lado.id, h)
      return celda && -((c.op('neto') ? celda.neto : celda.bruto) - h.par)
    },
    marcador: t => conSigno(-t.total),
    detalle: t => golpesDe(c, t.id),
    enHoyo: v => conSigno(-v),
    siguiente: distancia('golpe'),
  }),
}

export const stableford: Formato = {
  id: 'stableford', nombre: 'Stableford', familia: 'individual',
  mecanica: 'Puntos por hoyo; tabla regular, tres modificadas y una a medida',
  reglas: 'Cada hoyo da puntos según el resultado neto y gana quien más suma. Un hoyo sin terminar puntúa como el peor resultado de la tabla.',
  jugadores: [1, 12],
  opciones: [
    {
      clave: 'tabla', nombre: 'Tabla de puntos', defecto: 'regular',
      valores: [
        ...Object.entries(TABLAS).map(([valor, t]) => ({ valor, texto: `${t.nombre} (${t.puntos.join(', ')})` })),
        { valor: 'medida', texto: 'A medida' },
      ],
      ayuda: 'Puntos por albatros, eagle, birdie, par, bogey y doble bogey o peor.',
    },
    { clave: 'pAlbatros', nombre: 'Albatros o mejor', defecto: 5, min: -5, max: 20 , si: { clave: 'tabla', valor: 'medida' } },
    { clave: 'pEagle', nombre: 'Eagle', defecto: 4, min: -5, max: 20 , si: { clave: 'tabla', valor: 'medida' } },
    { clave: 'pBirdie', nombre: 'Birdie', defecto: 3, min: -5, max: 20 , si: { clave: 'tabla', valor: 'medida' } },
    { clave: 'pPar', nombre: 'Par', defecto: 2, min: -5, max: 20 , si: { clave: 'tabla', valor: 'medida' } },
    { clave: 'pBogey', nombre: 'Bogey', defecto: 1, min: -5, max: 20 , si: { clave: 'tabla', valor: 'medida' } },
    { clave: 'pDoble', nombre: 'Doble bogey o peor', defecto: 0, min: -5, max: 20 , si: { clave: 'tabla', valor: 'medida' } },
    DESEMPATE,
  ],
  ventaja: pleno(95, WHS_INDIVIDUAL),
  calcular: (c) => {
    const tabla = tablaDe(c.op)
    return clasificacion(c, {
      unidad: 'puntos',
      valor: (lado, h) => {
        const celda = c.celda(lado.id, h)
        return celda && puntosDe(tabla, celda)
      },
      marcador: t => conMenos(t.total),
      detalle: t => golpesDe(c, t.id),
      siguiente: distancia('punto'),
    })
  },
}

export const parbogey: Formato = {
  id: 'parbogey', nombre: 'Par/Bogey', familia: 'individual',
  mecanica: 'Cada hoyo se gana, se empata o se pierde contra el par neto',
  reglas: 'Mejor que el par neto, hoyo ganado; igual, empatado; peor o sin terminar, perdido. Gana quien acaba con más hoyos a favor.',
  jugadores: [1, 12],
  opciones: [DESEMPATE],
  ventaja: pleno(95, WHS_INDIVIDUAL),
  calcular: c => clasificacion(c, {
    unidad: 'hoyos contra el par',
    valor: (lado, h) => {
      const celda = c.celda(lado.id, h)
      return celda && (celda.raya ? -1 : Math.sign(h.par - celda.neto))
    },
    marcador: t => conMas(t.total),
    detalle: (t) => {
      const cuenta = (signo: number, uno: string) => plural(t.porHoyo.filter(v => v === signo).length, uno)
      return `${cuenta(1, 'ganado')}, ${cuenta(0, 'empatado')}, ${cuenta(-1, 'perdido')}`
    },
    enHoyo: v => (v > 0 ? 'gana' : v < 0 ? 'pierde' : 'empata'),
    siguiente: distancia('hoyo'),
  }),
}

export const maximo: Formato = {
  id: 'maximo', nombre: 'Resultado máximo', familia: 'individual',
  mecanica: 'Golpes con un tope por hoyo',
  reglas: 'Como por golpes, pero ningún hoyo cuenta más que el tope: al llegar a él se levanta la bola. Gana el menor total neto.',
  jugadores: [1, 12],
  opciones: [
    {
      clave: 'tope', nombre: 'Tope por hoyo', defecto: 'dbn',
      valores: [
        { valor: 'dbn', texto: 'Doble bogey neto' },
        ...[2, 3, 4, 5].map(n => ({ valor: n, texto: `Par más ${n}` })),
      ],
    },
    DESEMPATE,
  ],
  ventaja: pleno(95, WHS_INDIVIDUAL),
  calcular: c => clasificacion(c, {
    unidad: 'neto',
    valor: (lado, h) => {
      const celda = c.celda(lado.id, h)
      if (!celda) return null
      const tope = c.op('tope') === 'dbn' ? h.par + 2 + celda.recibe : h.par + Number(c.op('tope'))
      return -(Math.min(celda.raya ? tope : celda.bruto, tope) - celda.recibe - h.par)
    },
    marcador: t => conSigno(-t.total),
    detalle: t => golpesDe(c, t.id),
    enHoyo: v => conSigno(-v),
    siguiente: distancia('golpe'),
  }),
}

export const borron: Formato = {
  id: 'borron', nombre: 'Borrón', familia: 'individual',
  mecanica: 'Se borran varios hoyos malos; se decide antes de jugar el siguiente',
  reglas: 'Por golpes netos. Cada jugador puede borrar unos cuantos hoyos, que pasan a contar como par neto. Hay que decidirlo antes de salir en el hoyo siguiente; los borrones sin usar se pierden.',
  jugadores: [1, 12],
  pide: ['borron'],
  opciones: [
    { clave: 'borrones', nombre: 'Borrones por jugador', defecto: 3, min: 1, max: 6 },
    DESEMPATE,
  ],
  ventaja: pleno(95, WHS_INDIVIDUAL),
  calcular: (c) => {
    const maximos = Number(c.op('borrones'))
    // Solo valen los primeros borrones, en orden de juego
    const borrados = new Map(c.tarjetas.map((id) => {
      const marcados = c.hoyos.filter(h => c.celda(id, h) && c.extra(id, h).borron)
      return [id, new Set(marcados.slice(0, maximos).map(h => h.n))]
    }))
    const sobrePar = (id: string, n: number) => {
      const h = c.hoyos.find(x => x.n === n)!
      return (c.celda(id, h)?.neto ?? h.par) - h.par
    }
    return clasificacion(c, {
      unidad: 'neto',
      valor: (lado, h) => {
        const celda = c.celda(lado.id, h)
        if (!celda) return null
        return borrados.get(lado.id)!.has(h.n) ? 0 : -(celda.neto - h.par)
      },
      marcador: t => conSigno(-t.total),
      detalle: (t) => {
        const usados = borrados.get(t.id)!
        const quedan = maximos - usados.size
        const peor = Math.max(0, ...c.hoyos.filter(h => c.celda(t.id, h) && !usados.has(h.n)).map(h => sobrePar(t.id, h.n)))
        const mejora = quedan && peor ? `; borrar su peor hoyo le quitaría ${plural(peor, 'golpe')}` : ''
        return `Le ${quedan === 1 ? 'queda' : 'quedan'} ${plural(quedan, 'borrón', 'borrones')}${mejora}`
      },
      enHoyo: v => conSigno(-v),
      siguiente: distancia('golpe'),
    })
  },
}

export const multiplicador: Formato = {
  id: 'multiplicador', nombre: 'Multiplicador', familia: 'individual',
  mecanica: 'Los puntos de cada hoyo valen por 1, 2 o 3 al azar',
  reglas: 'Stableford en el que cada hoyo multiplica sus puntos por 1, 2 o 3. El multiplicador es el mismo para todos y lo sortea la app.',
  jugadores: [1, 12],
  opciones: [
    {
      clave: 'revela', nombre: 'El multiplicador se descubre', defecto: 'antes',
      valores: [{ valor: 'antes', texto: 'Antes de salir en el hoyo' }, { valor: 'despues', texto: 'Al terminar el hoyo' }],
    },
    DESEMPATE,
  ],
  ventaja: pleno(95, WHS_INDIVIDUAL),
  calcular: (c) => {
    const por = (n: number) => multiplicadorDe(c.partida.id, c.juego.id, n)
    return clasificacion(c, {
      unidad: 'puntos',
      valor: (lado, h) => {
        const celda = c.celda(lado.id, h)
        return celda && puntosDe(TABLAS.regular!.tabla, celda) * por(h.n)
      },
      marcador: t => num(t.total),
      detalle: t => golpesDe(c, t.id),
      notaHoyo: h => `Valía ×${por(h.n)}`,
      siguiente: () => (c.op('revela') === 'antes'
        ? `El hoyo ${c.proximo!.n} vale ×${por(c.proximo!.n)}.`
        : 'El multiplicador se descubre al terminar el hoyo.'),
    })
  },
}

export const chicago: Formato = {
  id: 'chicago', nombre: 'Chicago', familia: 'individual',
  mecanica: 'Se parte de una cuota según hándicap y se suman puntos',
  reglas: 'Cada uno sale con una cuota de 39 menos su hándicap (en 18 hoyos). Bogey 1 punto, par 2, birdie 4, eagle 8, sin restar golpes. Gana quien más supera su cuota.',
  jugadores: [1, 12],
  opciones: [DESEMPATE],
  ventaja: pleno(100, 'La cuota ya lleva el hándicap completo: los puntos se cuentan sobre el resultado bruto.'),
  calcular: (c) => {
    const cuota = (id: string) => redondear(39 * c.partida.hoyos.length / 18) - c.hcp(id)
    const PUNTOS = [16, 8, 4, 2, 1, 0]
    return clasificacion(c, {
      unidad: 'sobre la cuota',
      base: lado => -cuota(lado.id),
      valor: (lado, h) => {
        const celda = c.celda(lado.id, h)
        return celda && (celda.raya ? 0 : PUNTOS[Math.min(5, Math.max(0, celda.bruto - h.par + 3))]!)
      },
      marcador: t => conMas(t.total),
      detalle: t => `${plural(t.total + cuota(t.id), 'punto')}, cuota de ${cuota(t.id)}`,
      siguiente: distancia('punto'),
    })
  },
}

export const escalera: Formato = {
  id: 'escalera', nombre: 'Escalera', familia: 'individual',
  mecanica: 'Puntos por hoyo según a cuántos rivales superas',
  reglas: 'En cada hoyo te llevas un punto por cada rival con peor resultado neto que tú. Los empates no dan punto. Gana quien más suma.',
  jugadores: [2, 12],
  opciones: [DESEMPATE],
  ventaja: pleno(95, WHS_INDIVIDUAL),
  calcular: c => clasificacion(c, {
    unidad: 'puntos',
    valor: (lado, h) => {
      const celda = c.celda(lado.id, h)
      if (!celda || !c.cerrado(h)) return null
      if (celda.raya) return 0
      return c.tarjetas.filter(id => id !== lado.id && (c.celda(id, h)?.comp ?? -Infinity) > celda.comp).length
    },
    marcador: t => num(t.total),
    detalle: t => golpesDe(c, t.id),
    siguiente: distancia('punto'),
  }),
}
