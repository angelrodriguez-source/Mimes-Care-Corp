<script setup lang="ts">
/** ConfigJuego.vue — Los ajustes de un juego: equipos, variantes, handicap y lo que vale. */
import { computed, ref } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { bandosIniciales, formatoDe, repartirBandos, ventajaDe } from '../logica/motor/catalogo'
import type { Opcion } from '../logica/motor/nucleo'
import type { Juego, Partida } from '../logica/tipos'
import ContadorGolpes from './ContadorGolpes.vue'
import FichaJugador from './FichaJugador.vue'
import IconoLinea from './IconoLinea.vue'

const props = defineProps<{ partida: Partida }>()
const juego = defineModel<Juego>({ required: true })
const store = usePartidasStore()

const formato = computed(() => formatoDe(juego.value.formato))
const jugadores = computed(() => props.partida.jugadores.map(j => ({ id: j.id, hcp: j.hcpCampo ?? j.hcp })))
const cambiar = (cambios: Partial<Juego>) => { juego.value = { ...juego.value, ...cambios } }

// ---------- Equipos ----------

const margen = computed<[number, number]>(() => formato.value.bandos?.n ?? [0, 0])
const nombreBando = computed(() => (formato.value.bandos?.tam[1] === 2 ? 'Pareja' : formato.value.bandos?.tam[1] === 1 ? 'Jugador' : 'Equipo'))
// La mesa guarda tambien los bandos que se quedan vacios mientras se mueve gente
const mesa = ref<string[][]>(juego.value.bandos?.length ? juego.value.bandos.map(b => [...b]) : bandosIniciales(formato.value, jugadores.value))
const fuera = computed(() => jugadores.value.filter(j => !mesa.value.flat().includes(j.id)).map(j => j.id))

// Al cambiar los equipos, los golpes puestos a mano ya no valen
function ponerMesa(nueva: string[][]) {
  mesa.value = nueva
  cambiar({ bandos: nueva.filter(b => b.length), hcp: undefined })
}
const repartir = (n: number, azar?: () => number) => ponerMesa(repartirBandos(jugadores.value, Math.max(n, margen.value[0], 1), azar))

/** Pasa al jugador al bando siguiente; tras el ultimo, se queda fuera del juego */
function mover(id: string) {
  const de = mesa.value.findIndex(b => b.includes(id))
  const sin = mesa.value.map(b => b.filter(x => x !== id))
  sin[de + 1]?.push(id)
  ponerMesa(sin)
}

// ---------- Quien juega (sin bandos) ----------

const juegan = computed(() => juego.value.quien ?? jugadores.value.map(j => j.id))
function alternar(id: string) {
  const quien = juegan.value.includes(id) ? juegan.value.filter(x => x !== id) : jugadores.value.map(j => j.id).filter(x => x === id || juegan.value.includes(x))
  cambiar({ quien: quien.length === jugadores.value.length ? undefined : quien, hcp: undefined })
}

// ---------- Variantes ----------

const valorDe = (o: Pick<Opcion, 'clave'>) => juego.value.opciones?.[o.clave] ?? formato.value.opciones?.find(x => x.clave === o.clave)?.defecto
const opciones = computed(() => (formato.value.opciones ?? []).filter(o => !o.si || valorDe(o.si) === o.si.valor))
const poner = (clave: string, valor: string | number | boolean) => cambiar({ opciones: { ...juego.value.opciones, [clave]: valor } })

// ---------- Handicap ----------

const ventaja = computed(() => ventajaDe({ ...props.partida, juegos: [juego.value] }, juego.value, store.apodo))
const sinHandicap = computed(() => ventaja.value.recomendado === 0 && juego.value.pct === undefined)
const PASO = 5
const ponerPct = (pct: number) => cambiar({ pct: pct === ventaja.value.recomendado ? undefined : Math.min(100, Math.max(0, pct)) })
function ponerGolpes(id: string, golpes: number | null) {
  const hcp = { ...juego.value.hcp }
  if (golpes === null) delete hcp[id]
  else hcp[id] = golpes
  cambiar({ hcp: Object.keys(hcp).length ? hcp : undefined })
}

const unidad = computed(() => props.partida.ajustes?.unidad || 'puntos')
function ponerValor(texto: string) {
  const valor = Number(texto.replace(',', '.'))
  cambiar({ valor: Number.isFinite(valor) && valor > 0 ? Math.min(1000, Math.round(valor * 100) / 100) : undefined })
}
</script>

