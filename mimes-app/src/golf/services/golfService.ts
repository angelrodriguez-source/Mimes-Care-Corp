/**
 * golfService.ts — Unico punto de MimesGolf que habla con Supabase.
 * Quien puede ver o tocar que lo decide la base de datos (RLS, v16).
 */
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from '../../services/supabase'
import { conLimite } from '../utils/conLimite'
import { EN_EJEMPLO } from '../guia/modo'
import type { Leidos, Mensaje } from '../logica/mensajes'
import type { Frase } from '../logica/piques'
import type { Ajustes, Apunte, CambioCampo, Campo, Extra, Juego, JugadorBasico, Liga, Momento, Participante, Partida, PartidaVista, Perfil, Reto } from '../logica/tipos'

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
  /** En la lista del admin viene tambien lo que cada uno puso en su perfil */
  perfil?: Perfil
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
  if (EN_EJEMPLO) return import('../guia/servidorFalso').then(s => ({ jugadores: s.listaDeAdmin(), error: null }))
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
  if (EN_EJEMPLO) return SOLO_EJEMPLO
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
  if (EN_EJEMPLO) return SOLO_EJEMPLO
  // Se piden las filas tocadas: si la RLS filtra, no hay error, solo cero filas
  const { data, error } = await supabase.from('golf_jugadores').update(cambios).eq('id', id).select('id')
  if (!error && data.length === 0) return 'No tienes permiso para cambiar este jugador.'
  return mensajeDeError(error)
}

const SOLO_EJEMPLO = 'En el ejemplo la lista no cambia. En la app de verdad, aquí se guarda.'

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
// Una foto pesa mucho mas que un hoyo: con poca cobertura necesita su tiempo
const LIMITE_FOTO_MS = 90000
const LIMITE_LISTA_MS = 30000

