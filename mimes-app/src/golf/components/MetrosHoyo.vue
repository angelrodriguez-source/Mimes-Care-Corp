<script setup lang="ts">
/**
 * MetrosHoyo.vue — Lo que mide el hoyo desde una barra, cuando se tiene la
 * tarjeta del campo y sus pares son los mismos que los guardados. Si no, nada.
 */
import { computed, onMounted, ref } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { cargarTarjetas } from '../services/catalogoCampos'
import { metrosDelHoyo, type TarjetaCampo } from '../logica/tarjetas'

const props = defineProps<{ campoId: string | null; hoyo: number; barra: string | null }>()
const store = usePartidasStore()

const tarjetas = ref<TarjetaCampo[]>([])
onMounted(async () => { tarjetas.value = await cargarTarjetas() })

const metros = computed(() => metrosDelHoyo(tarjetas.value, store.datos.campos.find(c => c.id === props.campoId), props.barra, props.hoyo))
</script>

<template>
  <span v-if="metros" :title="`Desde ${barra}`" :aria-label="`${metros} metros desde ${barra}`"> · {{ metros }} m</span>
</template>
