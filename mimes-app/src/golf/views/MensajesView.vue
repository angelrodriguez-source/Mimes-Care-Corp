<script setup lang="ts">
/**
 * MensajesView.vue — Una conversacion: el chat de la peña (lo ve todo el
 * grupo, aunque un mensaje vaya para uno) o los privados con un jugador.
 */
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { useMensajesStore } from '../stores/mensajesStore'
import { usePartidasStore } from '../stores/partidasStore'
import { explicarFallo } from '../services/golfService'
import { LARGO_MENSAJE, PENA, deHilo, horaDe, limpiarTexto, nombreDeDia, porDias, type Mensaje } from '../logica/mensajes'
import { CLASES, titularPique, type Clase, type Frase } from '../logica/piques'
import { fechaCorta, hoy } from '../logica/texto'
import { EN_EJEMPLO } from '../guia/modo'
import ElegirFrase from '../components/ElegirFrase.vue'
import FichaJugador from '../components/FichaJugador.vue'
import HojaInferior from '../components/HojaInferior.vue'
import IconoLinea from '../components/IconoLinea.vue'

const route = useRoute()
const router = useRouter()
const golf = useGolfStore()
const store = usePartidasStore()
const mensajes = useMensajesStore()

const yo = computed(() => golf.identidad?.id ?? '')
// Fija mientras dure la pantalla (cada conversacion monta la suya): al salir, la
// ruta ya es otra y no debe darse por leida una conversacion que no se esta viendo
const hilo = (route.params.hilo as string | undefined) || PENA
const esPena = hilo === PENA
/** Con quien se puede hablar: los que tienen cuenta y siguen de alta */
const otros = computed(() => store.datos.jugadores.filter(j => j.activo && !j.invitado && j.id !== yo.value))
const puedeRecibir = computed(() => esPena || otros.value.some(j => j.id === hilo))

const lista = computed(() => deHilo(mensajes.todos, yo.value, hilo))
const dias = computed(() => porDias(lista.value))

// ---------- Escribir ----------

const texto = ref('')
/** En la peña: a quien va (o a todos). En un privado, siempre al otro */
const para = ref<string | null>(null)
/** En la peña, con destinatario: que solo lo vea esa persona */
const soloEl = ref(false)
/** En un privado: que lo vea toda la peña */
const aLaVista = ref(false)
const limpio = computed(() => limpiarTexto(texto.value))
const error = ref('')
/** Por que el servidor no ha querido un mensaje */
const RECHAZOS: Record<string, string> = {
  GF002: 'Ese jugador ya no puede recibir mensajes.',
  GF009: 'Has escrito demasiados mensajes hoy. Reinténtalo mañana.',
  22023: 'El servidor no admite este mensaje.',
}
const motivo = (codigo: string | undefined) => RECHAZOS[codigo ?? ''] ?? explicarFallo(codigo)

/** A quien va lo que se escribe, y si solo lo ve esa persona */
const destino = computed(() => (esPena ? para.value : hilo))
const privado = computed(() => (esPena ? soloEl.value && !!para.value : !aLaVista.value))

// Sin destinatario no hay «solo lo ve…»: que no se quede marcado sin verse
watch(para, (a) => { if (!a) soloEl.value = false })

/** Lo manda y, si cae en otra conversacion, se va alli, que es donde se ve */
function mandar(escrito: string, a: string | null, soloParaEl: boolean, pique?: { clase: Clase; emoji: string }) {
  const donde = soloParaEl && a ? a : PENA
  mensajes.enviar(escrito, a, soloParaEl, pique)
  if (donde !== hilo) void router.replace({ name: 'golf-mensajes', params: donde === PENA ? {} : { hilo: donde } })
}
function enviar() {
  if (!limpio.value) return
  mandar(limpio.value, destino.value, privado.value)
  texto.value = ''
}

// ---------- Insultar o halagar ----------

