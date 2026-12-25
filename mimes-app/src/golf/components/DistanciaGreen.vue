<script setup lang="ts">
/**
 * DistanciaGreen.vue — Metros al centro del green. Los greens no vienen de
 * ningun mapa: los marca el grupo la primera vez que pasa y quedan para siempre.
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { seguirUbicacion, ubicacionPermitida, type Lectura } from '../services/ubicacion'
import { escribirDistancia, metrosEntre } from '../logica/cercania'
import IconoLinea from './IconoLinea.vue'

const props = defineProps<{ campoId: string | null; hoyo: number }>()
const store = usePartidasStore()

/** A partir de este margen de error se avisa de que la cifra baila */
const PRECISION_FIABLE = 15
/** Con mas error que este no se deja marcar: el green quedaria mal para todo el grupo */
const PRECISION_PARA_MARCAR = 25

const campo = computed(() => store.datos.campos.find(c => c.id === props.campoId))
// En la segunda vuelta a un campo de 9, el hoyo 10 es otra vez el green del 1
const numero = computed(() => (campo.value ? ((props.hoyo - 1) % campo.value.hoyos.length) + 1 : props.hoyo))
const green = computed(() => campo.value?.greens?.[numero.value] ?? null)

const estado = ref<'apagado' | 'buscando' | 'siguiendo' | 'sin-permiso'>('apagado')
const aqui = ref<Lectura | null>(null)
let dejar = () => {}

function encender() {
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
const dudosa = computed(() => (aqui.value && aqui.value.precision > PRECISION_FIABLE ? Math.round(aqui.value.precision) : 0))

const marcando = ref(false)
watch(() => props.hoyo, () => { marcando.value = false })
const afinando = computed(() => !aqui.value || aqui.value.precision > PRECISION_PARA_MARCAR)
function marcar() {
  if (!aqui.value || !campo.value || afinando.value) return
  store.marcarGreen(campo.value.id, numero.value, aqui.value.punto)
  marcando.value = false
}
</script>

<template>
  <section v-if="campo" class="green" aria-label="Distancia al green">
    <button v-if="estado === 'apagado'" type="button" class="g-chip encender" @click="encender">
      <IconoLinea nombre="ubicacion" :lado="18" /> Distancia al green
    </button>
    <p v-else-if="estado === 'buscando'" class="g-ayuda"><IconoLinea nombre="ubicacion" :lado="18" /> Buscando señal…</p>
    <p v-else-if="estado === 'sin-permiso'" class="g-ayuda">Para ver la distancia, da permiso de ubicación a esta web en el navegador.</p>

    <template v-else-if="marcando">
      <p class="aviso">Ponte en el centro del green del hoyo {{ numero }} y pulsa. Queda marcado para todo el grupo.</p>
      <div class="botones">
        <button type="button" class="g-boton bajo" :disabled="afinando" @click="marcar">Estoy en el centro</button>
        <button type="button" class="g-enlace" @click="marcando = false">Cancelar</button>
      </div>
      <p v-if="afinando" class="g-ayuda">La señal aún es floja{{ aqui ? ` (± ${Math.round(aqui.precision)} m)` : '' }}. Espera unos segundos a cielo abierto.</p>
    </template>

    <template v-else>
      <p v-if="metros !== null" class="metros">
        <IconoLinea nombre="bandera" :lado="20" />
        <b>{{ metros < 1000 ? `${Math.round(metros)} m` : escribirDistancia(metros) }}</b>
        <span>al centro del green<template v-if="dudosa"> · señal floja, ± {{ dudosa }} m</template></span>
      </p>
      <p v-else class="g-ayuda"><IconoLinea nombre="bandera" :lado="18" /> Este green aún no está marcado.</p>
      <button type="button" class="g-enlace" @click="marcando = true">{{ green ? 'Corregir' : 'Marcarlo' }}</button>
    </template>
  </section>
</template>

<style scoped>
.green { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; margin: 0 0 10px; }
.green p { display: flex; align-items: center; gap: 8px; }
.encender { min-height: 40px; border: 1.5px solid var(--g-borde); background: #fff; color: var(--g-tinta); cursor: pointer; }
.metros { flex: 1; min-width: 0; }
.metros b { font-family: var(--g-titular); font-size: 34px; font-weight: 400; line-height: 1; white-space: nowrap; }
.metros span { color: var(--g-tinta-suave); font-size: 15px; }
.metros svg, .g-ayuda svg { flex: none; color: var(--g-calle); }
.g-enlace { min-height: 40px; }
.aviso { flex: 1 1 100%; font-weight: 600; }
.botones { display: flex; align-items: center; gap: 18px; }
</style>
