<script setup lang="ts">
/** AvisoRechazo.vue — Algo guardado en el movil que el servidor no ha admitido. */
import { computed } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'

const props = defineProps<{ grupo: string }>()
const store = usePartidasStore()

const codigo = computed(() => store.datos.rechazos[props.grupo])
const que = computed(() => {
  const { partidas, campos, ligas, retos, cola } = store.datos
  const conNombre = partidas[props.grupo]?.campo ?? [...campos, ...ligas, ...retos].find(x => x.id === props.grupo)?.nombre
  // Un reto que se quiso borrar ya no esta en la lista para decir como se llama
  return conNombre ?? (cola.some(op => op.grupo === props.grupo && op.tipo === 'reto') ? 'el borrado de un reto' : 'un cambio')
})
const cerrada = computed(() => codigo.value === 'GF001')

function descartar() {
  if (confirm('Se perderá lo que apuntaste en este móvil y no llegó a subir. ¿Seguro?')) store.descartar(props.grupo)
}
</script>

<template>
  <div v-if="codigo" class="aviso" role="alert">
    <p v-if="cerrada">La partida se cerró en otro móvil y aquí quedan hoyos sin subir.</p>
    <p v-else>No se ha podido subir «{{ que }}» (código {{ codigo }}). Sigue guardado en este móvil.</p>
    <button class="g-enlace" @click="store.reintentar(grupo, cerrada)">{{ cerrada ? 'Reabrir y subirlos' : 'Reintentar' }}</button>
    <button class="g-enlace" @click="descartar">Descartar</button>
  </div>
</template>

<style scoped>
.aviso { margin: 16px 0; padding: 12px 14px 4px; border: 2px solid var(--g-trazo); border-radius: 14px; background: var(--g-bandera-clara); }
.g-enlace { margin-right: 18px; }
</style>
