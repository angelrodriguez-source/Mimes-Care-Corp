<script setup lang="ts">
/**
 * BotonMas.vue — El (+) flotante de cada pantalla: añade lo que toca en ella
 * (una partida, un campo, un mensaje...). Con una sola cosa, la hace; con
 * varias, abre una hoja para elegir.
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { AccionMas } from '../utils/botonMas'
import BotonFlotante from './BotonFlotante.vue'
import HojaInferior from './HojaInferior.vue'
import IconoLinea from './IconoLinea.vue'

const props = defineProps<{ acciones: AccionMas[] }>()
const router = useRouter()

const abierta = ref(false)
/** Lo elegido que aun pide otra eleccion (a quien, por ejemplo) */
const dentro = ref<AccionMas | null>(null)
const unica = computed(() => (props.acciones.length === 1 && !props.acciones[0]!.entre ? props.acciones[0]! : null))

function lanzar(accion: AccionMas) {
  if (accion.entre) {
    dentro.value = accion
    return
  }
  abierta.value = false
  if (accion.a) void router.push(accion.a)
  else accion.hacer?.()
}

function tocar() {
  if (unica.value) return lanzar(unica.value)
  dentro.value = null
  abierta.value = true
}
</script>

<template>
  <BotonFlotante v-if="acciones.length" cual="mas" :nombre="unica?.texto ?? 'Añadir'" :abre-hoja="!unica" @tocar="tocar">
    <IconoLinea nombre="mas" :lado="30" />
  </BotonFlotante>

  <HojaInferior v-model="abierta" :titulo="dentro?.texto ?? 'Añadir'">
    <ul class="opciones">
      <li v-for="a in dentro?.entre ?? acciones" :key="a.texto">
        <button type="button" @click="lanzar(a)">
          <IconoLinea :nombre="a.icono" />
          <span><strong>{{ a.texto }}</strong><small v-if="a.detalle">{{ a.detalle }}</small></span>
          <IconoLinea v-if="a.entre" nombre="adelante" :lado="18" />
        </button>
      </li>
    </ul>
  </HojaInferior>
</template>

<style scoped>
.opciones { display: grid; gap: 8px; margin-top: 6px; list-style: none; }
.opciones button {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 60px;
  padding: 10px 14px;
  border: 1px solid var(--g-linea);
  border-radius: 16px;
  background: #fff;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.opciones span { flex: 1; min-width: 0; }
.opciones strong { display: block; font-size: 18px; font-weight: 600; }
.opciones small { display: block; color: var(--g-tinta-suave); font-size: 15px; }
</style>
