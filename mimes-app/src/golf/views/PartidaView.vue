<script setup lang="ts">
/** PartidaView.vue — Una partida: apuntar, clasificacion y tarjeta. */
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { fechaCorta } from '../logica/texto'
import AvisoRechazo from '../components/AvisoRechazo.vue'
import PanelHoyo from '../components/PanelHoyo.vue'
import PanelResultado from '../components/PanelResultado.vue'
import PanelTarjeta from '../components/PanelTarjeta.vue'

const golf = useGolfStore()
const store = usePartidasStore()
const id = useRoute().params.id as string

const partida = computed(() => store.datos.partidas[id])
const puedeApuntar = computed(() => {
  const p = partida.value
  const yo = golf.identidad?.id
  return !!p && p.estado === 'en_juego' && (golf.esAdmin || p.creadaPor === yo || p.jugadores.some(j => j.id === yo))
})

const PANELES = { hoyo: 'Apuntar', resultado: 'Resultado', tarjeta: 'Tarjeta' }
type Panel = keyof typeof PANELES
const elegido = ref<Panel>('hoyo')
const paneles = computed(() => (Object.keys(PANELES) as Panel[]).filter(p => p !== 'hoyo' || puedeApuntar.value))
const panel = computed(() => (paneles.value.includes(elegido.value) ? elegido.value : 'resultado'))
</script>

<template>
  <template v-if="partida">
    <h1 class="g-titulo">{{ partida.campo }}</h1>
    <p class="g-ayuda">
      {{ fechaCorta(partida.fecha) }}. {{ partida.modalidad === 'medal' ? 'Medal' : 'Stableford' }}, {{ partida.hoyos.length }} hoyos,
      handicap al {{ partida.porcentaje }}&nbsp;%.{{ partida.estado === 'cerrada' ? ' Cerrada.' : '' }}
    </p>
    <AvisoRechazo :grupo="id" />

    <div class="g-opciones pestanas">
      <button v-for="p in paneles" :key="p" :aria-pressed="p === panel" @click="elegido = p">{{ PANELES[p] }}</button>
    </div>

    <PanelHoyo v-if="panel === 'hoyo'" :partida="partida" @terminar="elegido = 'resultado'" />
    <PanelResultado v-else-if="panel === 'resultado'" :partida="partida" />
    <PanelTarjeta v-else :partida="partida" />
  </template>

  <template v-else>
    <h1 class="g-titulo">{{ store.sincronizando ? 'Buscando la partida…' : 'Esta partida no está' }}</h1>
    <p v-if="!store.sincronizando" class="g-ayuda">Puede que la hayan borrado o que este móvil aún no la haya descargado.</p>
    <RouterLink :to="{ name: 'golf-inicio' }" class="g-enlace">Volver al inicio</RouterLink>
  </template>
</template>

<style scoped>
.pestanas { margin-top: 14px; }
</style>
