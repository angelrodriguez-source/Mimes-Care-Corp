<script setup lang="ts">
/**
 * EstadoVacio.vue — Lo que se ve cuando una seccion aun no tiene nada: su dibujo y
 * una frase que dice como se estrena.
 */
import DibujoSeccion from './DibujoSeccion.vue'
import type { NombreDibujo } from '../utils/dibujos'

defineProps<{ dibujo: NombreDibujo }>()
</script>

<template>
  <div class="g-tarjeta vacio">
    <DibujoSeccion :cual="dibujo" :lado="72" />
    <p><slot /></p>
  </div>
</template>

<style scoped>
.vacio { display: grid; justify-items: center; gap: 10px; margin-top: 20px; padding: 22px 20px; color: var(--g-tinta-suave); text-align: center; text-wrap: balance; }
.vacio img { animation: mecerse 3.2s ease-in-out infinite; }
@keyframes mecerse { 50% { translate: 0 -5px; rotate: 3deg; } }
@media (prefers-reduced-motion: reduce) { .vacio img { animation: none; } }
</style>
