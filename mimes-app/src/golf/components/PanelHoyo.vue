<script setup lang="ts">
/** PanelHoyo.vue — Apuntar un hoyo para todos los de la partida. */
import { computed, nextTick, onMounted, ref } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { puntosStableford, repartirGolpes, resultadoDe } from '../logica/puntuacion'
import { conSigno } from '../logica/texto'
import { claveGolpe, SIN_APUNTAR, type Apunte, type Partida, type Salida } from '../logica/tipos'
import ContadorGolpes from './ContadorGolpes.vue'

const props = defineProps<{ partida: Partida }>()
const emit = defineEmits<{ terminar: [] }>()
const store = usePartidasStore()

const SALIDAS: { valor: Salida; texto: string }[] = [
  { valor: 'izquierda', texto: 'Izquierda' }, { valor: 'recta', texto: 'Calle' }, { valor: 'derecha', texto: 'Derecha' },
]

const golpe = (jugador: string, hoyo: number) => props.partida.golpes[claveGolpe(jugador, hoyo)]
const apuntado = (jugador: string, hoyo: number) => {
  const g = golpe(jugador, hoyo)
  return !!g && (g.raya || g.golpes !== null)
}
const completo = (hoyo: number) => props.partida.jugadores.every(j => apuntado(j.id, hoyo))
const conConflicto = (hoyo: number) => props.partida.jugadores.some(j => golpe(j.id, hoyo)?.conflicto)

// Se abre por el primer hoyo que falta
const indice = ref(Math.max(0, props.partida.hoyos.findIndex(h => !completo(h.n))))
const hoyo = computed(() => props.partida.hoyos[indice.value]!)
const ultimo = computed(() => indice.value === props.partida.hoyos.length - 1)

const tira = ref<HTMLElement>()
function ir(i: number) {
  indice.value = i
  void nextTick(centrar)
}
function centrar() {
  const boton = tira.value?.children[indice.value] as HTMLElement | undefined
  if (boton && tira.value) tira.value.scrollLeft = boton.offsetLeft - tira.value.clientWidth / 2 + boton.clientWidth / 2
}
onMounted(centrar)

const conDetalle = ref<string | null>(null)

const filas = computed(() => props.partida.jugadores.map(j => {
  const g = golpe(j.id, hoyo.value.n)
  const recibe = repartirGolpes(j.hcp, props.partida.hoyos).get(hoyo.value.n)!
  const total = resultadoDe(props.partida, j.id)
  return {
    id: j.id,
    apodo: store.apodo(j.id),
    g: g ?? { ...SIN_APUNTAR, version: 0 },
    clave: claveGolpe(j.id, hoyo.value.n),
    recibe: recibe > 0 ? `Recibe ${recibe}` : recibe < 0 ? `Devuelve ${-recibe}` : '',
    total: props.partida.modalidad === 'medal' ? conSigno(total.sobreParNeto) : `${total.puntos} pts`,
    resultado: g?.raya ? 'Raya' : g?.golpes ? nombreDe(g.golpes, puntosStableford(hoyo.value.par, g.golpes, recibe)) : 'Sin apuntar',
  }
}))

