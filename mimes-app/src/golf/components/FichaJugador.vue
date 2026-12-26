<script setup lang="ts">
/**
 * FichaJugador.vue — El disco de un jugador, con su foto o sus iniciales; varios si van en bando.
 * Dentro de la app, tocarlo abre la hoja del jugador (mensajes, piques, numeros),
 * salvo que ya este dentro de un boton o un enlace, que entonces manda ese.
 */
import { computed, inject, onMounted, ref } from 'vue'
import { colorDe, inicialesDe } from '../logica/texto'
import { JUGADORES, useJugadores } from '../utils/jugadores'
import { verJugador } from '../utils/hojaJugador'

const props = withDefaults(defineProps<{ ids: string | string[]; lado?: number; fijo?: boolean }>(), { lado: 40 })
const jugadores = useJugadores()

const fichas = computed(() => [props.ids].flat().slice(0, 4).map(id => (
  { id, apodo: jugadores.apodo(id), letras: inicialesDe(jugadores.apodo(id)), color: colorDe(id, jugadores.color(id)), foto: jugadores.foto?.(id) })))

// Quien sigue una partida desde fuera no tiene peña ni hoja que abrir
const dentro = !inject(JUGADORES, null)
const raiz = ref<HTMLElement>()
const seToca = ref(false)
onMounted(() => { seToca.value = dentro && !props.fijo && !raiz.value?.parentElement?.closest('a, button, label, summary') })
const abrir = (id: string) => { if (seToca.value) verJugador(id) }
</script>

<template>
  <span ref="raiz" class="fichas" :style="{ '--lado': `${lado}px` }" :aria-hidden="seToca ? undefined : 'true'">
    <!-- Un span que hace de boton, y no un boton: asi no se repinta (ni vuelve a pedir la foto) al saber donde ha caido -->
    <span
      v-for="f in fichas" :key="f.id" class="ficha" :class="{ toca: seToca }" :style="{ background: f.color }"
      :role="seToca ? 'button' : undefined" :tabindex="seToca ? 0 : undefined" :aria-label="seToca ? `Ver a ${f.apodo}` : undefined"
      @click="abrir(f.id)" @keydown.enter.prevent="abrir(f.id)" @keydown.space.prevent="abrir(f.id)"
    >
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
  padding: 0;
  border: 2px solid var(--g-tarjeta);
  border-radius: 50%;
  color: var(--g-blanco);
  font-family: var(--g-titular);
  font-size: calc(var(--lado) * 0.42);
  font-weight: 400;
  line-height: 1;
  letter-spacing: 0.02em;
  overflow: hidden;
}
.ficha.toca { cursor: pointer; -webkit-tap-highlight-color: transparent; }
.ficha.toca:active { transform: scale(0.94); }
.ficha.toca:focus-visible { outline: 3px solid var(--g-bandera); outline-offset: 2px; }
.ficha img { width: 100%; height: 100%; object-fit: cover; }
.ficha + .ficha { margin-left: calc(var(--lado) * -0.3); }
</style>
