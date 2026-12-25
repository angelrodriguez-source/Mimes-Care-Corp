<script setup lang="ts">
/** InicioView.vue — Partidas en juego, historial y lo que se usa de vez en cuando. */
import { computed, ref } from 'vue'
import { useUserStore } from '../../stores/userStore'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import AvisoRechazo from '../components/AvisoRechazo.vue'
import { clasificar } from '../logica/puntuacion'
import { fechaCorta, hoy } from '../logica/texto'
import type { Partida } from '../logica/tipos'

const userStore = useUserStore()
const golf = useGolfStore()
const store = usePartidasStore()

const POR_PAGINA = 15
const mostrar = ref(POR_PAGINA)
const cerradas = computed(() => store.partidas.filter(p => p.estado === 'cerrada'))

const conDudas = computed(() => store.partidas.filter(p => store.dudasDe(p)))

const estado = computed(() => {
  if (store.sincronizando) return 'Actualizando…'
  if (store.pendientes) return 'Hay cambios guardados en el móvil que aún no han subido.'
  return store.datos.desde ? 'Todo subido.' : ''
})

function resumen(p: Partida) {
  const primeros = clasificar(p).filter(r => r.puesto === 1).map(r => store.apodo(r.id))
  const jugadores = p.jugadores.length === 1 ? '' : `${primeros.length > 1 ? 'Empatan' : 'Gana'} ${primeros.join(' y ')}`
  return [fechaCorta(p.fecha), primeros.length ? jugadores : ''].filter(Boolean).join('. ')
}
const quienes = (p: Partida) => p.jugadores.map(j => store.apodo(j.id)).join(', ')

function guardarCopia() {
  const url = URL.createObjectURL(new Blob([store.exportar()], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: `mimesgolf-${hoy()}.json` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

async function salir() {
  if (store.pendientes && !confirm('Hay cambios sin subir. Se quedan en este móvil hasta que vuelvas a entrar. ¿Cerrar sesión?')) return
  await userStore.signOut()
}
</script>

<template>
  <h1 class="g-titulo">Hola, {{ golf.identidad?.apodo }}</h1>
  <p class="g-ayuda" role="status">{{ estado }}</p>
  <AvisoRechazo v-for="(_, grupo) in store.datos.rechazos" :key="grupo" :grupo="String(grupo)" />

  <p v-for="p in conDudas" :key="p.id" class="g-error" role="alert">
    En {{ p.campo }} hay hoyos en los que dos móviles no coinciden.
    <RouterLink :to="{ name: 'golf-partida', params: { id: p.id } }" class="g-enlace">Aclararlos</RouterLink>
  </p>

  <RouterLink v-for="p in store.enJuego" :key="p.id" :to="{ name: 'golf-partida', params: { id: p.id } }" class="en-juego">
    <small>En juego, {{ fechaCorta(p.fecha) }}</small>
    <strong>{{ p.campo }}</strong>
    <span>{{ quienes(p) }}</span>
  </RouterLink>

  <RouterLink :to="{ name: 'golf-nueva' }" class="g-boton ancho nueva" :class="{ claro: store.enJuego.length }">Nueva partida</RouterLink>

  <h2 class="g-subtitulo">Partidas</h2>
  <ul v-if="cerradas.length" class="g-lista">
    <li v-for="p in cerradas.slice(0, mostrar)" :key="p.id">
      <RouterLink :to="{ name: 'golf-partida', params: { id: p.id } }" class="g-fila">
        <span><strong>{{ p.campo }}</strong><small>{{ resumen(p) }}</small></span>
      </RouterLink>
    </li>
  </ul>
  <p v-else class="g-ayuda">Aquí quedarán las partidas que cerréis.</p>
  <button v-if="cerradas.length > mostrar" class="g-enlace" @click="mostrar += POR_PAGINA">Ver más</button>

  <template v-if="store.datos.campos.length">
    <h2 class="g-subtitulo">Campos</h2>
    <ul class="g-lista">
      <li v-for="c in store.datos.campos" :key="c.id">
        <RouterLink :to="{ name: 'golf-campo', params: { id: c.id } }" class="g-fila">
          <span>{{ c.nombre }}</span><span class="g-ayuda">{{ c.hoyos.length }} hoyos</span>
        </RouterLink>
      </li>
    </ul>
  </template>

  <div class="pie">
    <button class="g-enlace" @click="guardarCopia">Guardar una copia de todo</button>
    <button class="g-enlace" @click="salir">Cerrar sesión</button>
  </div>
</template>

<style scoped>
.en-juego {
  display: block;
  margin-top: 14px;
  padding: 18px;
  border-radius: 14px;
  background: var(--g-bosque);
  color: #fff;
  text-decoration: none;
}
.en-juego > * { display: block; overflow-wrap: anywhere; }
.en-juego small { color: var(--g-green); font-size: 15px; font-weight: 600; }
.en-juego strong { margin: 2px 0 4px; font-family: var(--g-titular); font-size: 32px; line-height: 1.05; }
.nueva { margin-top: 14px; }
.pie { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 20px; margin-top: 32px; }
</style>
