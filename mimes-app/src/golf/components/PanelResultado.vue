<script setup lang="ts">
/** PanelResultado.vue — El marcador: un panel por juego, las cuentas y cerrar la partida. */
import { computed, ref } from 'vue'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { filasDe, formatoDe, hoyosVisibles, juegosDe, ventajaDe } from '../logica/motor/catalogo'
import { lista, type ResultadoJuego } from '../logica/motor/nucleo'
import { concursosDe, type Cuentas } from '../logica/motor/reparto'
import { conUnidad, resumenParaCompartir } from '../logica/texto'
import { claveGolpe, type Partida } from '../logica/tipos'
import FichaJugador from './FichaJugador.vue'
import IconoLinea from './IconoLinea.vue'

const props = defineProps<{ partida: Partida; resultados: Map<string, ResultadoJuego>; cuentas: Cuentas }>()
const golf = useGolfStore()
const store = usePartidasStore()

const unidad = computed(() => props.partida.ajustes?.unidad || 'puntos')
const nombreDe = (ids: string[]) => lista(ids.map(store.apodo))

const paneles = computed(() => juegosDe(props.partida).flatMap((juego) => {
  const r = props.resultados.get(juego.id)
  if (!r) return []
  const formato = formatoDe(juego.formato)
  const ventaja = ventajaDe(props.partida, juego, store.apodo)
  const golpes = ventaja.golpes.filter(g => g.golpes).map(g => `${g.nombre} ${g.golpes > 0 ? `recibe ${g.golpes}` : `da ${-g.golpes}`}`)
  return [{
    juego, formato, r,
    hoyos: props.partida.hoyos.flatMap(h => (r.hoyos[h.n] ? [{ n: h.n, texto: r.hoyos[h.n]! }] : [])),
    ventaja: ventaja.recomendado === 0 && juego.pct === undefined
      ? ventaja.explica
      : `Hándicap al ${ventaja.pct} %. ${golpes.length ? `${lista(golpes)}.` : 'Nadie recibe golpes.'} ${ventaja.explica}`,
  }]
}))

const ocultos = computed(() => {
  const visibles = hoyosVisibles(props.partida)
  return visibles === undefined ? 0 : props.partida.hoyos.length - visibles
})
const concursos = computed(() => concursosDe(props.partida))
const conValor = computed(() => juegosDe(props.partida).some(j => j.valor))
const balance = computed(() => [...props.cuentas.saldos].filter(([, s]) => s).sort((a, b) => b[1] - a[1]))

// ---------- Cerrar ----------

const faltan = computed(() => {
  const filas = filasDe(props.partida)
  return props.partida.hoyos.reduce((n, h) => n + filas.filter((f) => {
    const g = props.partida.golpes[claveGolpe(f.id, h.n)]
    return !g?.raya && (g?.golpes ?? null) === null
  }).length, 0)
})
const dudas = computed(() => store.dudasDe(props.partida))
const avisos = computed(() => paneles.value.flatMap(p => (p.r.pendiente ? [p.r.pendiente] : [])))
const miId = computed(() => golf.identidad?.id)
const puedeCambiar = computed(() => golf.esAdmin || props.partida.creadaPor === miId.value || props.partida.jugadores.some(j => j.id === miId.value))

function cerrar() {
  const aviso = faltan.value === 1 ? 'Falta 1 hoyo por apuntar.' : `Faltan ${faltan.value} hoyos por apuntar.`
  if (faltan.value && !confirm(`${aviso} Cada juego se cierra con lo jugado. ¿Cerrar igualmente?`)) return
  store.editarPartida(props.partida.id, { estado: 'cerrada' })
}

