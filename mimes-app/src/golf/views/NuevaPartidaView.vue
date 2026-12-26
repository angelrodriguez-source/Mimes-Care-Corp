<script setup lang="ts">
/**
 * NuevaPartidaView.vue — Campo, jugadores, juegos y a jugar. Sale ya rellena
 * con lo de la ultima vez (o con una plantilla): lo normal es solo repasar.
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { cargarCatalogo } from '../services/catalogoCampos'
import { pedirUbicacion, ubicacionPermitida } from '../services/ubicacion'
import { escribirDistancia, masCercanos, sinAcentos, type CampoCatalogo } from '../logica/cercania'
import { juegosDe } from '../logica/motor/catalogo'
import { ajustarJuegos, ajustesHeredados, ajustesPara, borradorDe, comprobarJuegos, montarPartida, type Alta } from '../logica/partida'
import { plantillasQueCaben } from '../logica/perfil'
import { handicapDeCampo, recorridoDe } from '../logica/puntuacion'
import { decimal, escribirIndice, hoy, leerIndice, leerNumero } from '../logica/texto'
import type { Ajustes, Campo, Juego, Plantilla, Punto } from '../logica/tipos'
import EditorAjustes from '../components/EditorAjustes.vue'
import ElegirRitmo from '../components/ElegirRitmo.vue'
import EditorJuegos from '../components/EditorJuegos.vue'
import FichaJugador from '../components/FichaJugador.vue'
import IconoLinea from '../components/IconoLinea.vue'

const MAX_JUGADORES = 12
const MAX_PLANTILLAS = 6

const route = useRoute()
const router = useRouter()
const golf = useGolfStore()
const store = usePartidasStore()
void store.sincronizar() // por si acaban de anadir un jugador o un campo

const miId = golf.identidad?.id
const plantillas = computed(() => golf.identidad?.perfil?.plantillas ?? [])
const plantilla = plantillas.value.find(p => p.id === route.query.plantilla)
const anterior = store.partidas.find(p => p.jugadores.some(j => j.id === miId)) ?? store.partidas[0]
const existe = (id: unknown) => store.datos.campos.some(c => c.id === id)

// ---------- Campo y recorrido ----------

const campoId = ref([route.query.campo, plantilla?.campoId, anterior?.campoId, store.datos.campos[0]?.id].find(existe) as string | undefined ?? '')
const campo = computed(() => store.datos.campos.find(c => c.id === campoId.value))
const deNueve = computed(() => campo.value?.hoyos.length === 9)

const [desdeInicial, cuantosInicial] = (plantilla?.recorrido ?? '').split(':').map(Number)
const desde = ref(desdeInicial || 1)
const cuantos = ref(cuantosInicial || 18)
const aMedida = ref(false)

const atajos = computed(() => (deNueve.value
  ? [{ texto: '9 hoyos', desde: 1, cuantos: 9 }, { texto: '18, dos vueltas', desde: 1, cuantos: 18 }]
  : [{ texto: '18 hoyos', desde: 1, cuantos: 18 }, { texto: 'Ida', desde: 1, cuantos: 9 }, { texto: 'Vuelta', desde: 10, cuantos: 9 }]))
const atajo = computed(() => (aMedida.value ? undefined : atajos.value.find(a => a.desde === desde.value && a.cuantos === cuantos.value)))
function ponerRecorrido(d: number, c: number) {
  aMedida.value = false
  desde.value = d
  cuantos.value = c
}
// ---------- El campo de al lado ----------

const CERCA_M = 4000
type Cerca = { nuestro: Campo; metros: number } | { publico: CampoCatalogo; metros: number }
const cerca = ref<Cerca | null>(null)
const mirando = ref(false)
const avisoCerca = ref('')
// Si se llego pidiendo un campo o una plantilla, la ubicacion informa pero no cambia lo elegido
const campoPedido = Boolean(route.query.campo || plantilla)

async function mirarCerca(preguntando: boolean) {
  if (!preguntando && !(await ubicacionPermitida())) return
  mirando.value = true
  avisoCerca.value = ''
  const alEmpezar = campoId.value
  const aqui = await pedirUbicacion()
  mirando.value = false
  if (!aqui) {
    if (preguntando) avisoCerca.value = 'No se ha podido saber dónde estás. Mira que el navegador tenga permiso de ubicación.'
    return
  }
  const nuestro = campoAMano(aqui) ?? await campoPublico(aqui, preguntando)
  if (!nuestro) return
  cerca.value = nuestro
  // Si mientras tanto han elegido otro a mano, manda lo elegido
  if (preguntando || (!campoPedido && campoId.value === alEmpezar)) campoId.value = nuestro.nuestro.id
}
/** El campo del grupo que esta al lado, si lo hay */
function campoAMano(aqui: Punto) {
  const [c] = masCercanos(store.datos.campos, aqui, c => (c.lat != null && c.lon != null ? [c.lat, c.lon] : null))
  return c && c.metros <= CERCA_M ? { nuestro: c.x, metros: c.metros } : null
}
/** El del catalogo que esta al lado: si el grupo ya lo tenia sin situar, lo situa y lo devuelve */
async function campoPublico(aqui: Punto, preguntando: boolean) {
  const [c] = masCercanos(await cargarCatalogo(), aqui, c => [c.lat, c.lon])
  if (!c || c.metros > CERCA_M) {
    if (preguntando) avisoCerca.value = 'No hay ningún campo conocido a menos de 4 km.'
    return null
  }
  const mismo = store.datos.campos.find(x => x.lat == null && sinAcentos(x.nombre) === sinAcentos(c.x.n))
  if (!mismo) {
    cerca.value = { publico: c.x, metros: c.metros }
    return null
  }
  const situado = { ...mismo, lat: c.x.lat, lon: c.x.lon }
  store.guardarCampo(situado)
  return { nuestro: situado, metros: c.metros }
}
onMounted(() => mirarCerca(false))

