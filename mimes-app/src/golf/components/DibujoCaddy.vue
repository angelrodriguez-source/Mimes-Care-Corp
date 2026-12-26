<script setup lang="ts">
/**
 * DibujoCaddy.vue — El caddy virtual. En el boton sale solo la cara (de cuerpo entero no
 * se le veria a ese tamaño); en su hoja, entero. Los dibujos maestros estan en design/golf.
 */
import cuerpo from '../assets/dibujos/caddy.webp'
import cara from '../assets/dibujos/caddy-cara.webp'

defineProps<{ lado?: number; entero?: boolean }>()
</script>

<template>
  <img class="caddy" :src="entero ? cuerpo : cara" :width="lado ?? 60" :height="lado ?? 60" alt="" draggable="false" />
</template>

<style scoped>
/* Ni se arrastra como imagen ni abre el menu del movil al dejar el dedo: el boton se mueve */
.caddy { display: block; user-select: none; -webkit-user-drag: none; -webkit-touch-callout: none; pointer-events: none; }
</style>
