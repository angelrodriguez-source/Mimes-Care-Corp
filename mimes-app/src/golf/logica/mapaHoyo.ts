/**
 * mapaHoyo.ts — El plano de un hoyo: lo que el mapa tiene dibujado de un campo
 * (scripts/mapa-campo.py), girado para que se juegue hacia arriba y con el
 * jugador puesto encima. Puro.
 */
import { MISMO_SITIO } from './tarjetas'
import { metrosEntre } from './cercania'
import type { Punto } from './tipos'

/** c calle, g green, b bunker, s salida, a agua, r el recinto del campo */
export type TipoFigura = 'c' | 'g' | 'b' | 's' | 'a' | 'r'

/** El plano de un campo. Los puntos van plegados (dLat, dLon, dLat, dLon...) en millonesimas de grado desde `s` */
export interface MapaCampo {
  n: string
  s: Punto
  /** La linea de juego de cada hoyo, de la salida al green, y su par si el mapa lo dice */
  h: Record<string, { l: number[]; p?: number }>
  f: [TipoFigura, number[]][]
  /** De donde sale el dibujo (ver FUENTES). Sin el, de OpenStreetMap */
  o?: string[]
}

/** Un campo con plano: donde esta y como se llama su fichero */
export interface EntradaMapa {
  s: Punto
  f: string
}

/** Un punto del dibujo, en metros: x a la derecha, y hacia abajo */
export interface Lugar { x: number; y: number }

export interface PlanoHoyo {
  caja: { x: number; y: number; ancho: number; alto: number }
  /** En el orden en que se pintan */
  figuras: { tipo: TipoFigura; d: string }[]
  linea: string | null
  salida: Lugar | null
  bandera: Lugar
  /** Las marcas de 100, 150 y 200 m al green, por la linea de juego */
  marcas: (Lugar & { metros: number })[]
  /** El jugador, si esta en el hoyo, y lo que le queda en linea recta */
  yo: (Lugar & { precision: number; metros: number }) | null
  /** Se sabe donde esta, pero no es en este hoyo */
  lejos: boolean
  /** Del hoyo solo hay greens y el recinto: ni linea de juego ni nada dibujado alrededor */
  pobre: boolean
}

const TIPOS = 'cgbsar'
/** Lo que hay que citar de cada fuente del dibujo */
const FUENTES: Record<string, string> = {
  osm: '© colaboradores de OpenStreetMap',
  pnoa: 'trazado sobre la ortofoto del PNOA, CC BY 4.0 scne.es',
}
const ORDEN: TipoFigura[] = ['r', 'c', 'a', 's', 'g', 'b']
const MARCAS = [100, 150, 200]
const METROS_GRADO = 111_320
/** Margenes del dibujo alrededor del hoyo, en metros */
const AIRE = 34
/** Sin linea de juego, lo que se ve alrededor del green */
const ALREDEDOR = 90
/** El dibujo no se estira mas que esto: un par 5 no cabria en la pantalla */
const ALTO_POR_ANCHO = 1.5
/** Mas lejos que esto de la caja del hoyo, el jugador esta en otro hoyo */
const FUERA = 60
/** Un campo sin situar se reconoce por un green: hasta aqui del centro, es de ese campo */
const GREEN_DEL_CAMPO = 1500

const esPunto = (p: unknown): p is Punto =>
  Array.isArray(p) && p.length === 2 && p.every(v => typeof v === 'number' && Number.isFinite(v)) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180
const esPlegado = (l: unknown, minimo: number): l is number[] =>
  Array.isArray(l) && l.length >= minimo * 2 && l.length % 2 === 0 && l.every(v => Number.isInteger(v))

/** El nombre del fichero no puede traer mas que la clave: va a una direccion */
export const esEntradaMapa = (x: unknown): x is EntradaMapa => {
  const e = x as Partial<EntradaMapa> | null
  return esPunto(e?.s) && typeof e.f === 'string' && /^-?\d{1,2}\.\d{4}_-?\d{1,3}\.\d{4}$/.test(e.f)
}