// Al cambiar de campo, lo elegido puede no existir en el nuevo
watch(campo, (c) => {
  if (!c) return
  const tope = c.hoyos.length === 9 ? 18 : c.hoyos.length
  if (cuantos.value > tope || (!atajo.value && !aMedida.value)) ponerRecorrido(1, c.hoyos.length === 9 ? 9 : tope)
}, { immediate: true })

const LARGOS = computed(() => [6, 9, 12, 18].filter(n => n <= (deNueve.value ? 18 : campo.value?.hoyos.length ?? 18)))
const salidas = computed(() => (deNueve.value && cuantos.value > 9 ? [1] : campo.value?.hoyos.map(h => h.n) ?? []))
const hoyos = computed(() => (campo.value ? recorridoDe(campo.value, salidas.value.includes(desde.value) ? desde.value : 1, cuantos.value) : []))

// ---------- Jugadores ----------

interface FichaAlta { indice: string; barra: string; aMano: number | null }
const fichas = reactive<Record<string, FichaAlta>>({})
const elegidos = ref<string[]>([])
const editando = ref<string | null>(null)
const activos = computed(() => store.datos.jugadores.filter(j => j.activo))

function alternar(id: string) {
  if (elegidos.value.includes(id)) {
    elegidos.value = elegidos.value.filter(x => x !== id)
    return
  }
  if (elegidos.value.length >= MAX_JUGADORES) return
  const jugador = store.datos.jugadores.find(j => j.id === id)
  fichas[id] ??= {
    indice: escribirIndice(jugador?.indice),
    barra: anterior?.jugadores.find(j => j.id === id)?.barra ?? jugador?.perfil?.barra ?? '',
    aMano: null,
  }
  elegidos.value = [...elegidos.value, id]
}
// La primera vez el movil aun esta descargando la lista de jugadores
watch(activos, () => {
  if (elegidos.value.length) return
  const propuestos = plantilla?.jugadores ?? anterior?.jugadores.map(j => j.id) ?? [miId]
  propuestos.filter(id => activos.value.some(j => j.id === id)).forEach(id => alternar(id!))
}, { immediate: true })

