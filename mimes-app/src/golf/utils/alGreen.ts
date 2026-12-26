/**
 * alGreen.ts — Lo que queda hasta el centro del green del hoyo que se juega:
 * sigue al movil y lo mide contra el green marcado. Lo comparten la linea de
 * «Distancia al green» y el caddy, para no seguir al movil dos veces.
 */
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { seguirUbicacion, ubicacionPermitida, type Lectura } from '../services/ubicacion'
import { metrosEntre } from '../logica/cercania'

/** A partir de este margen de error se avisa de que la cifra baila */
const PRECISION_FIABLE = 15

export function usarAlGreen(campoId: () => string | null, hoyo: () => number) {
  const store = usePartidasStore()
  const campo = computed(() => store.datos.campos.find(c => c.id === campoId()))
  // En la segunda vuelta a un campo de 9, el hoyo 10 es otra vez el green del 1
  const numero = computed(() => (campo.value ? ((hoyo() - 1) % campo.value.hoyos.length) + 1 : hoyo()))
  const green = computed(() => campo.value?.greens?.[numero.value] ?? null)

  const estado = ref<'apagado' | 'buscando' | 'siguiendo' | 'sin-permiso'>('apagado')
  const aqui = ref<Lectura | null>(null)
  let dejar = () => {}

  function encender() {
    if (estado.value === 'buscando' || estado.value === 'siguiendo') return
    estado.value = 'buscando'
    dejar = seguirUbicacion((lectura) => {
      aqui.value = lectura
      estado.value = lectura ? 'siguiendo' : 'sin-permiso'
    })
  }
  // Con el permiso ya dado se enciende sola; si no, espera a que alguien la pida
  let montado = true
  onMounted(async () => { if (campo.value && await ubicacionPermitida() && montado) encender() })
  onUnmounted(() => {
    montado = false
    dejar()
  })

  const metros = computed(() => (aqui.value && green.value ? metrosEntre(aqui.value.punto, green.value) : null))
  /** El margen de error, cuando es tanto que hay que avisarlo; si no, 0 */
  const dudosa = computed(() => (aqui.value && aqui.value.precision > PRECISION_FIABLE ? Math.round(aqui.value.precision) : 0))

  return reactive({ campo, numero, green, estado, aqui, metros, dudosa, encender })
}

export type AlGreen = ReturnType<typeof usarAlGreen>
