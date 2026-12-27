<script setup lang="ts">
/** CampoView.vue — Un campo: pares, handicaps y barras. Rellenos si se tiene su tarjeta; si no, se copian. */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePartidasStore } from '../stores/partidasStore'
import { useGolfStore } from '../stores/golfStore'
import { cargarCatalogo, cargarGreens, cargarTarjetas } from '../services/catalogoCampos'
import { pedirUbicacion } from '../services/ubicacion'
import { buscarCampos, escribirDistancia, type CampoCatalogo } from '../logica/cercania'
import { barrasDe, hoyosDe, MISMO_SITIO, nombreCon, tarjetaEn, type RecorridoTarjeta, type TarjetaCampo } from '../logica/tarjetas'
import { autoriaDe, cambiosDeGreens, greensEn, huellaDe, parecidos, type GreensCatalogo } from '../logica/campos'
import { sumaPar } from '../logica/puntuacion'
import { leerNumero } from '../logica/texto'
import type { Punto } from '../logica/tipos'
import GreensCampo from '../components/GreensCampo.vue'
import HistorialCampo from '../components/HistorialCampo.vue'
import PlanoCampo from '../components/PlanoCampo.vue'
import IconoLinea from '../components/IconoLinea.vue'

const router = useRouter()
const route = useRoute()
const store = usePartidasStore()
const golf = useGolfStore()
const id = route.params.id as string | undefined
const original = store.datos.campos.find(c => c.id === id)
/** La tarjeta tal como estaba al abrir la ficha: si no se toca, no se vuelve a subir */
const huellaAlAbrir = original && huellaDe(original)

const texto = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))

const nombre = ref(original?.nombre ?? '')
/** La tarjeta tal como se abre la pantalla: la del campo que se corrige, o en blanco */
const deOrigen = () => ({
  // Siempre 18 en memoria: pasar a 9 y volver no pierde lo escrito
  hoyos: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: original?.hoyos[i]?.par ?? 4, hcp: texto(original?.hoyos[i]?.hcp) })),
  barras: original?.barras.map(b => ({ nombre: b.nombre, valor: texto(b.valor), slope: texto(b.slope) }))
    ?? [{ nombre: 'Amarillas', valor: '', slope: '' }],
})
const hoyos = ref(deOrigen().hoyos)
const cuantos = ref(original?.hoyos.length ?? 18)
const visibles = computed(() => hoyos.value.slice(0, cuantos.value))
const barras = ref(deOrigen().barras)

const repetidos = computed(() => {
  const vistos = visibles.value.map(h => h.hcp.trim()).filter(Boolean)
  return new Set(vistos.filter((h, i) => vistos.indexOf(h) !== i))
})

// ---------- Donde esta: del catalogo publico o de donde esta el movil ----------

const sitio = ref<Punto | null>(original?.lat != null && original.lon != null ? [original.lat, original.lon] : null)
const catalogo = ref<CampoCatalogo[]>([])
const buscado = ref('')
const aqui = ref<Punto | null>(null)
const buscando = ref(false)
const avisoSitio = ref('')
const hallados = computed(() => buscarCampos(catalogo.value, buscado.value, aqui.value))
const detalleDe = (c: CampoCatalogo) => [[c.m, c.p !== c.m && c.p].filter(Boolean).join(', '), c.h && `${c.h} hoyos`, c.pp && 'pitch & putt']
  .filter(Boolean).join(' · ')

function elegir(c: CampoCatalogo) {
  nombre.value = c.n
  sitio.value = [c.lat, c.lon]
  if (!original) cuantos.value = c.h === 9 ? 9 : 18
  buscado.value = ''
  aqui.value = null
}
async function ubicar() {
  buscando.value = true
  avisoSitio.value = ''
  const punto = await pedirUbicacion()
  buscando.value = false
  if (!punto) return void (avisoSitio.value = 'No se ha podido saber dónde estás. Mira que el navegador tenga permiso de ubicación.')
  aqui.value = punto
  // Sin catalogo, o lejos de todo lo que trae: vale el sitio donde esta el movil
  if (!hallados.value.length) sitio.value = punto
}

/** El campo no esta entre los que salen: vale el sitio donde esta el movil */
function usarAqui() {
  sitio.value = aqui.value
  aqui.value = null
}

const error = ref('')

// ---------- De todos: quien lo ha tocado, y que no este dos veces ----------