const barraDe = (id: string) => {
  const barras = campo.value?.barras ?? []
  return barras.find(b => b.nombre === fichas[id]?.barra) ?? barras[0]
}
const indiceDe = (id: string) => {
  const n = leerIndice(fichas[id]?.indice ?? '')
  return n != null && (n < -10 || n > 54) ? undefined : n
}
// Sin indice no hay cuenta que hacer: empieza en 0 y se pone a mano
const calculado = (id: string) => {
  const indice = indiceDe(id)
  return indice == null ? 0 : handicapDeCampo(indice, barraDe(id), campo.value?.hoyos ?? [], hoyos.value.length)
}
const altas = computed<Alta[]>(() => elegidos.value.map(id => ({
  id, indice: indiceDe(id) ?? null, barra: barraDe(id)?.nombre ?? null, hcpCampo: fichas[id]?.aMano ?? calculado(id),
})))
const resumenDe = (a: Alta) => [
  a.indice === null ? 'Sin índice' : `Índice ${escribirIndice(a.indice)}`, a.barra,
  a.hcpCampo ? `hándicap de campo ${decimal(a.hcpCampo)}` : 'sin golpes de ventaja',
].filter(Boolean).join(' · ')

function ponerAMano(id: string, texto: string) {
  const n = leerNumero(texto)
  fichas[id]!.aMano = n == null || Math.abs(n - calculado(id)) < 0.05 ? null : Math.min(72, Math.max(-20, n))
}
function adelantar(id: string) {
  const i = elegidos.value.indexOf(id)
  if (i < 1) return
  const orden = [...elegidos.value]
  ;[orden[i - 1], orden[i]] = [orden[i]!, orden[i - 1]!]
  elegidos.value = orden
}

const invitado = ref('')
const errorInvitado = ref(false)
watch(invitado, () => { errorInvitado.value = false })
function anadirInvitado() {
  if (!invitado.value.trim()) return
  // Si ya hay un invitado con ese nombre es ese: no se vuelve a crear
  const creado = store.crearInvitado(invitado.value)
  errorInvitado.value = !creado
  if (!creado) return
  if (!elegidos.value.includes(creado.id)) alternar(creado.id)
  invitado.value = ''
}

// ---------- Juegos y ajustes ----------

const POR_DEFECTO: Juego[] = [{ id: 'j1', formato: 'stableford' }]
const juegos = ref<Juego[]>(JSON.parse(JSON.stringify(plantilla?.juegos ?? (anterior ? juegosDe(anterior) : POR_DEFECTO))))
// De la anterior se hereda como era, no si estaba en pausa ni su plazo
const ajustes = ref<Ajustes>(JSON.parse(JSON.stringify(ajustesHeredados(plantilla?.ajustes ?? anterior?.ajustes))))
const conHcp = () => altas.value.map(a => ({ id: a.id, hcp: a.hcpCampo }))
// Cambia quien juega: los juegos se adaptan (y los equipos se rehacen si hace falta)
watch(elegidos, (_ahora, antes) => { juegos.value = ajustarJuegos(juegos.value, antes ?? [], conHcp()) }, { immediate: true })

const fecha = ref(hoy())
const ligas = computed(() => store.datos.ligas.filter(l => l.activa))
const ligaId = ref(ligas.value.find(l => l.id === anterior?.ligaId)?.id ?? '')

const nueva = computed(() => (campo.value && juegos.value.length ? montarPartida({
  campo: campo.value, hoyos: hoyos.value, fecha: fecha.value || hoy(), ligaId: ligaId.value || null,
  altas: altas.value, juegos: juegos.value, ajustes: ajustes.value,
}) : null))
// Sin juegos aun, el editor trabaja sobre un Stableford de mentira para saber quien juega
const borrador = computed(() => (campo.value ? borradorDe(nueva.value ?? montarPartida({
  campo: campo.value, hoyos: hoyos.value, fecha: fecha.value, ligaId: null, altas: altas.value, juegos: POR_DEFECTO, ajustes: ajustes.value,
})) : null))

// ---------- Plantilla y empezar ----------

