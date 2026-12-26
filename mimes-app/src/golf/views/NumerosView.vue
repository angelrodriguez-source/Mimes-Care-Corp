<script setup lang="ts">
/** NumerosView.vue — Las estadisticas («Estadísticas» en la barra) de un jugador: handicap amistoso, racha, palmares y como juega. */
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { actuacionesDe, estadisticasDe } from '../logica/estadisticas'
import { handicapAmistoso, MINIMO_VUELTAS } from '../logica/handicap'
import { calcularJuego, cuentaParaNumeros, juegoPrincipal } from '../logica/motor/catalogo'
import { decimal, escribirIndice, fechaCorta } from '../logica/texto'
import { PALOS, usoDePalos } from '../logica/tiros'
import FichaJugador from '../components/FichaJugador.vue'
import IconoLinea from '../components/IconoLinea.vue'
import BotonMas from '../components/BotonMas.vue'
import EstadoVacio from '../components/EstadoVacio.vue'
import type { AccionMas } from '../utils/botonMas'

const RACHA = 6
// Los numeros salen de las partidas: aqui lo que se añade es otra
const mas: AccionMas[] = [{ texto: 'Nueva partida', icono: 'bandera', a: { name: 'golf-nueva' } }]

const golf = useGolfStore()
const store = usePartidasStore()

// Desde la peña se llega con el jugador elegido
const pedido = useRoute().query.jugador
const jugador = ref(store.datos.jugadores.some(j => j.id === pedido) ? String(pedido) : golf.identidad?.id ?? '')
const esMio = computed(() => jugador.value === golf.identidad?.id)
const ficha = computed(() => store.datos.jugadores.find(j => j.id === jugador.value))

const e = computed(() => estadisticasDe(jugador.value, store.partidas))
const mayor = computed(() => Math.max(1, ...e.value.reparto.map(r => r.cuantos)))
const hoyos = computed(() => e.value.reparto.reduce((n, r) => n + r.cuantos, 0))

// ---------- Handicap amistoso ----------

const handicap = computed(() => handicapAmistoso(jugador.value, store.partidas, store.datos.campos))
const distinto = computed(() => handicap.value.indice !== null && handicap.value.indice !== ficha.value?.indice)
const usado = ref(false)
function usarComoIndice() {
  if (handicap.value.indice === null) return
  store.guardarPerfil({ indice: handicap.value.indice })
  usado.value = true
}

// ---------- Racha y palmares: el juego principal de cada partida ----------

const jugadas = computed(() => store.partidas.filter(cuentaParaNumeros))
const actuaciones = computed(() => actuacionesDe(
  jugador.value, jugadas.value, jugadas.value.map(p => calcularJuego(p, juegoPrincipal(p), store.apodo)),
))
const palmares = computed(() => {
  const conRival = actuaciones.value.filter(a => a.de > 1)
  return {
    victorias: conRival.filter(a => a.puesto === 1).length,
    podios: conRival.filter(a => a.puesto <= 3 && a.de > 3).length,
    partidas: conRival.length,
  }
})

// ---------- Golpe a golpe ----------

const palos = computed(() => usoDePalos(jugador.value, jugadas.value).map(u => ({
  ...u, nombre: PALOS.find(p => p.id === u.palo)?.nombre ?? u.palo,
})))