/** Como esta ahora en la tienda: mientras la ficha esta abierta puede llegar un cambio de otro movil */
const vivo = computed(() => store.datos.campos.find(c => c.id === id))
const autoria = computed(() => (vivo.value ? autoriaDe(vivo.value, store.apodo) : ''))
/** Lo retira (o lo recupera) quien lo dio de alta o un administrador */
const puedeRetirar = computed(() => !!original && (golf.esAdmin || original.creadoPor === golf.identidad?.id))
const retirado = computed(() => !!vivo.value?.retirado)
/** Los de la lista que pueden ser este mismo campo */
const yaEstan = computed(() => parecidos(store.datos.campos, {
  id: original?.id, nombre: nombre.value, sitio: sitio.value,
  // Al corregir uno guardado, el mismo sitio con otros pares es otro recorrido, no un repetido
  ...(original ? { hoyos: visibles.value.map(h => ({ n: h.n, par: h.par, hcp: 0 })) } : {}),
}))

function retirar() {
  if (!original || !confirm(`«${original.nombre}» dejará de ofrecerse al empezar una partida. Las partidas ya jugadas en él no cambian, y se puede recuperar. ¿Lo retiramos?`)) return
  store.retirarCampo(original.id, true)
  void router.replace({ name: 'golf-campos' })
}

// ---------- Greens: el centro de cada uno, y los que trae el mapa ----------

const greens = ref({ ...original?.greens })
const greensMapa = ref<GreensCatalogo[]>([])
const delMapa = computed(() => greensEn(greensMapa.value, sitio.value))
const listaGreens = ref<InstanceType<typeof GreensCampo>>()
// Un campo nuevo que cambia de sitio empieza sin los greens del anterior
watch(sitio, () => { if (!original) greens.value = {} })

// ---------- La tarjeta, si se tiene la de ese sitio ----------

const tarjetas = ref<TarjetaCampo[]>([])
const hallada = computed(() => (sitio.value ? tarjetaEn(tarjetas.value, sitio.value) : undefined))
const tarjeta = computed(() => hallada.value?.x)
/** La tarjeta esta en otro punto del mapa: puede ser la del campo de al lado, y entonces solo se ofrece */
const deAlLado = computed(() => (hallada.value && hallada.value.metros > MISMO_SITIO ? escribirDistancia(hallada.value.metros) : ''))
/** El recorrido con el que se ha rellenado la pantalla */
const traido = ref<RecorridoTarjeta | null>(null)

/** Nadie ha tecleado nada todavia: rellenar no pisa el trabajo de nadie */
const escrito = () => JSON.stringify([hoyos.value, barras.value])
const alAbrir = escrito()
const intacto = () => escrito() === alAbrir

/** Rellena la pantalla con ese recorrido. No guarda: se repasa y se guarda como siempre */
function traer(t: TarjetaCampo, r: RecorridoTarjeta) {
  // El nombre solo se toca si esta vacio o es el que puso la propia tarjeta
  if (!nombre.value.trim() || [t.n, ...t.r.map(x => nombreCon(t, x))].includes(nombre.value)) nombre.value = nombreCon(t, r)
  const suyos = hoyosDe(r)
  suyos.forEach((h, i) => { hoyos.value[i] = { n: h.n, par: h.par, hcp: texto(h.hcp) } })
  cuantos.value = suyos.length
  // Sin barras en este recorrido, las de otro recorrido no se quedan; las tecleadas, si
  if (r.b.length) barras.value = barrasDe(r).map(b => ({ nombre: b.nombre, valor: texto(b.valor), slope: texto(b.slope) }))
  else if (traido.value) barras.value = deOrigen().barras
  traido.value = r
  error.value = ''
}

// Un campo nuevo y sin tocar se rellena solo con su tarjeta; en los demas casos se ofrece
watch(tarjeta, (t) => {
  // Lo que dejo la tarjeta de otro sitio no es de este campo: se va con ella
  if (traido.value) ({ hoyos: hoyos.value, barras: barras.value } = deOrigen())
  traido.value = null
  if (t && !original && !deAlLado.value && intacto()) traer(t, t.r[0]!)
})

onMounted(async () => {
  void cargarTarjetas().then(lista => (tarjetas.value = lista))
  void cargarGreens().then(lista => (greensMapa.value = lista))
  catalogo.value = await cargarCatalogo()
  // Desde «Nueva partida» se llega con el campo de al lado ya elegido
  const propuesto = catalogo.value.find(c => `${c.lat},${c.lon}` === route.query.sitio)
  if (propuesto && !original) elegir(propuesto)
})

// Un toque pasa al siguiente: 4, 5, 3 (y 6, que existe)
const SIGUIENTE: Record<number, number> = { 4: 5, 5: 3, 3: 6, 6: 4 }

