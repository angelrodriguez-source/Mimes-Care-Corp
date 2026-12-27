<script setup lang="ts">
/**
 * PanelHoyo.vue — Apuntar un hoyo para todo el grupo en una sola pantalla.
 *
 * Cada fila sale con el par propuesto: se toca + o − solo para quien no lo
 * ha hecho y "Confirmar hoyo" apunta a todos de una vez. Encima se dice que
 * hay en juego en este hoyo y, al confirmar, quien se ha llevado que.
 *
 * En una partida a distancia cada uno juega cuando puede: solo se ven (y se
 * confirman) las filas de quien se esta apuntando, que de entrada es uno mismo.
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { contextoDe, filasDe, formatoDe, juegoPrincipal, juegosDe, pideLaPartida } from '../logica/motor/catalogo'
import { loboDe } from '../logica/motor/formatos/alianzas'
import { nombreResultado } from '../logica/motor/formatos/comun'
import { lista, type ResultadoJuego } from '../logica/motor/nucleo'
import { CONCURSOS } from '../logica/motor/reparto'
import { esADistancia } from '../logica/partida'
import { describirApunte } from '../logica/texto'
import { apunteDeTiros, cogioCalle, escribirTiros, leerTiros, resumenDe, type Tiro } from '../logica/tiros'
import { claveGolpe, limpiarExtra, SIN_APUNTAR, type Apunte, type Extra, type Golpe, type Partida, type Salida } from '../logica/tipos'
import { usarAlGreen } from '../utils/alGreen'
import { palosDeLaBolsa } from '../logica/caddy'
import { usarMapaDelCampo } from '../utils/mapaDelCampo'
import AlbumMomentos from './AlbumMomentos.vue'
import CaddyVirtual from './CaddyVirtual.vue'
import ContadorGolpes from './ContadorGolpes.vue'
import DistanciaGreen from './DistanciaGreen.vue'
import FichaJugador from './FichaJugador.vue'
import GolpeAGolpe from './GolpeAGolpe.vue'
import HojaInferior from './HojaInferior.vue'
import IconoLinea from './IconoLinea.vue'
import MetrosHoyo from './MetrosHoyo.vue'

const props = defineProps<{ partida: Partida; resultados: Map<string, ResultadoJuego> }>()
const emit = defineEmits<{ terminar: [] }>()
const golf = useGolfStore()
const store = usePartidasStore()

const SALIDAS: { valor: Salida; texto: string }[] = [
  { valor: 'izquierda', texto: 'Izquierda' }, { valor: 'recta', texto: 'Calle' }, { valor: 'derecha', texto: 'Derecha' },
]
const PUTTS_PROPUESTOS = 2

const juegos = computed(() => juegosDe(props.partida))
const principal = computed(() => juegoPrincipal(props.partida))
const todas = computed(() => filasDe(props.partida))

// ---------- A distancia: a quien se apunta ----------

const aDistancia = computed(() => esADistancia(props.partida))
const miFila = computed(() => todas.value.find(f => f.miembros.includes(golf.identidad?.id ?? ''))?.id)
/** Elegidos a mano; null = lo de entrada (uno mismo, o nadie si no juega) */
const apuntoA = ref<string[] | null>(null)
const elegidas = computed(() => apuntoA.value ?? (miFila.value ? [miFila.value] : []))
function cambiarA(id: string) {
  const quedan = elegidas.value.includes(id) ? elegidas.value.filter(x => x !== id) : [...elegidas.value, id]
  apuntoA.value = quedan
}
/** Las filas que se apuntan y se confirman aqui: juntos, todas */
const filas = computed(() => (aDistancia.value ? todas.value.filter(f => elegidas.value.includes(f.id)) : todas.value))
const pide = computed(() => pideLaPartida(props.partida))
// Los golpes de ventaja que se ensenan son los del juego principal
const ctx = computed(() => contextoDe(props.partida, principal.value, store.apodo, undefined))
const conPutts = computed(() => pide.value.has('putts') || (golf.identidad?.perfil?.detalle ?? 'rapido') !== 'rapido')

const golpe = (jugador: string, hoyo: number): Golpe => props.partida.golpes[claveGolpe(jugador, hoyo)] ?? { ...SIN_APUNTAR, version: 0 }
const apuntado = (jugador: string, hoyo: number) => {
  const g = golpe(jugador, hoyo)
  return g.raya || g.golpes !== null
}
// (sin nadie a quien apuntar no hay nada hecho: [].every() diria que si)
const completo = (hoyo: number) => filas.value.length > 0 && filas.value.every(f => apuntado(f.id, hoyo))
const conConflicto = (hoyo: number) => props.partida.jugadores.some(j => golpe(j.id, hoyo).conflicto)

// ---------- Hoyo a la vista ----------

