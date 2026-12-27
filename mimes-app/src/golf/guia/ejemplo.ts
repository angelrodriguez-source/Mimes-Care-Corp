/**
 * ejemplo.ts — La peña inventada del recorrido de ejemplo: cuatro jugadores,
 * un campo, una liga, cinco partidas cerradas y una a medias.
 *
 * Los datos salen de las mismas funciones que usa la app al empezar una
 * partida, y los golpes de un sorteo con semilla fija: el ejemplo es
 * siempre el mismo y sus numeros cuadran.
 */
import type { Mensaje } from '../logica/mensajes'
import type { Frase } from '../logica/piques'
import { montarPartida } from '../logica/partida'
import { handicapDeCampo } from '../logica/puntuacion'
import { escribirTiros, type Tiro } from '../logica/tiros'
import { claveGolpe, type Campo, type Golpe, type Hoyo, type Juego, type JugadorBasico, type Liga, type Momento, type Partida, type Reto, type Salida } from '../logica/tipos'
import type { Rol } from '../services/golfService'

const id = (n: number) => `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`
export const USUARIO = 'ejemplo'
export const YO = id(1)
const LUIS = id(2)
const EVA = id(3)
const PRIMO = id(4)
export const PARTIDA_EN_JUEGO = id(106)

export const IDENTIDAD = { userId: USUARIO, id: YO, apodo: 'Ana', rol: 'admin' as Rol, indice: 14.2, perfil: { color: '#0d4a33', detalle: 'completo' as const, lema: 'Hoy sí que sí' } }

const JUGADORES: JugadorBasico[] = [
  { id: YO, apodo: 'Ana', activo: true, indice: 14.2, perfil: IDENTIDAD.perfil },
  { id: LUIS, apodo: 'Luis', activo: true, indice: 18.4, perfil: { color: '#8a2552', lema: 'El putt es otro deporte' } },
  { id: EVA, apodo: 'Eva', activo: true, indice: 9.8, perfil: { color: '#27508a' } },
  { id: PRIMO, apodo: 'Primo', activo: true, indice: 26, invitado: true },
]

const PARES = [4, 5, 3, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 5, 3, 4, 4]
const DIFICULTAD = [7, 15, 3, 11, 17, 1, 9, 13, 5, 8, 16, 4, 12, 18, 2, 10, 14, 6]
const CAMPO: Campo = {
  id: id(50), nombre: 'Golf El Ejemplo',
  hoyos: PARES.map((par, i): Hoyo => ({ n: i + 1, par, hcp: DIFICULTAD[i]! })),
  barras: [{ nombre: 'Amarillas', slope: 128, valor: 71.2 }, { nombre: 'Rojas', slope: 124, valor: 72.6 }],
}
const LIGA: Liga = { id: id(60), nombre: 'Liga de invierno', mejores: 4, activa: true }

