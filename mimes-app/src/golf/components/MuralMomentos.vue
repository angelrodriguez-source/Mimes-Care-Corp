<script setup lang="ts">
/** MuralMomentos.vue — Las ultimas fotos de toda la peña, de la mas nueva a la mas vieja. */
import { onMounted, ref } from 'vue'
import { useMomentosStore } from '../stores/momentosStore'
import { usePartidasStore } from '../stores/partidasStore'
import { fechaCorta } from '../logica/texto'
import type { Momento } from '../logica/tipos'
import { urlDeImagen } from '../utils/imagen'
import VisorMomento from './VisorMomento.vue'

const store = usePartidasStore()
const momentos = useMomentosStore()
const abierto = ref<Momento | null>(null)
const pidiendo = ref(false)

onMounted(() => void momentos.cargar())
async function mas() {
  pidiendo.value = true
  await momentos.masAntiguos()
  pidiendo.value = false
}
</script>

<template>
  <template v-if="momentos.mural.length">
    <h2 class="g-rotulo">Momentos</h2>
    <ul class="mural">
      <li v-for="m in momentos.mural" :key="m.id">
        <button :aria-label="`Foto de ${store.apodo(m.autor)} en ${m.campo}${m.texto ? `: ${m.texto}` : ''}`" @click="abierto = m">
          <img :src="urlDeImagen(m.mini)" alt="" loading="lazy" />
          <span><strong>{{ m.campo }}<template v-if="m.hoyo"> · {{ m.hoyo }}</template></strong><small>{{ fechaCorta(m.fecha) }}</small></span>
        </button>
      </li>
    </ul>
    <button v-if="!momentos.muralEntero" class="g-enlace mas" :disabled="pidiendo" @click="mas">{{ pidiendo ? 'Buscando…' : 'Ver fotos más antiguas' }}</button>
    <VisorMomento :momento="abierto" con-partida @cerrar="abierto = null" />
  </template>
</template>

<style scoped>
.mural { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; list-style: none; }
.mural button { position: relative; display: block; width: 100%; padding: 0; border: 0; border-radius: 14px; background: var(--g-rocio); overflow: hidden; cursor: pointer; text-align: left; }
.mural img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; }
.mural span { position: absolute; inset: auto 0 0; padding: 18px 8px 6px; background: linear-gradient(to top, rgb(6 20 14 / 82%), transparent); color: #fff; }
.mural strong { display: block; font-size: 13px; font-weight: 600; line-height: 1.15; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mural small { display: block; font-size: 11px; opacity: 0.85; }
.mas { margin-top: 10px; }
</style>
