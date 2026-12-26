/**
 * servidorFalso.ts — Lo que contesta «el servidor» en el recorrido de ejemplo.
 *
 * No hay servidor: todo lo que la app sube se da por bueno, y al descargar
 * se le devuelve lo que el propio movil ya tiene. Solo guarda por su cuenta
 * lo que en la app de verdad vive en el servidor y no en el movil: las
 * imagenes y los enlaces para seguir una partida.
 */
import { usePartidasStore } from '../stores/partidasStore'
import type { Jugador, Novedades } from '../services/golfService'
import type { Mensaje } from '../logica/mensajes'
import type { Frase } from '../logica/piques'
import type { Momento, Partida, PartidaVista } from '../logica/tipos'
import * as baul from '../utils/baul'
import { USUARIO, YO } from './ejemplo'

type MomentoEntero = Momento & { imagen: string }
interface Estado {
  /** Fotos de perfil, por jugador */
  fotos: Record<string, { v: number; imagen: string }>
  momentos: MomentoEntero[]
  /** Enlace para seguirla, por partida */
  enlaces?: Record<string, string>
  mensajes?: Mensaje[]
  /** La lista de insultos y halagos */
  frases?: Frase[]
  /** Hasta donde ha leido quien mira, por conversacion */
  leidos?: Record<string, string>
}

const CLAVE = `${USUARIO}:servidor`
const MURAL = 24
let estado: Estado | undefined
/** Partidas cuyas fotos o enlace han cambiado desde la ultima descarga */
const tocadas = new Set<string>()

async function abrir(): Promise<Estado> {
  estado ??= (await baul.leer<Estado>(CLAVE)) ?? { fotos: {}, momentos: [] }
  return estado
}
const guardar = () => baul.guardar(CLAVE, estado)

export async function sembrar(inicial: Estado) {
  estado = inicial
  await guardar()
}

/** Borra todo lo del ejemplo que no cabe en el almacen de la pestaña */
export async function limpiar() {
  estado = undefined
  await Promise.all((await baul.clavesDe(`${USUARIO}:`)).map(baul.quitar))
}

/** La lista que ve quien administra: los de la peña, con correos de mentira */
export function listaDeAdmin(): Jugador[] {
  return usePartidasStore().datos.jugadores.map(j => ({
    id: j.id, apodo: j.apodo, rol: j.id === YO ? 'admin' : 'jugador', activo: j.activo, indice: j.indice,
    email: j.invitado ? null : `${j.apodo.toLowerCase().replace(/[^a-z]/g, '') || 'jugador'}@ejemplo.test`,
    visto_en: j.invitado ? null : new Date().toISOString(),
  }))
}

const sinImagen = ({ imagen: _imagen, ...resto }: MomentoEntero): Momento => resto
const copia = <T>(valor: T): T => JSON.parse(JSON.stringify(valor))

/** Una partida del movil, tal como la mandaria el servidor */
function comoServidor(p: Partida, e: Estado): Novedades['partidas'][number] {
  const { golpes, ...cabecera } = copia(p)
  return {
    ...cabecera, compartida: p.id in (e.enlaces ?? {}), fotos: e.momentos.filter(m => m.partida === p.id).length,
    golpes: Object.entries(golpes).flatMap(([clave, { sucio, conflicto: _conflicto, ...g }]) => {
      const [jugador, hoyo] = clave.split(':')
      return sucio ? [] : [{ ...g, jugador: jugador!, hoyo: Number(hoyo), por: YO }]
    }),
  }
}

