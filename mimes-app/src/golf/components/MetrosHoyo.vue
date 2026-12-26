<script setup lang="ts">
/**
 * MetrosHoyo.vue — Lo que mide el hoyo desde una barra, cuando se tiene la
 * tarjeta del campo y sus pares son los mismos que los guardados. Si no, nada.
 */
import { computed, onMounted, ref } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { cargarTarjetas } from '../services/catalogoCampos'
import { metrosDe, recorridoDe, tarjetaEn, type TarjetaCampo } from '../logica/tarjetas'

const props = defineProps<{ campoId: string | null; hoyo: number; barra: string | null }>()
const store = usePartidasStore()

const tarjetas = ref<TarjetaCampo[]>([])
onMounted(async () => { tarjetas.value = await cargarTarjetas() })

const campo = computed(() => store.datos.campos.find(c => c.id === props.campoId))
const recorrido = computed(() => {
  const c = campo.value
  return c?.lat != null && c.lon != null ? recorridoDe(tarjetaEn(tarjetas.value, [c.lat, c.lon])?.x, c.hoyos) : undefined
})
// En la segunda vuelta a un campo de 9, el hoyo 10 mide lo que el 1
const metros = computed(() => (campo.value ? metrosDe(recorrido.value, props.barra, ((props.hoyo - 1) % campo.value.hoyos.length) + 1) : null))
</script>

<template>
  <span v-if="metros" :title="`Desde ${barra}`" :aria-label="`${metros} metros desde ${barra}`"> · {{ metros }} m</span>
</template>
