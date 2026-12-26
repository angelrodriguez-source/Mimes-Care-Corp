<script setup lang="ts">
/**
 * CamposView.vue — Los campos del grupo, todos en un sitio: cada uno se da de
 * alta una vez y lo usan todos. Dice quien lo creo y quien lo toco, avisa de
 * los que parecen repetidos y guarda aparte los retirados.
 */
import { computed, ref } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { useGolfStore } from '../stores/golfStore'
import { autoriaDe, repetidos as repetidosDe } from '../logica/campos'
import { sinAcentos } from '../logica/cercania'
import { sumaPar } from '../logica/puntuacion'
import type { Campo } from '../logica/tipos'
import IconoLinea from '../components/IconoLinea.vue'
import BotonMas from '../components/BotonMas.vue'
import DibujoSeccion from '../components/DibujoSeccion.vue'
import EstadoVacio from '../components/EstadoVacio.vue'
import type { AccionMas } from '../utils/botonMas'

const store = usePartidasStore()
const golf = useGolfStore()
const mas: AccionMas[] = [{ texto: 'Añadir un campo', icono: 'mapa', a: { name: 'golf-campo', query: { vuelve: 'campos' } } }]

const buscado = ref('')
const vivos = computed(() => {
  const palabras = sinAcentos(buscado.value).split(/\s+/).filter(Boolean)
  return store.camposVivos.filter(c => palabras.every(p => sinAcentos(c.nombre).includes(p)))
})
const retirados = computed(() => store.datos.campos.filter(c => c.retirado))
const repetidos = computed(() => repetidosDe(store.datos.campos))

const autoria = (c: Campo) => autoriaDe(c, store.apodo)
const greensDe = (c: Campo) => Object.keys(c.greens ?? {}).filter(n => Number(n) <= c.hoyos.length).length
const puedeRetirar = (c: Campo) => golf.esAdmin || (!!golf.identidad && c.creadoPor === golf.identidad.id)
</script>

<template>
  <header class="g-cabecera">
    <h1 class="g-titulo"><DibujoSeccion cual="campos" /> Campos</h1>
  </header>
  <p class="g-ayuda">Cada campo se da de alta una vez y lo usamos todos: si alguien lo corrige, cambia para el grupo entero.</p>

  <input
    v-if="store.camposVivos.length > 6" v-model="buscado" class="g-control buscar" type="search" placeholder="Buscar campo"
    aria-label="Buscar entre los campos" autocomplete="off"
  />

  <ul v-if="vivos.length" class="lista">
    <li v-for="c in vivos" :key="c.id" class="g-tarjeta">
      <RouterLink :to="{ name: 'golf-campo', params: { id: c.id } }">
        <strong>{{ c.nombre }}</strong>
        <span class="datos">{{ c.hoyos.length }} hoyos · par {{ sumaPar(c.hoyos) }} · greens {{ greensDe(c) }} de {{ c.hoyos.length }}{{ c.lat == null ? ' · sin situar' : '' }}</span>
        <small v-if="autoria(c)">{{ autoria(c) }}</small>
        <small v-if="repetidos[c.id]" class="repetido">
          <IconoLinea nombre="ojo" :lado="16" /> Puede estar repetido con «{{ repetidos[c.id]!.map(x => x.nombre).join('», «') }}»
        </small>
      </RouterLink>
    </li>
  </ul>
  <p v-else-if="buscado.trim()" class="g-ayuda">Ninguno se llama así.</p>
  <EstadoVacio v-else dibujo="campos">Aún no hay campos. Busca el primero: de casi todos los de España sale la tarjeta rellena.</EstadoVacio>

  <template v-if="retirados.length">
    <h2 class="g-rotulo">Retirados</h2>
    <p class="g-ayuda">Estaban repetidos o se dieron de alta por error. No se ofrecen al empezar una partida; las ya jugadas siguen igual.</p>
    <ul class="g-tarjeta retirados">
      <li v-for="c in retirados" :key="c.id">
        <span><strong>{{ c.nombre }}</strong><small>{{ c.hoyos.length }} hoyos · par {{ sumaPar(c.hoyos) }}</small></span>
        <button v-if="puedeRetirar(c)" type="button" class="g-enlace" @click="store.retirarCampo(c.id, false)">Recuperar</button>
      </li>
    </ul>
  </template>
  <BotonMas :acciones="mas" />
</template>

<style scoped>
.g-cabecera .g-boton { flex: none; width: auto; min-height: 44px; padding: 0 16px; text-decoration: none; }
.buscar { margin-top: 12px; }
.lista { display: grid; gap: 10px; margin-top: 14px; list-style: none; }
/* El relleno lo pone el enlace, para que se toque la tarjeta entera */
.lista li { padding: 0; overflow: hidden; }
.lista a { display: block; padding: 14px 16px; color: inherit; text-decoration: none; }
.lista a:active { background: var(--g-rocio); }
.lista strong { display: block; font-family: var(--g-titular); font-size: 20px; line-height: 1.15; overflow-wrap: anywhere; }
.datos { display: block; margin-top: 2px; color: var(--g-tinta-suave); font-size: 15px; }
.lista small { display: block; margin-top: 6px; color: var(--g-tinta-suave); font-size: 14px; }
.lista .repetido { display: flex; align-items: flex-start; gap: 6px; color: var(--g-error); font-weight: 600; }
.repetido svg { flex: none; margin-top: 2px; }
.retirados { margin-top: 8px; padding: 4px 16px; list-style: none; }
.retirados li { display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 6px 0; }
.retirados li + li { border-top: 1px solid var(--g-linea); }
.retirados span { flex: 1; min-width: 0; }
.retirados strong { display: block; overflow-wrap: anywhere; }
.retirados small { color: var(--g-tinta-suave); font-size: 14px; }
</style>