const guardarComo = ref('')
function guardarPlantilla() {
  const nombre = guardarComo.value.trim()
  if (!nombre) return
  const suya: Plantilla = {
    id: crypto.randomUUID(), nombre, campoId: campoId.value || null, recorrido: `${desde.value}:${cuantos.value}`,
    jugadores: elegidos.value, juegos: juegos.value, ajustes: ajustesHeredados(ajustesPara(ajustes.value, hoyos.value)),
  }
  const resto = plantillas.value.filter(p => p.nombre.toLowerCase() !== nombre.toLowerCase())
  const perfil = golf.identidad?.perfil
  store.guardarPerfil({ perfil: { ...perfil, plantillas: plantillasQueCaben(perfil, [suya, ...resto].slice(0, MAX_PLANTILLAS)) } })
}

const error = ref('')
// Un segundo toque mientras se abre la partida no crea otra
let empezando = false
function empezar() {
  if (empezando) return
  if (!campo.value) return void (error.value = 'Elige un campo.')
  if (!elegidos.value.length) return void (error.value = 'Elige al menos un jugador.')
  const malo = elegidos.value.find(id => indiceDe(id) === undefined)
  if (malo) return void (error.value = `Revisa el índice de ${store.apodo(malo)}: un número hasta 54, o con + delante si es mejor que 0.`)
  const fallo = comprobarJuegos(juegos.value, elegidos.value)
  if (fallo || !nueva.value) return void (error.value = fallo ?? 'Elige al menos un juego.')

  empezando = true
  guardarPlantilla()
  const id = store.crearPartida(nueva.value)
  void router.replace({ name: 'golf-partida', params: { id } })
}
</script>