/** Lo bajado tiene la forma esperada: lo que no, se descarta entero */
export function esMapaCampo(x: unknown): x is MapaCampo {
  const m = x as Partial<MapaCampo> | null
  return typeof m?.n === 'string' && esPunto(m.s)
    && typeof m.h === 'object' && m.h !== null
    && Object.entries(m.h).every(([n, h]) => /^([1-9]|1[0-8])$/.test(n) && esPlegado(h?.l, 2))
    && Array.isArray(m.f)
    && m.f.every(f => Array.isArray(f) && typeof f[0] === 'string' && f[0].length === 1 && TIPOS.includes(f[0]) && esPlegado(f[1], 3))
    && (m.o === undefined || (Array.isArray(m.o) && m.o.every(o => typeof o === 'string')))
}

/** A quien se le debe el dibujo: va al pie del plano */
export function creditosDe(mapa: MapaCampo): string {
  const citas = (mapa.o ?? ['osm']).flatMap(o => FUENTES[o] ?? [])
  return (citas.length ? citas : [FUENTES.osm]).join('; ')
}

/** Los hoyos que el plano tiene trazados, en orden */
export const hoyosCon = (mapa: MapaCampo): number[] => Object.keys(mapa.h).map(Number).sort((a, b) => a - b)

/**
 * El plano del campo que esta en ese sitio, si lo hay. Un campo dado de alta
 * sin situar se busca por uno de sus greens: el plano mas cercano, si no queda lejos.
 */
export function entradaEn(indice: EntradaMapa[], sitio: Punto | null, green: Punto | null = null): EntradaMapa | null {
  if (sitio) return indice.find(e => metrosEntre(e.s, sitio) <= MISMO_SITIO) ?? null
  if (!green) return null
  const [cerca] = indice.map(e => ({ e, metros: metrosEntre(e.s, green) })).sort((a, b) => a.metros - b.metros)
  return cerca && cerca.metros <= GREEN_DEL_CAMPO ? cerca.e : null
}

/** La linea de juego del hoyo. En la segunda vuelta a un campo de 9, la del hoyo 10 es la del 1 */
function lineaDe(mapa: MapaCampo, hoyo: number): number[] | null {
  const vuelta = Object.keys(mapa.h).every(n => Number(n) <= 9) && hoyo > 9 ? hoyo - 9 : hoyo
  return mapa.h[hoyo]?.l ?? mapa.h[vuelta]?.l ?? null
}

/**
 * El dibujo del hoyo. `green` es el centro marcado por el grupo (manda sobre el
 * final de la linea) y `aqui`, donde esta el movil. Con `cerca`, solo lo que
 * queda entre el jugador y el green. Null si del hoyo no se sabe nada.
 */