async function llamar<T>(funcion: string, parametros: object, limite = LIMITE_SUBIDA_MS): Promise<Respuesta<T>> {
  // El recorrido de ejemplo no sale del movil: contesta un servidor de mentira
  if (EN_EJEMPLO) return { datos: await (await import('../guia/servidorFalso')).atender(funcion, parametros) as T, fallo: null }
  const pedir = async (): Promise<Respuesta<T>> => {
    const { data, error } = await supabase.rpc(funcion, parametros).abortSignal(AbortSignal.timeout(limite))
    if (!error) return { datos: data as T, fallo: null }
    // GF: reglas nuestras. 22 y 23: dato que la base de datos no admite. El
    // resto (sin red, sesion caducada, servidor caido) se reintenta mas tarde
    const tipo = /^(GF|22|23)/.test(error.code ?? '') ? 'rechazo' : 'conexion'
    return { datos: null, fallo: { tipo, codigo: error.code ?? '' } }
  }
  return conLimite(pedir(), limite, { datos: null, fallo: { tipo: 'conexion', codigo: 'LIMITE' } })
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
  /** Un servidor anterior a los retos no los manda */
  retos?: Reto[]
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
/** Varios greens de una vez: con punto se ponen, con null se borran, y los demas se quedan */
export const subirGreens = (campo: string, greens: Record<string, [number, number] | null>) =>
  llamar<null>('golf_poner_greens', { p_campo: campo, p_greens: greens })
export const subirRetiro = (campo: string, retirar: boolean) => llamar<null>('golf_retirar_campo', { p_campo: campo, p_retirar: retirar })
export const historialCampo = (campo: string) => llamar<CambioCampo[]>('golf_historial_campo', { p_campo: campo })
export interface NovedadesMensajes {
  mensajes: Mensaje[]
  leidos: Leidos
  /** Desde cuando pedir la proxima vez */
  hasta: string
  /** La tanda venia llena: hay que pedir otra ya */
  mas: boolean
}
export const bajarMensajes = (desde: string | null) => llamar<NovedadesMensajes>('golf_mensajes', { p_desde: desde })
export const mensajesAntes = (hilo: string, antes: string) => llamar<Mensaje[]>('golf_mensajes_antes', { p_hilo: hilo, p_antes: antes })
export const enviarMensaje = (m: Pick<Mensaje, 'id' | 'para' | 'privado' | 'texto' | 'clase' | 'emoji'>) =>
  llamar<null>('golf_enviar_mensaje', { p: { id: m.id, para: m.para, privado: m.privado, texto: m.texto, ...(m.clase ? { clase: m.clase, emoji: m.emoji } : {}) } })
export const bajarFrases = () => llamar<Frase[]>('golf_frases', {})
export const guardarFrase = (f: Pick<Frase, 'clase' | 'emoji' | 'texto'>) => llamar<string>('golf_guardar_frase', { p: { clase: f.clase, emoji: f.emoji, texto: f.texto } })
export const retirarFrase = (id: string) => llamar<null>('golf_retirar_frase', { p_id: id })

// ---------- Avisos (notificaciones push) ----------

export interface EstadoAvisos {
  /** La clave con la que suscribirse; sin ella, los avisos aun no estan listos */
  clave: string | null
  /** Este navegador esta apuntado a quien ha entrado */
  activo: boolean
  soloMios: boolean
}
export interface Suscripcion {
  endpoint: string
  secreto: string
  p256dh: string | null
  auth: string | null
  soloMios: boolean
}
export const avisos = (endpoint: string | null) => llamar<EstadoAvisos>('golf_avisos', { p_endpoint: endpoint })
export const suscribirAvisos = (s: Suscripcion) => llamar<null>('golf_avisos_suscribir', { p: s })
export const quitarAvisos = (endpoint: string) => llamar<null>('golf_avisos_quitar', { p_endpoint: endpoint })
export const probarAviso = (endpoint: string) => llamar<boolean>('golf_avisos_probar', { p_endpoint: endpoint })
/** Con que pregunta el navegador, al despertar, que hay sin leer: lo usa el service worker, que no tiene sesion */
export const accesoAvisos = () => ({ url: `${SUPABASE_URL}/rest/v1/rpc/golf_aviso_ver`, clave: SUPABASE_ANON_KEY })
export const leerMensajes = (hilo: string, hasta: string) => llamar<null>('golf_leer_mensajes', { p_hilo: hilo, p_hasta: hasta })
export const borrarMensaje = (id: string) => llamar<null>('golf_borrar_mensaje', { p_id: id })
export const subirPerfil = (cambios: CambiosPerfil) => llamar<null>('golf_guardar_perfil', { p: cambios })
export const subirLiga = (liga: Liga) => llamar<null>('golf_guardar_liga', { p: liga })
export const subirInvitado = (id: string, apodo: string) => llamar<null>('golf_crear_invitado', { p_id: id, p_apodo: apodo })
export const subirPartida = (partida: Omit<Partida, 'golpes'>) => llamar<null>('golf_crear_partida', { p: partida })
export const subirCambios = (id: string, cambios: CambiosPartida) => llamar<null>('golf_editar_partida', { p_id: id, p_cambios: cambios })
export const subirGolpes = (id: string, dispositivo: string, golpes: HoyoSubido[]) =>
  llamar<RespuestaHoyo[]>('golf_apuntar', { p_partida: id, p_dispositivo: dispositivo, p_golpes: golpes })

export const subirReto = (reto: Reto | { id: string; borrado: true }) => llamar<null>('golf_guardar_reto', { p: reto })

/** Foto de perfil, JPEG en base64; sin imagen, la quita. Sin jugador, la mia */
export const subirFoto = (imagen: string | null, jugador: string | null = null) =>
  llamar<null>('golf_poner_foto', { p_imagen: imagen, p_jugador: jugador })
export interface FotoPerfil { id: string; v: number; imagen: string }
export const verFotos = (ids: string[]) => llamar<FotoPerfil[]>('golf_ver_fotos', { p_ids: ids })

/** Sin partida es una publicacion del muro */
export interface MomentoSubido { id: string; partida: string | null; hoyo: number | null; texto: string; imagen: string; mini: string }
export const subirMomento = (momento: MomentoSubido) => llamar<null>('golf_subir_momento', { p: momento }, LIMITE_FOTO_MS)
/** Un momento de una lista: sin miniatura si se dijo que el movil ya la tiene */
export type MomentoListado = Omit<Momento, 'mini' | 'fecha'> & { mini: string | null; fecha: string | null }
/** Los de una partida. `yaTengo`: ids cuya miniatura no hace falta bajar otra vez */
export const verMomentos = (partida: string, yaTengo: string[] = []) =>
  llamar<MomentoListado[]>('golf_momentos', { p_partida: partida, p_antes: null, p_sin: yaTengo }, LIMITE_LISTA_MS)
/** El muro: publicaciones y fotos de partidas de toda la peña, de lo mas nuevo a lo mas viejo */
export const verMuro = (antes: string | null = null, yaTengo: string[] = []) =>
  llamar<MomentoListado[]>('golf_muro', { p_antes: antes, p_sin: yaTengo }, LIMITE_LISTA_MS)
export const gustar = (id: string, si: boolean) => llamar<{ gustan: number; meGusta: boolean }>('golf_gustar', { p_id: id, p_si: si })
/** La imagen entera, en base64. null = ya no esta */
export const verMomento = (id: string) => llamar<string | null>('golf_momento', { p_id: id }, LIMITE_FOTO_MS)
export const borrarMomento = (id: string) => llamar<null>('golf_borrar_momento', { p_id: id })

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
