/**
 * golfService.ts — Unico punto de MimesGolf que habla con Supabase.
 * Quien puede ver o tocar que lo decide la base de datos (RLS, v16).
 */
import { supabase } from '../../services/supabase'
import { conLimite } from '../utils/conLimite'
import type { Ajustes, Apunte, Campo, Extra, Juego, JugadorBasico, Liga, Participante, Partida, PartidaVista, Perfil } from '../logica/tipos'

export type Rol = 'admin' | 'jugador'

export interface Jugador {
  id: string
  apodo: string
  rol: Rol
  activo: boolean
  /** Solo lo recibe el admin. null = invitado sin cuenta */
  email?: string | null
  /** Solo para el admin: ultima vez que entro; null = todavia no ha entrado */
  visto_en?: string | null
  indice?: number | null
}

export type RespuestaYo =
  | { estado: 'miembro'; id: string; apodo: string; rol: Rol; indice?: number | null; perfil?: Perfil; nuevo?: boolean }
  | { estado: 'no_invitado' | 'sin_google' | 'error' }

/** Texto para un fallo: solo se culpa a la conexion si el servidor no ha contestado */
export const explicarFallo = (codigo: string | undefined) =>
  codigo && codigo !== 'LIMITE' ? `El servidor ha dado un error (código ${codigo}).` : 'Sin conexión con el servidor.'

/** Quien soy para MimesGolf. 'error' = no se ha podido saber (red, servidor). */
export async function quienSoy(): Promise<RespuestaYo> {
  const { data, error } = await supabase.rpc('golf_yo')
  if (error || !data) return { estado: 'error' }
  return data as RespuestaYo
}

export function listarJugadores(comoAdmin: boolean): Promise<{ jugadores: Jugador[]; error: string | null }> {
  const fallo = { jugadores: [], error: 'No se ha podido cargar la lista.' }
  const pedir = async () => {
    const { data, error } = comoAdmin
      ? await supabase.rpc('golf_admin_jugadores')
      : await supabase.from('golf_jugadores').select('id, apodo, rol, activo').eq('activo', true).order('apodo')
    return error ? fallo : { jugadores: (data ?? []) as Jugador[], error: null }
  }
  return conLimite(pedir(), 8000, fallo)
}

/** Anade un jugador, o corrige uno existente si se pasa `id`. */
export async function guardarJugador(datos: { id?: string; apodo: string; email: string }): Promise<string | null> {
  const fila = {
    apodo: datos.apodo.trim(),
    email: datos.email.trim().toLowerCase() || null,
  }
  if (!datos.id) {
    const { error } = await supabase.from('golf_jugadores').insert(fila)
    return mensajeDeError(error)
  }
  return actualizar(datos.id, fila)
}

export function cambiarActivo(id: string, activo: boolean): Promise<string | null> {
  return actualizar(id, { activo })
}

async function actualizar(id: string, cambios: Partial<Pick<Jugador, 'apodo' | 'email' | 'activo'>>) {
  // Se piden las filas tocadas: si la RLS filtra, no hay error, solo cero filas
  const { data, error } = await supabase.from('golf_jugadores').update(cambios).eq('id', id).select('id')
  if (!error && data.length === 0) return 'No tienes permiso para cambiar este jugador.'
  return mensajeDeError(error)
}

function mensajeDeError(error: { code?: string } | null): string | null {
  if (!error) return null
  if (error.code === '23505') return 'Ese correo ya está en la lista.'
  if (error.code === '23514') return 'Revisa el apodo (máximo 30 letras) y el correo.'
  return 'No se ha podido guardar. Comprueba la conexión y vuelve a intentarlo.'
}

// ------------------------------------------------------------
// Partidas (v18). Las usa el store de partidas, que guarda primero en el movil
// ------------------------------------------------------------

/** Por que ha fallado una subida. 'rechazo' no se arregla reintentando. */
export interface Fallo {
  tipo: 'conexion' | 'rechazo'
  codigo: string
}
type Respuesta<T> = { datos: T; fallo: null } | { datos: null; fallo: Fallo }

const LIMITE_SUBIDA_MS = 15000

