<script setup lang="ts">
/**
 * GolpeAGolpe.vue — Apuntar un hoyo golpe a golpe: se toca el palo de cada
 * golpe y, si se quiere, donde ha acabado. «Dentro» cierra el hoyo.
 */
import { computed, ref } from 'vue'
import { FINES, finDe, MAX_TIROS, PALOS, paloDe, paloSugerido, resumenDe, type Palo, type Tiro } from '../logica/tiros'
import IconoLinea from './IconoLinea.vue'

/** `bolsa`: los palos que lleva el jugador; son los que se ofrecen de entrada */
const props = defineProps<{ tiros: Tiro[]; bolsa: Palo[] }>()
const emit = defineEmits<{ cambia: [tiros: Tiro[]] }>()

const resumen = computed(() => resumenDe(props.tiros))
const ultimo = computed(() => props.tiros.at(-1))
const sugerido = computed(() => paloSugerido(props.tiros))
// Un putt o entra o no entra: no hay mas que preguntar
const fines = computed(() => FINES.filter(f => ultimo.value?.palo !== 'P' || f.id === 'o'))

// Un golpe con un palo que no es de su bolsa (prestado, o aun sin medir) tambien se apunta
const todos = ref(false)
const palos = computed(() => (todos.value ? PALOS : props.bolsa))

const anadir = (palo: string) => emit('cambia', [...props.tiros, { palo }])
const quitar = () => emit('cambia', props.tiros.slice(0, -1))
function acabar(fin: string) {
  const { palo, fin: antes } = ultimo.value!
  emit('cambia', [...props.tiros.slice(0, -1), antes === fin ? { palo } : { palo, fin }])
}
</script>

<template>
  <ol v-if="tiros.length" class="tiros" aria-label="Golpes apuntados">
    <li v-for="(t, i) in tiros" :key="i" :class="{ pena: t.fin === 'x' }">
      <b>{{ i + 1 }}</b> {{ paloDe(t.palo) }}<small v-if="t.fin"> · {{ finDe(t.fin) }}{{ t.fin === 'x' ? ' (+1)' : '' }}</small>
    </li>
  </ol>
  <p v-else class="g-ayuda">Toca el palo de cada golpe según se juega. Los golpes, los putts y las penalidades del hoyo se cuentan solos.</p>

  <div v-if="ultimo" class="bloque" role="group" :aria-label="`Dónde ha acabado el golpe ${tiros.length}`">
    <span>¿Dónde ha acabado el {{ tiros.length }}.º?</span>
    <div class="g-opciones envuelve">
      <button v-for="f in fines" :key="f.id" type="button" :aria-pressed="ultimo.fin === f.id" @click="acabar(f.id)">{{ f.nombre }}</button>
    </div>
  </div>

  <p v-if="resumen.dentro" class="dentro" aria-live="polite">
    <IconoLinea nombre="hecho" />
    <span><strong>Hoyo en {{ resumen.golpes }}.</strong> {{ resumen.putts === 1 ? '1 putt' : `${resumen.putts} putts` }}<template v-if="resumen.penalidad">, {{ resumen.penalidad }} de penalidad</template>.</span>
  </p>
  <div v-else-if="tiros.length < MAX_TIROS" class="bloque" role="group" :aria-label="`Palo del golpe ${tiros.length + 1}`">
    <span>Golpe {{ tiros.length + 1 }}<template v-if="resumen.penalidad"> (va por {{ resumen.golpes + 1 }} con la penalidad)</template>: ¿con qué palo?</span>
    <div class="palos">
      <button v-for="p in palos" :key="p.id" type="button" :class="{ sugerido: sugerido === p.id }" :aria-label="p.nombre" @click="anadir(p.id)">{{ p.corto }}</button>
    </div>
    <button v-if="bolsa.length < PALOS.length" type="button" class="g-enlace otros" :aria-pressed="todos" @click="todos = !todos">{{ todos ? 'Solo los de la bolsa' : 'Otro palo' }}</button>
  </div>

  <button v-if="tiros.length" type="button" class="g-enlace quitar" @click="quitar"><IconoLinea nombre="deshacer" :lado="18" /> Quitar el último golpe</button>
</template>

<style scoped>
.tiros { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 10px; list-style: none; }
.tiros li { display: inline-flex; align-items: baseline; gap: 5px; padding: 6px 10px; border-radius: 10px; background: var(--g-rocio); font-size: 15px; font-weight: 600; }
.tiros b { color: var(--g-calle); font-family: var(--g-titular); font-size: 17px; }
.tiros small { color: var(--g-tinta-suave); font-size: 14px; font-weight: 400; }
.tiros .pena { background: var(--g-bandera-clara); }
.bloque { margin: 10px 0; }
.bloque > span { display: block; margin-bottom: 6px; font-weight: 600; }
.palos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.palos button {
  height: 54px;
  border: 2px solid var(--g-borde);
  border-radius: 14px;
  background: var(--g-tarjeta);
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}
.palos .sugerido { background: var(--g-elegido); color: var(--g-elegido-tinta); }
.dentro { display: flex; align-items: center; gap: 10px; margin: 12px 0 4px; padding: 12px 14px; border: 2px solid var(--g-trazo); border-radius: 14px; background: var(--g-rocio); }
.dentro svg { color: var(--g-calle); }
.otros { margin-top: 8px; }
.quitar { margin-top: 6px; }
</style>
