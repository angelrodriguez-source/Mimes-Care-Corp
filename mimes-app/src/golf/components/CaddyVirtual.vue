<script setup lang="ts">
/**
 * CaddyVirtual.vue — Dentro de una partida, el boton flotante es el caddy: dice
 * lo que queda hasta el centro del green y que palo coger para el golpe que
 * viene, con las distancias que cada uno ha puesto en su perfil.
 */
import { computed, ref, watch } from 'vue'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { cargarTarjetas } from '../services/catalogoCampos'
import { aconsejar, bolsaDe, enEsteHoyo, esLaSalida, type PaloMedido } from '../logica/caddy'
import { escribirDistancia } from '../logica/cercania'
import type { MapaCampo } from '../logica/mapaHoyo'
import type { Lado } from '../logica/motor/nucleo'
import { metrosDelHoyo, type TarjetaCampo } from '../logica/tarjetas'
import { decimal } from '../logica/texto'
import { leerTiros, PALOS } from '../logica/tiros'
import { claveGolpe, type Hoyo, type Partida } from '../logica/tipos'
import type { AlGreen } from '../utils/alGreen'
import BotonFlotante from './BotonFlotante.vue'
import DibujoCaddy from './DibujoCaddy.vue'
import HojaInferior from './HojaInferior.vue'
import IconoLinea from './IconoLinea.vue'
import MapaHoyo from './MapaHoyo.vue'

const props = defineProps<{
  partida: Partida
  hoyo: Hoyo
  alGreen: AlGreen
  /** El plano del campo, si lo tiene */
  mapa: MapaCampo | null
  /** Las filas del marcador: en un juego de una bola, la pareja comparte la suya */
  filas: Lado[]
  /** Golpes que recibe una fila en este hoyo (negativo si los da) */
  recibe: (fila: string) => number
}>()
const golf = useGolfStore()
const store = usePartidasStore()

/** Mas lejos que esto del green no se esta jugando el hoyo: la cifra del GPS no sirve para elegir palo */
const FUERA_DEL_HOYO = 900
const MANO_MAX = 700
/** Lo que tiene que sobrarle a un palo para avisar de que no se le da entero */
const SE_NOTA = 15

const abierta = ref(false)
const tarjetas = ref<TarjetaCampo[]>([])
function abrir() {
  abierta.value = true
  if (!tarjetas.value.length) void cargarTarjetas().then(lista => (tarjetas.value = lista))
}

// ---------- Para quien ----------

const yo = computed(() => golf.identidad?.id ?? '')
const elegido = ref<string | null>(null)
/** De entrada aconseja a quien lleva el movil; si no juega, al primero */
const para = computed(() => {
  const ids = props.partida.jugadores.map(j => j.id)
  return [elegido.value, yo.value].find(id => id && ids.includes(id)) ?? ids[0] ?? ''
})
const participante = computed(() => props.partida.jugadores.find(j => j.id === para.value))
const bolsa = computed(() => bolsaDe(store.datos.jugadores.find(j => j.id === para.value)?.perfil?.distancias))
const nombreDe = (palo: string) => PALOS.find(p => p.id === palo)?.nombre ?? palo
const conMetros = (p: PaloMedido) => `${nombreDe(p.id)} (${p.metros} m)`

// ---------- Como lleva el hoyo ----------

const fila = computed(() => props.filas.find(f => f.miembros.includes(para.value)))
const golpe = computed(() => (fila.value ? props.partida.golpes[claveGolpe(fila.value.id, props.hoyo.n)] : undefined))
const hecho = computed(() => !!golpe.value && (golpe.value.raya || golpe.value.golpes !== null))
/** Golpes ya dados en el hoyo, si se van apuntando uno a uno */
const dados = computed(() => leerTiros(golpe.value?.extra?.tiros).length)
const largo = computed(() => metrosDelHoyo(tarjetas.value, props.alGreen.campo, participante.value?.barra, props.hoyo.n))

// ---------- Lo que queda ----------

/** Puesta a mano: manda sobre todo lo demas hasta que se borra o se cambia de hoyo */
const aMano = ref<number | ''>('')
watch(() => props.hoyo.n, () => { aMano.value = '' })
const fuera = computed(() => props.alGreen.metros !== null && props.alGreen.metros > FUERA_DEL_HOYO)

const medida = computed<{ metros: number; de: 'mano' | 'gps' | 'tarjeta' } | null>(() => {
  if (typeof aMano.value === 'number' && aMano.value >= 0 && aMano.value <= MANO_MAX) return { metros: Math.round(aMano.value), de: 'mano' }
  const gps = props.alGreen.metros
  if (gps !== null && !fuera.value) return { metros: Math.round(gps), de: 'gps' }
  // Sin nada mejor, antes de salir vale lo que dice la tarjeta que mide el hoyo
  return largo.value && !dados.value && !hecho.value ? { metros: largo.value, de: 'tarjeta' } : null
})
const DE = { mano: 'puesta a mano', gps: 'al centro del green', tarjeta: 'desde el tee, según la tarjeta' }

