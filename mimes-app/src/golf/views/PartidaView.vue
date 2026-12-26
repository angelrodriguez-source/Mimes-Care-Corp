<script setup lang="ts">
/** PartidaView.vue — Una partida: apuntar, marcador, tarjeta y ajustes. */
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { formatoDe, juegosDe } from '../logica/motor/catalogo'
import { cuentasDe, resultadosDe } from '../logica/motor/reparto'
import { avanceDe, casillasQueFaltan, enPausa, esADistancia, puedeTocar } from '../logica/partida'
import { fechaCorta, diaDe } from '../logica/texto'
import AlbumMomentos from '../components/AlbumMomentos.vue'
import AvisoRechazo from '../components/AvisoRechazo.vue'
import IconoLinea, { type NombreIcono } from '../components/IconoLinea.vue'
import FichaJugador from '../components/FichaJugador.vue'
import PanelAjustes from '../components/PanelAjustes.vue'
import PanelHoyo from '../components/PanelHoyo.vue'
import PanelResultado from '../components/PanelResultado.vue'
import PanelTarjeta from '../components/PanelTarjeta.vue'
import TerminarPartida from '../components/TerminarPartida.vue'

const golf = useGolfStore()
const store = usePartidasStore()
const id = useRoute().params.id as string

const partida = computed(() => store.datos.partidas[id])
const resultados = computed(() => (partida.value ? resultadosDe(partida.value, store.apodo) : new Map()))
const cuentas = computed(() => cuentasDe(partida.value!, resultados.value))
const juegos = computed(() => (partida.value ? juegosDe(partida.value).map(j => formatoDe(j.formato).nombre) : []))
const TIPOS = { practica: 'Práctica', simulador: 'Simulador' }

const esMia = computed(() => !!partida.value && puedeTocar(partida.value, golf.identidad?.id, golf.esAdmin))

const PANELES: Record<string, { texto: string; icono: NombreIcono }> = {
  hoyo: { texto: 'Apuntar', icono: 'lapiz' },
  resultado: { texto: 'Marcador', icono: 'copa' },
  tarjeta: { texto: 'Tarjeta', icono: 'tarjeta' },
  fotos: { texto: 'Fotos', icono: 'fotos' },
  ajustes: { texto: 'Más', icono: 'ajustes' },
}
const elegido = ref('hoyo')
const paneles = computed(() => Object.keys(PANELES).filter(p =>
  (p !== 'hoyo' || (esMia.value && partida.value?.estado === 'en_juego')) && (p !== 'ajustes' || esMia.value)))
const panel = computed(() => (paneles.value.includes(elegido.value) ? elegido.value : 'resultado'))

// ---------- Como va: abierta, en pausa, a distancia ----------

const abierta = computed(() => partida.value?.estado === 'en_juego')
const pausada = computed(() => !!partida.value && enPausa(partida.value))
const aDistancia = computed(() => !!partida.value && esADistancia(partida.value))
const avance = computed(() => (partida.value && aDistancia.value ? avanceDe(partida.value) : []))
// Todo apuntado y aun abierta: lo que falta es darla por terminada (el marcador ya trae su boton)
const lista = computed(() => abierta.value && esMia.value && panel.value !== 'resultado' && !!partida.value
  && !casillasQueFaltan(partida.value) && !store.dudasDe(partida.value))
function terminar() {
  store.terminar(id)
  elegido.value = 'resultado'
}
</script>

