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
  border: var(--g-grosor) solid var(--g-trazo);
  border-bottom: 0;
  border-radius: 26px 26px 0 0;
  background: var(--g-papel);
  color: var(--g-tinta);
  overflow: hidden;
}
.hoja[open] { display: flex; animation: subir 0.26s cubic-bezier(0.3, 1.3, 0.5, 1); }
.hoja::backdrop { background: var(--g-velo); }
.cuerpo { flex: 1; min-width: 0; padding: 6px 20px calc(22px + env(safe-area-inset-bottom)); overflow-y: auto; overscroll-behavior: contain; }
header { position: sticky; top: 0; z-index: 1; display: flex; justify-content: space-between; align-items: center; gap: 10px; margin: 0 -20px; padding: 8px 12px 6px 20px; background: var(--g-papel); }
h2 { font-family: var(--g-titular); font-size: 28px; line-height: 1.1; }

@keyframes subir {
  from { transform: translateY(40px); opacity: 0; }
}
</style>