const primeroSinAcabar = () => props.partida.hoyos.findIndex(h => !completo(h.n))
const indice = ref(Math.max(0, primeroSinAcabar()))
const hoyo = computed(() => props.partida.hoyos[indice.value]!)
/** La barra desde la que se dan los metros del hoyo: la mia, o la del primero si solo apunto */
const miBarra = computed(() => (props.partida.jugadores.find(j => j.id === golf.identidad?.id) ?? props.partida.jugadores[0])?.barra ?? null)
// Quien apunta «completo» tiene la salida a mano en la fila, sin abrir el detalle
const conSalida = computed(() => golf.identidad?.perfil?.detalle === 'completo' && hoyo.value.par > 3)
// Lo que queda hasta el green: lo ensenan la linea de distancia y el caddy
const alGreen = usarAlGreen(() => props.partida.campoId, () => hoyo.value.n)
const mapa = usarMapaDelCampo(() => alGreen.campo)
const ultimo = computed(() => indice.value === props.partida.hoyos.length - 1)
const todoApuntado = computed(() => props.partida.hoyos.every(h => completo(h.n)))

const tira = ref<HTMLElement>()
// Se ha apuntado algo en esta visita al hoyo: aunque ya esten todos, falta darlo por bueno
const tocado = ref(false)
function ir(i: number) {
  indice.value = i
  tocado.value = false
  avisoTiros.value = null
  hojaDe.value = null
  void nextTick(centrar)
}
function centrar() {
  const boton = tira.value?.children[indice.value] as HTMLElement | undefined
  if (boton && tira.value) tira.value.scrollLeft = boton.offsetLeft - tira.value.clientWidth / 2 + boton.clientWidth / 2
}
onMounted(centrar)

// ---------- Filas ----------

const nombreDe = (ids: string[]) => lista(ids.map(store.apodo))

/** Lo que se ve en este hoyo: lo que se apunta, mas quien tenga aqui una duda que aclarar */
const visibles = computed(() => (aDistancia.value
  ? todas.value.filter(f => elegidas.value.includes(f.id) || !!golpe(f.id, hoyo.value.n).conflicto)
  : todas.value))
const tabla = computed(() => {
  const r = props.resultados.get(principal.value.id)
  return visibles.value.map((f) => {
    const g = golpe(f.id, hoyo.value.n)
    const recibe = ctx.value.recibe(f.id, hoyo.value)
    const total = r?.filas.find(x => x.id === f.id)
    const tiros = leerTiros(g.extra?.tiros)
    return {
      ...f, g, tiros,
      // Con golpes apuntados uno a uno y la bola aun fuera, el hoyo va a medias
      vaPor: tiros.length && g.golpes === null && !g.raya ? resumenDe(tiros).golpes : 0,
      nombre: nombreDe(f.miembros),
      clave: claveGolpe(f.id, hoyo.value.n),
      recibe,
      total: total?.puesto ? `${total.marcador}${r!.unidad === 'puntos' ? (total.marcador === '1' ? ' pt' : ' pts') : ''}` : '',
      resultado: g.raya ? 'Raya' : g.golpes !== null ? nombreResultado(g.golpes, hoyo.value.par) : '',
    }
  })
})
const enMayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)

function apuntar(jugador: string, cambios: Partial<Apunte>) {
  tocado.value = true
  store.apuntar(props.partida.id, jugador, hoyo.value.n, cambios)
}

function ponerGolpes(jugador: string, golpes: number | null) {
  const { putts } = golpe(jugador, hoyo.value.n)
  apuntar(jugador, { golpes, raya: false, putts: putts !== null && golpes !== null ? Math.min(putts, golpes) : null })
}

/** Golpe a golpe: de los tiros salen los golpes, los putts y lo demas del hoyo */
function ponerTiros(jugador: string, tiros: Tiro[]) {
  const g = golpe(jugador, hoyo.value.n)
  const antes = leerTiros(g.extra?.tiros)
  if (!tiros.length && !antes.length) return
  // El total es «a mano» si no es el que daban los golpes apuntados hasta ahora
  const deTiros = antes.length ? apunteDeTiros(antes, hoyo.value.par, g.salida).golpes : null
  const aMano = g.raya || g.golpes !== deTiros
  const extra = limpiarExtra({ ...g.extra, tiros: escribirTiros(tiros) })
  if (!tiros.length) {
    // Quitado el ultimo golpe, lo que salia de ellos se va tambien; lo puesto a mano se queda
    const salida = cogioCalle(antes) && g.salida === 'recta' ? null : g.salida
    return apuntar(jugador, aMano ? { extra } : { golpes: null, putts: null, bunker: false, penalidad: null, salida, extra })
  }
  if (aMano && !confirm('Este hoyo ya tiene su total apuntado. Al ir golpe a golpe se cuenta de nuevo. ¿Seguir?')) return
  apuntar(jugador, { ...apunteDeTiros(tiros, hoyo.value.par, g.salida), extra })
}

function ponerExtra(jugador: string, cambios: Extra) {
  apuntar(jugador, { extra: limpiarExtra({ ...golpe(jugador, hoyo.value.n).extra, ...cambios }) })
}

