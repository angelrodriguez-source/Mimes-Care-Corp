<script setup lang="ts">
/** RetosView.vue — Retos de la peña y personales, con cómo va cada uno, e insignias. */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { clasificarReto, estadoDe, insigniasDe, tipoDe, TIPOS_RETO } from '../logica/retos'
import { fechaCorta, hoy } from '../logica/texto'
import type { Reto } from '../logica/tipos'
import FichaJugador from '../components/FichaJugador.vue'
import IconoLinea from '../components/IconoLinea.vue'
import BotonMas from '../components/BotonMas.vue'
import DibujoSeccion from '../components/DibujoSeccion.vue'
import EstadoVacio from '../components/EstadoVacio.vue'
import { traerALaVista, type AccionMas } from '../utils/botonMas'

const router = useRouter()
const golf = useGolfStore()
const store = usePartidasStore()
const yo = computed(() => golf.identidad?.id ?? '')

const ESTADOS = { por_empezar: 'Por empezar', en_marcha: '', acabado: 'Acabado' }
const ORDEN = ['en_marcha', 'por_empezar', 'acabado']
const activos = computed(() => store.datos.jugadores.filter(j => j.activo).map(j => j.id))

const retos = computed(() => store.datos.retos.map((r) => {
  const tipo = tipoDe(r.tipo)
  const puestos = clasificarReto(r, r.personal ? [yo.value] : activos.value, store.partidas)
  const mio = puestos.find(p => p.id === yo.value) ?? { id: yo.value, valor: 0, avance: 0, conseguido: false }
  const estado = estadoDe(r, hoy())
  return {
    ...r, tipo, puestos, mio, estado,
    plazo: r.hasta ? `Hasta el ${fechaCorta(r.hasta)}` : `Desde el ${fechaCorta(r.desde)}`,
    // Lo cambia quien lo creo, o el admin
    mioDeVerdad: r.creadoPor === yo.value || golf.esAdmin,
  }
}).sort((a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado) || Number(a.personal) - Number(b.personal)))

const insignias = computed(() => insigniasDe(yo.value, store.partidas))
const logradas = computed(() => insignias.value.filter(i => i.cuando).length)

// ---------- Alta ----------

const finDeAno = () => `${hoy().slice(0, 4)}-12-31`
const nuevo = () => ({ tipo: TIPOS_RETO[0]!.id, meta: TIPOS_RETO[0]!.metas[1]!, nombre: '', desde: hoy(), hasta: finDeAno(), personal: false })
const ficha = ref<ReturnType<typeof nuevo> | null>(null)
const formulario = ref<HTMLElement>()
function abrirNuevo() {
  ficha.value = nuevo()
  traerALaVista(() => formulario.value)
}
const mas = computed<AccionMas[]>(() => (ficha.value ? [] : [{ texto: 'Nuevo reto', icono: 'diana', hacer: abrirNuevo }]))
const tipoElegido = computed(() => tipoDe(ficha.value?.tipo ?? ''))
const propuesto = computed(() => (ficha.value ? tipoElegido.value.cuanto(ficha.value.meta) : ''))
const error = ref('')

function elegirTipo(id: string) {
  if (!ficha.value) return
  ficha.value.tipo = id
  ficha.value.meta = tipoDe(id).metas[1]!
}

function guardar() {
  const f = ficha.value
  if (!f) return
  const meta = Math.round(Number(f.meta))
  if (!(meta >= 1 && meta <= 100000)) return void (error.value = 'Pon una meta: un número mayor que cero.')
  if (!f.desde) return void (error.value = 'Falta desde cuándo cuenta.')
  if (f.hasta && f.hasta < f.desde) return void (error.value = 'El reto acaba antes de empezar: revisa las fechas.')
  const nombre = (f.nombre.trim() || propuesto.value.charAt(0).toUpperCase() + propuesto.value.slice(1)).slice(0, 40)
  const reto: Reto = {
    id: crypto.randomUUID(), nombre, tipo: f.tipo, meta, desde: f.desde, hasta: f.hasta || null,
    personal: f.personal, creadoPor: yo.value,
  }
  store.guardarReto(reto)
  error.value = ''
  ficha.value = null
}

function borrar(r: Pick<Reto, 'id' | 'nombre' | 'personal'>) {
  if (confirm(`¿Borrar el reto «${r.nombre}»? ${r.personal ? '' : 'Desaparece para toda la peña.'}`)) store.borrarReto(r.id)
}
</script>

