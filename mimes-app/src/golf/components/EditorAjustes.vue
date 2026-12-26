<script setup lang="ts">
/** EditorAjustes.vue — Como es la partida: tipo, final a ciegas, concursos y en que se cuenta. */
import { computed, ref } from 'vue'
import { CONCURSOS } from '../logica/motor/reparto'
import type { Ajustes, Hoyo } from '../logica/tipos'
import IconoLinea from './IconoLinea.vue'

const props = defineProps<{ hoyos: Hoyo[] }>()
const ajustes = defineModel<Ajustes>({ required: true })
const cambiar = (cambios: Partial<Ajustes>) => { ajustes.value = { ...ajustes.value, ...cambios } }

const TIPOS = [
  { valor: 'normal', texto: 'Normal' }, { valor: 'practica', texto: 'Práctica' }, { valor: 'simulador', texto: 'Simulador' },
] as const
const UNIDADES = ['puntos', '€', 'cañas']
const CIEGOS = computed(() => [0, 3, 6, 9].filter(n => n < props.hoyos.length))
// Un final a ciegas que no cabe en este recorrido no se aplica: se ve como «No»
const ciegos = computed(() => (CIEGOS.value.includes(ajustes.value.ciegos ?? 0) ? ajustes.value.ciegos ?? 0 : 0))

const tipo = ref(Object.keys(CONCURSOS)[0]!)
const hoyo = ref(0)
const concursos = computed(() => props.hoyos.flatMap(h => (ajustes.value.concursos?.[h.n] ?? []).map(t => ({ hoyo: h.n, tipo: t, nombre: CONCURSOS[t] ?? t }))))

function ponerConcurso(n: number, t: string, si: boolean) {
  const { [n]: delHoyo = [], ...resto } = ajustes.value.concursos ?? {}
  const tipos = si ? [...new Set([...delHoyo, t])] : delHoyo.filter(x => x !== t)
  cambiar({ concursos: tipos.length ? { ...resto, [n]: tipos } : resto })
}
function anadirConcurso() {
  if (!hoyo.value) return
  ponerConcurso(hoyo.value, tipo.value, true)
  hoyo.value = 0
}
</script>

<template>
  <div role="group" aria-label="Tipo de partida">
    <span class="titulo">Tipo de partida</span>
    <div class="g-opciones">
      <button v-for="t in TIPOS" :key="t.valor" type="button" :aria-pressed="(ajustes.tipo ?? 'normal') === t.valor" @click="cambiar({ tipo: t.valor })">{{ t.texto }}</button>
    </div>
    <p v-if="ajustes.tipo && ajustes.tipo !== 'normal'" class="g-ayuda">No cuenta para ligas, estadísticas ni hándicap.</p>
  </div>

  <div v-if="CIEGOS.length > 1" role="group" aria-label="Final a ciegas">
    <span class="titulo">Final a ciegas</span>
    <div class="g-opciones">
      <button v-for="n in CIEGOS" :key="n" type="button" :aria-pressed="ciegos === n" @click="cambiar({ ciegos: n })">{{ n ? `Últimos ${n}` : 'No' }}</button>
    </div>
    <p class="g-ayuda">Los resultados de los últimos hoyos no se ven hasta cerrar la partida.</p>
  </div>

  <div role="group" aria-label="En qué se cuenta">
    <span class="titulo">Las cuentas, en</span>
    <div class="g-opciones">
      <button v-for="u in UNIDADES" :key="u" type="button" :aria-pressed="(ajustes.unidad || 'puntos') === u" @click="cambiar({ unidad: u })">{{ u }}</button>
    </div>
    <p class="g-ayuda">La app solo lleva la cuenta: no mueve dinero.</p>
  </div>

  <div role="group" aria-label="Concursos">
    <span class="titulo">Concursos</span>
    <ul v-if="concursos.length" class="concursos">
      <li v-for="c in concursos" :key="`${c.hoyo}${c.tipo}`" class="g-chip">
        Hoyo {{ c.hoyo }} · {{ c.nombre }}
        <button type="button" :aria-label="`Quitar ${c.nombre} del hoyo ${c.hoyo}`" @click="ponerConcurso(c.hoyo, c.tipo, false)"><IconoLinea nombre="cerrar" :lado="16" /></button>
      </li>
    </ul>
    <div class="nuevo">
      <select v-model="tipo" class="g-control" aria-label="Concurso">
        <option v-for="(nombre, clave) in CONCURSOS" :key="clave" :value="clave">{{ nombre }}</option>
      </select>
      <select v-model.number="hoyo" class="g-control" aria-label="Hoyo del concurso" @change="anadirConcurso">
        <option :value="0">En el hoyo…</option>
        <option v-for="h in hoyos" :key="h.n" :value="h.n">Hoyo {{ h.n }} (par {{ h.par }})</option>
      </select>
    </div>
  </div>
</template>

<style scoped>
[role='group'] { margin-top: 18px; }
.titulo { font-weight: 600; }
.g-ayuda { margin-top: 6px; }
.concursos { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; list-style: none; }
.concursos .g-chip { min-height: 36px; padding-right: 4px; }
.concursos button { display: grid; place-items: center; width: 32px; height: 32px; border: 0; background: none; color: inherit; cursor: pointer; }
.nuevo { display: grid; grid-template-columns: 1.4fr 1fr; gap: 8px; }
</style>