/** Un premio del hoyo que solo puede tener uno: se lo quita a quien lo tuviera */
function darA(jugador: string | null, tiene: (e: Extra) => boolean, poner: (e: Extra, si: boolean) => Extra) {
  const cambios: Record<string, Partial<Apunte>> = {}
  for (const j of props.partida.jugadores) {
    const g = golpe(j.id, hoyo.value.n)
    // Una fila en duda entre dos moviles espera a que alguien elija: no se resuelve de rebote
    if (g.conflicto) continue
    const extra = g.extra ?? {}
    const si = j.id === jugador
    if (tiene(extra) !== si) cambios[j.id] = { extra: limpiarExtra(poner(extra, si)) }
  }
  tocado.value = true
  store.apuntarHoyo(props.partida.id, hoyo.value.n, cambios)
}

// ---------- Lo que piden los juegos ----------

const lobo = computed(() => {
  const juego = juegos.value.find(j => j.formato === 'wolf')
  if (!juego) return null
  const c = contextoDe(props.partida, juego, store.apodo, undefined)
  if (c.jugadores.length !== 4) return null
  const quien = loboDe(c, hoyo.value)
  return {
    quien, eleccion: golpe(quien, hoyo.value.n).extra?.lobo ?? '',
    opciones: [
      ...c.jugadores.filter(id => id !== quien).map(id => ({ valor: id, texto: `Con ${store.apodo(id)}` })),
      { valor: 'solo', texto: 'Solo' }, { valor: 'ciego', texto: 'Solo, a ciegas' },
    ],
  }
})
// Hoyo en el que ya se aviso de que falta la eleccion del lobo: el segundo toque confirma igual
const avisoLobo = ref<number | null>(null)
const panelLobo = ref<HTMLElement>()
// Lo mismo con un golpe a golpe sin acabar: se avisa una vez y, si se insiste, ese jugador queda sin apuntar
const avisoTiros = ref<{ hoyo: number; quienes: string } | null>(null)
function elegirLobo(valor: string) {
  if (!lobo.value) return
  avisoLobo.value = null
  ponerExtra(lobo.value.quien, { lobo: lobo.value.eleccion === valor ? undefined : valor })
}

const BBB = [
  { clave: 'bingo', texto: 'Bingo', ayuda: 'primero en green' },
  { clave: 'bango', texto: 'Bango', ayuda: 'más cerca de la bandera' },
  { clave: 'bongo', texto: 'Bongo', ayuda: 'primero en embocar' },
] as const
const ganadorDe = (tiene: (e: Extra) => boolean) => props.partida.jugadores.find(j => tiene(golpe(j.id, hoyo.value.n).extra ?? {}))?.id ?? null

const premios = computed(() => [
  ...(pide.value.has('bbb') ? BBB.map(b => ({
    id: b.clave, texto: b.texto, ayuda: b.ayuda,
    ganador: ganadorDe(e => !!e[b.clave]),
    dar: (id: string | null) => darA(id, e => !!e[b.clave], (e, si) => ({ ...e, [b.clave]: si })),
  })) : []),
  ...(props.partida.ajustes?.concursos?.[hoyo.value.n] ?? []).map(tipo => ({
    id: tipo, texto: CONCURSOS[tipo] ?? tipo, ayuda: 'concurso de este hoyo',
    ganador: ganadorDe(e => !!e.premios?.includes(tipo)),
    dar: (id: string | null) => darA(id, e => !!e.premios?.includes(tipo),
      (e, si) => ({ ...e, premios: si ? [...(e.premios ?? []), tipo] : (e.premios ?? []).filter(p => p !== tipo) })),
  })),
])

const borrones = computed(() => {
  const juego = juegos.value.find(j => j.formato === 'borron')
  if (!juego) return null
  const maximo = Number(juego.opciones?.borrones ?? formatoDe('borron').opciones!.find(o => o.clave === 'borrones')!.defecto)
  return { quedan: (id: string) => maximo - props.partida.hoyos.filter(h => golpe(id, h.n).extra?.borron).length }
})

// ---------- Que me juego / que ha pasado ----------

const esElSiguiente = computed(() => indice.value === primeroSinAcabar())
const loHanJugadoTodos = computed(() => todas.value.every(f => apuntado(f.id, hoyo.value.n)))
const titulares = computed(() => {
  // Lo que ha pasado se sabe cuando lo han jugado todos; a distancia no hay «siguiente» comun
  const hecho = loHanJugadoTodos.value
  if (!hecho && (aDistancia.value || !esElSiguiente.value)) return []
  return juegos.value.flatMap((j) => {
    const r = props.resultados.get(j.id)
    const texto = hecho ? r?.hoyos[hoyo.value.n] : r?.siguiente
    return texto ? [{ id: j.id, nombre: formatoDe(j.formato).nombre, texto }] : []
  })
})

