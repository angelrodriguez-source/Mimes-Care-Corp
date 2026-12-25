<script setup lang="ts">
/**
 * EditorJuegos.vue — A que se juega: uno o varios juegos sobre la misma tarjeta.
 * El primero es el principal: manda en la pantalla de apuntar.
 */
import { computed, ref } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import {
  bandosIniciales, comprobarJuego, comprobarMezcla, FAMILIAS, FORMATOS, formatoDe, formatosPara, sugerir, ventajaDe,
} from '../logica/motor/catalogo'
import { lista } from '../logica/motor/nucleo'
import { juegoNuevo } from '../logica/partida'
import { conUnidad } from '../logica/texto'
import type { Juego, Partida } from '../logica/tipos'
import ConfigJuego from './ConfigJuego.vue'
import HojaInferior from './HojaInferior.vue'
import IconoLinea from './IconoLinea.vue'

/** `partida` puede ser un borrador: de ella salen los jugadores y sus handicaps */
const props = defineProps<{ partida: Partida }>()
const juegos = defineModel<Juego[]>({ required: true })
const store = usePartidasStore()

const ids = computed(() => props.partida.jugadores.map(j => j.id))
const conHcp = computed(() => props.partida.jugadores.map(j => ({ id: j.id, hcp: j.hcpCampo ?? j.hcp })))
const unidad = computed(() => props.partida.ajustes?.unidad || 'puntos')

const tarjetas = computed(() => juegos.value.map((juego) => {
  const formato = formatoDe(juego.formato)
  const ventaja = ventajaDe({ ...props.partida, juegos: [juego] }, juego, store.apodo)
  const golpes = ventaja.golpes.filter(g => g.golpes).map(g => `${g.nombre} ${g.golpes > 0 ? g.golpes : `+${-g.golpes}`}`)
  return {
    juego, formato,
    fallo: comprobarJuego(juego, ids.value),
    bandos: formato.bandos ? (juego.bandos ?? []).map(b => lista(b.map(store.apodo))).join('  ·  ') : '',
    quien: !formato.bandos && juego.quien ? `Juegan ${lista(juego.quien.map(store.apodo))}` : '',
    valor: juego.valor ? `${conUnidad(juego.valor, unidad.value)} el punto` : '',
    golpes: golpes.length ? `Golpes: ${golpes.join(' · ')}` : '',
  }
}))
const mezcla = computed(() => (tarjetas.value.some(t => t.fallo) ? null : comprobarMezcla(juegos.value)))

// ---------- Elegir ----------

const eligiendo = ref(false)
const animo = ref<'competir' | 'relax'>('competir')
const prisa = ref(false)
const sugeridos = computed(() => sugerir(ids.value.length, animo.value, prisa.value).map(s => ({ ...s, formato: formatoDe(s.formato) })))
const validos = computed(() => formatosPara(ids.value.length))
const familias = computed(() => FAMILIAS.map(f => ({ ...f, formatos: validos.value.filter(x => x.familia === f.id) })).filter(f => f.formatos.length))
const noEncajan = computed(() => FORMATOS.filter(f => !validos.value.includes(f)).map(f => f.nombre))

function anadir(id: string) {
  const formato = formatoDe(id)
  const nuevo: Juego = { ...juegoNuevo(id, juegos.value), ...(formato.bandos ? { bandos: bandosIniciales(formato, conHcp.value) } : {}) }
  juegos.value = [...juegos.value, nuevo]
  eligiendo.value = false
  if (formato.bandos) ajustando.value = nuevo.id
}
const quitar = (id: string) => { juegos.value = juegos.value.filter(j => j.id !== id) }
const hacerPrincipal = (id: string) => { juegos.value = [...juegos.value].sort((a, b) => Number(b.id === id) - Number(a.id === id)) }

// ---------- Ajustar ----------

const ajustando = ref<string | null>(null)
const enAjuste = computed({
  get: () => juegos.value.find(j => j.id === ajustando.value),
  set: (cambiado) => { if (cambiado) juegos.value = juegos.value.map(j => (j.id === cambiado.id ? cambiado : j)) },
})
const hojaAjuste = computed({ get: () => !!enAjuste.value, set: (abierta) => { if (!abierta) ajustando.value = null } })
</script>

