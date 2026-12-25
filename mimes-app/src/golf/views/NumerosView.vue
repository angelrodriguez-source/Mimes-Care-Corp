<script setup lang="ts">
/** NumerosView.vue — Estadisticas de un jugador. */
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { estadisticasDe } from '../logica/estadisticas'
import { decimal } from '../logica/texto'

const golf = useGolfStore()
const store = usePartidasStore()

// Desde la peña se llega con el jugador elegido
const pedido = useRoute().query.jugador
const jugador = ref(store.datos.jugadores.some(j => j.id === pedido) ? String(pedido) : golf.identidad?.id ?? '')
const e = computed(() => estadisticasDe(jugador.value, store.partidas))
const mayor = computed(() => Math.max(1, ...e.value.reparto.map(r => r.cuantos)))
const hoyos = computed(() => e.value.reparto.reduce((n, r) => n + r.cuantos, 0))

const porciento = (n: number) => `${Math.round(n * 100)} %`
const signo = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${decimal(Math.abs(n))}`

const cifras = computed(() => {
  const s = e.value
  return [
    { nombre: 'Media de puntos a 18 hoyos', valor: s.mediaPuntos !== null && decimal(s.mediaPuntos) },
    { nombre: 'Mejor partida en puntos', valor: s.mejorPuntos !== null && String(s.mejorPuntos) },
    { nombre: 'Mejor partida en golpes', valor: s.mejorGolpes !== null && String(s.mejorGolpes) },
    { nombre: 'Putts por hoyo', valor: s.puttsPorHoyo !== null && decimal(s.puttsPorHoyo, 2) },
    { nombre: 'Calles cogidas', valor: s.calles !== null && porciento(s.calles) },
    { nombre: 'Greenes en regulación', valor: s.greenes !== null && porciento(s.greenes) },
    { nombre: 'Penalidad por vuelta', valor: s.penalidadPorVuelta !== null && decimal(s.penalidadPorVuelta) },
  ].filter(c => c.valor)
})
</script>

<template>
  <h1 class="g-titulo">Números</h1>
  <label class="g-dato">
    Jugador
    <select v-model="jugador" class="g-control">
      <option v-for="j in store.datos.jugadores" :key="j.id" :value="j.id">{{ j.apodo }}</option>
    </select>
  </label>

  <template v-if="e.partidas">
    <p class="g-ayuda base">{{ e.partidas === 1 ? 'De 1 partida cerrada' : `De ${e.partidas} partidas cerradas` }}, {{ hoyos }} hoyos acabados.</p>
    <dl class="cifras">
      <div v-for="c in cifras" :key="c.nombre"><dt>{{ c.nombre }}</dt><dd>{{ c.valor }}</dd></div>
    </dl>

    <h2 class="g-subtitulo">Cómo acaba los hoyos</h2>
    <ul class="barras">
      <li v-for="r in e.reparto" :key="r.tipo">
        <span>{{ r.tipo }}</span>
        <span class="carril"><i :style="{ width: `${(r.cuantos / mayor) * 100}%` }" /></span>
        <b>{{ r.cuantos }}</b>
      </li>
    </ul>

    <h2 class="g-subtitulo">Golpes sobre el par</h2>
    <dl class="cifras">
      <div v-for="p in e.porPar" :key="p.par"><dt>En los pares {{ p.par }}</dt><dd>{{ signo(p.media) }}</dd></div>
    </dl>
    <p v-if="e.puttsPorHoyo === null" class="g-ayuda">Apuntando los putts y la salida en «Detalle» de cada hoyo salen aquí más cifras.</p>
  </template>
  <p v-else class="g-tarjeta vacia">Cuando {{ store.apodo(jugador) }} cierre su primera partida, aquí saldrán sus números.</p>
</template>

<style scoped>
.base { margin-top: 12px; }
.cifras { display: grid; grid-template-columns: 1fr 1fr; gap: 1px; margin-top: 12px; border: 1px solid var(--g-linea); border-radius: 14px; background: var(--g-linea); overflow: hidden; }
.cifras div { display: flex; flex-direction: column; justify-content: space-between; padding: 14px; background: var(--g-tarjeta); }
.cifras div:last-child:nth-child(odd) { grid-column: 1 / -1; }
dt { color: var(--g-tinta-suave); font-size: 15px; line-height: 1.25; }
dd { margin-top: 6px; font-family: var(--g-titular); font-size: 40px; line-height: 1; }

.barras { display: grid; gap: 8px; list-style: none; }
.barras li { display: grid; grid-template-columns: 108px 1fr 34px; align-items: center; gap: 10px; }
.carril { height: 18px; }
.carril i { display: block; height: 100%; border-radius: 0 4px 4px 0; background: var(--g-calle); }
.barras b { font-variant-numeric: tabular-nums; font-weight: 600; text-align: right; }
.vacia { margin-top: 20px; }
</style>