/** Eligiendo frase de esta clase */
const pique = ref<Clase | null>(null)
const eligiendo = computed({ get: () => pique.value !== null, set: (si) => { if (!si) pique.value = null } })
/** En la peña, a quien va: se elige en la hoja, sin tocar el «Para» de lo que se esta escribiendo */
const aQuien = ref<string | null>(null)
const victima = computed(() => (esPena ? aQuien.value : hilo))
/** En la peña lo ve la peña; en un privado, quien vea esa conversacion */
const piquePrivado = computed(() => !esPena && !aLaVista.value)
function elegirPique(clase: Clase) {
  aQuien.value = para.value
  pique.value = clase
}
function soltar(frase: Frase) {
  if (!pique.value || !victima.value) return
  mandar(frase.texto, victima.value, piquePrivado.value, { clase: pique.value, emoji: frase.emoji })
  pique.value = null
}

/** Se llega desde cualquier pantalla: se vuelve a la que era, o a la peña si se entro directo */
const volver = () => (window.history.state?.back ? router.back() : void router.replace({ name: 'golf-jugadores' }))

async function borrar(m: Mensaje) {
  if (!mensajes.esPendiente(m.id) && !confirm('¿Borramos este mensaje? Desaparece para todos.')) return
  const f = await mensajes.borrar(m.id)
  error.value = f ? `No se ha podido borrar. ${f.codigo === 'GF003' ? 'Solo lo borra quien lo escribió.' : explicarFallo(f.codigo)}` : ''
}
const puedeBorrar = (m: Mensaje) => m.de === yo.value || (golf.esAdmin && !m.privado)

// ---------- Leer ----------

/** Verla es leerla: la marca avanza mientras la conversacion esta delante */
const leer = () => { if (!document.hidden) mensajes.leer(hilo) }
// Al entrar o al llegar uno nuevo, abajo; al pedir los anteriores, no se mueve
watch(() => lista.value.at(-1)?.id, () => {
  leer()
  void nextTick(() => window.scrollTo({ top: document.documentElement.scrollHeight }))
}, { immediate: true })

/** Con menos que estos en el movil se mira si la conversacion tiene mas atras */
const POCOS = 20
/** Para pedir los ultimos de una conversacion de la que no hay nada en el movil */
const SIEMPRE = '9999-01-01T00:00:00Z'
const pidiendo = ref(false)
async function anteriores() {
  if (pidiendo.value) return
  pidiendo.value = true
  await mensajes.anteriores(hilo, lista.value.find(m => !mensajes.esPendiente(m.id))?.en ?? SIEMPRE)
  pidiendo.value = false
}

// Con la conversacion abierta se mira a menudo si han escrito
const CADA_MS = 12000
let reloj: ReturnType<typeof setInterval>
const mirar = () => { if (!document.hidden) void mensajes.alDia().then(leer) }
onMounted(() => {
  mirar()
  // En el movil solo esta lo ultimo de cada conversacion: si es poco, se completa al abrirla
  if (lista.value.length < POCOS && !mensajes.enteros[hilo]) void anteriores()
  reloj = setInterval(mirar, CADA_MS)
  document.addEventListener('visibilitychange', mirar)
})
onUnmounted(() => {
  clearInterval(reloj)
  document.removeEventListener('visibilitychange', mirar)
})
</script>

