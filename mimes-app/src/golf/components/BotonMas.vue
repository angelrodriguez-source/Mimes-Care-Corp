<script setup lang="ts">
/**
 * BotonMas.vue — El (+) flotante de cada pantalla: abre una hoja con lo que se
 * puede añadir en ella (una partida, un campo, un mensaje...). La abre siempre,
 * aunque solo haya una cosa: en todas las pantallas se usa igual y la lista crece.
 */
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import type { AccionMas } from '../utils/botonMas'
import BotonFlotante from './BotonFlotante.vue'
import HojaInferior from './HojaInferior.vue'
import IconoLinea from './IconoLinea.vue'

defineProps<{ acciones: AccionMas[] }>()
const router = useRouter()

const abierta = ref(false)
/** Lo elegido que aun pide otra eleccion (a quien, por ejemplo) */
const dentro = ref<AccionMas | null>(null)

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
  dentro.value = null
  abierta.value = true
}
</script>

<template>
  <BotonFlotante v-if="acciones.length" cual="mas" nombre="Añadir" abre-hoja @tocar="tocar">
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
  margin-bottom: 3px;
  border: var(--g-grosor) solid var(--g-trazo);
  border-radius: 18px;
  background: var(--g-tarjeta);
  box-shadow: 0 3px 0 var(--g-trazo);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.opciones span { flex: 1; min-width: 0; }
.opciones button:active { transform: translateY(3px); box-shadow: none; }
.opciones strong { display: block; font-family: var(--g-titular); font-size: 19px; line-height: 1.2; }
.opciones small { display: block; color: var(--g-tinta-suave); font-size: 15px; }
</style>
