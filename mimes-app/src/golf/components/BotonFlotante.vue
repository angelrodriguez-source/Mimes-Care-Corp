<script setup lang="ts">
/**
 * BotonFlotante.vue — El boton redondo que flota sobre la pantalla: el (+) de
 * cada seccion y, dentro de una partida, el caddy. Se arrastra a donde menos
 * estorbe y ahi se queda: cada uno recuerda su sitio.
 */
import { ref } from 'vue'
import { guardarSitio, leerSitio, mover, PASO_TECLADO, sitioEn, UMBRAL_ARRASTRE, type Flotante } from '../utils/botonMas'

const props = defineProps<{ cual: Flotante; nombre: string; abreHoja?: boolean }>()
const emit = defineEmits<{ tocar: [] }>()

const hueco = ref<HTMLElement>()
const sitio = ref(leerSitio(props.cual))
const arrastrando = ref(false)
/** Donde se cogio: el punto de la pantalla y lo que dista del centro del boton */
let agarre: { x: number; y: number; dx: number; dy: number } | null = null
let movido = false

function coger(e: PointerEvent) {
  if (e.button !== 0) return
  const caja = (e.currentTarget as HTMLElement).getBoundingClientRect()
  agarre = { x: e.clientX, y: e.clientY, dx: e.clientX - (caja.left + caja.width / 2), dy: e.clientY - (caja.top + caja.height / 2) }
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
}

function llevar(e: PointerEvent) {
  if (!agarre || !hueco.value) return
  if (!arrastrando.value && Math.hypot(e.clientX - agarre.x, e.clientY - agarre.y) < UMBRAL_ARRASTRE) return
  arrastrando.value = true
  sitio.value = sitioEn({ x: e.clientX - agarre.dx, y: e.clientY - agarre.dy }, hueco.value.getBoundingClientRect())
}

function soltar() {
  if (arrastrando.value) {
    movido = true
    guardarSitio(sitio.value, props.cual)
    // Si el navegador no manda el toque tras soltar, el siguiente si cuenta
    setTimeout(() => { movido = false }, 0)
  }
  agarre = null
  arrastrando.value = false
}

function tocar() {
  // Soltarlo tras arrastrarlo no es tocarlo
  if (movido) return void (movido = false)
  emit('tocar')
}

const FLECHAS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
function conTeclado(e: KeyboardEvent) {
  const flecha = FLECHAS[e.key]
  if (!flecha) return
  e.preventDefault()
  sitio.value = mover(sitio.value, flecha[0] * PASO_TECLADO, flecha[1] * PASO_TECLADO)
  guardarSitio(sitio.value, props.cual)
}
</script>

<template>
  <!-- El hueco por el que se mueve: la pantalla menos sus bordes y la barra de abajo -->
  <div ref="hueco" class="hueco">
    <button
      type="button" class="flotante" :class="[cual, { arrastrando }]" :style="{ left: `${sitio.x * 100}%`, top: `${sitio.y * 100}%` }"
      :aria-label="nombre" :aria-haspopup="abreHoja ? 'dialog' : undefined" title="Arrástralo para cambiarlo de sitio"
      @pointerdown="coger" @pointermove="llevar" @pointerup="soltar" @pointercancel="soltar" @click="tocar" @keydown="conTeclado"
    >
      <slot />
    </button>
  </div>
</template>

<style scoped>
/*
 * El centro del boton no sale de aqui: asi no se mete bajo la barra ni en los bordes del
 * movil. En el recorrido de ejemplo, tampoco bajo su tarjeta (que dice cuanto ocupa).
 */
.hueco {
  position: fixed;
  z-index: 4;
  top: calc(42px + env(safe-area-inset-top) + var(--g-guia-arriba, 0px));
  right: 42px;
  bottom: max(calc(64px + 46px + env(safe-area-inset-bottom)), calc(var(--g-guia-abajo, 0px) + 32px));
  left: 42px;
  pointer-events: none;
}
.flotante {
  position: absolute;
  display: grid;
  place-items: center;
  width: 60px;
  height: 60px;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 50%;
  background: var(--g-bandera);
  color: var(--g-tinta);
  box-shadow: 0 8px 20px rgb(8 48 31 / 32%), 0 2px 5px rgb(8 48 31 / 22%);
  transform: translate(-50%, -50%);
  cursor: grab;
  pointer-events: auto;
  /* El dedo lo arrastra a el, no a la pagina */
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  transition: box-shadow 0.15s, scale 0.15s;
}
/* El caddy lleva su dibujo: fondo claro y un aro, para que se le vea sobre cualquier cosa */
.flotante.caddy { width: 64px; height: 64px; border: 3px solid #fff; background: #fdf6e3; }
.flotante:active { scale: 0.96; }
.flotante.arrastrando { scale: 1.08; box-shadow: 0 14px 30px rgb(8 48 31 / 40%); cursor: grabbing; }
.flotante:focus-visible { outline: 3px solid var(--g-bosque-hondo); outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) { .flotante { transition: none; } }
</style>