function guardar() {
  if (!nombre.value.trim()) return void (error.value = 'Ponle nombre al campo.')
  const h = visibles.value.map(x => ({ n: x.n, par: x.par, hcp: Number(x.hcp) }))
  if (h.some(x => !Number.isInteger(x.hcp) || x.hcp < 1 || x.hcp > 18)) {
    return void (error.value = 'Falta algún handicap de hoyo. Son números del 1 al 18.')
  }
  if (repetidos.value.size) return void (error.value = `El handicap ${[...repetidos.value].join(', ')} está repetido.`)

  const b = barras.value.filter(x => x.nombre.trim())
    .map(x => ({ nombre: x.nombre.trim(), valor: leerNumero(x.valor), slope: leerNumero(x.slope) }))
  if (b.some(x => x.valor === undefined || (x.valor !== null && (x.valor < 20 || x.valor > 90)))) {
    return void (error.value = 'Revisa el valor de campo: suele estar entre 55 y 78.')
  }
  if (b.some(x => x.slope === undefined || (x.slope !== null && (x.slope < 55 || x.slope > 155)))) {
    return void (error.value = 'Revisa el slope: va de 55 a 155.')
  }
  if (new Set(b.map(x => x.nombre)).size < b.length) return void (error.value = 'Hay dos barras con el mismo nombre.')
  if (listaGreens.value?.conErrores) return void (error.value = 'Revisa las coordenadas de los greens.')

  const campo = {
    ...vivo.value, // lo que esta pantalla no toca, como quien lo dio de alta
    id: original?.id ?? crypto.randomUUID(),
    nombre: nombre.value.trim(),
    hoyos: h,
    barras: b.map(x => ({ nombre: x.nombre, valor: x.valor!, slope: x.slope! })),
    ...(sitio.value ? { lat: sitio.value[0], lon: sitio.value[1] } : {}),
  }
  // Sin tocar la tarjeta no se sube: si otro movil la corrigio con la ficha abierta, vale la suya
  if (huellaDe(campo) !== huellaAlAbrir) store.guardarCampo(campo)
  // Los greens suben aparte y solo los que cambian: asi no pisan los que marque otro mientras tanto
  store.ponerGreens(campo.id, cambiosDeGreens(original?.greens, greens.value))
  void router.replace(original || route.query.vuelve === 'campos' ? { name: 'golf-campos' } : { name: 'golf-nueva', query: { campo: campo.id } })
}
</script>