function vistaDe(p: Partida): PartidaVista {
  const { jugadores } = usePartidasStore().datos
  const { campo, fecha, hoyos, modalidad, porcentaje, estado: situacion } = copia(p)
  return {
    campo, fecha, hoyos, modalidad, porcentaje, estado: situacion, ahora: new Date().toISOString(),
    juegos: p.juegos ? copia(p.juegos) : null, ajustes: p.ajustes ? copia(p.ajustes) : null,
    jugadores: p.jugadores.map((j) => {
      const suyo = jugadores.find(x => x.id === j.id)
      return { id: j.id, apodo: suyo?.apodo ?? 'Jugador', color: suyo?.perfil?.color ?? null, hcp: j.hcp, hcpCampo: j.hcpCampo ?? null }
    }),
    golpes: Object.entries(p.golpes).map(([clave, g]) => {
      const [jugador, hoyo] = clave.split(':')
      return { jugador: jugador!, hoyo: Number(hoyo), golpes: g.golpes, raya: g.raya, putts: g.putts, extra: copia(g.extra ?? null) }
    }),
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any -- los parametros son los de cada funcion SQL */
export async function atender(funcion: string, p: any): Promise<unknown> {
  const e = await abrir()
  const { datos } = usePartidasStore()
  switch (funcion) {
    case 'golf_sincronizar': {
      const cambiadas = [...tocadas].flatMap(id => (datos.partidas[id] ? [comoServidor(datos.partidas[id], e)] : []))
      tocadas.clear()
      return {
        ahora: new Date().toISOString(),
        jugadores: copia(datos.jugadores).map(j => ({ ...j, foto: e.fotos[j.id]?.v ?? null })),
        campos: copia(datos.campos), ligas: copia(datos.ligas), retos: copia(datos.retos), partidas: cambiadas,
      } satisfies Novedades
    }
    case 'golf_historial_campo':
      return []
    case 'golf_mensajes':
      return { hasta: new Date().toISOString(), mas: false, mensajes: copia(e.mensajes ?? []), leidos: { ...e.leidos } }
    case 'golf_mensajes_antes':
      return []
    case 'golf_enviar_mensaje':
      e.mensajes = [...(e.mensajes ?? []).filter(m => m.id !== p.p.id), { ...p.p, de: YO, en: new Date().toISOString() }]
      break
    case 'golf_leer_mensajes':
      e.leidos = { ...e.leidos, [p.p_hilo]: p.p_hasta }
      break
    case 'golf_frases':
      return copia(e.frases ?? [])
    case 'golf_guardar_frase': {
      // Como el servidor de verdad: la que ya esta no se repite
      const repetida = (e.frases ?? []).find(f => f.clase === p.p.clase && f.texto.toLowerCase() === p.p.texto.toLowerCase())
      if (repetida) return repetida.id
      const nueva: Frase = { ...p.p, id: crypto.randomUUID(), de: YO }
      e.frases = [...(e.frases ?? []), nueva]
      await guardar()
      return nueva.id
    }
    case 'golf_retirar_frase':
      e.frases = (e.frases ?? []).filter(f => f.id !== p.p_id)
      break
    case 'golf_borrar_mensaje':
      e.mensajes = (e.mensajes ?? []).map(m => (m.id === p.p_id ? { ...m, texto: '', borrado: true } : m))
      break
    case 'golf_apuntar':
      return (p.p_golpes as { jugador: string; hoyo: number; version: number }[]).map(g => ({ jugador: g.jugador, hoyo: g.hoyo, version: g.version + 1 }))
    case 'golf_poner_foto': {
      const jugador: string = p.p_jugador ?? YO
      if (p.p_imagen) e.fotos[jugador] = { v: Math.floor(Date.now() / 1000), imagen: p.p_imagen }
      else delete e.fotos[jugador]
      break
    }
    case 'golf_ver_fotos':
      return (p.p_ids as string[]).flatMap(id => (e.fotos[id] ? [{ id, ...e.fotos[id] }] : []))
    case 'golf_subir_momento': {
      const m = p.p as { id: string; partida: string | null; hoyo: number | null; texto: string; imagen: string; mini: string }
      if (e.momentos.some(x => x.id === m.id)) break
      const en = new Date().toISOString()
      // Sin partida es una publicacion del muro
      const suya = m.partida ? datos.partidas[m.partida] : undefined
      if (suya) {
        e.momentos.push({ ...m, campo: suya.campo, fecha: suya.fecha, autor: YO, en })
        tocadas.add(suya.id)
      } else if (!m.partida) {
        e.momentos.push({ ...m, campo: null, fecha: en.slice(0, 10), autor: YO, en })
      }
      break
    }
    case 'golf_muro': {
      const tiene = new Set<string>(p.p_sin ?? [])
      return e.momentos.filter(m => !p.p_antes || m.en < p.p_antes).sort((a, b) => b.en.localeCompare(a.en)).slice(0, MURAL)
        .map(m => ({ ...sinImagen(m), gustan: m.gustan ?? 0, meGusta: !!m.meGusta, mini: tiene.has(m.id) ? null : m.mini }))
    }
    case 'golf_gustar': {
      const m = e.momentos.find(x => x.id === p.p_id)
      if (!m) return { gustan: 0, meGusta: false }
      m.gustan = Math.max(0, (m.gustan ?? 0) + (p.p_si ? 1 : 0) - (m.meGusta ? 1 : 0))
      m.meGusta = !!p.p_si
      await guardar()
      return { gustan: m.gustan, meGusta: m.meGusta }
    }
    case 'golf_momentos': {
      // Como el servidor de verdad: sin partida, lo ultimo de las partidas (no las publicaciones)
      const lista = e.momentos.filter(m => (p.p_partida ? m.partida === p.p_partida : !!m.partida && (!p.p_antes || m.en < p.p_antes)))
      const tiene = new Set<string>(p.p_sin ?? [])
      return lista.sort((a, b) => b.en.localeCompare(a.en)).slice(0, p.p_partida ? undefined : MURAL)
        .map(m => ({ ...sinImagen(m), mini: tiene.has(m.id) ? null : m.mini }))
    }
    case 'golf_momento':
      return e.momentos.find(m => m.id === p.p_id)?.imagen ?? null
    case 'golf_borrar_momento': {
      const m = e.momentos.find(x => x.id === p.p_id)
      if (m?.partida) tocadas.add(m.partida)
      e.momentos = e.momentos.filter(x => x.id !== p.p_id)
      break
    }
    case 'golf_compartir_partida': {
      const enlaces = (e.enlaces ??= {})
      if (p.p_si) enlaces[p.p_id] ??= crypto.randomUUID()
      else delete enlaces[p.p_id]
      await guardar()
      return enlaces[p.p_id] ?? null
    }
    case 'golf_ver_partida': {
      const partida = Object.entries(e.enlaces ?? {}).find(([, enlace]) => enlace === p.p_enlace)?.[0]
      return partida && datos.partidas[partida] ? vistaDe(datos.partidas[partida]) : null
    }
    default:
      // Campos, ligas, retos, perfil, partidas y sus cambios: ya estan en el movil
      return null
  }
  await guardar()
  return null
}
