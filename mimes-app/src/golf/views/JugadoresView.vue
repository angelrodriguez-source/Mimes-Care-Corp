<script setup lang="ts">
/** JugadoresView.vue — La peña: quien es quien y como vas contra cada uno. */
import { computed } from 'vue'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { caraACara } from '../logica/estadisticas'
import { calcularJuego, cuentaParaNumeros, juegoPrincipal } from '../logica/motor/catalogo'
import { escribirIndice } from '../logica/texto'
import { FOTO_PERFIL } from '../utils/imagen'
import ElegirFoto from '../components/ElegirFoto.vue'
import BuzonPena from '../components/BuzonPena.vue'
import FichaJugador from '../components/FichaJugador.vue'
import MuralMomentos from '../components/MuralMomentos.vue'
import IconoLinea from '../components/IconoLinea.vue'

const golf = useGolfStore()
const store = usePartidasStore()
const miId = computed(() => golf.identidad?.id ?? '')

const jugadas = computed(() => store.partidas.filter(cuentaParaNumeros))
const principales = computed(() => jugadas.value.map(p => calcularJuego(p, juegoPrincipal(p), store.apodo)))

const fichas = computed(() => store.datos.jugadores.filter(j => j.activo).map((j) => {
  const partidas = jugadas.value.filter(p => p.jugadores.some(x => x.id === j.id)).length
  const duelo = caraACara(miId.value, j.id, principales.value)
  return {
    ...j, partidas, duelo,
    yo: j.id === miId.value,
    // Cuanto del carril es tuyo, para la barra del cara a cara
    mio: duelo.gano + duelo.pierdo ? duelo.gano / (duelo.gano + duelo.pierdo) : 0.5,
  }
}).sort((a, b) => Number(b.yo) - Number(a.yo) || b.partidas - a.partidas || a.apodo.localeCompare(b.apodo, 'es')))
const socios = computed(() => fichas.value.filter(j => !j.invitado))
const invitados = computed(() => fichas.value.filter(j => j.invitado))
</script>

<template>
  <header class="g-cabecera">
    <h1 class="g-titulo">La peña</h1>
    <RouterLink v-if="golf.esAdmin" :to="{ name: 'golf-admin' }" class="g-boton claro bajo"><IconoLinea nombre="escudo" :lado="18" /> Lista</RouterLink>
  </header>
  <p class="g-ayuda">{{ socios.length }} {{ socios.length === 1 ? 'jugador' : 'jugadores' }}<template v-if="invitados.length"> y {{ invitados.length }} {{ invitados.length === 1 ? 'invitado' : 'invitados' }}</template>.</p>

  <BuzonPena />

  <h2 class="g-rotulo">Jugadores</h2>
  <ul class="socios">
    <li v-for="j in socios" :key="j.id">
      <RouterLink :to="{ name: 'golf-numeros', query: { jugador: j.id } }" class="g-tarjeta">
        <span class="cabeza">
          <FichaJugador :ids="j.id" :lado="48" />
          <span class="nombre">
            <strong>{{ j.apodo }} <small v-if="j.yo" class="g-chip">Tú</small></strong>
            <small v-if="j.perfil?.lema">«{{ j.perfil.lema }}»</small>
          </span>
          <span class="indice"><b>{{ j.indice === null ? '–' : escribirIndice(j.indice) }}</b><small>índice</small></span>
        </span>
        <span v-if="!j.yo && j.duelo.juntos" class="duelo" :aria-label="`Tú ${j.duelo.gano}, ${j.apodo} ${j.duelo.pierdo}, en ${j.duelo.juntos} partidas juntos`">
          <b>Tú {{ j.duelo.gano }}</b>
          <span class="carril"><i :style="{ width: `${j.mio * 100}%` }" /></span>
          <b>{{ j.duelo.pierdo }} {{ j.apodo }}</b>
        </span>
        <span class="pie">
          {{ j.partidas === 1 ? '1 partida' : `${j.partidas} partidas` }}<template v-if="!j.yo && j.duelo.juntos"> · {{ j.duelo.juntos }} contigo</template>
          <span>Sus números <IconoLinea nombre="adelante" :lado="16" /></span>
        </span>
      </RouterLink>
    </li>
  </ul>

  <MuralMomentos />

  <template v-if="invitados.length">
    <h2 class="g-rotulo">Invitados</h2>
    <ul class="g-tarjeta invitados">
      <li v-for="j in invitados" :key="j.id">
        <ElegirFoto :medidas="[FOTO_PERFIL]" :nombre="`Poner foto a ${j.apodo}`" @lista="store.ponerFoto(j.id, $event[0]!)"><FichaJugador :ids="j.id" :lado="36" /></ElegirFoto>
        <span>{{ j.apodo }}</span> <small>{{ j.partidas === 1 ? '1 partida' : `${j.partidas} partidas` }}</small>
      </li>
    </ul>
    <p class="g-ayuda nota">No tienen cuenta: les apuntáis vosotros. Toca su círculo para ponerles foto.</p>
  </template>
</template>

<style scoped>
.socios { display: grid; gap: 10px; margin-top: 14px; list-style: none; }
.socios a { display: block; padding: 14px 16px; color: inherit; text-decoration: none; }
.socios a:active { background: var(--g-rocio); }
.cabeza { display: flex; align-items: center; gap: 12px; }
.nombre { flex: 1; min-width: 0; }
.nombre strong { display: flex; align-items: center; gap: 8px; font-size: 21px; font-weight: 600; overflow-wrap: anywhere; }
.nombre > small { display: block; color: var(--g-tinta-suave); font-size: 15px; font-style: italic; }
.indice { flex: none; text-align: right; }
.indice b { display: block; font-family: var(--g-titular); font-size: 30px; line-height: 1; }
.indice small { color: var(--g-tinta-suave); font-size: 13px; }

.duelo { display: flex; align-items: center; gap: 10px; margin-top: 12px; font-size: 15px; }
.duelo b { flex: none; font-weight: 600; }
.carril { flex: 1; height: 8px; border-radius: 4px; background: var(--g-bandera); overflow: hidden; }
.carril i { display: block; height: 100%; border-right: 2px solid var(--g-tarjeta); background: var(--g-bosque); }
.pie { display: flex; justify-content: space-between; align-items: center; margin-top: 10px; color: var(--g-tinta-suave); font-size: 14px; }
.pie span { display: inline-flex; align-items: center; color: var(--g-bosque); font-weight: 600; }

.invitados { padding: 4px 16px; list-style: none; }
.invitados li { display: flex; align-items: center; gap: 10px; min-height: 50px; }
.invitados li + li { border-top: 1px solid var(--g-linea); }
.invitados span { flex: 1; font-weight: 600; }
.invitados small { color: var(--g-tinta-suave); }
.nota { margin-top: 8px; }
</style>
