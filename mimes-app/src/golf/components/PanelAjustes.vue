<script setup lang="ts">
/** PanelAjustes.vue — Cambiar la partida sobre la marcha: juegos, handicaps, quien llega tarde. */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { comprobarJuego, formatoDe, juegosDe } from '../logica/motor/catalogo'
import { cambiarJuegos, comprobarJuegos, participante, principalParaGolpes } from '../logica/partida'
import { handicapDeCampo } from '../logica/puntuacion'
import { decimal, leerNumero } from '../logica/texto'
import type { Ajustes, Juego, Partida } from '../logica/tipos'
import EditorAjustes from './EditorAjustes.vue'
import ElegirRitmo from './ElegirRitmo.vue'
import EditorJuegos from './EditorJuegos.vue'
import FichaJugador from './FichaJugador.vue'
import IconoLinea from './IconoLinea.vue'

const props = defineProps<{ partida: Partida }>()
const router = useRouter()
const golf = useGolfStore()
const store = usePartidasStore()

const abierta = computed(() => props.partida.estado === 'en_juego')
const puedeBorrar = computed(() => golf.esAdmin || props.partida.creadaPor === golf.identidad?.id)
const ids = computed(() => props.partida.jugadores.map(j => j.id))

// ---------- Juegos ----------

// Mientras lo elegido no cuadra (falta hacer los equipos...) se queda aqui sin guardar
const borrador = ref<Juego[] | null>(null)
const juegos = computed({
  get: () => borrador.value ?? juegosDe(props.partida),
  set: (nuevos) => {
    if (comprobarJuegos(nuevos, ids.value)) return void (borrador.value = nuevos)
    borrador.value = null
    store.editarPartida(props.partida.id, cambiarJuegos(props.partida, nuevos))
  },
})
const falloJuegos = computed(() => (borrador.value ? comprobarJuegos(borrador.value, ids.value) : null))

const ajustes = computed<Ajustes>({
  get: () => props.partida.ajustes ?? {},
  set: nuevos => store.editarPartida(props.partida.id, { ajustes: nuevos }),
})

// ---------- Handicaps ----------

function ponerHandicap(id: string, texto: string) {
  const hcpCampo = leerNumero(texto)
  const antes = props.partida.jugadores.find(j => j.id === id)
  if (hcpCampo == null || !antes) return
  const nuevo = participante({ ...antes, hcpCampo }, principalParaGolpes(props.partida))
  store.editarPartida(props.partida.id, { hcpCampo: { [id]: nuevo.hcpCampo! }, hcp: { [id]: nuevo.hcp } })
}

// ---------- Quien llega tarde ----------

const MAX_JUGADORES = 12
const disponibles = computed(() => store.datos.jugadores.filter(j => j.activo && !ids.value.includes(j.id)))
const tarde = ref('')
const invitado = ref('')
const errorInvitado = ref(false)
watch(invitado, () => { errorInvitado.value = false })

function anadir(id: string) {
  const jugador = store.datos.jugadores.find(j => j.id === id)
  if (!jugador || ids.value.includes(id) || ids.value.length >= MAX_JUGADORES) return
  const campo = store.datos.campos.find(c => c.id === props.partida.campoId)
  const barra = campo?.barras.find(b => b.nombre === jugador.perfil?.barra) ?? campo?.barras[0]
  const hcpCampo = jugador.indice === null ? 0 : handicapDeCampo(jugador.indice, barra, campo?.hoyos ?? props.partida.hoyos, props.partida.hoyos.length)
  const nuevo = participante({ id, indice: jugador.indice, barra: barra?.nombre ?? null, hcpCampo }, principalParaGolpes(props.partida))
  // Un juego de numero cerrado (un Wolf de cuatro) sigue con los que estaban
  const todos = [...ids.value, id]
  const antes = juegosDe(props.partida)
  const adaptados = antes.map(j =>
    (!formatoDe(j.formato).bandos && !j.quien && comprobarJuego(j, todos) ? { ...j, quien: ids.value } : j))
  // Los juegos solo se guardan si alguno cambia: una partida de antes de los juegos sigue siendolo
  const cambian = adaptados.some((j, i) => j !== antes[i])
  store.editarPartida(props.partida.id, { anadir: [nuevo], ...(cambian ? { juegos: adaptados } : {}) })
  tarde.value = ''
}
function anadirInvitado() {
  if (!invitado.value.trim()) return
  const creado = store.crearInvitado(invitado.value)
  errorInvitado.value = !creado
  if (!creado) return
  anadir(creado.id)
  invitado.value = ''
}

