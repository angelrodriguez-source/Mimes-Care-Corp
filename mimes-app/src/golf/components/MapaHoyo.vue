<script setup lang="ts">
/**
 * MapaHoyo.vue — El plano del hoyo que se juega, visto desde arriba y con el
 * green arriba: calle, bunkers, agua, las marcas de 100, 150 y 200 m y, si el
 * movil sabe donde esta, el jugador y lo que le queda.
 */
import { computed, ref } from 'vue'
import { creditosDe, planoDe, type MapaCampo } from '../logica/mapaHoyo'
import type { Punto } from '../logica/tipos'
import type { Lectura } from '../services/ubicacion'

/** `aqui`: donde esta el jugador; sin el (la ficha del campo) se ve solo el hoyo */
const props = defineProps<{ mapa: MapaCampo; hoyo: number; green: Punto | null; aqui?: Lectura | null }>()

const cerca = ref(false)
const plano = computed(() => planoDe(props.mapa, props.hoyo, props.green, props.aqui, cerca.value))
/** Una centesima del ancho: los simbolos y las letras miden lo mismo en pantalla sea el hoyo largo o corto */
const u = computed(() => (plano.value ? plano.value.caja.ancho / 100 : 1))
const descripcion = computed(() => {
  const queda = plano.value?.yo ? `: te quedan ${plano.value.yo.metros} metros al green` : ''
  return `Plano del hoyo ${props.hoyo}${queda}`
})
</script>

<template>
  <figure v-if="plano" class="mapa">
    <svg :viewBox="`${plano.caja.x} ${plano.caja.y} ${plano.caja.ancho} ${plano.caja.alto}`" role="img" :aria-label="descripcion">
      <rect class="monte" :x="plano.caja.x" :y="plano.caja.y" :width="plano.caja.ancho" :height="plano.caja.alto" />
      <path v-for="(f, i) in plano.figuras" :key="i" :d="f.d" :class="`f-${f.tipo}`" />
      <path v-if="plano.linea" :d="plano.linea" class="linea" />
      <path v-if="plano.yo" class="tiro" :d="`M${plano.yo.x} ${plano.yo.y}L${plano.bandera.x} ${plano.bandera.y}`" />

      <g v-for="m in plano.marcas" :key="m.metros" class="marca">
        <circle :cx="m.x" :cy="m.y" :r="u * 1.6" />
        <text :x="m.x + u * 3.4" :y="m.y + u * 1.5" :font-size="u * 4.4">{{ m.metros }}</text>
      </g>

      <circle v-if="plano.salida" class="salida" :cx="plano.salida.x" :cy="plano.salida.y" :r="u * 2" />

      <g v-if="plano.yo" class="yo">
        <circle class="margen" :cx="plano.yo.x" :cy="plano.yo.y" :r="Math.max(plano.yo.precision, u * 3)" />
        <circle class="punto" :cx="plano.yo.x" :cy="plano.yo.y" :r="u * 2.6" />
      </g>

      <!-- La bandera, clavada en el centro del green -->
      <g class="bandera" :transform="`translate(${plano.bandera.x} ${plano.bandera.y}) scale(${u})`">
        <path class="palo" d="M0 0V-11" />
        <path class="tela" d="M0 -11L7.5 -8.2L0 -5.4Z" />
        <circle class="hoyo" r="1.2" />
      </g>

      <text
        v-if="plano.yo" class="queda" text-anchor="middle" :font-size="u * 6.2"
        :x="(plano.yo.x + plano.bandera.x) / 2" :y="(plano.yo.y + plano.bandera.y) / 2 + u * 2"
      >{{ plano.yo.metros }} m</text>
    </svg>
    <figcaption>
      <button v-if="plano.yo" type="button" class="g-chip" :aria-pressed="cerca" @click="cerca = !cerca">{{ cerca ? 'Ver el hoyo entero' : 'Acercar a lo que queda' }}</button>
      <span v-else-if="plano.lejos">No estás en este hoyo.</span>
      <span v-if="plano.pobre">De este hoyo solo se sabe dónde está el green: falta dibujarlo.</span>
      <span class="fuente">Plano: {{ creditosDe(mapa) }}.</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.mapa { margin: 0 0 14px; }
svg {
  display: block; width: 100%; max-height: 58vh;
  border: var(--g-grosor) solid var(--g-trazo); border-radius: var(--g-radio);
  background: var(--g-loma-honda);
}
svg * { vector-effect: non-scaling-stroke; }

.monte { fill: var(--g-loma-honda); }
path[class^='f-'] { stroke: var(--g-trazo); stroke-width: 2; stroke-linejoin: round; }
path.f-r { fill: none; stroke: var(--g-blanco); stroke-width: 1.5; stroke-dasharray: 2 6; opacity: .55; }
.f-c { fill: var(--g-loma); }
.f-a { fill: var(--g-agua); }
.f-s { fill: var(--g-green); }
.f-g { fill: var(--g-green); }
.f-b { fill: var(--g-arena); }

.linea { fill: none; stroke: var(--g-blanco); stroke-width: 2; stroke-dasharray: 3 7; stroke-linecap: round; opacity: .8; }
.marca circle { fill: var(--g-blanco); stroke: var(--g-trazo); stroke-width: 1.5; }
.salida { fill: var(--g-blanco); stroke: var(--g-trazo); stroke-width: 2; }
text {
  font-family: var(--g-estrecha); font-weight: 700; fill: var(--g-tinta-fija);
  paint-order: stroke; stroke: var(--g-blanco); stroke-width: 4; stroke-linejoin: round;
}

.bandera .palo { stroke: var(--g-trazo); stroke-width: 2.5; stroke-linecap: round; }
.bandera .tela { fill: var(--g-bandera); stroke: var(--g-trazo); stroke-width: 2; stroke-linejoin: round; }
.bandera .hoyo { fill: var(--g-trazo); }

.yo .margen { fill: var(--g-sol); opacity: .28; }
.tiro { fill: none; stroke: var(--g-sol); stroke-width: 3; stroke-linecap: round; }
.yo .punto { fill: var(--g-sol); stroke: var(--g-trazo); stroke-width: 2.5; }

figcaption { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; margin-top: 8px; color: var(--g-tinta-suave); font-size: 14px; }
.fuente { font-size: 12.5px; }
</style>
