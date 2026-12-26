<script setup lang="ts">
/** BuzonPena.vue — Los mensajes de la peña: el chat del grupo, las conversaciones privadas y a quien escribir. */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { useMensajesStore } from '../stores/mensajesStore'
import { usePartidasStore } from '../stores/partidasStore'
import { PENA, horaDe, nombreDeDia, type Hilo } from '../logica/mensajes'
import { diaDe, fechaCorta, hoy } from '../logica/texto'
import { EN_EJEMPLO } from '../guia/modo'
import AvisosMovil from './AvisosMovil.vue'
import FichaJugador from './FichaJugador.vue'
import IconoLinea from './IconoLinea.vue'

const router = useRouter()
const golf = useGolfStore()
const store = usePartidasStore()
const mensajes = useMensajesStore()
const yo = computed(() => golf.identidad?.id ?? '')

/** A quien se puede escribir y aun no hay conversacion con el */
const nuevos = computed(() => {
  const abiertos = new Set(mensajes.hilos.map(h => h.hilo))
  return store.datos.jugadores.filter(j => j.activo && !j.invitado && j.id !== yo.value && !abiertos.has(j.id))
})

const destino = (h: Hilo) => ({ name: 'golf-mensajes', params: h.hilo === PENA ? {} : { hilo: h.hilo } })
/** «Luis: nos vemos el sábado» */
const resumen = (h: Hilo) => (h.ultimo
  ? `${h.ultimo.de === yo.value ? 'Tú' : store.apodo(h.ultimo.de)}: ${h.ultimo.emoji ? `${h.ultimo.emoji} ` : ''}${h.ultimo.texto}`
  : h.hilo === PENA ? 'Aún no ha escrito nadie' : '')
/** Hoy, la hora; otro dia, el dia */
function cuando(iso: string): string {
  const dia = diaDe(new Date(iso))
  return dia === hoy() ? horaDe(iso) : nombreDeDia(dia, hoy(), fechaCorta)
}
function escribirA(e: Event) {
  const id = (e.target as HTMLSelectElement).value
  if (id) void router.push({ name: 'golf-mensajes', params: { hilo: id } })
}
</script>

<template>
  <h2 class="g-rotulo">Mensajes <small v-if="mensajes.sinLeer" class="g-chip aviso">{{ mensajes.sinLeer }} sin leer</small></h2>
  <ul class="g-tarjeta hilos">
    <li v-for="h in mensajes.hilos" :key="h.hilo">
      <RouterLink :to="destino(h)">
        <span v-if="h.hilo === PENA" class="redondo"><IconoLinea nombre="grupo" :lado="22" /></span>
        <FichaJugador v-else :ids="h.hilo" :lado="40" />
        <span class="medio">
          <strong>{{ h.hilo === PENA ? 'Chat de la peña' : store.apodo(h.hilo) }} <small v-if="h.hilo === PENA && mensajes.paraMi" class="g-chip aviso">{{ mensajes.paraMi }} para ti</small></strong>
          <small>{{ resumen(h) }}</small>
        </span>
        <span class="fin">
          <small v-if="h.ultimo">{{ cuando(h.ultimo.en) }}</small>
          <b v-if="h.sinLeer" class="cuenta" :aria-label="`${h.sinLeer} sin leer`">{{ h.sinLeer }}</b>
        </span>
      </RouterLink>
    </li>
  </ul>
  <label v-if="nuevos.length" class="nuevo">
    Escribir en privado a
    <select class="g-control" aria-label="Escribir en privado a" @change="escribirA">
      <option value="">Elige…</option>
      <option v-for="j in nuevos" :key="j.id" :value="j.id">{{ j.apodo }}</option>
    </select>
  </label>
  <AvisosMovil v-if="!EN_EJEMPLO" breve />
</template>

<style scoped>
.hilos { padding: 2px 14px; list-style: none; }
.hilos li + li { border-top: 1px solid var(--g-linea); }
.hilos a { display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 8px 0; color: inherit; text-decoration: none; }
.redondo { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: var(--g-bosque); color: #fff; }
.medio { flex: 1; min-width: 0; }
.medio strong { display: block; }
.medio > small { display: block; overflow: hidden; color: var(--g-tinta-suave); font-size: 14.5px; text-overflow: ellipsis; white-space: nowrap; }
.fin { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
.fin small { color: var(--g-tinta-suave); font-size: 13px; }
.cuenta { min-width: 24px; padding: 1px 7px; border-radius: 999px; background: var(--g-bandera); color: var(--g-bandera-tinta); font-size: 14px; text-align: center; }
.nuevo { display: flex; align-items: center; gap: 10px; margin-top: 10px; color: var(--g-tinta-suave); font-size: 15px; }
.nuevo select { flex: 1; min-width: 0; min-height: 44px; margin: 0; }
</style>