<template>
  <p class="g-ayuda">{{ formato.mecanica }}.</p>

  <template v-if="formato.bandos">
    <h3 class="g-rotulo">
      {{ nombreBando }}s
      <span v-if="margen[0] !== margen[1]" class="cuantos">
        <button type="button" class="g-icono" aria-label="Un bando menos" :disabled="mesa.length <= margen[0]" @click="repartir(mesa.length - 1)"><IconoLinea nombre="menos" /></button>
        {{ mesa.length }}
        <button type="button" class="g-icono" aria-label="Un bando más" :disabled="mesa.length >= Math.min(margen[1], jugadores.length)" @click="repartir(mesa.length + 1)"><IconoLinea nombre="mas" /></button>
      </span>
    </h3>
    <ol class="bandos">
      <li v-for="(b, i) in mesa" :key="i">
        <span class="g-ayuda">{{ nombreBando }} {{ i + 1 }}</span>
        <button v-for="id in b" :key="id" type="button" class="g-chip jugador" :aria-label="`Cambiar de bando a ${store.apodo(id)}`" @click="mover(id)">
          <FichaJugador :ids="id" :lado="26" /> {{ store.apodo(id) }}
        </button>
      </li>
      <li v-if="fuera.length">
        <span class="g-ayuda">No juegan</span>
        <button v-for="id in fuera" :key="id" type="button" class="g-chip jugador fuera" @click="mover(id)"><FichaJugador :ids="id" :lado="26" /> {{ store.apodo(id) }}</button>
      </li>
    </ol>
    <p class="g-ayuda">Toca un nombre para pasarlo al siguiente.</p>
    <div class="g-opciones">
      <button type="button" @click="repartir(mesa.length)"><IconoLinea nombre="barras" :lado="18" /> Igualar por hándicap</button>
      <button type="button" @click="repartir(mesa.length, Math.random)"><IconoLinea nombre="dados" :lado="18" /> Sortear</button>
    </div>
  </template>

  <template v-else-if="jugadores.length > formato.jugadores[0]">
    <h3 class="g-rotulo">Quién lo juega</h3>
    <div class="g-opciones envuelve">
      <button v-for="j in jugadores" :key="j.id" type="button" :aria-pressed="juegan.includes(j.id)" @click="alternar(j.id)">{{ store.apodo(j.id) }}</button>
    </div>
  </template>

  <template v-if="opciones.length">
    <h3 class="g-rotulo">Variantes</h3>
    <div v-for="o in opciones" :key="o.clave" class="opcion">
      <div v-if="o.valores" role="group" :aria-label="o.nombre">
        <span>{{ o.nombre }}</span>
        <div class="g-opciones envuelve">
          <button v-for="v in o.valores" :key="String(v.valor)" type="button" :aria-pressed="valorDe(o) === v.valor" @click="poner(o.clave, v.valor)">{{ v.texto }}</button>
        </div>
      </div>
      <div v-else class="linea">
        <span>{{ o.nombre }}</span>
        <ContadorGolpes :nombre="o.nombre" :min="o.min ?? 0" :max="o.max ?? 20" :model-value="Number(valorDe(o))" @update:model-value="poner(o.clave, $event ?? Number(o.defecto))" />
      </div>
      <p v-if="o.ayuda" class="g-ayuda">{{ o.ayuda }}</p>
    </div>
  </template>

  <h3 class="g-rotulo">Hándicap</h3>
  <p v-if="sinHandicap" class="g-ayuda">{{ ventaja.explica }}</p>
  <template v-else>
    <div class="linea">
      <span>
        Al {{ ventaja.pct }}&nbsp;%
        <small class="g-ayuda">{{ ventaja.pct === ventaja.recomendado ? 'el recomendado' : `recomendado: ${ventaja.recomendado} %` }}</small>
      </span>
      <span class="cuantos">
        <button type="button" class="g-icono" :aria-label="`Bajar ${PASO} puntos el porcentaje`" :disabled="ventaja.pct <= 0" @click="ponerPct(ventaja.pct - PASO)"><IconoLinea nombre="menos" /></button>
        <button type="button" class="g-icono" :aria-label="`Subir ${PASO} puntos el porcentaje`" :disabled="ventaja.pct >= 100" @click="ponerPct(ventaja.pct + PASO)"><IconoLinea nombre="mas" /></button>
      </span>
    </div>
    <p class="g-ayuda">{{ ventaja.explica }}</p>
    <div v-for="g in ventaja.golpes" :key="g.id" class="linea">
      <span>
        {{ g.nombre }}
        <button v-if="g.aMano" type="button" class="g-enlace vuelve" @click="ponerGolpes(g.id, null)">puesto a mano · volver al cálculo</button>
        <small v-else class="g-ayuda">{{ g.golpes < 0 ? 'da golpes' : 'golpes que recibe' }}</small>
      </span>
      <ContadorGolpes :nombre="`golpes que recibe ${g.nombre}`" :min="-20" :max="72" :model-value="g.golpes" @update:model-value="ponerGolpes(g.id, $event)" />
    </div>
  </template>

  <h3 class="g-rotulo">Lo que vale</h3>
  <label class="linea">
    <span>Cada punto de diferencia <small class="g-ayuda">en {{ unidad }}. Vacío: solo por el honor</small></span>
    <input class="g-control valor" inputmode="decimal" placeholder="0" autocomplete="off" :value="juego.valor ?? ''" @change="ponerValor(($event.target as HTMLInputElement).value)" />
  </label>

  <details class="reglas">
    <summary>Cómo se juega</summary>
    <p>{{ formato.reglas }}</p>
  </details>
</template>

<style scoped>
.g-rotulo { margin-top: 22px; }
.cuantos { display: inline-flex; align-items: center; gap: 4px; font-family: var(--g-titular); font-size: 24px; }
.bandos { display: grid; gap: 8px; margin: 10px 0 6px; list-style: none; }
.bandos li { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 10px; border-radius: 12px; background: var(--g-tarjeta); border: 1px solid var(--g-linea); }
.bandos li > span { flex: 0 0 76px; }
.jugador { min-height: 40px; padding-left: 5px; border: 2px solid var(--g-borde); background: var(--g-papel); color: var(--g-tinta); font-size: 16px; cursor: pointer; }
.fuera { opacity: 0.6; }
.opcion { margin-top: 12px; }
.opcion > div > span, .linea > span { font-weight: 600; }
.linea { display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 56px; }
.linea small { display: block; font-weight: 400; }
.vuelve { display: block; min-height: 0; padding: 0; font-size: 14px; font-weight: 400; text-align: left; }
.valor { width: 96px; margin: 0; text-align: right; }
.reglas { margin-top: 18px; }
.reglas summary { min-height: 44px; font-weight: 600; cursor: pointer; }
.reglas p { color: var(--g-tinta-suave); font-size: 16px; }
</style>
