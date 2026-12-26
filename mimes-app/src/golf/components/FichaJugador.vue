<script setup lang="ts">
/** FichaJugador.vue — El disco de un jugador, con su foto o sus iniciales; varios si van en bando. */
import { computed } from 'vue'
import { colorDe, inicialesDe } from '../logica/texto'
import { useJugadores } from '../utils/jugadores'

const props = withDefaults(defineProps<{ ids: string | string[]; lado?: number }>(), { lado: 40 })
const jugadores = useJugadores()

const fichas = computed(() => [props.ids].flat().slice(0, 4).map(id => (
  { id, letras: inicialesDe(jugadores.apodo(id)), color: colorDe(id, jugadores.color(id)), foto: jugadores.foto?.(id) })))
</script>

<template>
  <span class="fichas" :style="{ '--lado': `${lado}px` }" aria-hidden="true">
    <span v-for="f in fichas" :key="f.id" class="ficha" :style="{ background: f.color }">
      <img v-if="f.foto" :src="f.foto" alt="" decoding="async" />
      <template v-else>{{ f.letras }}</template>
    </span>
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
  overflow: hidden;
}
.ficha img { width: 100%; height: 100%; object-fit: cover; }
.ficha + .ficha { margin-left: calc(var(--lado) * -0.3); }
</style>
