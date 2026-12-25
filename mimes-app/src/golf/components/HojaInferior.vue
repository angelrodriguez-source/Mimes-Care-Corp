<script setup lang="ts">
/** HojaInferior.vue — Panel que sube desde abajo para elegir algo sin salir de la pantalla. */
import { ref, watch } from 'vue'
import IconoLinea from './IconoLinea.vue'

defineProps<{ titulo: string }>()
const abierta = defineModel<boolean>({ required: true })
const dialogo = ref<HTMLDialogElement>()

watch([abierta, dialogo], ([abrir, el]) => {
  if (!el || el.open === abrir) return
  if (abrir) el.showModal()
  else el.close()
}, { flush: 'post' })
</script>

<template>
  <!-- El toque fuera de la hoja cae en el propio dialogo: lo cierra -->
  <dialog ref="dialogo" class="hoja" :aria-label="titulo" @close="abierta = false" @click.self="abierta = false">
    <div v-if="abierta" class="cuerpo">
      <header>
        <h2>{{ titulo }}</h2>
        <button type="button" class="g-icono" aria-label="Cerrar" @click="abierta = false"><IconoLinea nombre="cerrar" /></button>
      </header>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
.hoja {
  width: 100%;
  max-width: 640px;
  max-height: min(88dvh, 720px);
  margin: auto auto 0;
  padding: 0;
  border: 0;
  border-radius: 22px 22px 0 0;
  background: var(--g-papel);
  color: var(--g-tinta);
  overflow: hidden;
}
.hoja[open] { display: flex; animation: subir 0.18s ease-out; }
.hoja::backdrop { background: rgb(8 48 31 / 55%); }
.cuerpo { flex: 1; min-width: 0; padding: 6px 20px calc(22px + env(safe-area-inset-bottom)); overflow-y: auto; overscroll-behavior: contain; }
header { position: sticky; top: 0; z-index: 1; display: flex; justify-content: space-between; align-items: center; gap: 10px; margin: 0 -20px; padding: 8px 12px 6px 20px; background: var(--g-papel); }
h2 { font-family: var(--g-titular); font-size: 30px; line-height: 1; }

@keyframes subir {
  from { transform: translateY(40px); opacity: 0; }
}
</style>
