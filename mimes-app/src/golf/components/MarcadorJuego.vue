<script setup lang="ts">
/** MarcadorJuego.vue — Como va un juego: la clasificacion, que paso en cada hoyo y sus reglas. */
import { computed } from 'vue'
import { formatoDe, ventajaDe } from '../logica/motor/catalogo'
import { lista, type ResultadoJuego } from '../logica/motor/nucleo'
import { conUnidad } from '../logica/texto'
import type { Juego, Partida } from '../logica/tipos'
import { useJugadores } from '../utils/jugadores'
import FichaJugador from './FichaJugador.vue'

const props = defineProps<{ partida: Partida; juego: Juego; resultado: ResultadoJuego; principal?: boolean }>()
const { apodo } = useJugadores()

const formato = computed(() => formatoDe(props.juego.formato))
const unidad = computed(() => props.partida.ajustes?.unidad || 'puntos')
const hoyos = computed(() => props.partida.hoyos.flatMap(h => (props.resultado.hoyos[h.n] ? [{ n: h.n, texto: props.resultado.hoyos[h.n]! }] : [])))
const ventaja = computed(() => {
  const v = ventajaDe(props.partida, props.juego, apodo)
  if (v.recomendado === 0 && props.juego.pct === undefined) return v.explica
  const golpes = v.golpes.filter(g => g.golpes).map(g => `${g.nombre} ${g.golpes > 0 ? `recibe ${g.golpes}` : `da ${-g.golpes}`}`)
  return `Hándicap al ${v.pct} %. ${golpes.length ? `${lista(golpes)}.` : 'Nadie recibe golpes.'} ${v.explica}`
})
</script>

<template>
  <section class="juego" :class="principal ? 'g-panel' : 'g-tarjeta'" :aria-label="formato.nombre">
    <header>
      <h2>{{ formato.nombre }}</h2>
      <span v-if="juego.valor" class="g-chip" :class="{ oscuro: principal }">{{ conUnidad(juego.valor, unidad) }} el punto</span>
    </header>
    <p class="estado">{{ resultado.estado }}</p>
    <ol class="g-lista">
      <li v-for="f in resultado.filas" :key="f.id" class="g-fila">
        <span class="g-puesto">{{ f.puesto ?? '–' }}</span>
        <FichaJugador :ids="f.miembros" :lado="36" />
        <span class="g-crece">
          <strong>{{ lista(f.miembros.map(apodo)) }}</strong>
          <small v-if="f.detalle">{{ f.detalle }}</small>
        </span>
        <span class="g-cifra">{{ f.marcador }}</span>
      </li>
    </ol>
    <details v-if="hoyos.length" class="g-desplegable">
      <summary>Hoyo a hoyo</summary>
      <ol class="hoyos">
        <li v-for="h in hoyos" :key="h.n"><b>{{ h.n }}</b> {{ h.texto }}</li>
      </ol>
    </details>
    <details class="g-desplegable">
      <summary>Reglas y hándicap</summary>
      <p>{{ formato.reglas }}</p>
      <p>{{ ventaja }}</p>
    </details>
  </section>
</template>

<style scoped>
.juego { margin-top: 12px; padding-bottom: 6px; }
header { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
h2 { font-family: var(--g-titular); font-size: 30px; line-height: 1; }
.estado { margin: 4px 0 6px; font-weight: 600; }
.g-panel .estado { color: var(--g-green); }
.g-tarjeta .estado { color: var(--g-bosque); }
.g-fila { gap: 10px; min-height: 58px; padding: 8px 0; }
.g-panel .g-puesto { color: #fff; }

.g-tarjeta .hoyos { color: var(--g-tinta-suave); }
.g-panel .hoyos { color: #d5e6da; }
.hoyos { display: grid; gap: 6px; padding-bottom: 12px; list-style: none; font-size: 16px; line-height: 1.3; }
.hoyos li { display: grid; grid-template-columns: 28px 1fr; }
.hoyos b { font-family: var(--g-titular); font-size: 20px; line-height: 1.05; color: var(--g-tinta); }
.g-panel .hoyos b { color: #fff; }
</style>