<template>
  <div class="conversacion">
    <header class="cabeza">
      <button type="button" class="g-icono" aria-label="Volver" @click="volver"><IconoLinea nombre="atras" /></button>
      <FichaJugador v-if="!esPena" :ids="hilo" :lado="40" />
      <div>
        <h1 class="g-titulo">{{ esPena ? 'Chat de la peña' : store.apodo(hilo) }}</h1>
        <p class="g-ayuda">{{ esPena ? 'Lo ve todo el grupo.' : `Solo lo veis ${store.apodo(hilo)} y tú.` }}</p>
      </div>
    </header>

    <button v-if="lista.length && !mensajes.enteros[hilo]" type="button" class="g-enlace antes" :disabled="pidiendo" @click="anteriores">
      {{ pidiendo ? 'Cargando…' : 'Ver anteriores' }}
    </button>

    <p v-if="!lista.length" class="g-ayuda vacio">
      {{ esPena ? 'Aún no ha escrito nadie. Estrena el chat: queda para todos.' : `Aún no os habéis escrito. Lo que pongas aquí solo lo verá ${store.apodo(hilo)}.` }}
    </p>
    <ol v-else class="hilo" aria-label="Mensajes">
      <template v-for="d in dias" :key="d.dia">
        <li class="dia"><span>{{ nombreDeDia(d.dia, hoy(), fechaCorta) }}</span></li>
        <li v-for="m in d.mensajes" :key="m.id" class="mensaje" :class="[m.clase, { mio: m.de === yo, 'para-mi': m.para === yo && !m.privado }]">
          <FichaJugador v-if="m.de !== yo && esPena" :ids="m.de" :lado="32" />
          <div class="globo">
            <template v-if="m.clase && m.para">
              <p class="quien"><strong>{{ titularPique(m.clase, m.de, m.para, yo, store.apodo) }}</strong></p>
              <p class="pique"><span class="emoji" aria-hidden="true">{{ m.emoji }}</span> <span class="texto">{{ m.texto }}</span></p>
            </template>
            <template v-else>
              <p v-if="(m.de !== yo && esPena) || (m.para && !m.privado)" class="quien">
                <strong v-if="m.de !== yo && esPena">{{ store.apodo(m.de) }}</strong>
                <span v-if="m.para && !m.privado" class="g-chip" :class="{ aviso: m.para === yo }">Para {{ m.para === yo ? 'ti' : store.apodo(m.para) }}</span>
              </p>
              <p class="texto">{{ m.texto }}</p>
            </template>
            <p class="pie">
              <template v-if="mensajes.esPendiente(m.id)?.rechazo">
                <span class="mal">No se ha enviado. {{ motivo(mensajes.esPendiente(m.id)?.rechazo) }}</span>
                <button type="button" class="g-enlace" @click="mensajes.reintentar(m.id)">Reintentar</button>
              </template>
              <span v-else-if="mensajes.esPendiente(m.id)"><IconoLinea nombre="nube" :lado="14" /> Esperando cobertura</span>
              <time v-else :datetime="m.en">{{ horaDe(m.en) }}</time>
              <button v-if="puedeBorrar(m)" type="button" class="g-enlace" :aria-label="`Borrar el mensaje «${m.texto.slice(0, 30)}»`" @click="borrar(m)">Borrar</button>
            </p>
          </div>
        </li>
      </template>
    </ol>
    <p v-if="error" class="g-error" role="alert">{{ error }}</p>

    <form v-if="puedeRecibir" class="escribir" @submit.prevent="enviar">
      <div class="destino">
        <template v-if="esPena">
          <label>Para
            <select v-model="para" class="g-control">
              <option :value="null">Toda la peña</option>
              <option v-for="j in otros" :key="j.id" :value="j.id">{{ j.apodo }}</option>
            </select>
          </label>
          <label v-if="para" class="casilla"><input v-model="soloEl" type="checkbox" /> Solo lo ve {{ store.apodo(para) }}</label>
        </template>
        <label v-else class="casilla"><input v-model="aLaVista" type="checkbox" /> Que lo vea toda la peña</label>
      </div>
      <div class="caja">
        <textarea
          v-model="texto" class="g-control" rows="2" :maxlength="LARGO_MENSAJE" placeholder="Escribe un mensaje" aria-label="Mensaje"
          @keydown.enter.exact.prevent="enviar"
        />
        <button class="g-boton bajo" :disabled="!limpio">Enviar</button>
      </div>
      <div class="piques" :class="{ 'con-guia': EN_EJEMPLO }">
        <button v-for="(c, nombre) in CLASES" :key="nombre" type="button" class="g-chip" @click="elegirPique(nombre)"><span aria-hidden="true">{{ c.emoji }}</span> {{ c.verbo }}</button>
      </div>
    </form>
    <p v-else class="g-ayuda">{{ store.apodo(hilo) }} ya no puede recibir mensajes.</p>

    <HojaInferior v-model="eligiendo" :titulo="pique ? `${CLASES[pique].verbo}${victima ? ` a ${store.apodo(victima)}` : ''}` : ''">
      <template v-if="pique">
        <label v-if="esPena" class="a-quien">¿A quién?
          <select v-model="aQuien" class="g-control">
            <option :value="null" disabled>Elige a alguien</option>
            <option v-for="j in otros" :key="j.id" :value="j.id">{{ j.apodo }}</option>
          </select>
        </label>
        <p v-if="victima" class="g-ayuda donde">{{ piquePrivado ? `Solo lo verá ${store.apodo(victima)}.` : 'Lo verá toda la peña.' }}</p>
        <ElegirFrase v-if="victima" :clase="pique" @elegida="soltar" />
      </template>
    </HojaInferior>
  </div>