/** Por que no hay distancia del GPS, o que hacer para tenerla */
const sinGps = computed(() => {
  const g = props.alGreen
  if (!g.campo) return 'Esta partida no tiene un campo guardado: pon a mano lo que te queda.'
  if (g.estado === 'apagado') return 'Con tu ubicación te digo lo que queda hasta el green.'
  if (g.estado === 'buscando') return 'Buscando señal…'
  if (g.estado === 'sin-permiso') return 'No hay permiso de ubicación: dáselo a esta web en el navegador, o pon la distancia a mano.'
  if (!g.green) return `El green del hoyo ${g.numero} aún no está marcado. Al llegar, márcalo en «Distancia al green»: queda para todos.`
  if (fuera.value) return `Estás a ${escribirDistancia(g.metros!)} de este green: no parece que estés en el hoyo.`
  return ''
})

// ---------- El consejo ----------

const salida = computed(() => medida.value?.de === 'tarjeta' || esLaSalida(dados.value + (hecho.value ? 1 : 0), medida.value?.metros ?? null, largo.value, props.hoyo.par))
const consejo = computed(() => (medida.value ? aconsejar(medida.value.metros, bolsa.value.palos, salida.value) : null))
const explicacion = computed(() => {
  const c = consejo.value
  if (!c || !medida.value) return ''
  switch (c.tipo) {
    default: return ''
    case 'green': return 'Estás en el green o a su borde: a patear, o un toque corto si aún no has subido.'
    case 'corto': return `Golpe corto: ${medida.value.metros} m es menos que un ${nombreDe(c.palo)} entero (${c.hace} m). Swing a medias.`
    case 'llega':
      if (c.sobra! >= SE_NOTA) return `Con él haces ${c.hace} m: te sobran unos ${c.sobra}. No le des entero.`
      if (-c.sobra! >= SE_NOTA / 2) return `Con él haces ${c.hace} m: vas justo, a unos ${-c.sobra!} de llegar al centro.`
      return `Con él haces ${c.hace} m.`
    case 'lejos': return `De uno no llegas. Con sus ${c.hace} m te quedarán unos ${c.queda} m${c.luego ? `: ${nombreDe(c.luego)}` : ''}.`
  }
})

const notas = computed(() => {
  const lista: string[] = []
  const n = fila.value ? props.recibe(fila.value.id) : 0
  const par = props.hoyo.par
  if (n > 0) lista.push(`Recibes ${n === 1 ? 'un golpe' : `${n} golpes`} aquí: con ${par + n} haces el par neto.`)
  else if (n < 0) lista.push(`Das ${n === -1 ? 'un golpe' : `${-n} golpes`} aquí: tu par neto es ${par + n}.`)
  if (hecho.value) lista.push(golpe.value!.raya ? 'Este hoyo ya está apuntado: raya.' : `Este hoyo ya está apuntado: ${golpe.value!.golpes}.`)
  else if (dados.value) lista.push(`Llevas ${dados.value === 1 ? 'un golpe' : `${dados.value} golpes`} en el hoyo.`)
  const antes = enEsteHoyo(Object.values(store.datos.partidas), props.partida.campoId, para.value, props.hoyo.n)
  if (antes) {
    lista.push(antes.veces === 1
      ? `La otra vez que se jugó este hoyo: ${antes.mejor}.`
      : `En este hoyo, ${decimal(antes.media)} de media en ${antes.veces} vueltas. Lo mejor, ${antes.mejor}.`)
  }
  return lista
})
</script>

