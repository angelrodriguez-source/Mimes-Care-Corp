<script setup lang="ts">
/**
 * DistanciaGreen.vue — Metros al centro del green. Los greens no vienen de
 * ningun mapa: los marca el grupo la primera vez que pasa y quedan para siempre.
 */
import { computed, ref, watch } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { escribirDistancia } from '../logica/cercania'
import type { AlGreen } from '../utils/alGreen'
import IconoLinea from './IconoLinea.vue'

const props = defineProps<{ alGreen: AlGreen }>()
const store = usePartidasStore()

/** Con mas error que este no se deja marcar: el green quedaria mal para todo el grupo */
const PRECISION_PARA_MARCAR = 25

const marcando = ref(false)
watch(() => props.alGreen.numero, () => { marcando.value = false })
const afinando = computed(() => !props.alGreen.aqui || props.alGreen.aqui.precision > PRECISION_PARA_MARCAR)
function marcar() {
  const { aqui, campo, numero } = props.alGreen
  if (!aqui || !campo || afinando.value) return
  store.marcarGreen(campo.id, numero, aqui.punto)
  marcando.value = false
}
</script>

<template>
  <section v-if="alGreen.campo" class="green" aria-label="Distancia al green">
    <button v-if="alGreen.estado === 'apagado'" type="button" class="g-chip encender" @click="alGreen.encender()">
      <IconoLinea nombre="ubicacion" :lado="18" /> Distancia al green
    </button>
    <p v-else-if="alGreen.estado === 'buscando'" class="g-ayuda"><IconoLinea nombre="ubicacion" :lado="18" /> Buscando señal…</p>
    <p v-else-if="alGreen.estado === 'sin-permiso'" class="g-ayuda">Para ver la distancia, da permiso de ubicación a esta web en el navegador.</p>

    <template v-else-if="marcando">
      <p class="aviso">Ponte en el centro del green del hoyo {{ alGreen.numero }} y pulsa. Queda marcado para todo el grupo.</p>
      <div class="botones">
        <button type="button" class="g-boton bajo" :disabled="afinando" @click="marcar">Estoy en el centro</button>
        <button type="button" class="g-enlace" @click="marcando = false">Cancelar</button>
      </div>
      <p v-if="afinando" class="g-ayuda">La señal aún es floja{{ alGreen.aqui ? ` (± ${Math.round(alGreen.aqui.precision)} m)` : '' }}. Espera unos segundos a cielo abierto.</p>
    </template>

    <template v-else>
      <p v-if="alGreen.metros !== null" class="metros">
        <IconoLinea nombre="bandera" :lado="20" />
        <b>{{ alGreen.metros < 1000 ? `${Math.round(alGreen.metros)} m` : escribirDistancia(alGreen.metros) }}</b>
        <span>al centro del green<template v-if="alGreen.dudosa"> · señal floja, ± {{ alGreen.dudosa }} m</template></span>
      </p>
      <p v-else class="g-ayuda"><IconoLinea nombre="bandera" :lado="18" /> Este green aún no está marcado.</p>
      <button type="button" class="g-enlace" @click="marcando = true">{{ alGreen.green ? 'Corregir' : 'Marcarlo' }}</button>
    </template>
  </section>
</template>

<style scoped>
.green { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; margin: 0 0 10px; }
.green p { display: flex; align-items: center; gap: 8px; }
.encender { min-height: 40px; border: 1.5px solid var(--g-borde); background: #fff; color: var(--g-tinta); cursor: pointer; }
.metros { flex: 1; min-width: 0; }
.metros b { font-family: var(--g-titular); font-size: 34px; font-weight: 400; line-height: 1; white-space: nowrap; }
.metros span { color: var(--g-tinta-suave); font-size: 15px; }
.metros svg, .g-ayuda svg { flex: none; color: var(--g-calle); }
.g-enlace { min-height: 40px; }
.aviso { flex: 1 1 100%; font-weight: 600; }
.botones { display: flex; align-items: center; gap: 18px; }
</style>
