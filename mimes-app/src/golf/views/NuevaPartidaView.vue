<script setup lang="ts">
/** NuevaPartidaView.vue — Campo, jugadores y a jugar. Propone lo de la ultima vez. */
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { golpesDeJuego, hoyosDe, type Recorrido } from '../logica/puntuacion'
import { hoy, leerNumero } from '../logica/texto'
import type { Modalidad } from '../logica/tipos'
import ContadorGolpes from '../components/ContadorGolpes.vue'

const MAX_JUGADORES = 12

const router = useRouter()
const golf = useGolfStore()
const store = usePartidasStore()
void store.sincronizar() // por si acaban de anadir un jugador o un campo

const miId = golf.identidad?.id
const anterior = store.partidas.find(p => p.jugadores.some(j => j.id === miId)) ?? store.partidas[0]
const existe = (id: unknown) => store.datos.campos.some(c => c.id === id)

const campoId = ref([useRoute().query.campo, anterior?.campoId, store.datos.campos[0]?.id].find(existe) as string | undefined ?? '')
const recorrido = ref<Recorrido>('completo')
const modalidad = ref<Modalidad>(anterior?.modalidad ?? 'stableford')
const porcentaje = ref(anterior?.porcentaje ?? 100)
const fecha = ref(hoy())
const ligas = computed(() => store.datos.ligas.filter(l => l.activa))
const ligaId = ref(ligas.value.find(l => l.id === anterior?.ligaId)?.id ?? '')

const campo = computed(() => store.datos.campos.find(c => c.id === campoId.value))
const recorridos = computed<{ valor: Recorrido; texto: string }[]>(() => campo.value?.hoyos.length === 9
  ? [{ valor: 'completo', texto: '9 hoyos' }, { valor: 'dosVueltas', texto: '18, dos vueltas' }]
  : [{ valor: 'completo', texto: '18 hoyos' }, { valor: 'primeros9', texto: 'Del 1 al 9' }, { valor: 'segundos9', texto: 'Del 10 al 18' }])
watch(campoId, () => { recorrido.value = 'completo' })
const hoyos = computed(() => (campo.value ? hoyosDe(campo.value, recorrido.value) : []))

// ---------- Jugadores ----------

interface Ficha { indice: string; barra: string; ajuste: number }
const fichas = reactive<Record<string, Ficha>>({})
const elegidos = ref<string[]>([])
const activos = computed(() => store.datos.jugadores.filter(j => j.activo))

function alternar(id: string) {
  if (elegidos.value.includes(id)) {
    elegidos.value = elegidos.value.filter(x => x !== id)
    return
  }
  const indice = store.datos.jugadores.find(j => j.id === id)?.indice
  fichas[id] ??= {
    indice: indice == null ? '' : String(indice).replace('.', ','),
    barra: anterior?.jugadores.find(j => j.id === id)?.barra ?? '',
    ajuste: 0,
  }
  elegidos.value.push(id)
}
// La primera vez el movil aun esta descargando la lista de jugadores
watch(activos, () => {
  if (elegidos.value.length) return
  const propuestos = anterior?.jugadores.map(j => j.id) ?? [miId]
  activos.value.filter(j => propuestos.includes(j.id)).forEach(j => alternar(j.id))
}, { immediate: true })

const barraDe = (id: string) => {
  const barras = campo.value?.barras ?? []
  return barras.find(b => b.nombre === fichas[id]?.barra) ?? barras[0]
}
const indiceDe = (id: string) => {
  const n = leerNumero(fichas[id]?.indice ?? '')
  return n != null && (n < -10 || n > 54) ? undefined : n
}
// Sin indice no hay cuenta que hacer: empieza en 0 y se pone a mano
const calculado = (id: string) => {
  const indice = indiceDe(id)
  return indice == null ? 0 : golpesDeJuego(indice, barraDe(id), campo.value?.hoyos ?? [], hoyos.value.length, porcentaje.value)
}
const recibe = (id: string) => calculado(id) + (fichas[id]?.ajuste ?? 0)

const invitado = ref('')
function anadirInvitado() {
  if (!invitado.value.trim()) return
  alternar(store.crearInvitado(invitado.value).id)
  invitado.value = ''
}

// ---------- Empezar ----------

const error = ref('')
function empezar() {
  if (!campo.value) return void (error.value = 'Elige un campo.')
  if (!elegidos.value.length) return void (error.value = 'Elige al menos un jugador.')
  if (elegidos.value.length > MAX_JUGADORES) return void (error.value = `Como mucho ${MAX_JUGADORES} jugadores por partida.`)
  const malo = elegidos.value.find(id => indiceDe(id) === undefined)
  if (malo) return void (error.value = `Revisa el índice de ${store.apodo(malo)}: un número entre −10 y 54.`)

  const id = store.crearPartida({
    campoId: campo.value.id,
    campo: campo.value.nombre,
    fecha: fecha.value || hoy(),
    hoyos: hoyos.value,
    modalidad: modalidad.value,
    porcentaje: porcentaje.value,
    ligaId: ligaId.value || null,
    jugadores: elegidos.value.map(j => ({
      id: j, indice: indiceDe(j)!, barra: barraDe(j)?.nombre ?? null, hcp: Math.min(72, Math.max(-20, recibe(j))),
    })),
  })
  void router.replace({ name: 'golf-partida', params: { id } })
}
</script>