<template>
  <header class="g-cabecera">
    <h1 class="g-titulo"><DibujoSeccion cual="ligas" /> Retos</h1>
  </header>
  <div class="g-pestanas" role="group" aria-label="Competir">
    <button :aria-pressed="false" @click="router.replace({ name: 'golf-ligas' })"><IconoLinea nombre="copa" :lado="18" /> Ligas</button>
    <button aria-pressed="true"><IconoLinea nombre="diana" :lado="18" /> Retos</button>
  </div>

  <form v-if="ficha" ref="formulario" class="g-tarjeta ficha" @submit.prevent="guardar">
    <div class="g-dato primero" role="group" aria-label="Qué se cuenta">
      Qué se cuenta
      <div class="g-opciones envuelve">
        <button v-for="t in TIPOS_RETO" :key="t.id" type="button" :aria-pressed="ficha.tipo === t.id" @click="elegirTipo(t.id)">{{ t.nombre }}</button>
      </div>
      <p class="g-ayuda">{{ tipoElegido.ayuda }} <strong v-if="tipoElegido.ajustado">Iguala niveles.</strong></p>
    </div>

    <div class="g-dato" role="group" aria-label="Meta">
      Meta
      <div class="g-opciones">
        <button v-for="m in tipoElegido.metas" :key="m" type="button" :aria-pressed="ficha.meta === m" @click="ficha.meta = m">{{ m }}</button>
        <input v-model.number="ficha.meta" class="g-control otra" type="number" inputmode="numeric" min="1" max="100000" aria-label="Otra meta" />
      </div>
    </div>

    <div class="fechas">
      <label class="g-dato">Desde<input v-model="ficha.desde" class="g-control" type="date" required /></label>
      <label class="g-dato">Hasta<input v-model="ficha.hasta" class="g-control" type="date" :min="ficha.desde" /></label>
    </div>
    <p class="g-ayuda">Sin fecha de fin, el reto sigue abierto hasta que lo borres.</p>

    <div class="g-dato" role="group" aria-label="Para quién">
      Para quién
      <div class="g-opciones">
        <button type="button" :aria-pressed="!ficha.personal" @click="ficha.personal = false">Toda la peña</button>
        <button type="button" :aria-pressed="ficha.personal" @click="ficha.personal = true">Solo yo</button>
      </div>
      <p class="g-ayuda">{{ ficha.personal ? 'Un reto personal solo lo ves tú.' : 'Lo ven todos y sale quién va por delante.' }}</p>
    </div>

    <label class="g-dato">Nombre<input v-model="ficha.nombre" class="g-control" maxlength="40" autocomplete="off" :placeholder="propuesto" /></label>

    <p v-if="error" class="g-error" role="alert">{{ error }}</p>
    <div class="botones">
      <button class="g-boton">Crear reto</button>
      <button type="button" class="g-enlace" @click="ficha = null; error = ''">Cancelar</button>
    </div>
  </form>

  <ul v-if="retos.length" class="retos">
    <li v-for="r in retos" :key="r.id" class="g-tarjeta reto" :class="{ logrado: r.mio.conseguido, pasado: r.estado === 'acabado' }" :aria-label="r.nombre">
      <header>
        <h2>{{ r.nombre }}</h2>
        <button v-if="r.mioDeVerdad" class="g-icono" :aria-label="`Borrar el reto ${r.nombre}`" @click="borrar(r)"><IconoLinea nombre="papelera" :lado="20" /></button>
      </header>
      <p class="g-ayuda">
        {{ r.tipo.nombre }} · meta {{ r.meta }} · {{ r.plazo }}
        <span v-if="r.personal" class="g-chip">Personal</span>
        <span v-if="ESTADOS[r.estado]" class="g-chip aviso">{{ ESTADOS[r.estado] }}</span>
      </p>

      <div class="mio">
        <span class="carril" role="img" :aria-label="`Llevas ${r.mio.valor} de ${r.meta}`"><i :style="{ width: `${r.mio.avance * 100}%` }" /></span>
        <b>{{ r.mio.valor }}<small> / {{ r.meta }}</small></b>
      </div>
      <p class="marcha">
        <template v-if="r.mio.conseguido"><IconoLinea nombre="hecho" :lado="18" /> Conseguido</template>
        <template v-else-if="r.estado === 'acabado'">Se quedó en {{ r.tipo.cuanto(r.mio.valor) }}</template>
        <template v-else-if="r.estado === 'por_empezar'">Empieza el {{ fechaCorta(r.desde) }}</template>
        <template v-else>Te {{ r.meta - r.mio.valor === 1 ? 'falta' : 'faltan' }} {{ r.tipo.cuanto(r.meta - r.mio.valor) }}</template>
      </p>

      <ol v-if="!r.personal && r.puestos.length" class="g-lista">
        <li v-for="(p, i) in r.puestos.slice(0, 6)" :key="p.id" class="g-fila">
          <span class="g-puesto">{{ i + 1 }}</span>
          <FichaJugador :ids="p.id" :lado="34" />
          <span class="g-crece"><strong>{{ store.apodo(p.id) }}</strong></span>
          <IconoLinea v-if="p.conseguido" nombre="hecho" :lado="20" class="si" />
          <span class="g-cifra">{{ p.valor }}</span>
        </li>
      </ol>
    </li>
  </ul>
  <EstadoVacio v-else-if="!ficha" dibujo="ligas">
    Un reto es una meta entre dos fechas: diez birdies netos este verano, cinco campos distintos en el año…
    Créalo para toda la peña o solo para ti; el progreso sale solo de las partidas.
  </EstadoVacio>

  <h2 class="g-rotulo">Tus insignias <span>{{ logradas }} de {{ insignias.length }}</span></h2>
  <ul class="insignias">
    <li v-for="i in insignias" :key="i.id" :class="{ lograda: i.cuando }">
      <span class="medalla"><IconoLinea :nombre="i.cuando ? 'medalla' : 'diana'" :lado="26" /></span>
      <strong>{{ i.nombre }}</strong>
      <small>{{ i.cuando ? fechaCorta(i.cuando) : i.texto }}</small>
    </li>
  </ul>
  <p class="g-ayuda nota">Las insignias caen por lo que pasa en el campo, en partidas de verdad con cada uno jugando su bola.</p>
  <BotonMas :acciones="mas" />
