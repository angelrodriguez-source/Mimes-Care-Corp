<script setup lang="ts">
/**
 * MuroPena.vue — El muro de la peña: lo ultimo que se ha colgado, de lo mas nuevo
 * a lo mas viejo. Publicaciones (una foto con su texto, cuando sea) y las fotos
 * de las partidas; a todo se le puede dar «me gusta».
 */
import { computed, onMounted, ref } from 'vue'
import { useGolfStore } from '../stores/golfStore'
import { LARGO_PUBLICACION, useMomentosStore, type Pendiente } from '../stores/momentosStore'
import { usePartidasStore } from '../stores/partidasStore'
import { explicarFallo } from '../services/golfService'
import { cuandoFue } from '../logica/mensajes'
import { fechaCorta, hoy } from '../logica/texto'
import type { Momento } from '../logica/tipos'
import { FOTO_MOMENTO, FOTO_MURO, urlDeImagen } from '../utils/imagen'
import ElegirFoto from './ElegirFoto.vue'
import FichaJugador from './FichaJugador.vue'
import HojaInferior from './HojaInferior.vue'
import IconoLinea from './IconoLinea.vue'
import EstadoVacio from './EstadoVacio.vue'
import VisorMomento from './VisorMomento.vue'

const golf = useGolfStore()
const store = usePartidasStore()
const momentos = useMomentosStore()

const RECHAZOS: Record<string, string> = {
  GF008: 'El servidor no admite esta foto.',
  GF009: 'No caben más publicaciones: hay un tope de veinte al día y otro de espacio. Prueba más tarde o quita alguna antigua.',
}

const abierto = ref<Momento | Pendiente | null>(null)
const pidiendo = ref(false)
const error = ref('')

onMounted(() => void momentos.cargar())
async function mas() {
  pidiendo.value = true
  await momentos.masAntiguos()
  pidiendo.value = false
}

const esPendiente = (m: Momento | Pendiente) => momentos.pendientes.some(p => p.id === m.id)
const rechazoDe = (m: Momento | Pendiente) => ('rechazo' in m && m.rechazo ? RECHAZOS[m.rechazo] ?? `No ha subido (código ${m.rechazo}).` : '')
/** «Hoy 10:32 · El Robledal · hoyo 7» */
const pie = (m: Momento | Pendiente) => [cuandoFue(m.en, hoy(), fechaCorta), m.campo, m.hoyo ? `hoyo ${m.hoyo}` : ''].filter(Boolean).join(' · ')
/** El texto no va aqui: se lee justo debajo */
const descrita = (m: Momento | Pendiente) => `Ver la foto de ${store.apodo(m.autor)}${m.campo ? ` en ${m.campo}` : ''}`

async function gustar(m: Momento | Pendiente) {
  const fallo = await momentos.gustar(m.id)
  error.value = fallo ? (fallo.codigo === 'GF002' ? 'Esa foto ya no está.' : `No se ha guardado tu «me gusta». ${explicarFallo(fallo.codigo)}`) : ''
}

// ---------- Publicar ----------

const nueva = ref<{ imagen: string; mini: string; texto: string } | null>(null)
const hojaAbierta = computed({ get: () => !!nueva.value, set: (abierta) => { if (!abierta) nueva.value = null } })
function elegida([imagen, mini]: string[]) {
  error.value = ''
  nueva.value = { imagen: imagen!, mini: mini!, texto: '' }
}
function publicar() {
  const n = nueva.value
  if (!n) return
  void momentos.publicar(n.texto, n.imagen, n.mini)
  nueva.value = null
}
const selector = ref<InstanceType<typeof ElegirFoto>>()
// Para el (+) de la pantalla: publicar empieza por elegir la foto
defineExpose({ elegirFoto: () => selector.value?.abrir() })
</script>