<template>
  <h1 class="g-titulo">Nueva partida</h1>

  <form @submit.prevent="empezar">
    <template v-if="store.datos.campos.length">
      <label class="g-dato">
        Campo
        <select v-model="campoId" class="g-control">
          <option v-for="c in store.datos.campos" :key="c.id" :value="c.id">{{ c.nombre }}</option>
        </select>
      </label>
      <RouterLink :to="{ name: 'golf-campo' }" class="g-enlace enlace-campo">Añadir otro campo</RouterLink>
      <div v-if="campo" class="g-opciones" role="group" aria-label="Recorrido">
        <button v-for="r in recorridos" :key="r.valor" type="button" :aria-pressed="recorrido === r.valor" @click="recorrido = r.valor">{{ r.texto }}</button>
      </div>
    </template>
    <div v-else class="g-tarjeta primero">
      <p>Primero hace falta un campo. Se copia una vez de la tarjeta y queda para todos.</p>
      <RouterLink :to="{ name: 'golf-campo' }" class="g-boton">Añadir campo</RouterLink>
    </div>

    <h2 class="g-subtitulo">Quién juega</h2>
    <ul class="g-lista">
      <li v-for="j in activos" :key="j.id">
        <label class="g-fila jugador">
          <strong>{{ j.apodo }}</strong>
          <input type="checkbox" :checked="elegidos.includes(j.id)" @change="alternar(j.id)" />
        </label>
        <div v-if="elegidos.includes(j.id) && fichas[j.id]" class="ficha">
          <label>Índice<input v-model="fichas[j.id]!.indice" class="g-control" inputmode="decimal" placeholder="Sin índice" autocomplete="off" /></label>
          <label v-if="campo?.barras.length">
            Barra
            <select class="g-control" :value="barraDe(j.id)?.nombre" @change="fichas[j.id]!.barra = ($event.target as HTMLSelectElement).value">
              <option v-for="b in campo.barras" :key="b.nombre">{{ b.nombre }}</option>
            </select>
          </label>
          <div class="recibe">
            <span>Golpes que recibe</span>
            <ContadorGolpes
              :nombre="`golpes que recibe ${j.apodo}`" :min="-20" :max="72"
              :model-value="recibe(j.id)" @update:model-value="fichas[j.id]!.ajuste = $event! - calculado(j.id)"
            />
          </div>
        </div>
      </li>
    </ul>
    <div class="invitado">
      <label class="g-dato">
        Viene alguien más
        <input v-model="invitado" class="g-control" maxlength="30" placeholder="Apodo del invitado" autocomplete="off" @keydown.enter.prevent="anadirInvitado" />
      </label>
      <button type="button" class="g-boton claro" @click="anadirInvitado">Añadir</button>
    </div>

    <h2 class="g-subtitulo">Cómo se juega</h2>
    <div class="g-opciones" role="group" aria-label="Modalidad">
      <button type="button" :aria-pressed="modalidad === 'stableford'" @click="modalidad = 'stableford'">Stableford</button>
      <button type="button" :aria-pressed="modalidad === 'medal'" @click="modalidad = 'medal'">Medal</button>
    </div>
    <div class="g-opciones" role="group" aria-label="Porcentaje de handicap">
      <button v-for="p in [100, 95]" :key="p" type="button" :aria-pressed="porcentaje === p" @click="porcentaje = p">Handicap al {{ p }} %</button>
    </div>
    <label v-if="ligas.length" class="g-dato">
      Cuenta para la liga
      <select v-model="ligaId" class="g-control">
        <option value="">Ninguna</option>
        <option v-for="l in ligas" :key="l.id" :value="l.id">{{ l.nombre }}</option>
      </select>
    </label>
    <label class="g-dato">Fecha<input v-model="fecha" class="g-control" type="date" /></label>

    <p v-if="error" class="g-error" role="alert">{{ error }}</p>
    <button class="g-boton ancho empezar" :disabled="!campo">Empezar</button>
  </form>
</template>

<style scoped>
.enlace-campo { display: inline-flex; align-items: center; }
.primero { margin-top: 18px; }
.primero .g-boton { margin-top: 14px; }
.jugador { cursor: pointer; }
.jugador input { width: 28px; height: 28px; accent-color: var(--g-bosque); }
.ficha { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding-bottom: 16px; font-size: 15px; }
.ficha .g-control { font-size: 17px; }
.recibe { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: center; }
.invitado { display: flex; align-items: flex-end; gap: 10px; }
.invitado label { flex: 1; }
.empezar { margin-top: 26px; }
</style>