/** Hoyo recien confirmado: se cuenta lo que ha pasado encima del siguiente */
const recien = ref<number | null>(null)
const resumen = computed(() => {
  const n = recien.value
  if (n === null || n === hoyo.value.n) return []
  return juegos.value.flatMap((j) => {
    const texto = props.resultados.get(j.id)?.hoyos[n]
    return texto ? [{ id: j.id, nombre: formatoDe(j.formato).nombre, texto }] : []
  })
})

/** A distancia, lo que llevan en este hoyo los que no se estan apuntando aqui */
const losDemas = computed(() => (aDistancia.value ? todas.value.filter(f => !elegidas.value.includes(f.id)) : []).map((f) => {
  const g = golpe(f.id, hoyo.value.n)
  return `${nombreDe(f.miembros)} ${g.raya ? 'raya' : g.golpes ?? '—'}`
}))
// Al cambiar a quien se apunta, se va a su primer hoyo sin hacer
watch(elegidas, () => { if (aDistancia.value) ir(Math.max(0, primeroSinAcabar())) })

// ---------- Confirmar y pasar ----------

function confirmar() {
  const n = hoyo.value.n
  // (a distancia solo se le pide al lobo, o a quien le este apuntando)
  const loboAqui = lobo.value && filas.value.some(f => f.miembros.includes(lobo.value!.quien))
  if (loboAqui && !lobo.value!.eleccion && avisoLobo.value !== n) {
    avisoLobo.value = n
    return panelLobo.value?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
  // Un golpe a golpe a medias no es un resultado: ni el par ni los golpes que lleva
  const aMedias = tabla.value.filter(f => f.tiros.length && !apuntado(f.id, n) && !f.g.conflicto)
  const quienes = aMedias.map(f => f.nombre).join(', ')
  // Se avisa una vez por hoyo y por quien falta: si luego falta otro, se avisa otra vez
  if (aMedias.length && (avisoTiros.value?.hoyo !== n || avisoTiros.value.quienes !== quienes)) {
    avisoTiros.value = { hoyo: n, quienes }
    return
  }
  const cambios: Record<string, Partial<Apunte>> = {}
  for (const f of filas.value) {
    const g = golpe(f.id, n)
    if (g.conflicto || aMedias.some(m => m.id === f.id)) continue
    if (!apuntado(f.id, n)) {
      cambios[f.id] = { golpes: hoyo.value.par, raya: false, ...(pide.value.has('putts') ? { putts: PUTTS_PROPUESTOS } : {}) }
    } else if (pide.value.has('putts') && !g.raya && g.putts === null) {
      cambios[f.id] = { putts: Math.min(PUTTS_PROPUESTOS, g.golpes!) }
    }
  }
  store.apuntarHoyo(props.partida.id, n, cambios)
  recien.value = n
  // Se sigue hacia delante; a un hoyo que el grupo se dejo atras solo se vuelve al final
  const sinAcabar = props.partida.hoyos.flatMap((h, i) => (completo(h.n) ? [] : [i]))
  const siguiente = sinAcabar.find(i => i > indice.value) ?? sinAcabar[0]
  if (siguiente === undefined) return emit('terminar')
  ir(siguiente)
  window.scrollTo({ top: 0 })
}

function deshacer() {
  const n = store.deshacer(props.partida.id)
  if (n === null) return
  recien.value = null
  const i = props.partida.hoyos.findIndex(h => h.n === n)
  if (i >= 0) ir(i)
}
const hayPasos = computed(() => store.pasosDe(props.partida.id).length > 0)

// ---------- Detalle de un jugador ----------

const hojaDe = ref<string | null>(null)
/** En la hoja: el total del hoyo de una vez, o golpe a golpe */
const modoHoja = ref<'total' | 'tiros'>('total')
const quiereTiros = computed(() => golf.identidad?.perfil?.detalle === 'completo')
function abrirHoja(id: string, modo?: 'total' | 'tiros') {
  modoHoja.value = modo ?? (leerTiros(golpe(id, hoyo.value.n).extra?.tiros).length ? 'tiros' : 'total')
  hojaDe.value = id
}
const enHoja = computed(() => tabla.value.find(f => f.id === hojaDe.value))
/** Los palos que lleva cada uno, para apuntarle los golpes */
function palosDe(id: string) {
  const perfil = store.datos.jugadores.find(j => j.id === id)?.perfil
  return palosDeLaBolsa(perfil?.distancias, perfil?.palos)
}
const hojaAbierta = computed({ get: () => !!enHoja.value, set: (abierta) => { if (!abierta) hojaDe.value = null } })
const NUMEROS = Array.from({ length: 12 }, (_, i) => i + 1)
const claseDe = (golpes: number) => {
  const d = golpes - hoyo.value.par
  return d <= -2 ? 'eagle' : d === -1 ? 'birdie' : d === 1 ? 'bogey' : d >= 2 ? 'doble' : ''
}

const describir = (a: Apunte) => describirApunte(a, store.apodo)

// Otro movil ha completado el hoyo que se estaba mirando: no hay nada que confirmar
watch(() => props.partida.id, () => { indice.value = Math.max(0, primeroSinAcabar()) })
</script>

<template>
  <div ref="tira" class="tira" role="group" aria-label="Hoyos">
    <button
      v-for="(h, i) in partida.hoyos" :key="h.n" :aria-label="`Hoyo ${h.n}`" :aria-current="i === indice || undefined"
      :class="{ hecho: completo(h.n), duda: conConflicto(h.n) }" @click="ir(i)"
    >{{ h.n }}</button>
  </div>

  <section v-if="resumen.length" class="recien" aria-live="polite">
    <h2>Hoyo {{ recien }}</h2>
    <p v-for="t in resumen" :key="t.id"><strong>{{ t.nombre }}</strong> {{ t.texto }}</p>
    <button class="g-enlace" @click="deshacer"><IconoLinea nombre="deshacer" :lado="18" /> Deshacer</button>
  </section>

  <header class="hoyo">
    <h2>Hoyo {{ hoyo.n }}</h2>
    <p>Par {{ hoyo.par }}<span> · Hcp {{ hoyo.hcp }}</span><MetrosHoyo :campo-id="partida.campoId" :hoyo="hoyo.n" :barra="miBarra" /></p>
    <button v-if="hayPasos && !resumen.length" class="g-icono" aria-label="Deshacer el último cambio" @click="deshacer"><IconoLinea nombre="deshacer" /></button>
  </header>

  <DistanciaGreen v-if="partida.estado === 'en_juego'" :al-green="alGreen" />
  <AlbumMomentos :partida="partida" :hoyo="hoyo.n" puede-anadir />

  <section v-if="titulares.length" class="g-panel juego" :aria-label="loHanJugadoTodos ? 'Qué ha pasado' : 'Qué me juego'">
    <h3 class="g-rotulo">{{ loHanJugadoTodos ? 'Qué ha pasado' : 'Qué me juego' }}</h3>
    <p v-for="t in titulares" :key="t.id"><strong>{{ t.nombre }}</strong> {{ t.texto }}</p>
  </section>

  <section v-if="lobo" ref="panelLobo" class="g-tarjeta pide" :class="{ falta: avisoLobo === hoyo.n }" aria-label="Lobo">
    <h3><FichaJugador :ids="lobo.quien" :lado="28" /> Lobo: {{ store.apodo(lobo.quien) }}</h3>
    <p v-if="avisoLobo === hoyo.n" class="g-error" role="alert">Falta decir con quién va. Si lo apuntáis luego, confirma otra vez.</p>
    <div class="g-opciones envuelve">
      <button v-for="o in lobo.opciones" :key="o.valor" :aria-pressed="lobo.eleccion === o.valor" @click="elegirLobo(o.valor)">{{ o.texto }}</button>
    </div>
  </section>

  <section v-for="p in premios" :key="p.id" class="g-tarjeta pide" :aria-label="p.texto">
    <h3>{{ p.texto }} <small>{{ p.ayuda }}</small></h3>
    <div class="g-opciones envuelve">
      <button v-for="j in partida.jugadores" :key="j.id" :aria-pressed="p.ganador === j.id" @click="p.dar(p.ganador === j.id ? null : j.id)">{{ store.apodo(j.id) }}</button>
    </div>
  </section>

  <div v-if="aDistancia" class="apunto" role="group" aria-label="A quién apuntas">
    <span>{{ filas.length ? 'Apuntas a' : 'Elige a quién apuntas' }}</span>
    <button v-for="f in todas" :key="f.id" class="g-chip marca" :aria-pressed="elegidas.includes(f.id)" @click="cambiarA(f.id)">
      {{ nombreDe(f.miembros) }}{{ f.id === miFila ? ' (tú)' : '' }}
    </button>
  </div>

  <ul class="filas">
    <li v-for="f in tabla" :key="f.id" class="g-tarjeta fila" :aria-label="f.nombre">
      <div v-if="f.g.conflicto" class="conflicto" role="alert">
        <p><strong>{{ f.nombre }}</strong>: {{ f.g.conflicto.por }} apuntó otra cosa en este hoyo. ¿Cuál vale?</p>
        <div class="g-opciones">
          <button @click="store.resolver(partida.id, f.clave, false)">{{ f.g.conflicto.por }}: {{ describir(f.g.conflicto) }}</button>
          <button @click="store.resolver(partida.id, f.clave, true)">Este móvil: {{ describir(f.g) }}</button>
        </div>
      </div>

      <template v-else>
        <div class="arriba">
          <button class="quien" :aria-label="`Detalle de ${f.nombre}`" @click="abrirHoja(f.id)">
            <FichaJugador :ids="f.miembros" />
            <span>
              <strong>
                {{ f.nombre }}
                <i v-if="f.recibe" class="puntos" :aria-label="f.recibe > 0 ? `recibe ${f.recibe}` : `da ${-f.recibe}`">{{ f.recibe > 0 ? '●'.repeat(f.recibe) : '−'.repeat(-f.recibe) }}</i>
              </strong>
              <small>{{ f.vaPor ? `Va por el golpe ${f.vaPor}` : [f.total, enMayuscula(f.resultado)].filter(Boolean).join(' · ') || (f.miembros.length > 1 ? 'Detalle' : 'Ver detalle') }}</small>
            </span>
          </button>
          <ContadorGolpes
            v-if="!f.g.raya" grande propuesto :nombre="`golpes de ${f.nombre}`" :inicial="hoyo.par" :min="1" :max="30"
            :model-value="f.g.golpes" @update:model-value="ponerGolpes(f.id, $event)"
          />
          <button v-else class="raya-puesta" @click="apuntar(f.id, { raya: false })">Raya <small>quitar</small></button>
        </div>

        <div v-if="conPutts || conSalida || quiereTiros || f.tiros.length || borrones || (pide.has('salida') && f.miembros.length > 1)" class="abajo">
          <button v-if="quiereTiros || f.tiros.length" class="g-chip marca" data-guia="tiros" :aria-label="`Golpe a golpe de ${f.nombre}`" @click="abrirHoja(f.id, 'tiros')">
            <IconoLinea nombre="mas" :lado="16" /> {{ f.tiros.length ? `Golpe a golpe · ${f.tiros.length}` : 'Golpe a golpe' }}
          </button>
          <label v-if="conPutts && f.g.golpes !== null" class="mini">
            Putts
            <ContadorGolpes
              propuesto :nombre="`putts de ${f.nombre}`" :inicial="Math.min(PUTTS_PROPUESTOS, f.g.golpes)" :max="Math.min(15, f.g.golpes)"
              :model-value="f.g.putts" @update:model-value="apuntar(f.id, { putts: $event })"
            />
          </label>
          <div v-if="conSalida && f.miembros.length === 1" class="salida-de" role="group" :aria-label="`Salida de ${f.nombre}`">
            <button
              v-for="s in SALIDAS" :key="s.valor" class="g-chip marca" :aria-pressed="f.g.salida === s.valor"
              @click="apuntar(f.id, { salida: f.g.salida === s.valor ? null : s.valor })"
            >{{ s.texto }}</button>
          </div>
          <button
            v-if="borrones && apuntado(f.id, hoyo.n)" class="g-chip marca" :aria-pressed="!!f.g.extra?.borron"
            :disabled="!f.g.extra?.borron && borrones.quedan(f.id) <= 0" @click="ponerExtra(f.id, { borron: !f.g.extra?.borron })"
          >{{ f.g.extra?.borron ? 'Hoyo borrado' : `Borrar hoyo (quedan ${borrones.quedan(f.id)})` }}</button>
          <div v-if="pide.has('salida') && f.miembros.length > 1" class="salida-de">
            <span>Salida de</span>
            <button
              v-for="m in f.miembros" :key="m" class="g-chip marca" :aria-pressed="f.g.extra?.salidaDe === m"
              @click="ponerExtra(f.id, { salidaDe: f.g.extra?.salidaDe === m ? undefined : m })"
            >{{ store.apodo(m) }}</button>
          </div>
        </div>
      </template>
    </li>
  </ul>

  <div class="pasar">
    <button class="g-boton claro" :disabled="indice === 0" aria-label="Hoyo anterior" @click="ir(indice - 1)"><IconoLinea nombre="atras" /></button>
    <button v-if="!completo(hoyo.n) || tocado" class="g-boton fuerte" :disabled="!filas.length" @click="confirmar"><IconoLinea nombre="hecho" /> Confirmar hoyo</button>
    <button v-else-if="todoApuntado || ultimo" class="g-boton" @click="emit('terminar')">Ver el marcador</button>
    <button v-else class="g-boton" @click="ir(indice + 1)">Hoyo {{ partida.hoyos[indice + 1]!.n }} <IconoLinea nombre="adelante" /></button>
  </div>
  <p v-if="avisoTiros?.hoyo === hoyo.n && !completo(hoyo.n)" class="g-error nota" role="alert">
    Falta acabar el golpe a golpe de {{ avisoTiros.quienes }}, o poner su total. Si confirmas otra vez, se queda sin apuntar y el hoyo vuelve al final.
  </p>
  <p v-else-if="!completo(hoyo.n)" class="g-ayuda nota">{{ aDistancia ? 'Solo se apunta a quien ves aquí: los demás llevan su ritmo.' : 'A quien no toques se le apunta el par.' }}</p>
  <p v-if="losDemas.length" class="g-ayuda nota demas">En este hoyo: {{ losDemas.join(' · ') }}</p>

  <HojaInferior v-model="hojaAbierta" :titulo="enHoja ? `${enHoja.nombre}, hoyo ${hoyo.n}` : ''">
    <template v-if="enHoja">
      <div class="g-pestanas modo" role="group" aria-label="Cómo apuntar">
        <button :aria-pressed="modoHoja === 'total'" @click="modoHoja = 'total'">El total</button>
        <button :aria-pressed="modoHoja === 'tiros'" @click="modoHoja = 'tiros'">Golpe a golpe</button>
      </div>
    </template>
    <template v-if="enHoja && modoHoja === 'tiros'">
      <GolpeAGolpe :tiros="enHoja.tiros" :bolsa="palosDe(enHoja.id)" @cambia="ponerTiros(enHoja.id, $event)" />
      <div class="pie-hoja">
        <button class="g-enlace" @click="apuntar(enHoja.id, SIN_APUNTAR)"><IconoLinea nombre="papelera" :lado="18" /> Borrar este hoyo</button>
        <button class="g-boton bajo" @click="hojaDe = null">Listo</button>
      </div>
    </template>
    <template v-else-if="enHoja">
      <p v-if="enHoja.tiros.length" class="g-ayuda">Este hoyo tiene {{ enHoja.tiros.length }} golpes apuntados uno a uno: lo que cambies aquí manda sobre ellos.</p>
      <div class="numeros" role="group" aria-label="Golpes">
        <button
          v-for="n in NUMEROS" :key="n" :aria-pressed="enHoja.g.golpes === n" :class="claseDe(n)"
          @click="ponerGolpes(enHoja.id, n)"
        >{{ n }}<small v-if="n === hoyo.par">par</small></button>
      </div>
      <div class="g-opciones">
        <button :aria-pressed="enHoja.g.raya" @click="apuntar(enHoja.id, { golpes: null, putts: null, raya: !enHoja.g.raya })">Raya: levantó la bola</button>
      </div>

      <div v-if="enHoja.g.golpes" class="linea">
        <span>Putts</span>
        <ContadorGolpes
          :nombre="`putts de ${enHoja.nombre}`" :inicial="Math.min(PUTTS_PROPUESTOS, enHoja.g.golpes)" :max="Math.min(15, enHoja.g.golpes)"
          :model-value="enHoja.g.putts" @update:model-value="apuntar(enHoja.id, { putts: $event })"
        />
      </div>
      <div v-if="hoyo.par > 3" class="bloque">
        <span>Salida</span>
        <div class="g-opciones">
          <button
            v-for="s in SALIDAS" :key="s.valor" :aria-pressed="enHoja.g.salida === s.valor"
            @click="apuntar(enHoja.id, { salida: enHoja.g.salida === s.valor ? null : s.valor })"
          >{{ s.texto }}</button>
        </div>
      </div>
      <div class="linea">
        <span>Penalidad</span>
        <ContadorGolpes
          :nombre="`golpes de penalidad de ${enHoja.nombre}`" :max="10"
          :model-value="enHoja.g.penalidad" @update:model-value="apuntar(enHoja.id, { penalidad: $event })"
        />
      </div>
      <div class="g-opciones">
        <button :aria-pressed="enHoja.g.bunker" @click="apuntar(enHoja.id, { bunker: !enHoja.g.bunker })">Estuvo en búnker</button>
      </div>
      <div class="pie-hoja">
        <button class="g-enlace" @click="apuntar(enHoja.id, SIN_APUNTAR)"><IconoLinea nombre="papelera" :lado="18" /> Borrar este hoyo</button>
        <button class="g-boton bajo" @click="hojaDe = null">Listo</button>
      </div>
    </template>
  </HojaInferior>

  <CaddyVirtual v-if="partida.estado === 'en_juego'" :partida="partida" :hoyo="hoyo" :al-green="alGreen" :mapa="mapa" :filas="todas" :recibe="fila => ctx.recibe(fila, hoyo)" />
</template>

<style scoped>
.tira { position: relative; display: flex; gap: 6px; margin: 12px -20px 0; padding: 4px 20px 7px; overflow-x: auto; scrollbar-width: none; }
.tira::-webkit-scrollbar { display: none; }
.tira button {
  flex: none;
  width: 44px;
  height: 44px;
  border: 2px solid var(--g-borde);
  border-radius: 50%;
  background: var(--g-tarjeta);
  font-weight: 600;
  cursor: pointer;
}
.tira .hecho { background: var(--g-green); color: var(--g-tinta-fija); }
.tira .duda { border-color: var(--g-bandera); border-width: 3px; }
.tira [aria-current] { background: var(--g-elegido); box-shadow: 0 3px 0 var(--g-trazo); color: var(--g-elegido-tinta); }

.recien { margin-top: 10px; padding: 12px 16px 4px; border-left: 5px solid var(--g-bandera); border-radius: 6px 14px 14px 6px; background: var(--g-sol-claro); }
.recien h2 { font-family: var(--g-titular); font-size: 21px; line-height: 1.1; }
.recien p, .juego p { margin-top: 6px; font-size: 16px; line-height: 1.3; }
.recien strong, .juego strong { margin-right: 4px; font-weight: 600; }
.juego strong { color: var(--g-bosque); }

.hoyo { display: flex; align-items: baseline; gap: 12px; min-height: 48px; margin-top: 12px; }
.hoyo h2 { font-family: var(--g-titular); font-size: 42px; line-height: 1; }
.hoyo p { font-weight: 600; }
.hoyo p span { color: var(--g-tinta-suave); font-weight: 400; }
.hoyo .g-icono { align-self: center; margin-left: auto; }

.juego { margin-top: 8px; padding: 14px 16px 38px; }

.pide { margin-top: 10px; padding: 12px 14px; }
.pide.falta { border-color: var(--g-error); box-shadow: 0 0 0 3px rgb(180 35 24 / 14%); }
.pide .g-error { margin: 6px 0 0; }
.pide h3 { display: flex; align-items: center; gap: 8px; font-size: 17px; font-weight: 600; }
.pide h3 small { color: var(--g-tinta-suave); font-size: 14px; font-weight: 400; }

.apunto { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin-top: 14px; color: var(--g-tinta-suave); font-size: 15px; }
.filas { display: grid; gap: 8px; margin-top: 10px; list-style: none; }
.fila { padding: 10px 12px 10px 10px; }
.arriba { display: flex; align-items: center; gap: 8px; }
.quien { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; min-height: 60px; padding: 0; border: 0; background: none; text-align: left; cursor: pointer; }
.quien > span { min-width: 0; }
.quien strong { display: block; font-size: 19px; font-weight: 600; line-height: 1.15; overflow-wrap: anywhere; }
.quien small { display: block; color: var(--g-tinta-suave); font-size: 14px; }
.puntos { margin-left: 2px; color: var(--g-bandera); font-size: 11px; font-style: normal; letter-spacing: 1px; vertical-align: middle; }
.raya-puesta { min-width: 150px; height: 60px; border: var(--g-grosor) solid var(--g-trazo); border-radius: 14px; background: var(--g-elegido); color: var(--g-elegido-tinta); font-weight: 600; cursor: pointer; }
.raya-puesta small { display: block; font-size: 13px; font-weight: 400; }

.abajo { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--g-linea); }
.mini { display: flex; align-items: center; gap: 10px; margin-left: auto; color: var(--g-tinta-suave); font-size: 15px; }
.marca { min-height: 40px; border: 2px solid var(--g-borde); background: var(--g-tarjeta); color: var(--g-tinta); cursor: pointer; }
.marca[aria-pressed='true'] { background: var(--g-elegido); color: var(--g-elegido-tinta); }
.marca:disabled { opacity: 0.5; }
.salida-de { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--g-tinta-suave); font-size: 15px; }

