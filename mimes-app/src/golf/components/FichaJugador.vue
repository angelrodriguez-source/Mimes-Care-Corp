<script setup lang="ts">
/** FichaJugador.vue — El disco con las iniciales de un jugador, o de varios si van en bando. */
import { computed } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { colorDe, inicialesDe } from '../logica/texto'

const props = withDefaults(defineProps<{ ids: string | string[]; lado?: number }>(), { lado: 40 })
const store = usePartidasStore()

const fichas = computed(() => [props.ids].flat().slice(0, 4).map((id) => {
  const jugador = store.datos.jugadores.find(j => j.id === id)
  return { id, letras: inicialesDe(jugador?.apodo ?? '?'), color: colorDe(id, jugador?.perfil?.color) }
}))
</script>

<template>
  <span class="fichas" :style="{ '--lado': `${lado}px` }" aria-hidden="true">
    <span v-for="f in fichas" :key="f.id" class="ficha" :style="{ background: f.color }">{{ f.letras }}</span>
  </span>
</template>

<style scoped>
.fichas { flex: none; display: inline-flex; }
.ficha {
  display: grid;
  place-items: center;
  width: var(--lado);
  height: var(--lado);
  border: 2px solid var(--g-tarjeta);
  border-radius: 50%;
  color: #fff;
  font-family: var(--g-titular);
  font-size: calc(var(--lado) * 0.42);
  line-height: 1;
  letter-spacing: 0.02em;
}
.ficha + .ficha { margin-left: calc(var(--lado) * -0.3); }
</style>