/** Sorteo con semilla: el mismo ejemplo en todos los moviles */
function sorteo(semilla: number) {
  let s = semilla
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function dia(haceDias: number, ahora: Date): string {
  const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - haceDias, 12)
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

/** Los golpes de un hoyo, uno a uno, que cuadran con lo apuntado */
function tirosDe(par: number, g: { golpes: number; putts: number; penalidad: number; bunker: boolean; salida: Salida | null }, azar: () => number): Tiro[] {
  const elegir = (palos: string[]) => palos[Math.floor(azar() * palos.length)]!
  const largos = g.golpes - g.penalidad - g.putts
  const tiros: Tiro[] = []
  for (let i = 0; i < largos; i++) {
    const ultimo = i === largos - 1
    const palo = i === 0 ? (par === 3 ? elegir(['6', '7', '8', '9']) : elegir(['D', 'D', 'D', 'M3'])) : tiros[i - 1]!.fin === 'b' ? '56' : ultimo ? elegir(['PW', '9', '9', '56']) : elegir(['H4', '5', '6', '7', '8'])
    const fin = ultimo ? (g.putts ? 'g' : 'o')
      : i === 0 && g.penalidad ? 'x'
        : g.bunker && i === largos - 2 ? 'b'
          : i === 0 && g.salida === 'recta' ? 'c' : azar() < 0.5 ? 'c' : 'r'
    tiros.push({ palo, fin })
  }
  for (let i = 0; i < g.putts; i++) tiros.push(i === g.putts - 1 ? { palo: 'P', fin: 'o' } : { palo: 'P' })
  return tiros
}

function hoyoDe(h: Hoyo, hcp: number, conTiros: boolean, azar: () => number): Golpe {
  const media = (hcp / 18) * (1.35 - h.hcp / 26)
  const golpes = Math.max(h.par - 1, Math.round(h.par + media + (azar() + azar() - 1) * 1.5))
  const penalidad = golpes >= h.par + 2 && azar() < 0.3 ? 1 : 0
  const putts = Math.min(golpes - penalidad - 1, golpes <= h.par - 1 ? 1 : azar() < 0.2 ? 1 : azar() < 0.2 ? 3 : 2)
  const salida: Salida | null = h.par === 3 ? null : azar() < 0.55 ? 'recta' : azar() < 0.5 ? 'izquierda' : 'derecha'
  const bunker = golpes - penalidad - putts >= 2 && azar() < 0.12
  const apunte = { golpes, putts, penalidad, bunker, salida }
  const tiros = conTiros ? escribirTiros(tirosDe(h.par, apunte, azar)) : undefined
  return { ...apunte, penalidad: penalidad || null, raya: false, version: 1, ...(tiros ? { extra: { tiros } } : {}) }
}

function partida(n: number, o: { haceDias: number; quien: string[]; juegos: Juego[]; hoyosJugados: number; ahora: Date; fotos?: number }): Partida {
  const azar = sorteo(n * 7919)
  const jugador = (j: string) => JUGADORES.find(x => x.id === j)!
  const altas = o.quien.map((j) => {
    const { indice } = jugador(j)
    return { id: j, indice, barra: CAMPO.barras[0]!.nombre, hcpCampo: handicapDeCampo(indice ?? 0, CAMPO.barras[0], CAMPO.hoyos, 18) }
  })
  const fecha = dia(o.haceDias, o.ahora)
  const nueva = montarPartida({ campo: CAMPO, hoyos: CAMPO.hoyos, fecha, ligaId: LIGA.id, altas, juegos: o.juegos, ajustes: {} })
  const golpes: Record<string, Golpe> = {}
  for (const h of CAMPO.hoyos.slice(0, o.hoyosJugados)) {
    for (const j of nueva.jugadores) golpes[claveGolpe(j.id, h.n)] = hoyoDe(h, j.hcp, j.id === YO, azar)
  }
  return {
    ...nueva, id: id(100 + n), estado: o.hoyosJugados === 18 ? 'cerrada' : 'en_juego',
    creadaPor: YO, creadaEn: `${fecha}T08:30:00.000Z`, golpes, ...(o.fotos ? { fotos: o.fotos } : {}),
  }
}

const STABLEFORD: Juego = { id: 'j1', formato: 'stableford' }
const SKINS: Juego = { id: 'j2', formato: 'skins', valor: 1 }

/** Fotos del ejemplo: en que partida y hoyo van (sin partida, una publicacion del muro), y que se pinta en cada una */
export const FOTOS: { partida: number | null; hoyo: number | null; autor: string; texto: string; escena: 'green' | 'atardecer' | 'bunker'; gustan?: number }[] = [
  { partida: 6, hoyo: 3, autor: LUIS, texto: 'A un palmo en el 3', escena: 'green' },
  { partida: 5, hoyo: 18, autor: EVA, texto: 'El 18 al caer la tarde', escena: 'atardecer' },
  { partida: 5, hoyo: 7, autor: YO, texto: 'Luis y su búnker de siempre', escena: 'bunker' },
  { partida: 4, hoyo: null, autor: YO, texto: 'Foto de grupo… sin el grupo', escena: 'green' },
  { partida: null, hoyo: null, autor: EVA, texto: 'Estrenando campo de prácticas. Este año bajo de 90, apuntadlo.', escena: 'atardecer', gustan: 2 },
]
/** Quien tiene foto de perfil en el ejemplo */
export const CON_FOTO: { jugador: string; escena: 'green' | 'atardecer' | 'bunker' }[] = [{ jugador: EVA, escena: 'atardecer' }]

export function datosDeEjemplo(ahora = new Date()) {
  const fotosDe = (n: number) => FOTOS.filter(f => f.partida === n).length
  const todos = [YO, LUIS, EVA, PRIMO]
  const lista = [
    partida(1, { haceDias: 36, quien: [YO, LUIS, EVA], juegos: [STABLEFORD], hoyosJugados: 18, ahora }),
    partida(2, { haceDias: 29, quien: todos, juegos: [STABLEFORD, SKINS], hoyosJugados: 18, ahora }),
    partida(3, { haceDias: 22, quien: [YO, EVA], juegos: [STABLEFORD], hoyosJugados: 18, ahora }),
    partida(4, { haceDias: 15, quien: [YO, LUIS, EVA], juegos: [STABLEFORD, SKINS], hoyosJugados: 18, ahora, fotos: fotosDe(4) }),
    partida(5, { haceDias: 8, quien: todos, juegos: [STABLEFORD], hoyosJugados: 18, ahora, fotos: fotosDe(5) }),
    partida(6, { haceDias: 0, quien: todos, juegos: [STABLEFORD, SKINS], hoyosJugados: 5, ahora, fotos: fotosDe(6) }),
  ]
  const retos: Reto[] = [
    { id: id(70), nombre: '40 birdies netos', tipo: 'netos', meta: 40, desde: dia(40, ahora), hasta: dia(-50, ahora), personal: false, creadoPor: YO },
    { id: id(71), nombre: 'Diez vueltas este invierno', tipo: 'vueltas', meta: 10, desde: dia(40, ahora), hasta: dia(-50, ahora), personal: true, creadoPor: YO },
  ]
  const momentos: Omit<Momento, 'mini'>[] = FOTOS.map((f, i) => {
    const p = f.partida ? lista[f.partida - 1]! : null
    // Una publicacion no es de ninguna partida: se colgo ayer por la tarde
    const fecha = p?.fecha ?? dia(1, ahora)
    return {
      id: id(200 + i), partida: p?.id ?? null, campo: p?.campo ?? null, fecha, hoyo: f.hoyo, autor: f.autor, texto: f.texto,
      en: new Date(Date.parse(`${fecha}T${p ? '10' : '19'}:00:00`) + i * 60000).toISOString(), gustan: f.gustan ?? 0, meGusta: false,
    }
  })
  return {
    jugadores: JUGADORES, campos: [CAMPO], ligas: [LIGA], retos, momentos,
    partidas: Object.fromEntries(lista.map(p => [p.id, p])),
  }
}

// ---------- Fotos pintadas: el ejemplo no lleva imagenes de nadie ----------

const PALETAS = {
  green: ['#58c8e8', '#bfe9f2', '#2f8f43', '#1f6b35'],
  atardecer: ['#2b3a67', '#f6a25c', '#3f7a3c', '#1d4b2b'],
  bunker: ['#6fb7e6', '#d9f0f7', '#4c9a48', '#2c6e36'],
} as const

/** Un hoyo de golf dibujado, en JPEG y base64 */
export function pintar(escena: keyof typeof PALETAS, ancho: number, alto: number): string {
  const lienzo = document.createElement('canvas')
  lienzo.width = ancho
  lienzo.height = alto
  const c = lienzo.getContext('2d')
  if (!c) return ''
  const [arriba, horizonte, hierba, sombra] = PALETAS[escena]
  const degradado = (y0: number, y1: number, a: string, b: string) => {
    const g = c.createLinearGradient(0, y0, 0, y1)
    g.addColorStop(0, a)
    g.addColorStop(1, b)
    return g
  }
  const linea = alto * 0.5
  c.fillStyle = degradado(0, linea, arriba, horizonte)
  c.fillRect(0, 0, ancho, alto)
  if (escena === 'atardecer') {
    c.fillStyle = '#ffd98a'
    c.beginPath()
    c.arc(ancho * 0.7, linea * 0.92, alto * 0.11, 0, Math.PI * 2)
    c.fill()
  }
  // Loma del fondo y calle
  c.fillStyle = sombra
  c.beginPath()
  c.moveTo(0, linea)
  c.quadraticCurveTo(ancho * 0.3, linea - alto * 0.12, ancho * 0.62, linea)
  c.quadraticCurveTo(ancho * 0.85, linea + alto * 0.05, ancho, linea - alto * 0.04)
  c.lineTo(ancho, alto)
  c.lineTo(0, alto)
  c.fill()
  c.fillStyle = degradado(linea, alto, hierba, sombra)
  c.fillRect(0, linea + alto * 0.04, ancho, alto)
  const elipse = (x: number, y: number, rx: number, ry: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(ancho * x, alto * y, ancho * rx, alto * ry, 0, 0, Math.PI * 2)
    c.fill()
  }
  if (escena === 'bunker') elipse(0.3, 0.8, 0.2, 0.07, '#ecd9a0')
  elipse(0.56, 0.7, 0.2, 0.06, escena === 'atardecer' ? '#6fae5a' : '#86d472')
  // Bandera
  c.fillStyle = '#f4f4f0'
  c.fillRect(ancho * 0.56, alto * 0.44, Math.max(2, ancho * 0.006), alto * 0.26)
  c.fillStyle = '#ff5a36'
  c.beginPath()
  c.moveTo(ancho * 0.566, alto * 0.44)
  c.lineTo(ancho * 0.66, alto * 0.475)
  c.lineTo(ancho * 0.566, alto * 0.51)
  c.fill()
  return lienzo.toDataURL('image/jpeg', 0.82).split(',')[1] ?? ''
}

/** Lo que se ha escrito la peña inventada: algo en el chat de todos y un privado */
function mensajesDeEjemplo(): Mensaje[] {
  const hace = (horas: number) => new Date(Date.now() - horas * 3600_000).toISOString()
  return [
    { id: id(301), de: LUIS, para: null, privado: false, texto: '¿El sábado a las 9 en El Ejemplo? Reservo yo.', en: hace(26) },
    { id: id(302), de: EVA, para: null, privado: false, texto: 'Me apunto. Esta vez me llevo yo los skins.', en: hace(25) },
    { id: id(303), de: LUIS, para: YO, privado: false, texto: 'Ana, te toca traer las bolas.', en: hace(3) },
    { id: id(304), de: EVA, para: YO, privado: true, texto: 'No le digas a Luis que he estado dando clases.', en: hace(2) },
    { id: id(305), de: EVA, para: LUIS, privado: false, texto: 'Conoces mejor el bosque que la calle', en: hace(1), clase: 'insulto', emoji: '🌲' },
  ]
}

/** Unas pocas frases para soltarse en la peña inventada */
const FRASES: Frase[] = ([
  ['insulto', '🌲', 'Conoces mejor el bosque que la calle'],
  ['insulto', '🐢', 'Juegas tan lento que nos caduca el green fee'],
  ['insulto', '🏖️', 'Pasas más tiempo en el búnker que en tu casa'],
  ['halago', '🔥', 'Hoy estás que te sales'],
  ['halago', '🎯', 'Ese approach era de póster'],
  ['halago', '🍻', 'Jugando así, la primera ronda la pago yo'],
] as const).map(([clase, emoji, texto], i) => ({ id: id(401 + i), clase, emoji, texto, de: null }))

/**
 * Deja el ejemplo en la pestaña. Se llama antes de entrar en el modo, asi
 * que escribe en `sessionStorage` a proposito: lo guardado de verdad no se toca.
 */
export async function sembrar() {
  const [{ sembrarDatos }, { sembrarIdentidad }, servidor] = await Promise.all([
    import('../stores/partidasStore'), import('../stores/golfStore'), import('./servidorFalso'),
  ])
  const { momentos, ...datos } = datosDeEjemplo()
  sembrarIdentidad(IDENTIDAD)
  sembrarDatos(USUARIO, datos)
  await servidor.limpiar()
  await servidor.sembrar({
    fotos: Object.fromEntries(CON_FOTO.map(f => [f.jugador, { v: 1, imagen: pintar(f.escena, 192, 192) }])),
    momentos: momentos.map((m, i) => ({ ...m, mini: pintar(FOTOS[i]!.escena, 360, 360), imagen: pintar(FOTOS[i]!.escena, 1200, 900) })),
    mensajes: mensajesDeEjemplo(),
    frases: FRASES,
  })
}