<template>
  <div class="cabeza">
    <h2 class="g-rotulo">Muro</h2>
    <ElegirFoto v-if="golf.identidad" ref="selector" :medidas="[FOTO_MOMENTO, FOTO_MURO]" nombre="Publicar una foto en el muro" @lista="elegida" @fallo="error = $event">
      <span class="g-boton claro bajo"><IconoLinea nombre="camara" :lado="18" /> Publicar</span>
    </ElegirFoto>
  </div>
  <p v-if="error" class="g-error" role="alert">{{ error }}</p>
  <EstadoVacio v-if="!momentos.muro.length" dibujo="pena">Aún no hay nada en el muro. Publica una foto con su texto: la ve toda la peña. Las fotos de las partidas salen aquí también.</EstadoVacio>

  <ul v-else class="muro" aria-label="Muro de la peña">
    <li v-for="m in momentos.muro" :key="m.id" class="g-tarjeta" :class="{ espera: esPendiente(m) }">
      <header>
        <FichaJugador :ids="m.autor" :lado="40" />
        <p><strong>{{ store.apodo(m.autor) }}</strong><small>{{ pie(m) }}</small></p>
        <span v-if="esPendiente(m) && !rechazoDe(m)" class="nube" role="img" aria-label="Sube en cuanto haya cobertura"><IconoLinea nombre="nube" :lado="18" /></span>
      </header>
      <button type="button" class="foto" :aria-label="descrita(m)" @click="abierto = m"><img :src="urlDeImagen(m.mini)" alt="" loading="lazy" /></button>
      <p v-if="m.texto" class="texto">{{ m.texto }}</p>
      <p v-if="rechazoDe(m)" class="g-error pega">{{ rechazoDe(m) }} <button class="g-enlace" @click="momentos.reintentar(m.id)">Reintentar</button> <button class="g-enlace" @click="momentos.borrar(m.id)">Quitar</button></p>
      <footer v-else-if="!esPendiente(m)">
        <button type="button" class="gusta" :class="{ si: m.meGusta }" :aria-pressed="!!m.meGusta" :aria-label="m.gustan ? `Me gusta, ${m.gustan}` : 'Me gusta'" @click="gustar(m)">
          <IconoLinea nombre="corazon" :lado="22" /> <span v-if="m.gustan" aria-hidden="true">{{ m.gustan }}</span>
        </button>
      </footer>
    </li>
  </ul>
  <button v-if="momentos.hayMasAntiguo" class="g-enlace mas" :disabled="pidiendo" @click="mas">{{ pidiendo ? 'Buscando…' : 'Ver más antiguo' }}</button>

  <HojaInferior v-model="hojaAbierta" titulo="Publicar en el muro">
    <form v-if="nueva" class="nueva" @submit.prevent="publicar">
      <img :src="urlDeImagen(nueva.mini)" alt="La foto elegida" />
      <label class="g-dato">Texto<textarea v-model="nueva.texto" class="g-control" rows="3" :maxlength="LARGO_PUBLICACION" placeholder="Opcional: cuéntalo" /></label>
      <p class="g-ayuda">Lo ve toda la peña. Sin cobertura, sube sola en cuanto la haya.</p>
      <button class="g-boton fuerte ancho"><IconoLinea nombre="hecho" /> Publicar</button>
    </form>
  </HojaInferior>

  <VisorMomento :momento="abierto" con-partida @cerrar="abierto = null" />
</template>

<style scoped>
.cabeza { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin: 30px 0 10px; }
.cabeza .g-rotulo { margin: 0; }

.muro { display: grid; gap: 14px; list-style: none; }
.muro li { padding: 0; overflow: hidden; }
.muro header { display: flex; align-items: center; gap: 10px; padding: 12px 14px; }
.muro header p { flex: 1; min-width: 0; }
.muro header strong { display: block; font-family: var(--g-titular); font-size: 18px; line-height: 1.2; }
.muro header small { display: block; color: var(--g-tinta-suave); font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nube { flex: none; color: var(--g-tinta-suave); }
.foto { display: block; width: 100%; padding: 0; border: solid var(--g-trazo); border-width: 2px 0; background: var(--g-rocio); cursor: pointer; }
.foto img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; }
.espera .foto img { opacity: 0.7; }
.texto { padding: 12px 14px 0; font-size: 17px; line-height: 1.35; overflow-wrap: anywhere; white-space: pre-line; }
.pega { padding: 10px 14px 12px; }
.muro footer { padding: 4px 6px 6px; }
.texto + .pega { padding-top: 8px; }
.gusta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 48px;
  min-height: 48px;
  padding: 0 8px;
  border: 0;
  border-radius: 12px;
  background: none;
  color: var(--g-tinta-suave);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.gusta.si { color: var(--g-bandera); }
.gusta.si :deep(path) { fill: currentColor; }
.gusta :deep(svg) { transition: transform 0.2s cubic-bezier(0.3, 1.8, 0.5, 1); }
.gusta:active :deep(svg) { transform: scale(1.35); }
.gusta.si :deep(svg) { animation: latido 0.4s cubic-bezier(0.3, 1.8, 0.5, 1); }
@keyframes latido { 0% { scale: 0.6; } 60% { scale: 1.3; } }
.mas { margin-top: 10px; }

.nueva img { display: block; width: 168px; height: 168px; margin: 0 auto 4px; border: var(--g-grosor) solid var(--g-trazo); border-radius: 18px; object-fit: cover; }
.nueva .g-boton { margin-top: 14px; }
</style>