<template>
  <!-- La clave es el hoyo: al pasar al siguiente, el caddy saluda -->
  <BotonFlotante cual="caddy" nombre="Caddy" abre-hoja @tocar="abrir"><DibujoCaddy :key="hoyo.n" class="saluda" :lado="62" /></BotonFlotante>

  <HojaInferior v-model="abierta" titulo="Caddy">
    <p class="hoyo">Hoyo {{ hoyo.n }} · Par {{ hoyo.par }} · Hcp {{ hoyo.hcp }}<template v-if="largo"> · {{ largo }} m</template></p>
    <MapaHoyo v-if="mapa" :mapa="mapa" :hoyo="alGreen.numero" :green="alGreen.green" :aqui="alGreen.aqui" />

    <div v-if="partida.jugadores.length > 1" class="g-opciones envuelve" role="group" aria-label="Para quién es el consejo">
      <button v-for="j in partida.jugadores" :key="j.id" type="button" :aria-pressed="j.id === para" @click="elegido = j.id">{{ store.apodo(j.id) }}</button>
    </div>

    <section class="queda" aria-label="Lo que queda">
      <p v-if="medida" class="metros" aria-live="polite">
        <IconoLinea nombre="bandera" :lado="22" />
        <b>{{ medida.metros }} m</b>
        <span>{{ DE[medida.de] }}<template v-if="medida.de === 'gps' && alGreen.dudosa"> · señal floja, ± {{ alGreen.dudosa }} m</template></span>
      </p>
      <p v-if="sinGps && medida?.de !== 'mano'" class="g-ayuda">{{ sinGps }}</p>
      <button v-if="alGreen.campo && alGreen.estado === 'apagado'" type="button" class="g-boton claro bajo" @click="alGreen.encender()">
        <IconoLinea nombre="ubicacion" :lado="18" /> Usar mi ubicación
      </button>
      <label class="mano">
        A mano
        <input v-model.number="aMano" class="g-control" type="number" inputmode="numeric" min="0" :max="MANO_MAX" placeholder="metros" aria-label="Metros al green, a mano" />
      </label>
    </section>

    <!-- Lo dice el: su dibujo y, al lado, el bocadillo -->
    <div class="habla">
      <DibujoCaddy entero :lado="84" />
      <section v-if="consejo" class="bocadillo consejo" aria-label="Palo recomendado" aria-live="polite">
        <p class="g-rotulo">{{ salida ? 'Para la salida' : 'Para este golpe' }}</p>
        <h3>{{ nombreDe(consejo.palo) }}</h3>
        <p>{{ explicacion }}</p>
        <p v-if="consejo.mas || consejo.menos" class="otros">
          <span v-if="consejo.mas">Si pide más: <strong>{{ conMetros(consejo.mas) }}</strong></span>
          <span v-if="consejo.menos">Si pide menos: <strong>{{ conMetros(consejo.menos) }}</strong></span>
        </p>
      </section>
      <p v-else-if="!medida" class="bocadillo sin">En cuanto sepa lo que te queda, te digo el palo.</p>
    </div>

    <p v-if="!bolsa.propia" class="g-ayuda tipicas">
      <template v-if="para === yo">
        Recomiendo con distancias típicas. <RouterLink :to="{ name: 'golf-yo', query: { palos: '1' } }" class="g-enlace">Pon las tuyas</RouterLink> y afino.
      </template>
      <template v-else>{{ store.apodo(para) }} no ha puesto sus distancias: recomiendo con las típicas.</template>
    </p>

    <ul v-if="notas.length" class="notas">
      <li v-for="n in notas" :key="n">{{ n }}</li>
    </ul>
  </HojaInferior>
</template>

<style scoped>
.saluda { animation: saludar 0.7s ease-in-out; }
@keyframes saludar { 30% { rotate: -12deg; } 65% { rotate: 9deg; } }

.hoyo { margin: 2px 0 12px; font-weight: 600; }

.queda { display: grid; gap: 8px; margin-top: 14px; }
.metros { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; }
.metros svg { flex: none; align-self: center; color: var(--g-calle); }
.metros b { font-family: var(--g-titular); font-size: 50px; line-height: 1; white-space: nowrap; }
.metros span { color: var(--g-tinta-suave); font-size: 16px; }
.mano { display: flex; align-items: center; gap: 12px; color: var(--g-tinta-suave); font-weight: 600; }
.mano .g-control { width: 124px; min-height: 44px; margin-top: 0; text-align: center; }

.habla { display: flex; align-items: flex-start; gap: 14px; margin-top: 18px; }
.habla img { flex: none; margin-top: 6px; }
/* El bocadillo: una tarjeta con el pico hacia el caddy */
.bocadillo {
  position: relative;
  flex: 1;
  min-width: 0;
  padding: 12px 14px 14px;
  border: var(--g-grosor) solid var(--g-trazo);
  border-radius: 20px;
  background: var(--g-tarjeta);
  box-shadow: var(--g-sombra);
  animation: brotar 0.3s cubic-bezier(0.3, 1.5, 0.5, 1);
}
.bocadillo::before {
  content: '';
  position: absolute;
  top: 26px;
  left: -9px;
  width: 14px;
  height: 14px;
  border: solid var(--g-trazo);
  border-width: 0 0 var(--g-grosor) var(--g-grosor);
  background: var(--g-tarjeta);
  rotate: 45deg;
}
@keyframes brotar { from { scale: 0.85; opacity: 0; } }
.consejo .g-rotulo { margin: 0; font-size: 16px; }
.consejo h3 { margin: 4px 0; font-family: var(--g-titular); font-size: 36px; line-height: 1.05; overflow-wrap: anywhere; }
.otros { display: flex; flex-wrap: wrap; gap: 2px 18px; margin-top: 8px; color: var(--g-tinta-suave); font-size: 16px; }
.otros strong { color: var(--g-tinta); font-weight: 600; }
.sin { align-self: center; }
.tipicas { margin-top: 12px; }
/* El enlace va dentro de la frase: sin el alto de boton que tiene suelto */
.tipicas .g-enlace { display: inline; min-height: 0; padding: 0; }

.notas { display: grid; gap: 6px; margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--g-linea); list-style: none; }
.notas li { padding-left: 14px; border-left: 3px solid var(--g-green); }
</style>