.conflicto { padding: 4px 2px; }

.pasar {
  position: sticky;
  bottom: calc(8px + env(safe-area-inset-bottom));
  z-index: 2;
  display: grid;
  grid-template-columns: 60px 1fr;
  gap: 10px;
  margin-top: 14px;
}
/* Lo que pasa por debajo de la barra se desvanece, en vez de asomar a medias */
.pasar::before {
  content: '';
  position: absolute;
  inset: -18px -16px calc(-8px - env(safe-area-inset-bottom));
  z-index: -1;
  background: linear-gradient(to bottom, transparent, var(--g-papel) 40%);
  pointer-events: none;
}
.pasar .claro { padding: 0; background: var(--g-papel); }
/* En el primer hoyo no hay a donde volver: el hueco se queda, sin boton a medio ver */
.pasar .claro:disabled { visibility: hidden; }
.nota { margin-top: 8px; text-align: center; }
.demas { font-variant-numeric: tabular-nums; }

.numeros { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 6px 0 10px; }
.numeros button {
  position: relative;
  height: 60px;
  margin-bottom: 3px;
  border: var(--g-grosor) solid var(--g-borde);
  border-radius: 14px;
  background: var(--g-tarjeta);
  box-shadow: var(--g-sombra-baja);
  font-family: var(--g-titular);
  font-size: 28px;
  line-height: 1;
  cursor: pointer;
}
.numeros small { position: absolute; inset: auto 0 4px; font-family: 'Barlow', sans-serif; font-size: 11px; color: var(--g-tinta-suave); }
.numeros .eagle { color: var(--g-eagle); }
.numeros .birdie { color: var(--g-birdie); }
.numeros .bogey { color: var(--g-bogey); }
.numeros .doble { color: var(--g-doble); }
.numeros [aria-pressed='true'] { background: var(--g-elegido); box-shadow: 0 3px 0 var(--g-trazo); color: var(--g-elegido-tinta); }
.numeros [aria-pressed='true'] small { color: var(--g-tinta-fija); }
.linea { display: flex; justify-content: space-between; align-items: center; min-height: 56px; }
.bloque { margin: 8px 0; }
.modo { margin: 2px 0 12px; }
.pie-hoja { display: flex; justify-content: space-between; align-items: center; margin-top: 14px; }
</style>