async function llamar<T>(funcion: string, parametros: object): Promise<Respuesta<T>> {
  const pedir = async (): Promise<Respuesta<T>> => {
    const { data, error } = await supabase.rpc(funcion, parametros).abortSignal(AbortSignal.timeout(LIMITE_SUBIDA_MS))
    if (!error) return { datos: data as T, fallo: null }
    // GF: reglas nuestras. 22 y 23: dato que la base de datos no admite. El
    // resto (sin red, sesion caducada, servidor caido) se reintenta mas tarde
    const tipo = /^(GF|22|23)/.test(error.code ?? '') ? 'rechazo' : 'conexion'
    return { datos: null, fallo: { tipo, codigo: error.code ?? '' } }
  }
  return conLimite(pedir(), LIMITE_SUBIDA_MS, { datos: null, fallo: { tipo: 'conexion', codigo: 'LIMITE' } })
}

export interface HoyoSubido extends Omit<Apunte, 'extra'> {
  /** Vacio = borrarlo. Sin mandar = el servidor conserva el que tenga */
  extra?: Extra
  jugador: string
  hoyo: number
  version: number
  marca?: number
}

export interface RespuestaHoyo {
  jugador: string
  hoyo: number
  version: number
  conflicto?: Apunte & { por: string }
}

export interface Novedades {
  ahora: string
  jugadores: JugadorBasico[]
  campos: Campo[]
  ligas: Liga[]
  partidas: (Omit<Partida, 'golpes' | 'estado'> & {
    estado: Partida['estado'] | 'borrada'
    golpes: (Apunte & { jugador: string; hoyo: number; version: number; marca?: number; por: string })[]
  })[]
}

export interface CambiosPartida {
  estado?: Partida['estado'] | 'borrada'
  ligaId?: string | null
  hcp?: Record<string, number>
  hcpCampo?: Record<string, number>
  juegos?: Juego[]
  ajustes?: Ajustes
  /** Quien llega tarde: entra detras de los que ya estan */
  anadir?: Participante[]
}

export interface CambiosPerfil {
  apodo?: string
  indice?: number | null
  perfil?: Perfil
}

export const descargar = (desde: string | null) => llamar<Novedades>('golf_sincronizar', { p_desde: desde })
export const subirCampo = (campo: Campo) => llamar<null>('golf_guardar_campo', { p: campo })
export const subirGreen = (campo: string, hoyo: number, punto: [number, number] | null) =>
  llamar<null>('golf_marcar_green', { p_campo: campo, p_hoyo: hoyo, p_lat: punto?.[0] ?? null, p_lon: punto?.[1] ?? null })
export const subirPerfil = (cambios: CambiosPerfil) => llamar<null>('golf_guardar_perfil', { p: cambios })
export const subirLiga = (liga: Liga) => llamar<null>('golf_guardar_liga', { p: liga })
export const subirInvitado = (id: string, apodo: string) => llamar<null>('golf_crear_invitado', { p_id: id, p_apodo: apodo })
export const subirPartida = (partida: Omit<Partida, 'golpes'>) => llamar<null>('golf_crear_partida', { p: partida })
export const subirCambios = (id: string, cambios: CambiosPartida) => llamar<null>('golf_editar_partida', { p_id: id, p_cambios: cambios })
export const subirGolpes = (id: string, dispositivo: string, golpes: HoyoSubido[]) =>
  llamar<RespuestaHoyo[]>('golf_apuntar', { p_partida: id, p_dispositivo: dispositivo, p_golpes: golpes })

/** El enlace para seguir la partida desde fuera (se crea si no lo tenia); con `si` a false, lo anula */
export const compartirPartida = (id: string, si = true) => llamar<string | null>('golf_compartir_partida', { p_id: id, p_si: si })
/** Lo que ve quien tiene el enlace. null = ese enlace no vale (o ya no) */
export const verPartida = (enlace: string) => llamar<PartidaVista | null>('golf_ver_partida', { p_enlace: enlace })

/** Primer administrador, con el codigo de un solo uso */
export async function estrenar(clave: string, apodo: string): Promise<{ res: 'ok' | 'sin_google' | 'no_vale' | 'error'; codigo?: string }> {
  const { fallo } = await llamar<null>('golf_estrenar', { p_codigo: clave, p_apodo: apodo })
  if (!fallo) return { res: 'ok' }
  if (fallo.codigo === '42501') return { res: 'sin_google' }
  return { res: fallo.codigo === 'GF004' ? 'no_vale' : 'error', codigo: fallo.codigo }
}
