<script setup lang="ts">
/** LigasView.vue — Clasificacion de cada liga y alta de nuevas. */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { usePartidasStore } from '../stores/partidasStore'
import { cuentaParaNumeros } from '../logica/motor/catalogo'
import { lista } from '../logica/motor/nucleo'
import { clasificarLiga } from '../logica/puntuacion'
import { fechaCorta } from '../logica/texto'
import type { Liga } from '../logica/tipos'
import FichaJugador from '../components/FichaJugador.vue'
import IconoLinea from '../components/IconoLinea.vue'
import BotonMas from '../components/BotonMas.vue'
import DibujoSeccion from '../components/DibujoSeccion.vue'
import EstadoVacio from '../components/EstadoVacio.vue'
import { traerALaVista, type AccionMas } from '../utils/botonMas'

const router = useRouter()
const store = usePartidasStore()
const elegida = ref('')

const ligas = computed(() => [...store.datos.ligas].sort((a, b) => Number(b.activa) - Number(a.activa)))
const liga = computed(() => ligas.value.find(l => l.id === elegida.value) ?? ligas.value[0])
const puestos = computed(() => (liga.value ? clasificarLiga(liga.value, store.partidas.filter(cuentaParaNumeros)) : []))
const suyas = computed(() => store.partidas.filter(p => p.ligaId === liga.value?.id))
const titular = computed(() => {
  const primeros = puestos.value.filter(p => p.puesto === 1)
  if (!primeros.length) return 'Aún no hay partidas cerradas en esta liga.'
  const nombres = primeros.map(p => store.apodo(p.id))
  const puntos = `${primeros[0]!.puntos} ${primeros[0]!.puntos === 1 ? 'punto' : 'puntos'}`
  if (nombres.length > 1) return `Empatados arriba con ${puntos}: ${lista(nombres)}`
  return `${liga.value?.activa ? 'Va primero' : 'Ganó'} ${nombres[0]} con ${puntos}`
})

const ficha = ref<{ nombre: string; mejores: number | null } | null>(null)
const formulario = ref<HTMLElement>()
function nueva() {
  ficha.value = { nombre: '', mejores: null }
  traerALaVista(() => formulario.value)
}
const mas = computed<AccionMas[]>(() => (ficha.value ? [] : [{ texto: 'Nueva liga', icono: 'copa', hacer: nueva }]))
function guardar() {
  if (!ficha.value?.nombre.trim()) return
  const nueva: Liga = { id: crypto.randomUUID(), nombre: ficha.value.nombre.trim(), mejores: ficha.value.mejores, activa: true }
  store.guardarLiga(nueva)
  elegida.value = nueva.id
  ficha.value = null
}
</script>