<template>
  <header class="g-cabecera">
    <RouterLink :to="{ name: 'golf-inicio' }" class="g-icono atras" aria-label="Volver al inicio"><IconoLinea nombre="atras" /></RouterLink>
    <h1 class="g-titulo">Nueva partida</h1>
  </header>
  <p v-if="plantilla" class="g-ayuda">Con la plantilla «{{ plantilla.nombre }}».</p>
  <p v-else-if="anterior" class="g-ayuda">Sale como la última vez. Cambia solo lo que haga falta.</p>

  <form @submit.prevent="empezar">
    <h2 class="g-rotulo">Dónde</h2>
    <div v-if="store.datos.campos.length" class="g-tarjeta">
      <select v-model="campoId" class="g-control campo" aria-label="Campo">
        <option v-for="c in store.datos.campos" :key="c.id" :value="c.id">{{ c.nombre }}</option>
      </select>
      <template v-if="campo">
        <div class="g-opciones justas" role="group" aria-label="Recorrido">
          <button v-for="a in atajos" :key="a.texto" type="button" :aria-pressed="atajo === a" @click="ponerRecorrido(a.desde, a.cuantos)">{{ a.texto }}</button>
          <button type="button" :aria-pressed="!atajo" @click="aMedida = true">A medida</button>
        </div>
        <div v-if="!atajo" class="medida">
          <div role="group" aria-label="Cuántos hoyos">
            <span>Hoyos</span>
            <div class="g-opciones">
              <button v-for="n in LARGOS" :key="n" type="button" :aria-pressed="cuantos === n" @click="cuantos = n">{{ n }}</button>
            </div>
          </div>
          <label v-if="salidas.length > 1">
            Se sale por el
            <select v-model.number="desde" class="g-control">
              <option v-for="n in salidas" :key="n" :value="n">Hoyo {{ n }}</option>
            </select>
          </label>
        </div>
        <p class="g-ayuda recorrido">{{ hoyos.length }} hoyos: del {{ hoyos[0]?.n }} al {{ hoyos.at(-1)?.n }}.</p>
      </template>
      <p v-if="cerca && 'nuestro' in cerca" class="cerca">
        <IconoLinea nombre="ubicacion" :lado="18" />
        <span v-if="cerca.nuestro.id === campoId">Estás aquí.</span>
        <span v-else>Estás en {{ cerca.nuestro.nombre }}. <button type="button" class="g-enlace" @click="campoId = cerca.nuestro.id">Jugar ahí</button></span>
      </p>
      <p v-else-if="cerca" class="cerca">
        <IconoLinea nombre="ubicacion" :lado="18" />
        <span>
          Estás a {{ escribirDistancia(cerca.metros) }} de {{ cerca.publico.n }}, que aún no tenéis.
          <RouterLink :to="{ name: 'golf-campo', query: { sitio: `${cerca.publico.lat},${cerca.publico.lon}` } }" class="g-enlace">Añadirlo</RouterLink>
        </span>
      </p>
      <p v-if="avisoCerca" class="g-ayuda" role="status">{{ avisoCerca }}</p>
      <div class="enlaces">
        <button v-if="!cerca" type="button" class="g-enlace" :disabled="mirando" @click="mirarCerca(true)">
          <IconoLinea nombre="ubicacion" :lado="18" /> {{ mirando ? 'Buscando…' : 'El más cercano' }}
        </button>
        <RouterLink :to="{ name: 'golf-campo' }" class="g-enlace">Añadir otro campo</RouterLink>
      </div>
    </div>
    <div v-else class="g-tarjeta">
      <p>Primero hace falta un campo. Se copia una vez de la tarjeta y queda para todos.</p>
      <RouterLink :to="{ name: 'golf-campo' }" class="g-boton primero">Añadir campo</RouterLink>
    </div>

    <h2 class="g-rotulo">Quién juega <span>{{ elegidos.length }}</span></h2>
    <div class="grupo" role="group" aria-label="Jugadores">
      <button v-for="j in activos" :key="j.id" type="button" class="g-chip" :aria-pressed="elegidos.includes(j.id)" @click="alternar(j.id)">
        <FichaJugador :ids="j.id" :lado="28" /> {{ j.apodo }}
      </button>
    </div>
    <div class="invitado">
      <input v-model="invitado" class="g-control" maxlength="30" placeholder="Viene alguien más: su nombre" autocomplete="off" aria-label="Nombre del invitado" @keydown.enter.prevent="anadirInvitado" />
      <button type="button" class="g-boton claro bajo" @click="anadirInvitado">Añadir</button>
    </div>
    <p v-if="errorInvitado" class="g-error" role="alert">Ya hay un jugador con ese nombre. Elígelo de la lista o añade una inicial.</p>
    <ol v-if="altas.length" class="g-tarjeta altas">
      <li v-for="(a, i) in altas" :key="a.id">
        <button type="button" class="alta" :aria-expanded="editando === a.id" @click="editando = editando === a.id ? null : a.id">
          <FichaJugador :ids="a.id" />
          <span class="g-crece"><strong>{{ store.apodo(a.id) }}</strong><small>{{ resumenDe(a) }}</small></span>
          <IconoLinea :nombre="editando === a.id ? 'abajo' : 'lapiz'" :lado="20" />
        </button>
        <div v-if="editando === a.id && fichas[a.id]" class="detalle">
          <label>Índice<input v-model="fichas[a.id]!.indice" class="g-control" inputmode="decimal" placeholder="Sin índice" autocomplete="off" /></label>
          <label v-if="campo?.barras.length">
            Barras
            <select class="g-control" :value="barraDe(a.id)?.nombre" @change="fichas[a.id]!.barra = ($event.target as HTMLSelectElement).value">
              <option v-for="b in campo.barras" :key="b.nombre">{{ b.nombre }}</option>
            </select>
          </label>
          <label>
            Hándicap de campo
            <input class="g-control" inputmode="decimal" autocomplete="off" :value="decimal(a.hcpCampo)" @change="ponerAMano(a.id, ($event.target as HTMLInputElement).value)" />
          </label>
          <p class="g-ayuda">
            {{ fichas[a.id]!.aMano === null ? 'Calculado con el índice y las barras.' : 'Puesto a mano.' }}
            <button v-if="fichas[a.id]!.aMano !== null" type="button" class="g-enlace" @click="fichas[a.id]!.aMano = null">Volver al cálculo</button>
            <button v-if="i > 0" type="button" class="g-enlace" @click="adelantar(a.id)">Que salga antes</button>
          </p>
        </div>
      </li>
    </ol>

    <template v-if="borrador">
      <h2 class="g-rotulo">Cómo se juega</h2>
      <div class="g-tarjeta"><ElegirRitmo v-model="ajustes" /></div>

      <h2 class="g-rotulo" data-guia="juegos">A qué jugamos</h2>
      <EditorJuegos v-model="juegos" :partida="borrador" />

      <details class="mas">
        <summary><IconoLinea nombre="ajustes" :lado="20" /> Más opciones</summary>
        <label v-if="ligas.length" class="g-dato">
          Cuenta para la liga
          <select v-model="ligaId" class="g-control">
            <option value="">Ninguna</option>
            <option v-for="l in ligas" :key="l.id" :value="l.id">{{ l.nombre }}</option>
          </select>
        </label>
        <label class="g-dato">Fecha<input v-model="fecha" class="g-control" type="date" /></label>
        <EditorAjustes v-model="ajustes" :hoyos="hoyos" />
        <label class="g-dato">
          Guardar como plantilla
          <input v-model="guardarComo" class="g-control" maxlength="30" placeholder="Por ejemplo: Los sábados" autocomplete="off" />
        </label>
        <p class="g-ayuda">Con un nombre, esta combinación queda en tu inicio para la próxima vez.</p>
      </details>
    </template>

    <p v-if="error" class="g-error" role="alert">{{ error }}</p>
    <div class="empezar">
      <button class="g-boton fuerte ancho" :disabled="!campo"><IconoLinea nombre="bandera" /> Empezar</button>
    </div>
  </form>