<template>
  <ul class="juegos">
    <li v-for="(t, i) in tarjetas" :key="t.juego.id" class="g-tarjeta">
      <div class="cabeza">
        <h3>{{ t.formato.nombre }}</h3>
        <span v-if="i === 0 && tarjetas.length > 1" class="g-chip">Principal</span>
        <button type="button" class="g-icono" :aria-label="`Quitar ${t.formato.nombre}`" @click="quitar(t.juego.id)"><IconoLinea nombre="cerrar" /></button>
      </div>
      <p class="g-ayuda">{{ t.formato.mecanica }}.</p>
      <p v-for="linea in [t.bandos, t.quien, t.golpes, t.valor].filter(Boolean)" :key="linea" class="linea">{{ linea }}</p>
      <p v-if="t.fallo" class="g-error" role="alert">{{ t.fallo }}</p>
      <div class="pie">
        <button type="button" class="g-boton claro bajo" @click="ajustando = t.juego.id"><IconoLinea nombre="ajustes" :lado="18" /> Ajustar</button>
        <button v-if="i > 0" type="button" class="g-enlace" @click="hacerPrincipal(t.juego.id)">Hacer principal</button>
      </div>
    </li>
  </ul>
  <p v-if="mezcla" class="g-error" role="alert">{{ mezcla }}</p>
  <button type="button" class="g-boton claro ancho otro" @click="eligiendo = true">
    <IconoLinea nombre="mas" /> {{ juegos.length ? 'Añadir otro juego' : 'Elegir juego' }}
  </button>
  <p v-if="juegos.length > 1" class="g-ayuda">Los golpes se apuntan una vez y valen para todos los juegos.</p>

  <HojaInferior v-model="eligiendo" titulo="¿A qué jugamos?">
    <div class="g-pestanas" role="group" aria-label="Con qué ánimo">
      <button type="button" :aria-pressed="animo === 'competir'" @click="animo = 'competir'">A competir</button>
      <button type="button" :aria-pressed="animo === 'relax'" @click="animo = 'relax'">De relax</button>
      <button type="button" :aria-pressed="prisa" @click="prisa = !prisa"><IconoLinea nombre="reloj" :lado="18" /> Con prisa</button>
    </div>
    <h3 class="g-rotulo">Para {{ ids.length === 1 ? 'uno' : `${ids.length}` }}, os propongo</h3>
    <ul class="formatos">
      <li v-for="s in sugeridos" :key="s.formato.id">
        <button type="button" class="sugerido" @click="anadir(s.formato.id)">
          <strong>{{ s.formato.nombre }}</strong>
          <span>{{ s.porque }}</span>
        </button>
      </li>
    </ul>
    <template v-for="f in familias" :key="f.id">
      <h3 class="g-rotulo">{{ f.nombre }}</h3>
      <ul class="formatos">
        <li v-for="x in f.formatos" :key="x.id">
          <button type="button" @click="anadir(x.id)">
            <strong>{{ x.nombre }}</strong>
            <span>{{ x.mecanica }}</span>
          </button>
        </li>
      </ul>
    </template>
    <p v-if="noEncajan.length" class="g-ayuda fuera">Con {{ ids.length }} {{ ids.length === 1 ? 'jugador' : 'jugadores' }} no encajan: {{ lista(noEncajan) }}.</p>
  </HojaInferior>

  <HojaInferior v-model="hojaAjuste" :titulo="enAjuste ? formatoDe(enAjuste.formato).nombre : ''">
    <template v-if="enAjuste">
      <ConfigJuego v-model="enAjuste" :partida="partida" />
      <button type="button" class="g-boton ancho listo" @click="ajustando = null">Listo</button>
    </template>
  </HojaInferior>
</template>

<style scoped>
.juegos { display: grid; gap: 10px; list-style: none; }
.juegos .g-tarjeta { padding: 14px 16px; }
.cabeza { display: flex; align-items: center; gap: 10px; }
.cabeza h3 { flex: 1; font-family: var(--g-titular); font-size: 26px; line-height: 1; }
.cabeza .g-icono { margin: -8px -10px -8px 0; }
.linea { margin-top: 6px; font-size: 16px; }
.pie { display: flex; align-items: center; gap: 16px; margin-top: 12px; }
.otro { margin-top: 10px; }
.otro + .g-ayuda { margin-top: 8px; text-align: center; }

.g-hoja-rotulo { margin-top: 20px; }
.formatos { display: grid; gap: 8px; list-style: none; }
.formatos button {
  display: block;
  width: 100%;
  min-height: 64px;
  padding: 10px 14px;
  border: 1.5px solid var(--g-borde);
  border-radius: 14px;
  background: #fff;
  text-align: left;
  cursor: pointer;
}
.formatos button:active { background: var(--g-rocio); }
.formatos strong { display: block; font-size: 18px; font-weight: 600; }
.formatos span { display: block; color: var(--g-tinta-suave); font-size: 15px; line-height: 1.3; }
.formatos .sugerido { border-color: var(--g-bosque); background: var(--g-rocio); }
.fuera { margin-top: 18px; }
.listo { margin-top: 20px; }
</style>
