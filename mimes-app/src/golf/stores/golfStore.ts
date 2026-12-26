/**
 * golfStore.ts — Quien ha entrado en MimesGolf.
 *
 * La ultima identidad confirmada se guarda en el movil. En el campo, sin
 * cobertura, supabase-js puede tardar casi un minuto en rendirse y luego
 * dice que no hay sesion: con la identidad guardada la app abre al
 * momento y la comprobacion va por detras. No abre ninguna puerta: los
 * datos los protege la RLS, esto solo decide que pantalla se ensena.
 */
import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { supabase } from '../../services/supabase'
import { quienSoy, type CambiosPerfil, type RespuestaYo, type Rol } from '../services/golfService'
import type { Perfil } from '../logica/tipos'
import { conLimite } from '../utils/conLimite'
import { soltarAqui } from '../utils/avisos'
import { almacen, EN_EJEMPLO } from '../guia/modo'

interface Identidad {
  userId: string
  id: string
  apodo: string
  rol: Rol
  indice?: number | null
  perfil?: Perfil
}

type Estado = 'sin_comprobar' | 'sin_sesion' | RespuestaYo['estado']

const CLAVE = 'mimesgolf-identidad'
const LIMITE_MS = 8000

function leerGuardada(): Identidad | null {
  try {
    return JSON.parse(almacen.getItem(CLAVE) ?? 'null')
  } catch {
    return null
  }
}

/** Quien se es en el recorrido de ejemplo. Se siembra antes de entrar en el modo: por eso no usa `almacen` */
export const sembrarIdentidad = (ejemplo: Identidad) => sessionStorage.setItem(CLAVE, JSON.stringify(ejemplo))

export const useGolfStore = defineStore('golf', () => {
  const identidad = ref<Identidad | null>(leerGuardada())
  const estado = ref<Estado>('sin_comprobar')
  const esAdmin = computed(() => identidad.value?.rol === 'admin')
  /** Primera vez que entra: se le lleva a completar su perfil */
  const esNuevo = ref(false)

  let enCurso: Promise<void> | null = null

  function olvidar() {
    identidad.value = null
    estado.value = 'sin_comprobar'
    almacen.removeItem(CLAVE)
    // Los avisos de mensajes eran de quien estaba: este navegador deja de recibirlos
    void soltarAqui().catch(() => {})
  }

  async function preguntar(): Promise<{ yo: RespuestaYo | { estado: 'sin_sesion' }; userId?: string }> {
    const { data, error } = await supabase.auth.getSession()
    // Con error no es que no haya sesion: es que no se ha podido renovar (sin red)
    if (error) return { yo: { estado: 'error' } }
    if (!data.session) return { yo: { estado: 'sin_sesion' } }
    return { yo: await quienSoy(), userId: data.session.user.id }
  }

  /** Pregunta al servidor quien soy. Llamadas simultaneas comparten la respuesta. */
  function comprobar(): Promise<void> {
    // En el recorrido de ejemplo no hay a quien preguntar: la identidad es la sembrada
    if (EN_EJEMPLO) {
      estado.value = identidad.value ? 'miembro' : 'sin_sesion'
      return Promise.resolve()
    }
    enCurso ??= conLimite(preguntar(), LIMITE_MS, { yo: { estado: 'error' } })
      .then(({ yo, userId }) => {
        estado.value = yo.estado
        if (yo.estado === 'miembro' && userId) {
          identidad.value = { userId, id: yo.id, apodo: yo.apodo, rol: yo.rol, indice: yo.indice, perfil: yo.perfil }
          esNuevo.value ||= !!yo.nuevo
          almacen.setItem(CLAVE, JSON.stringify(identidad.value))
        } else if (yo.estado === 'no_invitado' || yo.estado === 'sin_google') {
          identidad.value = null
          almacen.removeItem(CLAVE)
        }
        // 'error' y 'sin_sesion' conservan la identidad: puede ser solo falta de cobertura
      })
      .finally(() => { enCurso = null })
    return enCurso
  }

  /** Cambios del propio perfil, ya guardados en el movil */
  function ponerPerfil(cambios: CambiosPerfil) {
    if (!identidad.value) return
    identidad.value = { ...identidad.value, ...cambios }
    esNuevo.value = false
    almacen.setItem(CLAVE, JSON.stringify(identidad.value))
  }

  /** Lo que la ultima descarga dice de mi: el indice lo mueve cada partida, y el perfil, mi otro movil */
  function ponerAlDia(jugador: { apodo: string; indice: number | null; perfil?: Perfil }) {
    if (!identidad.value) return
    identidad.value = { ...identidad.value, apodo: jugador.apodo, indice: jugador.indice, perfil: jugador.perfil }
    almacen.setItem(CLAVE, JSON.stringify(identidad.value))
  }

  // Cerrar sesion (en cualquiera de las dos apps) o cambiar de cuenta
  if (!EN_EJEMPLO) supabase.auth.onAuthStateChange((evento, sesion) => {
    const otraCuenta = !!sesion && !!identidad.value && sesion.user.id !== identidad.value.userId
    if (evento === 'SIGNED_OUT' || otraCuenta) olvidar()
    // Ha vuelto la cobertura y la sesion se ha renovado sola. Fuera del
    // callback: dentro, supabase-js tiene cogido el lock de la sesion
    else if (evento === 'TOKEN_REFRESHED' && estado.value === 'error') setTimeout(comprobar, 0)
  })

  return { identidad, estado, esAdmin, esNuevo, comprobar, olvidar, ponerPerfil, ponerAlDia }
})
