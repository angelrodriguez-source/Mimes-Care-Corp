<script setup lang="ts">
/** LigasView.vue — Clasificacion de cada liga y alta de nuevas. */
import { computed, ref } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { cuentaParaNumeros } from '../logica/motor/catalogo'
import { clasificarLiga } from '../logica/puntuacion'
import { fechaCorta } from '../logica/texto'
import type { Liga } from '../logica/tipos'

const store = usePartidasStore()
const elegida = ref('')

const ligas = computed(() => [...store.datos.ligas].sort((a, b) => Number(b.activa) - Number(a.activa)))
const liga = computed(() => ligas.value.find(l => l.id === elegida.value) ?? ligas.value[0])
const puestos = computed(() => (liga.value ? clasificarLiga(liga.value, store.partidas.filter(cuentaParaNumeros)) : []))
const suyas = computed(() => store.partidas.filter(p => p.ligaId === liga.value?.id))

const ficha = ref<{ nombre: string; mejores: number | null } | null>(null)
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
    <h1 class="g-titulo">Ligas</h1>
    <button v-if="!ficha" class="g-boton" @click="ficha = { nombre: '', mejores: null }">Nueva</button>
  </header>

  <form v-if="ficha" class="g-tarjeta ficha" @submit.prevent="guardar">
    <label class="g-dato">Nombre<input v-model="ficha.nombre" class="g-control" required maxlength="60" autocomplete="off" /></label>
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
    <label v-if="ligas.length > 1" class="g-dato">
      Liga
      <select v-model="elegida" class="g-control">
        <option v-for="(l, i) in ligas" :key="l.id" :value="i ? l.id : ''">{{ l.nombre }}{{ l.activa ? '' : ' (terminada)' }}</option>
      </select>
    </label>
    <h2 v-else class="g-subtitulo">{{ liga.nombre }}</h2>

    <ol v-if="puestos.length" class="g-lista tabla">
      <li v-for="p in puestos" :key="p.id" class="g-fila">
        <span class="g-puesto">{{ p.puesto }}</span>
        <span class="g-crece">
          <strong>{{ store.apodo(p.id) }}</strong>
          <small>{{ p.partidas }} {{ p.partidas === 1 ? 'partida' : 'partidas' }}, {{ p.victorias }} {{ p.victorias === 1 ? 'victoria' : 'victorias' }}</small>
        </span>
        <span class="g-cifra">{{ p.puntos }}</span>
      </li>
    </ol>
    <p class="g-ayuda nota">
      {{ puestos.length ? '' : 'Aún no hay partidas cerradas en esta liga. ' }}Suma de puntos Stableford,
      {{ liga.mejores ? `solo las ${liga.mejores} mejores partidas de cada uno` : 'contando todas las partidas' }}.
    </p>

    <template v-if="suyas.length">
      <h2 class="g-subtitulo">Sus partidas</h2>
      <ul class="g-lista">
        <li v-for="p in suyas" :key="p.id">
          <RouterLink :to="{ name: 'golf-partida', params: { id: p.id } }" class="g-fila">
            <span><strong>{{ p.campo }}</strong><small>{{ fechaCorta(p.fecha) }}{{ p.estado === 'en_juego' ? ', en juego' : '' }}</small></span>
          </RouterLink>
        </li>
      </ul>
    </template>
    <button class="g-enlace terminar" @click="store.guardarLiga({ ...liga, activa: !liga.activa })">
      {{ liga.activa ? 'Dar la liga por terminada' : 'Volver a abrir la liga' }}
    </button>
  </template>

  <p v-else-if="!ficha" class="g-tarjeta vacia">
    Una liga suma los puntos de varias partidas. Crea la primera y elígela al empezar a jugar.
  </p>
</template>

<style scoped>
.ficha { margin-top: 18px; }
.ficha .g-dato:first-child { margin-top: 0; }
.botones { display: flex; align-items: center; gap: 18px; margin-top: 20px; }
.tabla { margin-top: 18px; }
.nota { margin-top: 10px; }
.vacia { margin-top: 20px; }
.terminar { margin-top: 20px; }
</style>