<template>
  <template v-if="partida">
    <header class="cabeza">
      <RouterLink :to="{ name: 'golf-inicio' }" class="g-icono" aria-label="Volver al inicio"><IconoLinea nombre="atras" /></RouterLink>
      <div>
        <h1>{{ partida.campo }}</h1>
        <p class="g-ayuda">
          {{ fechaCorta(partida.fecha) }} · {{ partida.hoyos.length }} hoyos · {{ juegos.join(' + ') }}
          <span v-if="partida.ajustes?.tipo && partida.ajustes.tipo !== 'normal'" class="g-chip aviso">{{ TIPOS[partida.ajustes.tipo] }}</span>
          <span v-if="aDistancia" class="g-chip">A distancia</span>
          <span v-if="aDistancia && partida.ajustes?.hasta" class="g-chip">Hasta el {{ fechaCorta(partida.ajustes.hasta) }}</span>
          <span v-if="pausada" class="g-chip aviso">En pausa</span>
          <span v-if="partida.estado === 'cerrada'" class="g-chip">Cerrada</span>
        </p>
      </div>
      <TerminarPartida v-if="abierta && esMia" :partida="partida" @terminada="elegido = 'resultado'" />
    </header>
    <AvisoRechazo :grupo="id" />

    <div class="g-pestanas" role="group" aria-label="Secciones de la partida">
      <button v-for="p in paneles" :key="p" :aria-pressed="p === panel" :data-guia="`pestana-${p}`" @click="elegido = p">
        <IconoLinea :nombre="PANELES[p]!.icono" :lado="18" /> {{ PANELES[p]!.texto }}<small v-if="p === 'fotos' && partida.fotos" class="cuantas">{{ partida.fotos }}</small>
      </button>
    </div>

    <ul v-if="avance.length" class="avance" aria-label="Por dónde va cada uno">
      <li v-for="f in avance" :key="f.id" :class="{ hecho: f.hechos === partida.hoyos.length }">
        <FichaJugador :ids="f.miembros" :lado="26" /> {{ f.miembros.map(store.apodo).join(' y ') }} <strong>{{ f.hechos }}/{{ partida.hoyos.length }}</strong>
      </li>
    </ul>

    <section v-if="lista" class="g-panel aviso-fin" aria-live="polite">
      <p><strong>Están todos los hoyos.</strong> Solo falta darla por terminada.</p>
      <button class="g-boton fuerte bajo" @click="terminar"><IconoLinea nombre="hecho" /> Terminar la partida</button>
    </section>

    <section v-if="panel === 'hoyo' && pausada" class="g-tarjeta en-pausa">
      <IconoLinea nombre="pausa" :lado="32" />
      <h2>Partida en pausa</h2>
      <p class="g-ayuda">Está guardada tal como la dejasteis el {{ fechaCorta(diaDe(new Date(partida.ajustes!.pausa!))) }}. Al reanudarla sigue por donde iba.</p>
      <button class="g-boton fuerte ancho" @click="store.pausar(id, false)"><IconoLinea nombre="reanudar" /> Reanudar</button>
    </section>
    <PanelHoyo v-else-if="panel === 'hoyo'" :partida="partida" :resultados="resultados" @terminar="elegido = 'resultado'" />
    <PanelResultado v-else-if="panel === 'resultado'" :partida="partida" :resultados="resultados" :cuentas="cuentas" />
    <PanelTarjeta v-else-if="panel === 'tarjeta'" :partida="partida" :resultados="resultados" />
    <AlbumMomentos v-else-if="panel === 'fotos'" :partida="partida" :puede-anadir="esMia" />
    <PanelAjustes v-else :partida="partida" />
  </template>

  <template v-else>
    <h1 class="g-titulo">{{ store.sincronizando ? 'Buscando la partida…' : 'Esta partida no está' }}</h1>
    <p v-if="!store.sincronizando" class="g-ayuda">Puede que la hayan borrado o que este móvil aún no la haya descargado.</p>
    <RouterLink :to="{ name: 'golf-inicio' }" class="g-enlace">Volver al inicio</RouterLink>
  </template>
</template>

<style scoped>
.cabeza { display: flex; align-items: flex-start; gap: 4px; margin: 0 0 12px -10px; }
.cabeza > div { flex: 1; min-width: 0; }
.cabeza h1 { font-family: var(--g-titular); font-size: 30px; line-height: 1.05; overflow-wrap: anywhere; }
.cabeza .g-ayuda { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-top: 2px; }
.cabeza .g-icono { flex: none; }
.cuantas { color: var(--g-bandera); font-weight: 600; }
.avance { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 12px 2px; list-style: none; font-size: 15px; color: var(--g-tinta-suave); }
.avance li { display: flex; align-items: center; gap: 6px; }
.avance strong { color: var(--g-tinta); font-variant-numeric: tabular-nums; }
.avance .hecho strong { color: var(--g-calle); }
.aviso-fin { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 14px; }
.en-pausa { display: grid; justify-items: center; gap: 10px; padding: 28px 20px; text-align: center; }
.en-pausa h2 { font-family: var(--g-titular); font-size: 28px; }
/* Cinco pestanas en un movil estrecho: caben con la letra algo mas justa */
@media (max-width: 440px) { .g-pestanas button { gap: 4px; padding: 0 3px; font-size: 15px; letter-spacing: -0.01em; } }
</style>