</template>

<style scoped>
/* Ocupa la pantalla: con pocos mensajes, la caja de escribir sigue abajo */
.conversacion { display: flex; flex-direction: column; min-height: calc(100dvh - 50px - env(safe-area-inset-top) - env(safe-area-inset-bottom)); }
.cabeza { display: flex; align-items: center; gap: 12px; }
.cabeza .g-titulo { font-size: 28px; }
.cabeza .g-ayuda { margin: 0; font-size: 14px; }
.antes { display: block; margin: 12px auto 0; }
.vacio { margin-top: 28px; text-align: center; }

.hilo { display: flex; flex-direction: column; gap: 8px; margin: 16px 0 12px; list-style: none; }
.dia { margin: 10px 0 2px; text-align: center; }
.dia span { padding: 3px 12px; border: 2px solid var(--g-trazo); border-radius: 999px; background: var(--g-sol-claro); font-size: 13px; font-weight: 600; }
.mensaje { display: flex; align-items: flex-end; gap: 8px; max-width: 88%; }
.mensaje.mio { align-self: flex-end; }
/* Bocadillos con contorno: los de otros en blanco, los mios en cesped claro */
.globo { min-width: 0; padding: 9px 13px 7px; border: 2px solid var(--g-trazo); border-radius: 18px 18px 18px 4px; background: var(--g-tarjeta); box-shadow: var(--g-sombra-baja); }
.mio .globo { border-radius: 18px 18px 4px; background: var(--g-rocio); }
.para-mi .globo { border-color: var(--g-bandera); border-width: 3px; }
/* Un pique se ve de lejos: el emoticono grande y su color, como una pegatina */
.insulto .globo { background: var(--g-bandera-clara); rotate: -1deg; }
.halago .globo { background: var(--g-sol-claro); rotate: 1deg; }
.pique { display: flex; align-items: center; gap: 10px; }
.pique .emoji { flex: none; font-size: 34px; line-height: 1.1; }
.pique .texto { font-weight: 600; }
.quien { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 2px; font-size: 14px; }
.quien strong { color: var(--g-bosque); }
.texto { overflow-wrap: anywhere; white-space: pre-wrap; }
.pie { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-top: 3px; color: var(--g-tinta-suave); font-size: 12.5px; }
.pie .g-enlace { min-height: 0; padding: 2px 0; font-size: 12.5px; }
.pie span { display: inline-flex; align-items: center; gap: 4px; }
.mal { color: var(--g-error); }

.escribir {
  position: sticky;
  bottom: 0;
  margin: auto -20px calc(-28px - env(safe-area-inset-bottom));
  padding: 10px 20px calc(12px + env(safe-area-inset-bottom));
  border-top: var(--g-grosor) solid var(--g-trazo);
  background: var(--g-papel);
}
.destino { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; margin-bottom: 8px; font-size: 15px; }
.destino label { display: flex; align-items: center; gap: 8px; }
.destino select { width: auto; min-height: 40px; margin: 0; padding: 0 10px; font-size: 15px; }
.casilla input { width: 20px; height: 20px; accent-color: var(--g-bosque); }
.caja { display: flex; align-items: flex-end; gap: 8px; }
.caja textarea { flex: 1; min-width: 0; min-height: 52px; max-height: 140px; margin: 0; padding: 10px 12px; font-size: 16px; resize: none; }
.caja .g-boton { flex: none; }
.piques { display: flex; gap: 8px; margin-top: 8px; }
/* En el recorrido de ejemplo, sitio para su pastilla, que cae justo aqui */
.piques.con-guia { margin-bottom: 52px; }
.piques .g-chip { min-height: 36px; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.a-quien { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; font-weight: 600; }
.a-quien select { flex: 1; margin: 0; }
.donde { margin-bottom: 10px; }
</style>