// ---------- Cifras ----------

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
  <header class="quien">
    <FichaJugador v-if="jugador" :ids="jugador" :lado="52" />
    <div>
      <h1 class="g-titulo">Estadísticas</h1>
      <select v-model="jugador" class="de" aria-label="Jugador" @change="usado = false">
        <option v-for="j in store.datos.jugadores" :key="j.id" :value="j.id">{{ j.apodo }}{{ j.id === golf.identidad?.id ? ' (tú)' : '' }}</option>
      </select>
    </div>
  </header>

  <section class="g-panel" aria-label="Hándicap amistoso">
    <h2 class="g-rotulo">Hándicap amistoso</h2>
    <template v-if="handicap.indice !== null">
      <p class="grande">{{ escribirIndice(handicap.indice) }}</p>
      <p class="g-ayuda">
        {{ handicap.mejores === 1 ? 'Sale de la mejor' : `Media de las ${handicap.mejores} mejores` }} de {{ esMio ? 'tus' : 'sus' }}
        últimas {{ handicap.vueltas.length }} vueltas. No es el oficial: es el que os dice la app.
      </p>
      <button v-if="esMio && distinto && !usado" class="g-boton fuerte bajo usar" @click="usarComoIndice">
        Jugar con él<template v-if="ficha?.indice != null"> en vez de {{ escribirIndice(ficha.indice) }}</template>
      </button>
      <p v-else-if="usado" class="hecho"><IconoLinea nombre="hecho" :lado="18" /> Ya es tu índice para las próximas partidas.</p>
    </template>
    <template v-else>
      <p class="grande vacio">–</p>
      <p class="g-ayuda">
        {{ handicap.faltan === MINIMO_VUELTAS ? `Sale con ${MINIMO_VUELTAS} vueltas` : handicap.faltan === 1 ? 'Falta 1 vuelta' : `Faltan ${handicap.faltan} vueltas` }}
        de 18 hoyos, cerradas y en un campo con valor y slope.
      </p>
    </template>
    <details v-if="handicap.vueltas.length">
      <summary>Las vueltas que cuentan</summary>
      <ol class="vueltas">
        <li v-for="v in handicap.vueltas" :key="v.partidaId" :class="{ cuenta: v.cuenta }">
          <span>{{ fechaCorta(v.fecha) }} · {{ v.campo }}</span>
          <span>{{ v.bruto }} golpes</span>
          <b>{{ decimal(v.diferencial) }}</b>
        </li>
      </ol>
      <p class="g-ayuda">La cifra de la derecha es lo que jugó ese día, ya descontada la dificultad del campo. Resaltadas, las que entran en la media.</p>
    </details>
  </section>

  <template v-if="actuaciones.length">
    <h2 class="g-rotulo">Racha</h2>
    <ol class="racha">
      <li v-for="a in actuaciones.slice(0, RACHA)" :key="a.partidaId">
        <RouterLink :to="{ name: 'golf-partida', params: { id: a.partidaId } }" class="g-tarjeta" :class="{ gana: a.puesto === 1 && a.de > 1 }">
          <b>{{ a.puesto }}º</b>
          <span>{{ a.marcador }}</span>
          <small>{{ fechaCorta(a.fecha).replace(/ \d{4}$/, '') }}</small>
        </RouterLink>
      </li>
    </ol>

    <dl v-if="palmares.partidas" class="cifras tres">
      <div><dt>Victorias</dt><dd>{{ palmares.victorias }}</dd></div>
      <div><dt>Podios</dt><dd>{{ palmares.podios }}</dd></div>
      <div><dt>Partidas</dt><dd>{{ palmares.partidas }}</dd></div>
    </dl>
  </template>

  <template v-if="e.partidas">
    <h2 class="g-rotulo">Cómo juega</h2>
    <p class="g-ayuda">{{ e.partidas === 1 ? 'De 1 partida cerrada' : `De ${e.partidas} partidas cerradas` }}, {{ hoyos }} hoyos acabados.</p>
    <dl class="cifras">
      <div v-for="c in cifras" :key="c.nombre"><dt>{{ c.nombre }}</dt><dd>{{ c.valor }}</dd></div>
    </dl>

    <h2 class="g-rotulo">Cómo acaba los hoyos</h2>
    <ul class="g-tarjeta barras">
      <li v-for="r in e.reparto" :key="r.tipo">
        <span>{{ r.tipo }}</span>
        <span class="carril"><i :style="{ width: `${(r.cuantos / mayor) * 100}%` }" /></span>
        <b>{{ r.cuantos }}</b>
      </li>
    </ul>

    <h2 class="g-rotulo">Golpes sobre el par</h2>
    <dl class="cifras tres">
      <div v-for="p in e.porPar" :key="p.par"><dt>Pares {{ p.par }}</dt><dd>{{ signo(p.media) }}</dd></div>
    </dl>
    <p v-if="e.puttsPorHoyo === null" class="g-ayuda nota">Apuntando los putts y la salida en el detalle de cada hoyo salen aquí más cifras.</p>
  </template>
  <template v-if="palos.length">
    <h2 class="g-rotulo">Con cada palo</h2>
    <ul class="g-tarjeta barras palos">
      <li v-for="p in palos" :key="p.palo">
        <span>{{ p.nombre }} <small>{{ p.veces }}</small></span>
        <span class="carril"><i :style="{ width: `${p.conFin ? (p.buenos / p.conFin) * 100 : 0}%` }" /></span>
        <b>{{ p.conFin ? porciento(p.buenos / p.conFin) : '–' }}</b>
      </li>
    </ul>
    <p class="g-ayuda nota">De los golpes apuntados uno a uno: junto al palo, cuántos; a la derecha, los que acabaron en calle, en green o dentro.</p>
  </template>

  <EstadoVacio v-if="!e.partidas" dibujo="estadisticas">Cuando {{ store.apodo(jugador) }} cierre su primera partida, aquí saldrán sus estadísticas.</EstadoVacio>
  <BotonMas :acciones="mas" />
