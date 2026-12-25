<script setup lang="ts">
/** CampoView.vue — Copiar un campo de la tarjeta: pares, handicaps y barras. */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePartidasStore } from '../stores/partidasStore'
import { sumaPar } from '../logica/puntuacion'
import { leerNumero } from '../logica/texto'

const router = useRouter()
const store = usePartidasStore()
const id = useRoute().params.id as string | undefined
const original = store.datos.campos.find(c => c.id === id)

const texto = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))

const nombre = ref(original?.nombre ?? '')
// Siempre 18 en memoria: pasar a 9 y volver no pierde lo escrito
const hoyos = ref(Array.from({ length: 18 }, (_, i) => ({
  n: i + 1, par: original?.hoyos[i]?.par ?? 4, hcp: texto(original?.hoyos[i]?.hcp),
})))
const cuantos = ref(original?.hoyos.length ?? 18)
const visibles = computed(() => hoyos.value.slice(0, cuantos.value))
const barras = ref(original?.barras.map(b => ({ nombre: b.nombre, valor: texto(b.valor), slope: texto(b.slope) }))
  ?? [{ nombre: 'Amarillas', valor: '', slope: '' }])

const repetidos = computed(() => {
  const vistos = visibles.value.map(h => h.hcp.trim()).filter(Boolean)
  return new Set(vistos.filter((h, i) => vistos.indexOf(h) !== i))
})

// Un toque pasa al siguiente: 4, 5, 3 (y 6, que existe)
const SIGUIENTE: Record<number, number> = { 4: 5, 5: 3, 3: 6, 6: 4 }

const error = ref('')
function guardar() {
  if (!nombre.value.trim()) return void (error.value = 'Ponle nombre al campo.')
  const h = visibles.value.map(x => ({ n: x.n, par: x.par, hcp: Number(x.hcp) }))
  if (h.some(x => !Number.isInteger(x.hcp) || x.hcp < 1 || x.hcp > 18)) {
    return void (error.value = 'Falta algún handicap de hoyo. Son números del 1 al 18.')
  }
  if (repetidos.value.size) return void (error.value = `El handicap ${[...repetidos.value].join(', ')} está repetido.`)

  const b = barras.value.filter(x => x.nombre.trim())
    .map(x => ({ nombre: x.nombre.trim(), valor: leerNumero(x.valor), slope: leerNumero(x.slope) }))
  if (b.some(x => x.valor === undefined || (x.valor !== null && (x.valor < 20 || x.valor > 90)))) {
    return void (error.value = 'Revisa el valor de campo: suele estar entre 55 y 78.')
  }
  if (b.some(x => x.slope === undefined || (x.slope !== null && (x.slope < 55 || x.slope > 155)))) {
    return void (error.value = 'Revisa el slope: va de 55 a 155.')
  }
  if (new Set(b.map(x => x.nombre)).size < b.length) return void (error.value = 'Hay dos barras con el mismo nombre.')

  const campo = {
    id: original?.id ?? crypto.randomUUID(),
    nombre: nombre.value.trim(),
    hoyos: h,
    barras: b.map(x => ({ nombre: x.nombre, valor: x.valor!, slope: x.slope! })),
  }
  store.guardarCampo(campo)
  void router.replace(original ? { name: 'golf-inicio' } : { name: 'golf-nueva', query: { campo: campo.id } })
}
</script>

<template>
  <h1 class="g-titulo">{{ original ? 'Corregir campo' : 'Nuevo campo' }}</h1>
  <p class="g-ayuda">
    {{ original ? 'Las partidas ya empezadas no cambian: guardan su propia copia.' : 'Cópialo de la tarjeta. Solo se hace una vez y lo ve todo el grupo.' }}
  </p>

  <form @submit.prevent="guardar">
    <label class="g-dato">Nombre<input v-model="nombre" class="g-control" required maxlength="60" autocomplete="off" /></label>
    <div class="g-opciones" role="group" aria-label="Número de hoyos">
      <button v-for="n in [18, 9]" :key="n" type="button" :aria-pressed="cuantos === n" @click="cuantos = n">{{ n }} hoyos</button>
    </div>

    <h2 class="g-subtitulo">Hoyos</h2>
    <p class="g-ayuda">Toca el par para cambiarlo. El handicap es el número de dificultad que trae la tarjeta.</p>
    <div class="hoyos">
      <div v-for="h in visibles" :key="h.n" class="hoyo" role="group" :aria-label="`Hoyo ${h.n}`">
        <span class="n">{{ h.n }}</span>
        <button type="button" :aria-label="`Par ${h.par}. Cambiar`" @click="h.par = SIGUIENTE[h.par]!">Par {{ h.par }}</button>
        <input
          v-model="h.hcp" class="g-control" :class="{ repetido: repetidos.has(h.hcp.trim()) }" inputmode="numeric" maxlength="2"
          placeholder="Hcp" :aria-label="`Handicap del hoyo ${h.n}`" autocomplete="off"
        />
      </div>
    </div>
    <p class="g-ayuda">Par total: {{ sumaPar(visibles.map(h => ({ ...h, hcp: 0 }))) }}</p>

    <h2 class="g-subtitulo">Barras</h2>
    <p class="g-ayuda">El valor de campo y el slope sirven para calcular los golpes de cada uno. Si no los sabes, déjalos vacíos.</p>
    <div v-for="(b, i) in barras" :key="i" class="barra">
      <label>Barra<input v-model="b.nombre" class="g-control" maxlength="40" autocomplete="off" /></label>
      <label>Valor<input v-model="b.valor" class="g-control" inputmode="decimal" placeholder="71,2" autocomplete="off" /></label>
      <label>Slope<input v-model="b.slope" class="g-control" inputmode="numeric" placeholder="128" autocomplete="off" /></label>
    </div>
    <button type="button" class="g-enlace" @click="barras.push({ nombre: '', valor: '', slope: '' })">Añadir barra</button>

    <p v-if="error" class="g-error" role="alert">{{ error }}</p>
    <button class="g-boton ancho guardar">Guardar campo</button>
  </form>
</template>

<style scoped>
.hoyos { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 8px 18px; margin: 12px 0; }
.hoyo { display: flex; align-items: center; gap: 6px; }
.n { width: 24px; font-family: var(--g-titular); font-size: 22px; text-align: right; }
.hoyo button { flex: none; width: 62px; height: 48px; border: 1.5px solid #8ba193; border-radius: 10px; background: #fff; font-weight: 600; cursor: pointer; }
.hoyo .g-control { min-width: 0; min-height: 48px; margin: 0; padding: 0 6px; text-align: center; }
.repetido { border-color: var(--g-error); color: var(--g-error); }
.barra { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 8px; margin-top: 12px; font-size: 15px; }
.barra .g-control { padding: 0 10px; font-size: 17px; }
.guardar { margin-top: 24px; }
</style>
