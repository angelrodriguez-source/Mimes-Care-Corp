<script setup lang="ts">
/** PanelTarjeta.vue — La tarjeta completa: hoyos en filas, jugadores en columnas. */
import { computed } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { resultadoDe, sumaPar } from '../logica/puntuacion'
import { claveGolpe, type Hoyo, type Partida } from '../logica/tipos'

const props = defineProps<{ partida: Partida }>()
const store = usePartidasStore()

const tramos = computed(() => {
  const { hoyos } = props.partida
  const mitades = hoyos.length === 18 ? [hoyos.slice(0, 9), hoyos.slice(9)] : [hoyos]
  return mitades.map((m, i) => ({ hoyos: m, nombre: mitades.length === 1 ? 'Total' : i ? 'Vuelta' : 'Ida' }))
})

function celda(jugador: string, h: Hoyo) {
  const g = props.partida.golpes[claveGolpe(jugador, h.n)]
  if (g?.raya) return { texto: '/', leido: 'raya', clase: '' }
  if (!g?.golpes) return { texto: '', leido: 'sin apuntar', clase: '' }
  const sobre = g.golpes - h.par
  // Como en las tarjetas de siempre: circulo bajo par, cuadrado sobre par
  const clase = sobre <= -2 ? 'circulo doble' : sobre === -1 ? 'circulo' : sobre === 1 ? 'cuadro' : sobre >= 2 ? 'cuadro doble' : ''
  return { texto: String(g.golpes), leido: undefined, clase }
}

const suma = (jugador: string, hoyos: Hoyo[]) =>
  hoyos.reduce((t, h) => t + (props.partida.golpes[claveGolpe(jugador, h.n)]?.golpes ?? 0), 0) || ''
</script>

<template>
  <div class="hoja" tabindex="0" role="region" aria-label="Tarjeta">
    <table>
      <thead>
        <tr>
          <th scope="col">Hoyo</th><th scope="col">Par</th>
          <th v-for="j in partida.jugadores" :key="j.id" scope="col" class="nombre">{{ store.apodo(j.id) }}</th>
        </tr>
      </thead>
      <tbody v-for="t in tramos" :key="t.nombre">
        <tr v-for="h in t.hoyos" :key="h.n">
          <th scope="row">{{ h.n }}</th>
          <td class="par">{{ h.par }}</td>
          <td v-for="j in partida.jugadores" :key="j.id">
            <span :class="celda(j.id, h).clase" :aria-label="celda(j.id, h).leido">{{ celda(j.id, h).texto }}</span>
          </td>
        </tr>
        <tr class="suma">
          <th scope="row">{{ t.nombre }}</th>
          <td>{{ sumaPar(t.hoyos) }}</td>
          <td v-for="j in partida.jugadores" :key="j.id">{{ suma(j.id, t.hoyos) }}</td>
        </tr>
      </tbody>
      <tfoot>
        <tr v-if="tramos.length > 1" class="suma">
          <th scope="row">Total</th>
          <td>{{ sumaPar(partida.hoyos) }}</td>
          <td v-for="j in partida.jugadores" :key="j.id">{{ suma(j.id, partida.hoyos) }}</td>
        </tr>
        <tr>
          <th scope="row">Recibe</th><td></td>
          <td v-for="j in partida.jugadores" :key="j.id">{{ j.hcp }}</td>
        </tr>
        <tr>
          <th scope="row">Puntos</th><td></td>
          <td v-for="j in partida.jugadores" :key="j.id"><strong>{{ resultadoDe(partida, j.id).puntos }}</strong></td>
        </tr>
      </tfoot>
    </table>
  </div>
  <p class="g-ayuda">Círculo: bajo par. Cuadrado: sobre par. Doble trazo: dos o más.</p>
</template>

<style scoped>
.hoja { margin: 18px 0 10px; border: 1px solid var(--g-linea); border-radius: 14px; background: var(--g-tarjeta); overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { height: 42px; padding: 0 8px; border-bottom: 1px solid var(--g-linea); text-align: center; }
th:first-child { position: sticky; left: 0; padding-left: 14px; background: inherit; text-align: left; font-weight: 600; }
tr { background: var(--g-tarjeta); }
thead tr { background: var(--g-bosque); color: #fff; }
.nombre { min-width: 64px; max-width: 90px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; }
.par { color: var(--g-tinta-suave); }
.suma { background: #e8f0e4; font-weight: 600; }
tfoot tr:last-child > * { border-bottom: 0; }

td span { display: inline-grid; place-items: center; min-width: 30px; height: 30px; }
.circulo, .cuadro { border: 1.5px solid var(--g-tinta); }
.circulo { border-radius: 50%; }
.cuadro { border-color: #8ba193; }
.doble { border-style: double; border-width: 4px; }
</style>