const copiado = ref(false)
async function compartir() {
  const text = resumenParaCompartir(props.partida, props.resultados, props.cuentas, store.apodo)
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
  <p v-if="ocultos" class="ciegos"><IconoLinea nombre="ciego" :lado="20" /> Final a ciegas: {{ ocultos === 1 ? 'el último hoyo no se ve' : `los últimos ${ocultos} hoyos no se ven` }} hasta cerrar.</p>

  <section v-for="(p, i) in paneles" :key="p.juego.id" class="juego" :class="i ? 'g-tarjeta' : 'g-panel'" :aria-label="p.formato.nombre">
    <header>
      <h2>{{ p.formato.nombre }}</h2>
      <span v-if="p.juego.valor" class="g-chip" :class="{ oscuro: !i }">{{ conUnidad(p.juego.valor, unidad) }} el punto</span>
    </header>
    <p class="estado">{{ p.r.estado }}</p>
    <ol class="g-lista">
      <li v-for="f in p.r.filas" :key="f.id" class="g-fila">
        <span class="g-puesto">{{ f.puesto ?? '–' }}</span>
        <FichaJugador :ids="f.miembros" :lado="36" />
        <span class="g-crece">
          <strong>{{ nombreDe(f.miembros) }}</strong>
          <small v-if="f.detalle">{{ f.detalle }}</small>
        </span>
        <span class="g-cifra">{{ f.marcador }}</span>
      </li>
    </ol>
    <details v-if="p.hoyos.length">
      <summary>Hoyo a hoyo</summary>
      <ol class="hoyos">
        <li v-for="h in p.hoyos" :key="h.n"><b>{{ h.n }}</b> {{ h.texto }}</li>
      </ol>
    </details>
    <details>
      <summary>Reglas y hándicap</summary>
      <p>{{ p.formato.reglas }}</p>
      <p>{{ p.ventaja }}</p>
    </details>
  </section>

  <section v-if="concursos.length" class="g-tarjeta bloque" aria-label="Concursos">
    <h2 class="g-rotulo">Concursos</h2>
    <ul class="g-lista">
      <li v-for="c in concursos" :key="`${c.hoyo.n}${c.tipo}`" class="g-fila">
        <span class="g-crece"><strong>{{ c.nombre }}</strong><small>Hoyo {{ c.hoyo.n }}</small></span>
        <span v-if="c.ganador" class="ganador"><FichaJugador :ids="c.ganador" :lado="30" /> {{ store.apodo(c.ganador) }}</span>
        <span v-else class="g-ayuda">Sin apuntar</span>
      </li>
    </ul>
  </section>

  <section v-if="conValor" class="g-tarjeta bloque" aria-label="Cuentas">
    <h2 class="g-rotulo">Cuentas</h2>
    <p v-if="!cuentas.pagos.length" class="g-ayuda">{{ partida.estado === 'cerrada' ? 'Todos en paz: nadie debe nada.' : 'De momento, todos en paz.' }}</p>
    <template v-else>
      <ul class="pagos">
        <li v-for="pago in cuentas.pagos" :key="`${pago.de}${pago.a}`">
          <FichaJugador :ids="pago.de" :lado="30" /> <strong>{{ store.apodo(pago.de) }}</strong>
          <span class="flecha"><IconoLinea nombre="adelante" :lado="18" /> {{ conUnidad(pago.cuanto, unidad) }}</span>
          <FichaJugador :ids="pago.a" :lado="30" /> <strong>{{ store.apodo(pago.a) }}</strong>
        </li>
      </ul>
      <p class="g-ayuda">{{ partida.estado === 'cerrada' ? 'Con los menos pagos posibles.' : 'Así quedaría si acabara ahora.' }} La app solo lleva la cuenta.</p>
      <details>
        <summary>De dónde sale</summary>
        <p>Balance: {{ balance.map(([id, s]) => `${store.apodo(id)} ${s > 0 ? '+' : ''}${conUnidad(s, unidad)}`).join(' · ') }}</p>
        <p v-for="j in cuentas.porJuego" :key="j.juego">
          <b>{{ j.nombre }}</b> ({{ conUnidad(j.valor, unidad) }} el punto):
          {{ [...j.saldos].filter(([, s]) => s).map(([id, s]) => `${store.apodo(id)} ${s > 0 ? '+' : ''}${conUnidad(s, unidad)}`).join(' · ') }}
        </p>
      </details>
    </template>
  </section>

  <p v-if="dudas" class="g-error" role="alert">
    {{ partida.estado === 'cerrada'
      ? 'Otro móvil cerró la partida y aquí hay hoyos que no coinciden. Reábrela para aclararlos en Apuntar.'
      : 'Dos móviles apuntaron distinto. Aclara en Apuntar los hoyos marcados en naranja y ya podrás cerrar.' }}
  </p>
  <p v-for="a in avisos" :key="a" class="g-ayuda aviso">{{ a }}</p>

  <div class="acciones">
    <template v-if="puedeCambiar">
      <button v-if="partida.estado === 'en_juego'" class="g-boton ancho" :disabled="dudas > 0" @click="cerrar"><IconoLinea nombre="hecho" /> Cerrar partida</button>
      <button v-else class="g-boton claro ancho" @click="store.editarPartida(partida.id, { estado: 'en_juego' })"><IconoLinea nombre="lapiz" /> Reabrir para corregir</button>
    </template>
    <button class="g-boton claro ancho" @click="compartir"><IconoLinea nombre="compartir" /> {{ copiado ? 'Resultado copiado' : 'Compartir resultado' }}</button>
  </div>
</template>

<style scoped>
.ciegos { display: flex; align-items: center; gap: 8px; margin-top: 14px; padding: 10px 14px; border-radius: 12px; background: var(--g-aviso); font-size: 15px; }
.juego, .bloque { margin-top: 12px; }
.juego { padding-bottom: 6px; }
.juego header { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.juego h2 { font-family: var(--g-titular); font-size: 30px; line-height: 1; }
.estado { margin: 4px 0 6px; font-weight: 600; }
.g-panel .estado { color: var(--g-green); }
.g-tarjeta .estado { color: var(--g-bosque); }
.g-fila { gap: 10px; min-height: 58px; padding: 8px 0; }
.g-panel .g-puesto { color: #fff; }

details { border-top: 1px solid var(--g-linea); }
.g-panel details { border-color: rgb(255 255 255 / 16%); }
summary { display: flex; align-items: center; min-height: 46px; font-weight: 600; cursor: pointer; }
details p { padding-bottom: 12px; font-size: 16px; line-height: 1.4; }
.g-tarjeta details p, .hoyos { color: var(--g-tinta-suave); }
.g-panel details p, .g-panel .hoyos { color: #d5e6da; }
.hoyos { display: grid; gap: 6px; padding-bottom: 12px; list-style: none; font-size: 16px; line-height: 1.3; }
.hoyos li { display: grid; grid-template-columns: 28px 1fr; }
.hoyos b { font-family: var(--g-titular); font-size: 20px; line-height: 1.05; color: var(--g-tinta); }
.g-panel .hoyos b { color: #fff; }

.bloque { padding-top: 14px; }
.bloque .g-rotulo { margin-top: 0; }
.ganador { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; }
.pagos { display: grid; gap: 10px; margin: 4px 0 10px; list-style: none; }
.pagos li { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 18px; }
.flecha { display: inline-flex; align-items: center; gap: 4px; margin: 0 4px; padding: 4px 10px; border-radius: 999px; background: var(--g-rocio); color: var(--g-bosque); font-weight: 600; white-space: nowrap; }
.aviso { margin-top: 12px; }
.acciones { display: grid; gap: 10px; margin-top: 18px; }
</style>
