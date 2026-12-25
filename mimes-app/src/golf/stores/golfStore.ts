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
import { useUserStore } from '../../stores/userStore'
import { quienSoy, type RespuestaYo, type Rol } from '../services/golfService'
import { conLimite } from '../utils/conLimite'

interface Identidad {
  userId: string
  id: string
  apodo: string
  rol: Rol
}

type Estado = 'sin_comprobar' | 'sin_sesion' | RespuestaYo['estado']

const CLAVE = 'mimesgolf-identidad'
const LIMITE_MS = 8000

function leerGuardada(): Identidad | null {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? 'null')
  } catch {
    return null
  }
}

export const useGolfStore = defineStore('golf', () => {
  const userStore = useUserStore()

  const identidad = ref<Identidad | null>(leerGuardada())
  const estado = ref<Estado>('sin_comprobar')
  const esAdmin = computed(() => identidad.value?.rol === 'admin')

  let enCurso: Promise<void> | null = null

  function olvidar() {
    identidad.value = null
    estado.value = 'sin_comprobar'
    localStorage.removeItem(CLAVE)
  }

  async function preguntar(): Promise<RespuestaYo | { estado: 'sin_sesion' }> {
    await userStore.waitUntilReady()
    return userStore.isLoggedIn ? quienSoy() : { estado: 'sin_sesion' }
  }

  /** Pregunta al servidor quien soy. Llamadas simultaneas comparten la respuesta. */
  function comprobar(): Promise<void> {
    enCurso ??= conLimite(preguntar(), LIMITE_MS, { estado: 'error' as const })
      .then(res => {
        estado.value = res.estado
        if (res.estado === 'miembro') {
          identidad.value = { userId: userStore.user!.id, id: res.id, apodo: res.apodo, rol: res.rol }
          localStorage.setItem(CLAVE, JSON.stringify(identidad.value))
        } else if (res.estado === 'no_invitado' || res.estado === 'sin_google') {
          identidad.value = null
          localStorage.removeItem(CLAVE)
        }
        // 'error' y 'sin_sesion' conservan la identidad: puede ser solo falta de cobertura
      })
      .finally(() => { enCurso = null })
    return enCurso
  }

  // Cerrar sesion (en cualquiera de las dos apps) o cambiar de cuenta
  supabase.auth.onAuthStateChange((evento, sesion) => {
    const otraCuenta = !!sesion && !!identidad.value && sesion.user.id !== identidad.value.userId
    if (evento === 'SIGNED_OUT' || otraCuenta) olvidar()
  })

  return { identidad, estado, esAdmin, comprobar, olvidar }
})
