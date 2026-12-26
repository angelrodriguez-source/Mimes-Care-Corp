<script setup lang="ts">
/**
 * TerminarPartida.vue — Como se deja una partida abierta: terminada, en pausa o tal cual.
 *
 * El boton esta siempre a la vista en la cabecera. La hoja dice cuanto falta
 * por apuntar, para que terminar con hoyos sin jugar sea una decision y no un descuido.
 */
import { computed, ref } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { avanceDe, casillasQueFaltan, enPausa, esADistancia, hoyosCompletos } from '../logica/partida'
import type { Partida } from '../logica/tipos'
import HojaInferior from './HojaInferior.vue'
import IconoLinea from './IconoLinea.vue'

const props = defineProps<{ partida: Partida }>()
const emit = defineEmits<{ terminada: [] }>()
const store = usePartidasStore()
const abierta = ref(false)

const hechos = computed(() => hoyosCompletos(props.partida))
const faltan = computed(() => casillasQueFaltan(props.partida))
const dudas = computed(() => store.dudasDe(props.partida))
const pausada = computed(() => enPausa(props.partida))
const aDistancia = computed(() => esADistancia(props.partida))
const comoVa = computed(() => {
  const total = props.partida.hoyos.length
  if (!faltan.value) return `Están apuntados los ${total} hoyos.`
  if (aDistancia.value) return `Aún quedan hoyos por jugar: ${hechos.value} de ${total} los han hecho todos.`
  return `Lleváis ${hechos.value} de ${total} hoyos.`
})

/** A quien le faltan hoyos que otros si han jugado: al terminar le cuentan como raya */
const rezagados = computed(() => {
  const avance = avanceDe(props.partida)
  const tope = Math.max(0, ...avance.map(f => f.hechos))
  return avance.filter(f => f.hechos < tope).map(f => `${f.miembros.map(store.apodo).join(' y ')} (${tope - f.hechos})`)
})

function terminar() {
  store.terminar(props.partida.id)
  abierta.value = false
  emit('terminada')
}
function pausar(si: boolean) {
  store.pausar(props.partida.id, si)
  abierta.value = false
}
</script>

<template>
  <button class="g-chip terminar" data-guia="terminar" @click="abierta = true"><IconoLinea nombre="bandera" :lado="16" /> Terminar</button>

  <HojaInferior v-model="abierta" titulo="¿Cómo dejamos la partida?">
    <p class="como-va">{{ comoVa }}</p>
    <p v-if="rezagados.length" class="g-ayuda aviso">
      Van por detrás: {{ rezagados.join(', ') }}. Si termináis ahora, los hoyos que otros han jugado y ellos no les cuentan como raya.
    </p>
    <p v-if="dudas" class="g-error" role="alert">
      Dos móviles apuntaron distinto en algún hoyo. {{ pausada ? 'Reanúdala y acláralo' : 'Acláralo' }} en Apuntar antes de terminar.
    </p>

    <button class="opcion fuerte" :disabled="dudas > 0" @click="terminar">
      <IconoLinea nombre="hecho" />
      <span><strong>{{ faltan ? 'Terminar con lo jugado' : 'Terminar la partida' }}</strong>
        <small>Se cierra, pasa al historial y cuenta para ligas y estadísticas. Se puede reabrir.</small></span>
    </button>
    <button v-if="pausada" class="opcion" @click="pausar(false)">
      <IconoLinea nombre="reanudar" />
      <span><strong>Reanudar</strong><small>Vuelve a estar en juego, por donde iba.</small></span>
    </button>
    <button v-else-if="!aDistancia" class="opcion" @click="pausar(true)">
      <IconoLinea nombre="pausa" />
      <span><strong>Dejarla en pausa</strong><small>Se queda guardada sin acabar. La retomáis cuando queráis, hoy u otro día.</small></span>
    </button>
    <button class="g-enlace seguir" @click="abierta = false">Seguir jugando</button>
  </HojaInferior>
</template>

<style scoped>
.terminar { flex: none; margin-left: auto; min-height: 40px; border-color: var(--g-bosque); color: var(--g-bosque); font-weight: 600; cursor: pointer; }
.como-va { margin-bottom: 14px; color: var(--g-tinta-suave); }
.aviso { margin-bottom: 14px; padding: 10px 12px; border-radius: 10px; background: var(--g-arena); color: var(--g-tinta); }
.opcion {
  display: flex; align-items: center; gap: 14px; width: 100%; min-height: 72px; margin-top: 10px; padding: 12px 16px;
  border: 1.5px solid var(--g-linea); border-radius: 14px; background: var(--g-papel); color: var(--g-tinta);
  font: inherit; text-align: left; cursor: pointer;
}
.opcion.fuerte { border-color: var(--g-bosque); background: var(--g-bosque); color: #fff; }
.opcion:disabled { opacity: 0.5; cursor: default; }
.opcion span { display: grid; gap: 2px; }
.opcion strong { font-size: 18px; }
.opcion small { font-size: 14px; line-height: 1.3; opacity: 0.85; }
.seguir { display: block; margin: 18px auto 4px; }
</style>