</template>

<style scoped>
.quien { display: flex; align-items: center; gap: 14px; margin-bottom: 14px; }
.de { margin-top: 2px; padding: 4px 28px 4px 0; border: 0; border-bottom: 2px solid var(--g-bandera); background: none; color: var(--g-tinta); font: inherit; font-size: 19px; font-weight: 600; }

.grande { margin-top: 6px; font-family: var(--g-titular); font-size: 78px; line-height: 0.95; }
.grande.vacio { color: var(--g-apagado); font-size: 52px; }
.usar { margin-top: 14px; }
.hecho { display: flex; align-items: center; gap: 6px; margin-top: 12px; color: var(--g-bosque); font-weight: 600; }
details { margin-top: 14px; border-top: 1px solid var(--g-raya); }
summary { min-height: 48px; padding-top: 12px; font-weight: 600; cursor: pointer; }
.vueltas { list-style: none; }
.vueltas li { display: grid; grid-template-columns: 1fr auto 48px; align-items: baseline; gap: 10px; padding: 8px 0; border-top: 1px solid var(--g-raya); color: var(--g-tinta-suave); font-size: 15px; }
.vueltas li > :first-child { min-width: 0; overflow-wrap: anywhere; }
.vueltas b { font-family: var(--g-titular); font-size: 20px; text-align: right; }
.vueltas .cuenta { color: var(--g-tinta); }
.vueltas .cuenta b { color: var(--g-bosque); }
details .g-ayuda { margin: 8px 0 0; font-size: 14px; }

.racha { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; list-style: none; }
.racha a { display: grid; justify-items: center; gap: 2px; padding: 10px 2px; color: inherit; text-align: center; text-decoration: none; }
.racha b { font-family: var(--g-titular); font-size: 22px; line-height: 1; }
.racha span { font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.racha small { color: var(--g-tinta-suave); font-size: 12px; }
.racha .gana { border-color: var(--g-bandera); }
.racha .gana b { color: var(--g-bandera); }

.cifras { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; margin-top: 12px; border: var(--g-grosor) solid var(--g-trazo); border-radius: 18px; background: var(--g-linea); box-shadow: var(--g-sombra); overflow: hidden; }
.cifras.tres { grid-template-columns: repeat(3, 1fr); }
.cifras div { display: flex; flex-direction: column; justify-content: space-between; padding: 14px; background: var(--g-tarjeta); }
.cifras:not(.tres) div:last-child:nth-child(odd) { grid-column: 1 / -1; }
dt { color: var(--g-tinta-suave); font-size: 15px; line-height: 1.25; }
dd { margin-top: 6px; font-family: var(--g-titular); font-size: 34px; line-height: 1; }

.barras { display: grid; gap: 10px; padding: 16px; list-style: none; }
.barras li { display: grid; grid-template-columns: 108px 1fr 34px; align-items: center; gap: 10px; }
.carril { height: 18px; border: 2px solid var(--g-trazo); border-radius: 999px; background: var(--g-tarjeta); overflow: hidden; }
.carril i { display: block; height: 100%; border-radius: 999px; background: var(--g-cesped); }
.barras b { font-variant-numeric: tabular-nums; font-weight: 600; text-align: right; }
.palos li { grid-template-columns: 108px 1fr 48px; }
.palos small { margin-left: 2px; color: var(--g-tinta-suave); }
.nota { margin-top: 10px; }
</style>
