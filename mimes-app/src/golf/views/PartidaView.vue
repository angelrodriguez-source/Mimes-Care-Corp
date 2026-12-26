<script setup lang="ts">
/** PartidaView.vue — Una partida: apuntar, marcador, tarjeta y ajustes. */
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { formatoDe, juegosDe } from '../logica/motor/catalogo'
import { cuentasDe, resultadosDe } from '../logica/motor/reparto'
import { fechaCorta } from '../logica/texto'
import AlbumMomentos from '../components/AlbumMomentos.vue'
import AvisoRechazo from '../components/AvisoRechazo.vue'
import IconoLinea, { type NombreIcono } from '../components/IconoLinea.vue'
import PanelAjustes from '../components/PanelAjustes.vue'
import PanelHoyo from '../components/PanelHoyo.vue'
import PanelResultado from '../components/PanelResultado.vue'
import PanelTarjeta from '../components/PanelTarjeta.vue'

const golf = useGolfStore()
const store = usePartidasStore()
const id = useRoute().params.id as string

const partida = computed(() => store.datos.partidas[id])
const resultados = computed(() => (partida.value ? resultadosDe(partida.value, store.apodo) : new Map()))
const cuentas = computed(() => cuentasDe(partida.value!, resultados.value))
const juegos = computed(() => (partida.value ? juegosDe(partida.value).map(j => formatoDe(j.formato).nombre) : []))
const TIPOS = { practica: 'Práctica', simulador: 'Simulador' }

const esMia = computed(() => {
  const p = partida.value
  const yo = golf.identidad?.id
  return !!p && (golf.esAdmin || p.creadaPor === yo || p.jugadores.some(j => j.id === yo))
})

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
          <span v-if="partida.estado === 'cerrada'" class="g-chip">Cerrada</span>
        </p>
      </div>
    </header>
    <AvisoRechazo :grupo="id" />

    <div class="g-pestanas" role="group" aria-label="Secciones de la partida">
      <button v-for="p in paneles" :key="p" :aria-pressed="p === panel" :data-guia="`pestana-${p}`" @click="elegido = p">
        <IconoLinea :nombre="PANELES[p]!.icono" :lado="18" /> {{ PANELES[p]!.texto }}<small v-if="p === 'fotos' && partida.fotos" class="cuantas">{{ partida.fotos }}</small>
      </button>
    </div>

    <PanelHoyo v-if="panel === 'hoyo'" :partida="partida" :resultados="resultados" @terminar="elegido = 'resultado'" />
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
.cabeza h1 { font-family: var(--g-titular); font-size: 30px; line-height: 1.05; overflow-wrap: anywhere; }
.cabeza .g-ayuda { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-top: 2px; }
.cabeza .g-icono { flex: none; }
.cuantas { color: var(--g-bandera); font-weight: 600; }
/* Cinco pestanas en un movil estrecho: caben con la letra algo mas justa */
@media (max-width: 440px) { .g-pestanas button { gap: 4px; padding: 0 3px; font-size: 15px; letter-spacing: -0.01em; } }
</style>