</template>

<style scoped>
.g-pestanas { margin-top: 10px; }
.ficha { margin-top: 14px; }
.primero { margin-top: 0; }
.g-dato .g-ayuda { margin-top: 6px; font-weight: 400; }
.otra { flex: 1 1 80px; min-width: 0; text-align: center; }
/* minmax(0): un campo de fecha no cede por debajo de su ancho natural y sacaba la ficha de la pantalla */
.fechas { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.fechas .g-control { min-width: 0; padding-inline: 10px; }
.botones { display: flex; align-items: center; gap: 18px; margin-top: 20px; }

.retos { display: grid; gap: 12px; margin-top: 14px; list-style: none; }
.reto { padding: 14px 16px 12px; }
.reto.logrado { background: var(--g-rocio); }
.reto.pasado { opacity: 0.78; }
.reto header { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
.reto h2 { font-family: var(--g-titular); font-size: 25px; line-height: 1.1; overflow-wrap: anywhere; }
.reto header .g-icono { flex: none; margin: -8px -10px 0 0; color: var(--g-tinta-suave); }
.reto > .g-ayuda { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-top: 2px; font-size: 15px; }
.mio { display: flex; align-items: center; gap: 12px; margin-top: 12px; }
.carril { flex: 1; height: 18px; border: 2px solid var(--g-trazo); border-radius: 999px; background: var(--g-tarjeta); overflow: hidden; }
.carril i { display: block; height: 100%; border-radius: 999px; background: var(--g-sol); transition: width 0.4s; }
.logrado .carril i { background: var(--g-cesped); }
.mio b { font-family: var(--g-titular); font-size: 28px; line-height: 1; }
.mio small { color: var(--g-tinta-suave); font-size: 18px; }
.marcha { display: flex; align-items: center; gap: 6px; margin-top: 6px; font-weight: 600; }
.logrado .marcha { color: var(--g-calle); }
.reto .g-lista { margin-top: 10px; }
.si { color: var(--g-calle); }

.g-rotulo span { color: var(--g-bosque); }
.insignias { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; list-style: none; }
.insignias li { display: grid; justify-items: center; gap: 2px; padding: 12px 6px; border: 1px dashed var(--g-borde); border-radius: 14px; color: var(--g-tinta-suave); text-align: center; }
.insignias .lograda { border: 1px solid var(--g-linea); background: var(--g-tarjeta); box-shadow: var(--g-sombra); color: var(--g-tinta); }
.medalla { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 50%; background: var(--g-rocio); }
.lograda .medalla { background: var(--g-aviso); color: var(--g-bandera-tinta); }
.insignias strong { font-weight: 600; line-height: 1.15; }
.insignias small { font-size: 13px; line-height: 1.2; }
.nota { margin-top: 10px; }
@media (prefers-reduced-motion: reduce) { .carril i { transition: none; } }
</style>