export function planoDe(
  mapa: MapaCampo, hoyo: number, green: Punto | null,
  aqui: { punto: Punto; precision: number } | null = null, cerca = false,
): PlanoHoyo | null {
  const porLon = METROS_GRADO * Math.cos((mapa.s[0] * Math.PI) / 180)
  /** Metros al este y al norte del centro del campo */
  const enMetros = (dLat: number, dLon: number): [number, number] => [dLon * 1e-6 * porLon, dLat * 1e-6 * METROS_GRADO]
  const dePunto = (p: Punto) => enMetros((p[0] - mapa.s[0]) * 1e6, (p[1] - mapa.s[1]) * 1e6)
  const desplegar = (l: number[]) => Array.from({ length: l.length / 2 }, (_, i) => enMetros(l[i * 2] ?? 0, l[i * 2 + 1] ?? 0))

  const plegada = lineaDe(mapa, hoyo)
  const trazo = plegada ? desplegar(plegada) : null
  const fin = green ? dePunto(green) : trazo?.[trazo.length - 1]
  if (!fin) return null
  const inicio = trazo?.[0] ?? null

  // Se juega hacia arriba: de la salida al green. Sin linea, el norte arriba
  const largo = inicio ? Math.hypot(fin[0] - inicio[0], fin[1] - inicio[1]) : 0
  const [ux, uy] = inicio && largo > 1 ? [(fin[0] - inicio[0]) / largo, (fin[1] - inicio[1]) / largo] : [0, 1]
  const girar = ([e, n]: [number, number]): Lugar => ({ x: e * uy - n * ux, y: -(e * ux + n * uy) })

  const linea = trazo?.map(girar) ?? null
  const bandera = girar(fin)
  const jugador = aqui ? girar(dePunto(aqui.punto)) : null

  // La caja: el hoyo entero, o solo lo que queda entre el jugador y el green
  const delHoyo = linea ? [...linea, bandera] : [bandera]
  const aire = linea ? AIRE : ALREDEDOR
  const abarcar = (puntos: Lugar[]) => ({
    x0: Math.min(...puntos.map(p => p.x)) - aire, x1: Math.max(...puntos.map(p => p.x)) + aire,
    y0: Math.min(...puntos.map(p => p.y)) - aire, y1: Math.max(...puntos.map(p => p.y)) + aire,
  })
  let borde = abarcar(delHoyo)
  const enElHoyo = !!jugador
    && jugador.x >= borde.x0 - FUERA && jugador.x <= borde.x1 + FUERA && jugador.y >= borde.y0 - FUERA && jugador.y <= borde.y1 + FUERA
  if (enElHoyo) borde = abarcar(cerca ? [jugador, bandera] : [...delHoyo, jugador])
  // Ni muy estrecha ni muy alta: se ensancha hasta que quepa en la pantalla
  const alto = borde.y1 - borde.y0
  const ancho = Math.max(borde.x1 - borde.x0, alto / ALTO_POR_ANCHO)
  const caja = { x: (borde.x0 + borde.x1 - ancho) / 2, y: borde.y0, ancho, alto }

  const camino = (puntos: Lugar[], cerrado: boolean) =>
    puntos.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') + (cerrado ? 'Z' : '')
  const dentro = (p: Lugar) => p.x >= caja.x && p.x <= caja.x + ancho && p.y >= caja.y && p.y <= caja.y + alto
  const figuras = mapa.f
    .map(([tipo, l]) => ({ tipo, puntos: desplegar(l).map(girar) }))
    // Una figura grande puede tener la caja dentro sin ningun punto en ella: el recinto siempre pasa
    .filter(f => f.tipo === 'r' || f.puntos.some(dentro))
    .sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo))
    .map(f => ({ tipo: f.tipo, d: camino(f.puntos, true) }))

  // Las marcas se cuentan desde el green hacia atras, por la linea
  const marcas: PlanoHoyo['marcas'] = []
  let desde = bandera
  let andado = 0
  for (const hasta of [...(linea ?? [])].reverse()) {
    const tramo = Math.hypot(hasta.x - desde.x, hasta.y - desde.y)
    for (const metros of MARCAS) {
      if (metros <= andado || metros > andado + tramo) continue
      const t = (metros - andado) / tramo
      marcas.push({ x: desde.x + (hasta.x - desde.x) * t, y: desde.y + (hasta.y - desde.y) * t, metros })
    }
    andado += tramo
    desde = hasta
  }

  return {
    caja, figuras, linea: linea ? camino([...linea, bandera], false) : null,
    salida: linea?.[0] ?? null, bandera, marcas: marcas.filter(dentro),
    // Con el green marcado, la misma cuenta que la linea de «Distancia al green»: que no bailen un metro
    yo: enElHoyo && aqui
      ? { ...jugador, precision: aqui.precision, metros: Math.round(green ? metrosEntre(aqui.punto, green) : Math.hypot(jugador.x - bandera.x, jugador.y - bandera.y)) }
      : null,
    lejos: !!jugador && !enElHoyo,
    pobre: !linea && figuras.every(f => f.tipo === 'g' || f.tipo === 'r'),
  }
}
