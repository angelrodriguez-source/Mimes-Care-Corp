<script setup lang="ts">
/**
 * AlbumMomentos.vue — Las fotos de una partida. Con `hoyo`, la tira de ese
 * hoyo mientras se juega; sin el, el album entero ordenado por hoyos.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useMomentosStore, type Pendiente } from '../stores/momentosStore'
import type { Momento, Partida } from '../logica/tipos'
import { FOTO_MINI, FOTO_MOMENTO, urlDeImagen } from '../utils/imagen'
import ElegirFoto from './ElegirFoto.vue'
import HojaInferior from './HojaInferior.vue'
import IconoLinea from './IconoLinea.vue'
import VisorMomento from './VisorMomento.vue'

const props = defineProps<{ partida: Partida; hoyo?: number; puedeAnadir: boolean }>()
const momentos = useMomentosStore()

const RECHAZOS: Record<string, string> = {
  GF002: 'Esa partida ya no está en el servidor.',
  GF003: 'Solo sube fotos quien juega en la partida.',
  GF008: 'El servidor no admite esta foto.',
  GF009: 'No caben más fotos: hay que quitar alguna antes.',
}

onMounted(() => void momentos.cargar(props.partida.id))
// Otro movil ha subido o quitado una foto: lo dice la descarga de siempre
watch(() => props.partida.fotos, () => void momentos.cargar(props.partida.id))

const todos = computed(() => momentos.de(props.partida.id))
const delHoyo = computed(() => todos.value.filter(m => m.hoyo === props.hoyo))
const grupos = computed(() => {
  const porHoyo = (n: number | null) => todos.value.filter(m => m.hoyo === n)
  return [
    { titulo: 'De la partida', fotos: porHoyo(null) },
    ...props.partida.hoyos.map(h => ({ titulo: `Hoyo ${h.n}`, fotos: porHoyo(h.n) })),
  ].filter(g => g.fotos.length)
})
const esPendiente = (m: Momento | Pendiente) => momentos.pendientes.some(p => p.id === m.id)
const rechazoDe = (m: Momento | Pendiente) => ('rechazo' in m && m.rechazo ? RECHAZOS[m.rechazo] ?? `No ha subido (código ${m.rechazo}).` : '')

// ---------- Foto nueva ----------

const nueva = ref<{ imagen: string; mini: string; texto: string; hoyo: number | null } | null>(null)
const hojaAbierta = computed({ get: () => !!nueva.value, set: (abierta) => { if (!abierta) nueva.value = null } })
const error = ref('')
function elegida([imagen, mini]: string[]) {
  error.value = ''
  nueva.value = { imagen: imagen!, mini: mini!, texto: '', hoyo: props.hoyo ?? null }
}
function guardar() {
  const n = nueva.value
  if (!n) return
  void momentos.anadir(props.partida, n.hoyo, n.texto, n.imagen, n.mini)
  nueva.value = null
}

const abierto = ref<Momento | Pendiente | null>(null)
</script>

<template>
  <!-- Mientras se juega: la camara y las fotos de este hoyo -->
  <div v-if="hoyo !== undefined" class="tira" data-guia="foto-hoyo">
    <ElegirFoto v-if="puedeAnadir" :medidas="[FOTO_MOMENTO, FOTO_MINI]" :nombre="`Hacer una foto del hoyo ${hoyo}`" @lista="elegida" @fallo="error = $event">
      <span class="g-chip camara"><IconoLinea nombre="camara" :lado="18" /> Foto</span>
    </ElegirFoto>
    <button v-for="m in delHoyo" :key="m.id" class="mini" :class="{ espera: esPendiente(m) }" :aria-label="m.texto || `Foto del hoyo ${hoyo}`" @click="abierto = m">
      <img :src="urlDeImagen(m.mini)" alt="" />
    </button>
  </div>

  <!-- El album entero -->
  <template v-else>
    <div class="cabeza">
      <p class="g-ayuda">{{ todos.length ? (todos.length === 1 ? '1 foto' : `${todos.length} fotos`) : 'Aún no hay fotos de esta partida.' }}</p>
      <ElegirFoto v-if="puedeAnadir" :medidas="[FOTO_MOMENTO, FOTO_MINI]" nombre="Añadir una foto a la partida" @lista="elegida" @fallo="error = $event">
        <span class="g-boton claro bajo"><IconoLinea nombre="camara" :lado="18" /> Añadir foto</span>
      </ElegirFoto>
    </div>
    <section v-for="g in grupos" :key="g.titulo" :aria-label="g.titulo">
      <h3 class="g-rotulo">{{ g.titulo }}</h3>
      <ul class="rejilla">
        <li v-for="m in g.fotos" :key="m.id">
          <button class="mini" :class="{ espera: esPendiente(m) }" :aria-label="m.texto || `Foto, ${g.titulo}`" @click="abierto = m">
            <img :src="urlDeImagen(m.mini)" alt="" loading="lazy" />
            <span v-if="esPendiente(m)" class="nube"><IconoLinea nombre="nube" :lado="16" /></span>
          </button>
          <p v-if="rechazoDe(m)" class="g-error">{{ rechazoDe(m) }} <button class="g-enlace" @click="momentos.reintentar(m.id)">Reintentar</button> <button class="g-enlace" @click="momentos.borrar(m.id)">Quitar</button></p>
          <p v-else-if="m.texto" class="texto">{{ m.texto }}</p>
        </li>
      </ul>
    </section>
    <p v-if="momentos.pendientes.some(p => p.partida === partida.id && !p.rechazo)" class="g-ayuda nota"><IconoLinea nombre="nube" :lado="16" /> Las fotos con nube suben solas en cuanto haya cobertura.</p>
    <p v-if="!todos.length && puedeAnadir" class="g-tarjeta vacia">
      Las fotos se unen al hoyo en que se hacen y las ve toda la peña. Desde «Apuntar» hay un botón de cámara en cada hoyo.
    </p>
  </template>
  <p v-if="error" class="g-error" role="alert">{{ error }}</p>

  <HojaInferior v-model="hojaAbierta" titulo="Foto nueva">
    <form v-if="nueva" class="nueva" @submit.prevent="guardar">
      <img :src="urlDeImagen(nueva.mini)" alt="La foto elegida" />
      <label class="g-dato">Pie de foto<input v-model="nueva.texto" class="g-control" maxlength="140" placeholder="Opcional: qué ha pasado" autocomplete="off" /></label>
      <label class="g-dato">
        Dónde
        <select v-model="nueva.hoyo" class="g-control">
          <option :value="null">La partida, sin hoyo</option>
          <option v-for="h in partida.hoyos" :key="h.n" :value="h.n">Hoyo {{ h.n }}</option>
        </select>
      </label>
      <button class="g-boton fuerte ancho"><IconoLinea nombre="hecho" /> Guardar foto</button>
    </form>
  </HojaInferior>

  <VisorMomento :momento="abierto" @cerrar="abierto = null" />
</template>

<style scoped>
.tira { display: flex; align-items: center; gap: 8px; margin-top: 8px; overflow-x: auto; scrollbar-width: none; }
.tira::-webkit-scrollbar { display: none; }
.camara { min-height: 40px; border: 1.5px solid var(--g-borde); background: #fff; color: var(--g-tinta); }
.mini { position: relative; flex: none; display: block; padding: 0; border: 0; border-radius: 12px; background: var(--g-rocio); overflow: hidden; cursor: pointer; }
.mini img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; }
.tira .mini { width: 44px; height: 44px; }
.mini.espera img { opacity: 0.7; }
.nube { position: absolute; right: 6px; bottom: 6px; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: rgb(6 20 14 / 70%); color: #fff; }

.cabeza { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 14px; }
.rejilla { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; list-style: none; }
.rejilla .mini { width: 100%; }
.texto { margin-top: 4px; color: var(--g-tinta-suave); font-size: 14px; line-height: 1.25; overflow-wrap: anywhere; }
.rejilla .g-error { margin-top: 4px; font-size: 14px; }
.nota { display: flex; align-items: center; gap: 6px; margin-top: 12px; }
.vacia { margin-top: 14px; }

.nueva img { display: block; width: 132px; height: 132px; margin: 0 auto 4px; border-radius: 16px; object-fit: cover; }
.nueva .g-boton { margin-top: 18px; }
</style>