function borrar() {
  if (!confirm('La partida desaparecerá para todos. ¿Borrarla?')) return
  store.editarPartida(props.partida.id, { estado: 'borrada' })
  void router.replace({ name: 'golf-inicio' })
}
</script>

<template>
  <p v-if="!abierta" class="g-ayuda cerrada">La partida está cerrada. Para cambiar algo, reábrela desde el marcador.</p>

  <template v-else>
    <h2 class="g-rotulo">Juegos</h2>
    <EditorJuegos v-model="juegos" :partida="partida" />
    <p v-if="falloJuegos" class="g-error" role="alert">{{ falloJuegos }} Hasta que cuadre, sigue valiendo lo de antes.</p>

    <h2 class="g-rotulo">Hándicap de campo</h2>
    <ul class="g-tarjeta lista">
      <li v-for="j in partida.jugadores" :key="j.id">
        <FichaJugador :ids="j.id" :lado="34" />
        <label :for="`hcp-${j.id}`">{{ store.apodo(j.id) }}</label>
        <input
          :id="`hcp-${j.id}`" class="g-control" inputmode="decimal" autocomplete="off"
          :value="decimal(j.hcpCampo ?? j.hcp)" @change="ponerHandicap(j.id, ($event.target as HTMLInputElement).value)"
        />
      </li>
    </ul>
    <p class="g-ayuda">Si cambia, todos los juegos se recalculan desde el primer hoyo.</p>

    <template v-if="ids.length < MAX_JUGADORES">
      <h2 class="g-rotulo">Alguien llega tarde</h2>
      <div class="g-tarjeta tarde">
        <select v-if="disponibles.length" v-model="tarde" class="g-control" aria-label="Jugador que se suma" @change="anadir(tarde)">
          <option value="">Elegir de la peña…</option>
          <option v-for="j in disponibles" :key="j.id" :value="j.id">{{ j.apodo }}</option>
        </select>
        <div class="invitado">
          <input v-model="invitado" class="g-control" maxlength="30" placeholder="O un invitado: su nombre" autocomplete="off" aria-label="Nombre del invitado" @keydown.enter.prevent="anadirInvitado" />
          <button type="button" class="g-boton claro bajo" @click="anadirInvitado">Añadir</button>
        </div>
        <p v-if="errorInvitado" class="g-error" role="alert">Ya hay un jugador con ese nombre. Elígelo de la lista o añade una inicial.</p>
        <p class="g-ayuda">{{ partida.ajustes?.aDistancia ? 'Entra y juega sus hoyos cuando pueda, como los demás.' : 'Entra en el hoyo por el que vais. Los anteriores le quedan sin jugar.' }}</p>
      </div>
    </template>

    <h2 class="g-rotulo">La partida</h2>
    <div class="g-tarjeta">
      <label v-if="store.datos.ligas.length" class="g-dato liga">
        Cuenta para la liga
        <select
          class="g-control" :value="partida.ligaId ?? ''"
          @change="store.editarPartida(partida.id, { ligaId: ($event.target as HTMLSelectElement).value || null })"
        >
          <option value="">Ninguna</option>
          <option v-for="l in store.datos.ligas.filter(l => l.activa || l.id === partida.ligaId)" :key="l.id" :value="l.id">{{ l.nombre }}</option>
        </select>
      </label>
      <ElegirRitmo v-model="ajustes" />
      <EditorAjustes v-model="ajustes" :hoyos="partida.hoyos" />
    </div>
  </template>

  <button v-if="puedeBorrar" class="g-enlace borrar" @click="borrar"><IconoLinea nombre="papelera" :lado="18" /> Borrar partida</button>
</template>

<style scoped>
.cerrada { margin-top: 18px; }
.lista { display: grid; gap: 8px; padding: 12px 14px; list-style: none; }
.lista li { display: flex; align-items: center; gap: 10px; }
.lista label { flex: 1; min-width: 0; font-size: 18px; font-weight: 600; overflow-wrap: anywhere; }
.lista .g-control { width: 92px; margin: 0; text-align: right; }
.lista + .g-ayuda { margin-top: 8px; }
.tarde { display: grid; gap: 8px; padding: 12px 14px; }
.tarde .g-control { margin: 0; }
.invitado { display: flex; gap: 8px; }
.invitado .g-boton { min-height: 50px; }
.liga { margin-top: 0; }
.borrar { margin-top: 26px; color: var(--g-error); }
</style>
