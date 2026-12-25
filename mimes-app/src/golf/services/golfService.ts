/**
 * golfService.ts — Unico punto de MimesGolf que habla con Supabase.
 * Quien puede ver o tocar que lo decide la base de datos (RLS, v16).
 */
import { supabase } from '../../services/supabase'
import { conLimite } from '../utils/conLimite'

export type Rol = 'admin' | 'jugador'

export interface Jugador {
  id: string
  apodo: string
  rol: Rol
  activo: boolean
  /** Solo lo recibe el admin. null = invitado sin cuenta */
  email?: string | null
}

export type RespuestaYo =
  | { estado: 'miembro'; id: string; apodo: string; rol: Rol }
  | { estado: 'no_invitado' | 'sin_google' | 'error' }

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