</template>

<style scoped>
.g-cabecera { justify-content: flex-start; margin-left: -10px; }
.g-rotulo span { color: var(--g-bosque); }
.g-tarjeta { padding: 14px; }
.campo { margin: 0 0 8px; font-size: 19px; font-weight: 600; }
.medida { display: grid; gap: 10px; margin-top: 12px; }
.medida span, .medida label { font-weight: 600; }
.recorrido { margin: 8px 0 0; }
.justas button { flex: 1 1 auto; padding: 0 8px; white-space: nowrap; }
.primero { margin-top: 14px; }
.cerca { display: flex; gap: 8px; margin-top: 10px; padding: 10px 12px; border-radius: 12px; background: var(--g-rocio); color: var(--g-bosque); font-weight: 600; }
.cerca svg { flex: none; margin-top: 3px; }
.cerca .g-enlace { min-height: 0; }
.enlaces { display: flex; flex-wrap: wrap; gap: 4px 22px; margin-top: 4px; }
.enlaces .g-enlace { display: inline-flex; align-items: center; gap: 6px; }

.grupo { display: flex; flex-wrap: wrap; gap: 8px; }
.grupo .g-chip { min-height: 44px; padding: 0 14px 0 6px; border: 1.5px solid var(--g-borde); background: #fff; color: var(--g-tinta); font-size: 17px; cursor: pointer; }
.grupo .g-chip[aria-pressed='true'] { border-color: var(--g-bosque); background: var(--g-bosque); color: #fff; }
.invitado { display: flex; gap: 8px; margin-top: 10px; }
.invitado .g-control { margin: 0; }
.invitado .g-boton { min-height: 50px; }

.altas { margin-top: 12px; padding: 4px 14px; list-style: none; }
.altas li + li { border-top: 1px solid var(--g-linea); }
.alta { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 64px; padding: 8px 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
.alta strong { display: block; font-size: 19px; font-weight: 600; overflow-wrap: anywhere; }
.alta small { display: block; color: var(--g-tinta-suave); font-size: 15px; }
.alta > svg { flex: none; color: var(--g-tinta-suave); }
.detalle { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 12px; padding: 0 0 14px; font-size: 15px; font-weight: 600; }
.detalle .g-control { font-size: 17px; }
.detalle p { grid-column: 1 / -1; font-weight: 400; }
.detalle .g-enlace { min-height: 36px; margin-left: 10px; }

.mas { margin-top: 18px; padding: 0 14px 14px; border: 1px solid var(--g-linea); border-radius: var(--g-radio); background: var(--g-tarjeta); }
.mas summary { display: flex; align-items: center; gap: 8px; min-height: 54px; font-weight: 600; cursor: pointer; }
.mas:not([open]) { padding-bottom: 0; }

.empezar { position: sticky; bottom: calc(10px + env(safe-area-inset-bottom)); z-index: 2; margin-top: 22px; }
</style>
