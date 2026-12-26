<script setup lang="ts">
/**
 * EnDirectoView.vue — Seguir una partida con su enlace, sin cuenta y en solo
 * lectura: el marcador de cada juego y la tarjeta, que se ponen al dia solos.
 */
import { computed, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { verPartida } from '../services/golfService'
import { esEnlace, haceCuanto, partidaDeVista } from '../logica/directo'
import { formatoDe, hoyosVisibles, juegosDe } from '../logica/motor/catalogo'
import { resultadosDe } from '../logica/motor/reparto'
import { fechaCorta } from '../logica/texto'
import type { PartidaVista } from '../logica/tipos'
import { JUGADORES } from '../utils/jugadores'
import IconoLinea from '../components/IconoLinea.vue'
import MarcadorJuego from '../components/MarcadorJuego.vue'
import PanelTarjeta from '../components/PanelTarjeta.vue'
import '../golf.css'

const CADA_MS = 20_000

const route = useRoute()
const enlace = computed(() => String(route.params.enlace ?? ''))

const vista = ref<PartidaVista | null>(null)
const estado = ref<'cargando' | 'bien' | 'no-vale' | 'sin-red'>('cargando')
const recibido = ref(0)
const ahora = ref(Date.now())

// Los nombres y colores de esta pantalla son los de la partida, no los de ningun grupo guardado
const jugador = (id: string) => vista.value?.jugadores.find(j => j.id === id)
const apodo = (id: string) => jugador(id)?.apodo ?? 'Jugador'
provide(JUGADORES, { apodo, color: id => jugador(id)?.color ?? undefined })

const partida = computed(() => (vista.value ? partidaDeVista(vista.value) : null))
const juegos = computed(() => (partida.value ? juegosDe(partida.value) : []))
const resultados = computed(() => (partida.value ? resultadosDe(partida.value, apodo) : new Map()))
const enJuego = computed(() => partida.value?.estado === 'en_juego')
const ocultos = computed(() => {
  const visibles = partida.value ? hoyosVisibles(partida.value) : undefined
  return visibles === undefined ? 0 : partida.value!.hoyos.length - visibles
})
const resumen = computed(() => (partida.value
  ? `${fechaCorta(partida.value.fecha)} · ${partida.value.hoyos.length} hoyos · ${juegos.value.map(j => formatoDe(j.formato).nombre).join(' + ')}`
  : ''))

async function cargar() {
  const pedido = enlace.value
  if (!esEnlace(pedido)) return void (estado.value = 'no-vale')
  const { datos, fallo } = await verPartida(pedido)
  if (pedido !== enlace.value) return // mientras tanto han abierto otro enlace
  ahora.value = Date.now()
  // Si falla (sin conexion o el servidor) se queda lo ultimo que se vio y se vuelve a intentar
  if (fallo) return void (estado.value = vista.value ? 'bien' : 'sin-red')
  if (!datos) {
    vista.value = null
    return void (estado.value = 'no-vale')
  }
  vista.value = datos
  recibido.value = ahora.value
  estado.value = 'bien'
}

// Otro enlace en la misma pestana es otra partida: se empieza de cero
watch(enlace, () => {
  vista.value = null
  estado.value = 'cargando'
  void cargar()
})

let reloj: ReturnType<typeof setInterval> | undefined
/** Mientras se juega y la pantalla esta a la vista, se pregunta cada poco; al volver a ella, al momento */
function alVolver() {
  if (document.visibilityState === 'visible' && estado.value !== 'no-vale') void cargar()
}
// Reloj y aviso se ponen antes de la primera carga: si se sale mientras llega, se quitan igual
onMounted(() => {
  reloj = setInterval(() => {
    ahora.value = Date.now()
    if (document.visibilityState === 'visible' && (enJuego.value || estado.value === 'sin-red')) void cargar()
  }, CADA_MS)
  document.addEventListener('visibilitychange', alVolver)
  void cargar()
})
onUnmounted(() => {
  clearInterval(reloj)
  document.removeEventListener('visibilitychange', alVolver)
})
</script>

<template>
  <div class="marco">
    <main class="directo">
      <p class="marca"><IconoLinea nombre="bandera" :lado="18" /> MimesGolf</p>

      <p v-if="estado === 'cargando'" class="g-ayuda suelto">Cargando la partida…</p>

      <section v-else-if="estado === 'no-vale'" class="g-tarjeta suelto">
        <h1 class="g-titulo">Este enlace ya no vale</h1>
        <p class="g-ayuda">Puede que lo hayan anulado o que la partida se haya borrado. Pide a quien te lo mandó que te pase uno nuevo.</p>
      </section>

      <section v-else-if="estado === 'sin-red'" class="g-tarjeta suelto">
        <h1 class="g-titulo">Sin conexión</h1>
        <p class="g-ayuda">No se ha podido cargar la partida. Se vuelve a intentar solo en unos segundos.</p>
        <button class="g-boton claro" @click="cargar">Reintentar</button>
      </section>

      <template v-else-if="partida">
        <header class="cabecera">
          <h1 class="g-titulo">{{ partida.campo }}</h1>
          <p class="g-ayuda">{{ resumen }}</p>
          <p class="ahora">
            <span v-if="enJuego" class="g-chip vivo"><i aria-hidden="true" /> En directo</span>
            <span v-else class="g-chip">Terminada</span>
            <small>Actualizado {{ haceCuanto(recibido, ahora) }}</small>
          </p>
        </header>

        <p v-if="ocultos" class="ciegos">
          <IconoLinea nombre="ciego" :lado="20" />
          Final a ciegas: {{ ocultos === 1 ? 'el último hoyo no se ve' : `los últimos ${ocultos} hoyos no se ven` }} hasta que acaben.
        </p>

        <MarcadorJuego
          v-for="(j, i) in juegos" :key="j.id" :partida="partida" :juego="j" :resultado="resultados.get(j.id)!" :principal="!i"
        />

        <h2 class="g-rotulo">Tarjeta</h2>
        <PanelTarjeta :partida="partida" :resultados="resultados" />
      </template>

      <footer class="pie">
        <p>Solo se ve esta partida. Los golpes los apuntan los jugadores desde su móvil.</p>
        <RouterLink :to="{ name: 'portada' }" class="g-enlace">¿Juegas con ellos? Entrar</RouterLink>
      </footer>
    </main>
  </div>
</template>

<style scoped>
.marco { min-height: 100dvh; background: var(--g-papel); }
.directo { max-width: 640px; margin: 0 auto; padding: calc(14px + env(safe-area-inset-top)) 16px calc(28px + env(safe-area-inset-bottom)); }
.marca { display: flex; align-items: center; gap: 6px; color: var(--g-bosque); font-family: var(--g-titular); font-size: 20px; letter-spacing: 0.04em; }
.suelto { margin-top: 24px; }
.suelto .g-boton { margin-top: 14px; }
.cabecera { margin-top: 10px; }
.cabecera .g-titulo { overflow-wrap: anywhere; }
.ahora { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
.ahora small { color: var(--g-tinta-suave); font-size: 14px; }
.vivo { background: var(--g-bandera); color: var(--g-bandera-tinta); }
.vivo i { width: 8px; height: 8px; border-radius: 50%; background: currentcolor; animation: latido 1.6s ease-in-out infinite; }
@keyframes latido { 50% { opacity: 0.25; } }
@media (prefers-reduced-motion: reduce) { .vivo i { animation: none; } }
.ciegos { display: flex; align-items: center; gap: 8px; margin-top: 14px; padding: 10px 14px; border-radius: 12px; background: var(--g-aviso); font-size: 15px; }
.pie { display: grid; gap: 8px; margin-top: 26px; padding-top: 16px; border-top: 1px solid var(--g-linea); color: var(--g-tinta-suave); font-size: 15px; }
</style>