<template>
  <header class="g-cabecera">
    <h1 class="g-titulo"><DibujoSeccion cual="ligas" /> Ligas</h1>
  </header>
  <div class="g-pestanas competir" role="group" aria-label="Competir">
    <button aria-pressed="true"><IconoLinea nombre="copa" :lado="18" /> Ligas</button>
    <button :aria-pressed="false" @click="router.replace({ name: 'golf-retos' })"><IconoLinea nombre="diana" :lado="18" /> Retos</button>
  </div>

  <form v-if="ficha" ref="formulario" class="g-tarjeta ficha" @submit.prevent="guardar">
    <label class="g-dato">Nombre<input v-model="ficha.nombre" class="g-control" data-primero required maxlength="60" autocomplete="off" /></label>
    <label class="g-dato">
      Qué partidas cuentan
      <select v-model="ficha.mejores" class="g-control">
        <option :value="null">Todas</option>
        <option v-for="n in [3, 5, 8, 10, 15, 20]" :key="n" :value="n">Las {{ n }} mejores de cada uno</option>
      </select>
    </label>
    <div class="botones">
      <button class="g-boton">Crear liga</button>
      <button type="button" class="g-enlace" @click="ficha = null">Cancelar</button>
    </div>
  </form>

  <template v-if="liga">
    <div v-if="ligas.length > 1" class="g-opciones envuelve" role="group" aria-label="Liga">
      <button v-for="l in ligas" :key="l.id" type="button" :aria-pressed="l.id === liga.id" @click="elegida = l.id">{{ l.nombre }}</button>
    </div>

    <section class="g-panel tabla" :aria-label="liga.nombre">
      <h2>{{ liga.nombre }} <small v-if="!liga.activa" class="g-chip">Terminada</small></h2>
      <p class="marcha">{{ titular }}</p>
      <ol v-if="puestos.length" class="g-lista">
        <li v-for="p in puestos" :key="p.id" class="g-fila">
          <span class="g-puesto">{{ p.puesto }}</span>
          <FichaJugador :ids="p.id" />
          <span class="g-crece">
            <strong>{{ store.apodo(p.id) }}</strong>
            <small>{{ p.partidas }} {{ p.partidas === 1 ? 'partida' : 'partidas' }} · {{ p.victorias }} {{ p.victorias === 1 ? 'victoria' : 'victorias' }}</small>
          </span>
          <span class="g-cifra">{{ p.puntos }}</span>
        </li>
      </ol>
      <p class="g-ayuda">
        Suma los puntos Stableford de {{ liga.mejores ? `las ${liga.mejores} mejores partidas de cada uno` : 'todas las partidas' }}.
        Las de práctica y las de una sola bola por equipo no cuentan.
      </p>
    </section>

    <template v-if="suyas.length">
      <h2 class="g-rotulo">Sus partidas <span>{{ suyas.length }}</span></h2>
      <ul class="g-tarjeta partidas">
        <li v-for="p in suyas" :key="p.id">
          <RouterLink :to="{ name: 'golf-partida', params: { id: p.id } }">
            <span><strong>{{ p.campo }}</strong><small>{{ fechaCorta(p.fecha) }}</small></span>
            <small v-if="p.estado === 'en_juego'" class="g-chip aviso">En juego</small>
            <IconoLinea nombre="adelante" :lado="18" />
          </RouterLink>
        </li>
      </ul>
    </template>
    <button class="g-enlace terminar" @click="store.guardarLiga({ ...liga, activa: !liga.activa })">
      {{ liga.activa ? 'Dar la liga por terminada' : 'Volver a abrir la liga' }}
    </button>
  </template>

  <EstadoVacio v-else-if="!ficha" dibujo="ligas">Una liga suma los puntos de varias partidas. Crea la primera y elígela al empezar a jugar.</EstadoVacio>
  <BotonMas :acciones="mas" />
</template>

<style scoped>
.competir { margin-top: 10px; }
.ficha { margin-top: 18px; }
.ficha .g-dato:first-child { margin-top: 0; }
.botones { display: flex; align-items: center; gap: 18px; margin-top: 20px; }
.g-opciones { margin-top: 14px; }

.tabla { margin-top: 14px; }
.tabla h2 { display: flex; align-items: center; gap: 10px; font-family: var(--g-titular); font-size: 30px; line-height: 1.1; overflow-wrap: anywhere; }
.marcha { margin: 4px 0 6px; color: var(--g-bosque); font-weight: 600; }
.tabla .g-ayuda { margin-top: 12px; font-size: 14px; }

.g-rotulo span { color: var(--g-bosque); }
.partidas { padding: 4px 16px; list-style: none; }
.partidas li + li { border-top: 1px solid var(--g-linea); }
.partidas a { display: flex; align-items: center; gap: 10px; min-height: 60px; color: inherit; text-decoration: none; }
.partidas a > span { flex: 1; min-width: 0; }
.partidas strong { display: block; font-weight: 600; overflow-wrap: anywhere; }
.partidas small:not(.g-chip) { color: var(--g-tinta-suave); font-size: 15px; }
.partidas svg { flex: none; color: var(--g-tinta-suave); }
.terminar { margin-top: 20px; }
</style>
