<script setup lang="ts">
/** PanelResultado.vue — Clasificacion de la partida y lo que se hace con ella. */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { clasificar } from '../logica/puntuacion'
import { conSigno, resumenParaCompartir } from '../logica/texto'
import type { Partida } from '../logica/tipos'
import ContadorGolpes from './ContadorGolpes.vue'

const props = defineProps<{ partida: Partida }>()
const router = useRouter()
const golf = useGolfStore()
const store = usePartidasStore()

const medal = computed(() => props.partida.modalidad === 'medal')
const total = computed(() => props.partida.hoyos.length)
const puestos = computed(() => clasificar(props.partida))
const faltan = computed(() => puestos.value.reduce((n, r) => n + total.value - r.jugados, 0))
const dudas = computed(() => store.dudasDe(props.partida))

const miId = computed(() => golf.identidad?.id)
const puedeBorrar = computed(() => golf.esAdmin || props.partida.creadaPor === miId.value)
const puedeCambiar = computed(() => puedeBorrar.value || props.partida.jugadores.some(j => j.id === miId.value))

const ajustando = ref(false)
const copiado = ref(false)

function cerrar() {
  const aviso = faltan.value === 1 ? 'Falta 1 hoyo por apuntar.' : `Faltan ${faltan.value} hoyos por apuntar.`
  if (faltan.value && !confirm(`${aviso} ¿Cerrar igualmente?`)) return
  store.editarPartida(props.partida.id, { estado: 'cerrada' })
}

function borrar() {
  if (!confirm('La partida desaparecerá para todos. ¿Borrarla?')) return
  store.editarPartida(props.partida.id, { estado: 'borrada' })
  void router.replace({ name: 'golf-inicio' })
}

async function compartir() {
  const text = resumenParaCompartir(props.partida, store.apodo)
  try {
    if (navigator.share) return await navigator.share({ text })
    await navigator.clipboard.writeText(text)
    copiado.value = true
  } catch {
    // Ha cerrado el menu de compartir
  }
}
</script>

<template>
  <ol class="g-lista">
    <li v-for="r in puestos" :key="r.id" class="g-fila">
      <span class="g-puesto">{{ r.puesto ?? '–' }}</span>
      <span class="g-crece">
        <strong>{{ store.apodo(r.id) }}</strong>
        <small>
          {{ r.golpes }} golpes<template v-if="r.rayas">, {{ r.rayas }} {{ r.rayas === 1 ? 'raya' : 'rayas' }}</template>
          <template v-if="r.jugados < total">, {{ r.jugados }} de {{ total }} hoyos</template>
        </small>
      </span>
      <span class="g-cifra">{{ !medal ? r.puntos : r.puesto === null ? '–' : conSigno(r.sobreParNeto) }}</span>
    </li>
  </ol>
  <p class="g-ayuda nota">
    {{ medal ? 'Medal: golpes sobre el par, con el handicap ya descontado. Con una raya no hay resultado.' : 'Puntos Stableford, con el handicap ya aplicado.' }}
  </p>

  <p v-if="dudas" class="g-error" role="alert">
    {{ partida.estado === 'cerrada'
      ? 'Otro móvil cerró la partida y aquí hay hoyos que no coinciden. Reábrela para aclararlos en Apuntar.'
      : 'Dos móviles apuntaron distinto. Aclara en Apuntar los hoyos marcados en naranja y ya podrás cerrar.' }}
  </p>

  <div class="acciones">
    <button class="g-boton claro ancho" @click="compartir">{{ copiado ? 'Resultado copiado' : 'Compartir resultado' }}</button>
    <template v-if="puedeCambiar">
      <template v-if="partida.estado === 'en_juego'">
        <button class="g-boton ancho" :disabled="dudas > 0" @click="cerrar">Cerrar partida</button>
      </template>
      <button v-else class="g-boton claro ancho" @click="store.editarPartida(partida.id, { estado: 'en_juego' })">Reabrir para corregir</button>
    </template>
  </div>

  <template v-if="puedeCambiar">
    <label v-if="store.datos.ligas.length" class="g-dato">
      Cuenta para la liga
      <select
        class="g-control" :value="partida.ligaId ?? ''"
        @change="store.editarPartida(partida.id, { ligaId: ($event.target as HTMLSelectElement).value || null })"
      >
        <option value="">Ninguna</option>
        <option v-for="l in store.datos.ligas.filter(l => l.activa || l.id === partida.ligaId)" :key="l.id" :value="l.id">{{ l.nombre }}</option>
      </select>
    </label>

    <button class="g-enlace otras" :aria-expanded="ajustando" @click="ajustando = !ajustando">Corregir golpes de handicap</button>
    <div v-if="ajustando" class="ajuste">
      <div v-for="j in partida.jugadores" :key="j.id" class="g-fila">
        <span>{{ store.apodo(j.id) }}</span>
        <ContadorGolpes
          :nombre="`golpes que recibe ${store.apodo(j.id)}`" :min="-20" :max="72"
          :model-value="j.hcp" @update:model-value="store.editarPartida(partida.id, { hcp: { [j.id]: $event! } })"
        />
      </div>
    </div>
    <br />
    <button v-if="puedeBorrar" class="g-enlace borrar" @click="borrar">Borrar partida</button>
  </template>
</template>

<style scoped>
.g-lista { margin-top: 18px; }
.nota { margin-top: 10px; }
.acciones { display: grid; gap: 10px; margin-top: 20px; }
.otras { margin-top: 16px; }
.borrar { color: var(--g-error); }
</style>
