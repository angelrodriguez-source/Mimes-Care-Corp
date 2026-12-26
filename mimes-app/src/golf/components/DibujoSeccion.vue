<script setup lang="ts">
/**
 * DibujoSeccion.vue — El dibujo de una seccion: junto a su titulo y en sus pantallas
 * vacias. Es adorno: lo que dice ya esta escrito al lado.
 */
import { DIBUJOS, type NombreDibujo } from '../utils/dibujos'

defineProps<{ cual: NombreDibujo; lado?: number }>()
</script>

<template>
  <img class="g-dibujo" :src="DIBUJOS[cual]" :width="lado ?? 44" :height="lado ?? 44" alt="" draggable="false" />
</template>
