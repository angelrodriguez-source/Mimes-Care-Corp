<script setup lang="ts">
/** PanelTarjeta.vue — La tarjeta completa: hoyos en filas, jugadores (o equipos) en columnas. */
import { computed } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { filasDe, formatoDe, juegoPrincipal, ventajaDe } from '../logica/motor/catalogo'
import { lista, type ResultadoJuego } from '../logica/motor/nucleo'
import { sumaPar } from '../logica/puntuacion'
import { claveGolpe, type Hoyo, type Partida } from '../logica/tipos'

const props = defineProps<{ partida: Partida; resultados: Map<string, ResultadoJuego> }>()
const store = usePartidasStore()

const principal = computed(() => juegoPrincipal(props.partida))
const columnas = computed(() => {
  const ventaja = ventajaDe(props.partida, principal.value, store.apodo)
  const resultado = props.resultados.get(principal.value.id)
  return filasDe(props.partida).map(f => ({
    ...f,
    nombre: lista(f.miembros.map(store.apodo)),
    recibe: ventaja.golpes.find(g => g.id === f.id)?.golpes ?? '',
    marcador: resultado?.filas.find(x => x.miembros.includes(f.id))?.marcador ?? '',
  }))
})

const tramos = computed(() => {
  const { hoyos } = props.partida
  const mitades = hoyos.length === 18 ? [hoyos.slice(0, 9), hoyos.slice(9)] : [hoyos]
  return mitades.map((m, i) => ({ hoyos: m, nombre: mitades.length === 1 ? 'Total' : i ? 'Vuelta' : 'Ida' }))
})

function celda(jugador: string, h: Hoyo) {
  const g = props.partida.golpes[claveGolpe(jugador, h.n)]
  if (g?.raya) return { texto: '–', leido: 'raya', clase: 'raya' }
  if (!g?.golpes) return { texto: '', leido: 'sin apuntar', clase: 'vacio' }
  const sobre = g.golpes - h.par
  const [clase, leido] = sobre <= -2 ? ['eagle', 'eagle o mejor'] : sobre === -1 ? ['birdie', 'birdie']
    : sobre === 1 ? ['bogey', 'bogey'] : sobre >= 2 ? ['doble', 'doble bogey o peor'] : ['', 'par']
  return { texto: String(g.golpes), leido: `${g.golpes}, ${leido}`, clase }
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
          <th v-for="c in columnas" :key="c.id" scope="col" class="nombre">{{ c.nombre }}</th>
        </tr>
      </thead>
      <tbody v-for="t in tramos" :key="t.nombre">
        <tr v-for="h in t.hoyos" :key="h.n">
          <th scope="row">{{ h.n }}</th>
          <td class="par">{{ h.par }}</td>
          <td v-for="c in columnas" :key="c.id">
            <span class="g-golpe" :class="celda(c.id, h).clase" :aria-label="celda(c.id, h).leido">{{ celda(c.id, h).texto }}</span>
          </td>
        </tr>
        <tr class="suma">
          <th scope="row">{{ t.nombre }}</th>
          <td>{{ sumaPar(t.hoyos) }}</td>
          <td v-for="c in columnas" :key="c.id">{{ suma(c.id, t.hoyos) }}</td>
        </tr>
      </tbody>
      <tfoot>
        <tr v-if="tramos.length > 1" class="suma">
          <th scope="row">Total</th>
          <td>{{ sumaPar(partida.hoyos) }}</td>
          <td v-for="c in columnas" :key="c.id">{{ suma(c.id, partida.hoyos) }}</td>
        </tr>
        <tr>
          <th scope="row">Recibe</th><td></td>
          <td v-for="c in columnas" :key="c.id">{{ c.recibe }}</td>
        </tr>
        <tr>
          <th scope="row">{{ formatoDe(principal.formato).nombre }}</th><td></td>
          <td v-for="c in columnas" :key="c.id"><strong>{{ c.marcador }}</strong></td>
        </tr>
      </tfoot>
    </table>
  </div>
  <ul class="leyenda" aria-hidden="true">
    <li><span class="g-golpe eagle">2</span> Eagle</li>
    <li><span class="g-golpe birdie">3</span> Birdie</li>
    <li><span class="g-golpe bogey">5</span> Bogey</li>
    <li><span class="g-golpe doble">6</span> Doble o más</li>
  </ul>
</template>

<style scoped>
.hoja { margin: 14px 0 10px; border: 1px solid var(--g-linea); border-radius: var(--g-radio); background: var(--g-tarjeta); box-shadow: var(--g-sombra); overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { height: 44px; padding: 0 4px; border-bottom: 1px solid var(--g-linea); text-align: center; }
th:first-child { position: sticky; left: 0; width: 1%; padding: 0 10px 0 14px; white-space: nowrap; background: inherit; text-align: left; font-weight: 600; }
tr { background: var(--g-tarjeta); }
thead tr { background: var(--g-bosque); color: #fff; }
thead th { font-family: var(--g-titular); font-size: 17px; font-weight: 400; letter-spacing: 0.04em; }
.nombre { min-width: 52px; max-width: 96px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.par { color: var(--g-tinta-suave); }
.suma { background: var(--g-rocio); font-weight: 600; }
tfoot tr:last-child > * { border-bottom: 0; }
tfoot th { white-space: nowrap; }
.leyenda { display: flex; flex-wrap: wrap; gap: 6px 16px; list-style: none; color: var(--g-tinta-suave); font-size: 14px; }
.leyenda li { display: inline-flex; align-items: center; gap: 6px; }
.leyenda .g-golpe { transform: scale(0.8); }
</style>