function nombreDe(golpes: number, puntos: number) {
  const nombres: Record<string, string> = { '-3': 'Albatros', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Doble bogey' }
  const sobre = golpes - hoyo.value.par
  const nombre = golpes === 1 ? 'Hoyo en uno' : nombres[sobre] ?? conSigno(sobre)
  return props.partida.modalidad === 'medal' ? nombre : `${nombre}, ${puntos} ${puntos === 1 ? 'punto' : 'puntos'}`
}

function apuntar(jugador: string, cambios: Partial<Apunte>) {
  store.apuntar(props.partida.id, jugador, hoyo.value.n, cambios)
}

function ponerGolpes(jugador: string, golpes: number | null) {
  const putts = golpe(jugador, hoyo.value.n)?.putts ?? null
  apuntar(jugador, { golpes, raya: false, putts: putts !== null && golpes !== null ? Math.min(putts, golpes) : null })
}

const describir = (a: Apunte) => (a.raya ? 'raya' : a.golpes === null ? 'sin apuntar' : `${a.golpes}${a.putts === null ? '' : ` (${a.putts} putts)`}`)
</script>

<template>
  <div ref="tira" class="tira" role="group" aria-label="Hoyos">
    <button
      v-for="(h, i) in partida.hoyos" :key="h.n" :aria-label="`Hoyo ${h.n}`" :aria-current="i === indice || undefined"
      :class="{ hecho: completo(h.n), duda: conConflicto(h.n) }" @click="ir(i)"
    >{{ h.n }}</button>
  </div>

  <h2 class="hoyo">Hoyo {{ hoyo.n }} <span>Par {{ hoyo.par }}, handicap {{ hoyo.hcp }}</span></h2>

  <section v-for="f in filas" :key="f.id" class="jugador" :aria-label="f.apodo">
    <header>
      <h3>{{ f.apodo }}</h3>
      <span v-if="f.recibe" class="recibe">{{ f.recibe }}</span>
      <span class="total">{{ f.total }}</span>
    </header>

    <div v-if="f.g.conflicto" class="conflicto" role="alert">
      <p>{{ f.g.conflicto.por }} apuntó otra cosa en este hoyo. ¿Cuál vale?</p>
      <div class="g-opciones">
        <button @click="store.resolver(partida.id, f.clave, false)">{{ f.g.conflicto.por }}: {{ describir(f.g.conflicto) }}</button>
        <button @click="store.resolver(partida.id, f.clave, true)">Este móvil: {{ describir(f.g) }}</button>
      </div>
    </div>

    <template v-else>
      <div class="golpes">
        <ContadorGolpes
          grande :nombre="`golpes de ${f.apodo}`" :inicial="hoyo.par" :min="1"
          :model-value="f.g.golpes" @update:model-value="ponerGolpes(f.id, $event)"
        />
        <button class="raya" :aria-pressed="f.g.raya" @click="apuntar(f.id, { golpes: null, putts: null, raya: !f.g.raya })">Raya</button>
      </div>
      <div class="pie">
        <span>{{ f.resultado }}</span>
        <button class="g-enlace" :aria-expanded="conDetalle === f.id" @click="conDetalle = conDetalle === f.id ? null : f.id">
          {{ conDetalle === f.id ? 'Ocultar detalle' : 'Detalle' }}
        </button>
      </div>

      <div v-if="conDetalle === f.id" class="detalle">
        <div v-if="f.g.golpes" class="linea">
          <span>Putts</span>
          <ContadorGolpes
            :nombre="`putts de ${f.apodo}`" :inicial="Math.min(2, f.g.golpes)" :max="Math.min(15, f.g.golpes)"
            :model-value="f.g.putts" @update:model-value="apuntar(f.id, { putts: $event })"
          />
        </div>
        <div v-if="hoyo.par > 3">
          <span>Salida</span>
          <div class="g-opciones">
            <button
              v-for="s in SALIDAS" :key="s.valor" :aria-pressed="f.g.salida === s.valor"
              @click="apuntar(f.id, { salida: f.g.salida === s.valor ? null : s.valor })"
            >{{ s.texto }}</button>
          </div>
        </div>
        <div class="linea">
          <span>Penalidad</span>
          <ContadorGolpes
            :nombre="`golpes de penalidad de ${f.apodo}`" :max="10"
            :model-value="f.g.penalidad" @update:model-value="apuntar(f.id, { penalidad: $event })"
          />
        </div>
        <div class="linea">
          <span>Bunker</span>
          <div class="g-opciones corta">
            <button :aria-pressed="f.g.bunker" @click="apuntar(f.id, { bunker: !f.g.bunker })">Estuvo en bunker</button>
          </div>
        </div>
        <button class="g-enlace" @click="apuntar(f.id, SIN_APUNTAR)">Borrar este hoyo</button>
      </div>
    </template>
  </section>

  <div class="pasar">
    <button class="g-boton claro" :disabled="indice === 0" @click="ir(indice - 1)">Anterior</button>
    <button v-if="ultimo" class="g-boton" @click="emit('terminar')">Ver resultado</button>
    <button v-else class="g-boton" @click="ir(indice + 1)">Hoyo {{ partida.hoyos[indice + 1]!.n }}</button>
  </div>
</template>

<style scoped>
.tira { position: relative; display: flex; gap: 6px; margin: 14px -20px 0; padding: 4px 20px; overflow-x: auto; scrollbar-width: none; }
.tira button {
  flex: none;
  width: 44px;
  height: 44px;
  border: 1.5px solid #8ba193;
  border-radius: 50%;
  background: #fff;
  font-weight: 600;
  cursor: pointer;
}
.tira .hecho { border-color: var(--g-green); background: #d5efc8; }
.tira .duda { border-color: var(--g-bandera); border-width: 3px; }
.tira [aria-current] { border-color: var(--g-bosque); background: var(--g-bosque); color: #fff; }

.hoyo { margin: 14px 0 4px; font-family: var(--g-titular); font-size: 40px; line-height: 1; }
.hoyo span { margin-left: 6px; color: var(--g-tinta-suave); font-family: 'Barlow', sans-serif; font-size: 16px; font-weight: 400; }

.jugador { margin-top: 12px; padding: 14px 16px 6px; border: 1px solid var(--g-linea); border-radius: 14px; background: var(--g-tarjeta); }
.jugador header { display: flex; align-items: baseline; gap: 10px; }
.jugador h3 { min-width: 0; font-size: 20px; font-weight: 600; overflow-wrap: anywhere; }
.recibe { flex: none; color: var(--g-tinta-suave); font-size: 15px; }
.total { flex: none; margin-left: auto; font-weight: 600; font-variant-numeric: tabular-nums; }

.golpes { display: flex; justify-content: space-between; align-items: center; margin-top: 10px; }
.raya { min-width: 76px; height: 60px; border: 1.5px solid #8ba193; border-radius: 12px; background: #fff; cursor: pointer; }
.raya[aria-pressed='true'] { border-color: var(--g-bosque); background: var(--g-bosque); color: #fff; font-weight: 600; }
.pie { display: flex; justify-content: space-between; align-items: center; color: var(--g-tinta-suave); }

.detalle { display: grid; gap: 12px; padding: 10px 0 8px; border-top: 1px solid var(--g-linea); }
.linea { display: flex; justify-content: space-between; align-items: center; min-height: 48px; }
.corta { margin: 0; }
.corta button { padding: 0 14px; }
.detalle .g-enlace { justify-self: start; }

.conflicto { padding: 8px 0 12px; }

.pasar { display: grid; grid-template-columns: 2fr 3fr; gap: 10px; margin-top: 18px; }
</style>
