<script setup lang="ts">
/**
 * GreensCampo.vue — El centro de cada green de un campo, hoyo a hoyo. Se
 * pegan de un mapa, se traen de OpenStreetMap cuando los tiene, o se marcan
 * en el campo desde la partida. Con ellos la app dice los metros que faltan.
 */
import { computed, ref, watch } from 'vue'
import { escribirPunto, leerPunto } from '../logica/campos'
import type { Punto } from '../logica/tipos'

/** `solos`: los que trae el mapa se ponen sin pedirlo (un campo nuevo, donde no hay nada que pisar) */
const props = defineProps<{ cuantos: number; delMapa: Record<string, Punto>; solos?: boolean }>()
const greens = defineModel<Record<string, Punto>>({ required: true })

// Siempre 18 en memoria, como los hoyos: pasar a 9 y volver no pierde lo escrito
const textos = ref(Array.from({ length: 18 }, (_, i) => escribirPunto(greens.value[i + 1])))
const leidos = computed(() => textos.value.slice(0, props.cuantos).map(leerPunto))
const puestos = computed(() => leidos.value.filter(p => p).length)
/** Hay alguno que no se entiende: quien guarda lo mira antes */
const conErrores = computed(() => leidos.value.includes(undefined))
defineExpose({ conErrores })

watch(leidos, (puntos) => {
  // Los de hoyos que esta ficha no enseña (un campo de 9 con greens del 10 al 18) se quedan como estaban
  const fuera = Object.entries(greens.value).filter(([n]) => Number(n) > props.cuantos)
  greens.value = Object.fromEntries([...fuera, ...puntos.flatMap((p, i) => (p ? [[String(i + 1), p] as const] : []))])
})

/** Los que trae el mapa y aun no estan puestos */
const porTraer = computed(() => Object.keys(props.delMapa).filter(n => Number(n) <= props.cuantos && !leidos.value[Number(n) - 1]))
function traer() {
  for (const n of porTraer.value) textos.value[Number(n) - 1] = escribirPunto(props.delMapa[n])
}
// Una sola vez: si luego alguien borra uno, no vuelve solo
let traidos = false
watch(porTraer, (lista) => {
  if (!props.solos || traidos || !lista.length) return
  traidos = true
  traer()
}, { immediate: true })

const enElMapa = (p: Punto) => `https://www.openstreetmap.org/?mlat=${p[0]}&mlon=${p[1]}#map=19/${p[0]}/${p[1]}`
</script>

<template>
  <h2 class="g-subtitulo">Greens <small>{{ puestos }} de {{ cuantos }}</small></h2>
  <p class="g-ayuda">
    El centro de cada green: con él, en la partida la app dice los metros que faltan. Pega las coordenadas como salen en un mapa
    (43.53581, -6.95351) o márcalos en el campo desde «Distancia al green».
  </p>
  <button v-if="porTraer.length" type="button" class="g-boton claro bajo traer" @click="traer">
    Traer {{ porTraer.length === 1 ? 'el que tiene' : `los ${porTraer.length} que tiene` }} el mapa
  </button>
  <div class="greens">
    <div v-for="(texto, i) in textos.slice(0, cuantos)" :key="i" class="green">
      <span class="n">{{ i + 1 }}</span>
      <input
        v-model="textos[i]" class="g-control" :class="{ mal: leidos[i] === undefined }" inputmode="text" maxlength="40"
        placeholder="latitud, longitud" :aria-label="`Green del hoyo ${i + 1}`" :aria-invalid="leidos[i] === undefined" autocomplete="off"
      />
      <a v-if="leidos[i]" :href="enElMapa(leidos[i]!)" target="_blank" rel="noopener" class="g-enlace" :aria-label="`Ver en el mapa el green del hoyo ${i + 1}`">Ver</a>
    </div>
  </div>
  <p v-if="conErrores" class="g-error" role="alert">Hay coordenadas que no se entienden: son dos números, latitud y longitud.</p>
  <p v-if="porTraer.length || Object.keys(delMapa).length" class="g-ayuda fuente">Greens del mapa: © colaboradores de OpenStreetMap.</p>
</template>

<style scoped>
.g-subtitulo small { color: var(--g-tinta-suave); font-family: inherit; font-size: 15px; font-weight: 400; }
.traer { margin-top: 10px; }
.greens { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 8px 18px; margin: 12px 0; }
.green { display: flex; align-items: center; gap: 8px; }
.n { flex: none; width: 24px; font-family: var(--g-titular); font-size: 22px; text-align: right; }
.green .g-control { flex: 1; min-width: 0; min-height: 48px; margin: 0; padding: 0 10px; font-size: 16px; }
.green a { flex: none; }
.mal { border-color: var(--g-error); color: var(--g-error); }
.fuente { font-size: 13px; }
</style>