<template>
  <header class="g-cabecera">
    <button type="button" class="g-icono atras" aria-label="Volver" @click="router.back()"><IconoLinea nombre="atras" /></button>
    <h1 class="g-titulo">{{ original ? 'Corregir campo' : 'Nuevo campo' }}</h1>
  </header>
  <p class="g-ayuda">
    {{ original ? 'Lo que cambies aquí cambia para todo el grupo. Las partidas ya empezadas no: guardan su propia copia.' : 'Búscalo: de casi todos los de España sale la tarjeta rellena. Solo se hace una vez y lo ve todo el grupo.' }}
  </p>
  <p v-if="autoria" class="g-ayuda autoria">{{ autoria }}</p>

  <section v-if="retirado" class="g-tarjeta aviso" aria-label="Campo retirado">
    <p><strong>Campo retirado.</strong> No se ofrece al empezar una partida.</p>
    <button v-if="puedeRetirar" type="button" class="g-enlace" @click="store.retirarCampo(original!.id, false)">Recuperar</button>
  </section>
  <section v-else-if="yaEstan.length" class="g-tarjeta aviso" aria-label="Puede estar repetido" role="status">
    <p>
      <strong>{{ original ? 'Puede estar repetido' : 'Puede que ya esté en la lista' }}:</strong>
      <template v-for="(c, i) in yaEstan" :key="c.id">{{ i ? ', ' : ' ' }}<RouterLink :to="{ name: 'golf-campo', params: { id: c.id } }" class="g-enlace">{{ c.nombre }}</RouterLink></template>.
      {{ original ? 'Si es el mismo campo, conviene dejar uno solo.' : 'Si es el mismo campo, usa ese; si es otro recorrido, sigue.' }}
    </p>
  </section>

  <section class="g-tarjeta sitio" aria-label="Dónde está" data-guia="buscar-campo">
    <p v-if="sitio" class="situado">
      <IconoLinea nombre="ubicacion" :lado="20" /> <span>Situado en el mapa: la app sabrá cuándo estáis allí.</span>
      <button type="button" class="g-enlace" @click="sitio = null">Cambiar</button>
    </p>
    <template v-else>
      <h2><IconoLinea nombre="mapa" :lado="20" /> Búscalo en el mapa</h2>
      <p class="g-ayuda">Trae el nombre, dónde está y, si la tenemos, la tarjeta. Si no, se copia de la del campo.</p>
      <div class="buscar">
        <input v-if="catalogo.length" v-model="buscado" class="g-control" type="search" placeholder="Nombre o municipio" aria-label="Buscar campo" autocomplete="off" />
        <button type="button" class="g-boton claro bajo" :disabled="buscando" @click="ubicar">
          <IconoLinea nombre="ubicacion" :lado="18" /> {{ buscando ? 'Buscando…' : 'Cerca de mí' }}
        </button>
      </div>
      <p v-if="avisoSitio" class="g-error" role="alert">{{ avisoSitio }}</p>
      <ul v-if="hallados.length" class="hallados">
        <li v-for="c in hallados" :key="`${c.x.lat},${c.x.lon}`">
          <button type="button" @click="elegir(c.x)">
            <span><strong>{{ c.x.n }}</strong><small>{{ detalleDe(c.x) }}</small></span>
            <b v-if="c.metros !== null">{{ escribirDistancia(c.metros) }}</b>
          </button>
        </li>
      </ul>
      <button v-if="aqui && hallados.length" type="button" class="g-enlace ninguno" @click="usarAqui">No es ninguno: guardar el sitio donde estoy</button>
      <p v-if="!hallados.length && (buscado.trim() || aqui)" class="g-ayuda">{{ catalogo.length ? 'No aparece. Escribe el nombre abajo y listo.' : 'Guardado el sitio donde estás.' }}</p>
      <p v-if="catalogo.length" class="g-ayuda fuente">
        Campos: © colaboradores de <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>. Tu ubicación no sale del móvil.
      </p>
    </template>
  </section>

  <!-- Siempre en la pagina, para que el lector de pantalla diga lo que aparece dentro -->
  <div aria-live="polite">
    <section v-if="tarjeta" class="g-tarjeta traida" aria-label="Tarjeta del campo">
      <h2><IconoLinea nombre="tarjeta" :lado="20" /> {{ traido ? 'Tarjeta rellenada' : `Tenemos la tarjeta de ${tarjeta.n}` }}</h2>
      <p v-if="traido" class="g-ayuda">
        Es la de {{ tarjeta.n }}, sacada de lo que hay publicado en internet y no de la tarjeta del campo:
        <strong>repásala antes de guardar</strong>, sobre todo el valor y el slope.
        <template v-if="!traido.h"> El handicap de los hoyos no venía: cópialo de la tarjeta.</template>
      </p>
      <p v-else class="g-ayuda">
        <template v-if="deAlLado">Está a {{ deAlLado }} de este sitio: mira que sea el mismo campo. </template>
        Rellena los pares, los handicaps y las barras. No se guarda nada hasta que pulses «Guardar campo».
      </p>
      <div v-if="tarjeta.r.length > 1" class="g-opciones envuelve recorridos" role="group" aria-label="Recorrido">
        <button v-for="r in tarjeta.r" :key="r.n" type="button" :aria-pressed="traido === r" @click="traer(tarjeta, r)">{{ r.n }}</button>
      </div>
      <button v-else-if="!traido" type="button" class="g-boton claro bajo" @click="traer(tarjeta, tarjeta.r[0]!)">Rellenar con ella</button>
    </section>
  </div>

  <PlanoCampo :sitio="sitio" :greens="greens" :cuantos="cuantos" />

  <form @submit.prevent="guardar">
    <label class="g-dato">Nombre<input v-model="nombre" class="g-control" required maxlength="60" autocomplete="off" /></label>
    <div class="g-opciones" role="group" aria-label="Número de hoyos">
      <button v-for="n in [18, 9]" :key="n" type="button" :aria-pressed="cuantos === n" @click="cuantos = n">{{ n }} hoyos</button>
    </div>

    <h2 class="g-subtitulo">Hoyos</h2>
    <p class="g-ayuda">Toca el par para cambiarlo. El handicap es el número de dificultad que trae la tarjeta.</p>
    <div class="hoyos">
      <div v-for="h in visibles" :key="h.n" class="hoyo" role="group" :aria-label="`Hoyo ${h.n}`">
        <span class="n">{{ h.n }}</span>
        <button type="button" :aria-label="`Par ${h.par}. Cambiar`" @click="h.par = SIGUIENTE[h.par]!">Par {{ h.par }}</button>
        <input
          v-model="h.hcp" class="g-control" :class="{ repetido: repetidos.has(h.hcp.trim()) }" inputmode="numeric" maxlength="2"
          placeholder="Hcp" :aria-label="`Handicap del hoyo ${h.n}`" autocomplete="off"
        />
      </div>
    </div>
    <p class="g-ayuda">Par total: {{ sumaPar(visibles.map(h => ({ ...h, hcp: 0 }))) }}</p>

    <h2 class="g-subtitulo">Barras</h2>
    <p class="g-ayuda">El valor de campo y el slope sirven para calcular los golpes de cada uno. Si no los sabes, déjalos vacíos.</p>
    <div v-for="(b, i) in barras" :key="i" class="barra">
      <label>Barra<input v-model="b.nombre" class="g-control" maxlength="40" autocomplete="off" /></label>
      <label>Valor<input v-model="b.valor" class="g-control" inputmode="decimal" placeholder="71,2" autocomplete="off" /></label>
      <label>Slope<input v-model="b.slope" class="g-control" inputmode="numeric" placeholder="128" autocomplete="off" /></label>
    </div>
    <button type="button" class="g-enlace" @click="barras.push({ nombre: '', valor: '', slope: '' })">Añadir barra</button>

    <GreensCampo ref="listaGreens" :key="String(sitio)" v-model="greens" :cuantos="cuantos" :del-mapa="delMapa" :solos="!original" />

    <p v-if="error" class="g-error" role="alert">{{ error }}</p>
    <button class="g-boton ancho guardar">Guardar campo</button>
  </form>

  <template v-if="original">
    <HistorialCampo :campo-id="original.id" />
    <button v-if="puedeRetirar && !retirado" type="button" class="g-enlace retirar" @click="retirar">
      <IconoLinea nombre="papelera" :lado="18" /> Retirar este campo (está repetido o sobra)
    </button>
  </template>
