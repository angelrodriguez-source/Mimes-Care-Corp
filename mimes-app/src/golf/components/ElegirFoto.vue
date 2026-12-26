<script setup lang="ts">
/**
 * ElegirFoto.vue — Lo que lleve dentro abre la camara o la galeria del movil
 * y entrega la foto ya encogida, una imagen por cada medida pedida.
 */
import { ref } from 'vue'
import { encoger, type Medida } from '../utils/imagen'

const props = defineProps<{ medidas: Medida[]; nombre: string }>()
const emit = defineEmits<{ lista: [imagenes: string[]]; fallo: [texto: string] }>()
const ocupado = ref(false)
const entrada = ref<HTMLInputElement>()
// Abre la camara o la galeria sin tocar lo de dentro. Ha de llamarse desde un toque del usuario
defineExpose({ abrir: () => entrada.value?.click() })

async function elegida(evento: Event) {
  const entrada = evento.target as HTMLInputElement
  const archivo = entrada.files?.[0]
  // Se vacia para que elegir dos veces la misma foto vuelva a avisar
  entrada.value = ''
  if (!archivo) return
  ocupado.value = true
  try {
    emit('lista', await encoger(archivo, props.medidas))
  } catch {
    emit('fallo', 'Esa foto no se ha podido abrir. Prueba con otra.')
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <label class="elegir" :aria-busy="ocupado">
    <input ref="entrada" type="file" accept="image/*" :aria-label="nombre" :disabled="ocupado" @change="elegida" />
    <slot :ocupado="ocupado" />
  </label>
</template>

<style scoped>
.elegir { position: relative; display: inline-flex; cursor: pointer; }
.elegir[aria-busy='true'] { opacity: 0.6; cursor: progress; }
/* El control sigue ahi para el teclado y los lectores, pero no se ve */
input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: inherit; }
input::file-selector-button { cursor: inherit; }
.elegir:focus-within { outline: 3px solid var(--g-bandera); outline-offset: 3px; border-radius: 12px; }
</style>
