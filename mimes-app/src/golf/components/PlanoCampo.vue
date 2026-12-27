<script setup lang="ts">
/**
 * PlanoCampo.vue — El plano de los hoyos en la ficha de un campo: se elige el
 * hoyo y se ve dibujado. Solo en los campos que tienen plano.
 */
import { computed, ref } from 'vue'
import { hoyosCon } from '../logica/mapaHoyo'
import type { Punto } from '../logica/tipos'
import { usarMapaEn } from '../utils/mapaDelCampo'
import IconoLinea from './IconoLinea.vue'
import MapaHoyo from './MapaHoyo.vue'

const props = defineProps<{ sitio: Punto | null; greens: Record<string, Punto>; cuantos: number }>()

const mapa = usarMapaEn(() => [props.sitio, Object.values(props.greens)[0] ?? null])
/** Los hoyos de la ficha; sin lineas de juego en el plano, igualmente: se ve el green y lo de alrededor */
const hoyos = computed(() => Array.from({ length: props.cuantos }, (_, i) => i + 1))
const elegido = ref(1)
const hoyo = computed(() => Math.min(elegido.value, props.cuantos))
const trazados = computed(() => (mapa.value ? hoyosCon(mapa.value).length : 0))
</script>

<template>
  <section v-if="mapa" class="g-tarjeta plano" aria-label="Plano de los hoyos">
    <h2><IconoLinea nombre="mapa" :lado="20" /> Plano de los hoyos</h2>
    <div class="g-opciones envuelve" role="group" aria-label="Hoyo">
      <button v-for="n in hoyos" :key="n" type="button" :aria-pressed="n === hoyo" :aria-label="`Hoyo ${n}`" @click="elegido = n">{{ n }}</button>
    </div>
    <MapaHoyo :mapa="mapa" :hoyo="hoyo" :green="greens[hoyo] ?? null" />
    <p v-if="trazados" class="g-ayuda">En la partida, el caddy te sitúa encima y te dice lo que queda.</p>
  </section>
</template>

<style scoped>
.plano { margin-top: 16px; }
h2 { display: flex; align-items: center; gap: 8px; margin: 0 0 4px; font-size: 19px; font-weight: 600; }
.g-opciones { margin-bottom: 12px; }
.g-opciones button { min-width: 44px; }
.g-ayuda { margin: 0; }
</style>