</template>

<style scoped>
.g-cabecera { justify-content: flex-start; margin-left: -10px; }
.hoyos { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 8px 18px; margin: 12px 0; }
.hoyo { display: flex; align-items: center; gap: 6px; }
.n { width: 24px; font-family: var(--g-titular); font-size: 22px; text-align: right; }
.hoyo button { flex: none; width: 62px; height: 48px; border: 2px solid var(--g-borde); border-radius: 12px; background: var(--g-tarjeta); font-weight: 600; cursor: pointer; }
.hoyo .g-control { min-width: 0; min-height: 48px; margin: 0; padding: 0 6px; text-align: center; }
.repetido { border-color: var(--g-error); color: var(--g-error); }
.barra { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 8px; margin-top: 12px; font-size: 15px; }
.barra .g-control { padding: 0 10px; font-size: 17px; }
.guardar { margin-top: 24px; }
.autoria { margin-top: 2px; font-size: 14px; }
.aviso { display: flex; align-items: center; gap: 12px; margin-top: 12px; padding: 12px 14px; border-left: 4px solid var(--g-bandera); }
.aviso p { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.aviso .g-enlace { flex: none; }
.aviso p .g-enlace { font-weight: 600; }
.retirar { display: flex; align-items: center; gap: 8px; margin-top: 22px; color: var(--g-error); }

.sitio { margin-top: 14px; padding: 14px; }
.sitio h2 { display: flex; align-items: center; gap: 8px; font-size: 19px; font-weight: 600; }
.sitio .g-ayuda { margin-top: 4px; }
.ninguno { margin-top: 10px; }
.situado { display: flex; align-items: center; gap: 8px; color: var(--g-bosque); font-weight: 600; }
.situado span { flex: 1; }
.situado svg { flex: none; }
.buscar { display: flex; gap: 8px; margin-top: 10px; }
.buscar .g-control { flex: 1; min-width: 0; margin: 0; }
.buscar .g-boton { flex: none; min-height: 50px; white-space: nowrap; }
.buscar .g-boton:only-child { flex: 1; }
.hallados { margin-top: 8px; list-style: none; }
.hallados li + li { border-top: 1px solid var(--g-linea); }
.hallados button { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 56px; padding: 8px 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
.hallados span { flex: 1; min-width: 0; }
.hallados strong { display: block; font-weight: 600; overflow-wrap: anywhere; }
.hallados small { display: block; color: var(--g-tinta-suave); font-size: 15px; }
.hallados b { flex: none; color: var(--g-bosque); font-family: var(--g-titular); font-size: 20px; }
.fuente { font-size: 13px; }

.traida { margin-top: 12px; padding: 14px; border-left: 4px solid var(--g-bosque); }
.traida h2 { display: flex; align-items: center; gap: 8px; font-size: 19px; font-weight: 600; overflow-wrap: anywhere; }
.traida svg { flex: none; }
.traida .g-ayuda { margin-top: 4px; }
.traida .g-boton, .recorridos { margin-top: 10px; }
.fuente a { color: inherit; }
</style>
