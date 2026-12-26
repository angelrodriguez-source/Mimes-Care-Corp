<script setup lang="ts">
/** HistorialCampo.vue — Quien ha tocado un campo y que: los ultimos cambios, de lo mas reciente a lo primero. */
import { ref } from 'vue'
import { usePartidasStore } from '../stores/partidasStore'
import { historialCampo } from '../services/golfService'
import { diaDeMarca } from '../logica/texto'
import type { CambioCampo } from '../logica/tipos'

const props = defineProps<{ campoId: string }>()
const store = usePartidasStore()

const cambios = ref<CambioCampo[] | null>(null)
const estado = ref<'cerrado' | 'cargando' | 'abierto' | 'fallo'>('cerrado')

async function abrir() {
  estado.value = 'cargando'
  const { datos } = await historialCampo(props.campoId)
  cambios.value = datos ?? null
  estado.value = datos ? 'abierto' : 'fallo'
}

function texto(c: CambioCampo): string {
  switch (c.que) {
    case 'creado': return 'lo dio de alta'
    case 'tarjeta': return c.detalle?.nombre ? `cambió la tarjeta (antes: «${c.detalle.nombre}», par ${parDe(c)})` : 'cambió la tarjeta'
    case 'greens': {
      const hoyos = (c.detalle?.hoyos ?? []) as number[]
      return hoyos.length === 1 ? `tocó el green del ${hoyos[0]}` : `tocó ${hoyos.length} greens`
    }
    case 'retirado': return 'lo retiró de la lista'
    case 'recuperado': return 'lo recuperó'
  }
}
const parDe = (c: CambioCampo) => ((c.detalle?.hoyos ?? []) as { par?: number }[]).reduce((suma, h) => suma + (h.par ?? 0), 0)
</script>

<template>
  <section class="historial" aria-label="Cambios del campo">
    <button v-if="estado !== 'abierto'" type="button" class="g-enlace" :disabled="estado === 'cargando'" @click="abrir">
      {{ estado === 'cargando' ? 'Cargando…' : 'Ver quién lo ha tocado' }}
    </button>
    <p v-if="estado === 'fallo'" class="g-ayuda">No se ha podido cargar. Hace falta conexión.</p>
    <template v-if="estado === 'abierto' && cambios">
      <h2 class="g-subtitulo">Cambios</h2>
      <p v-if="!cambios.length" class="g-ayuda">Sin cambios apuntados: es de antes de que se llevara la cuenta.</p>
      <ol v-else>
        <li v-for="c in cambios" :key="c.id"><strong>{{ store.apodo(c.por) }}</strong> {{ texto(c) }} <small>{{ diaDeMarca(c.cuando) }}</small></li>
      </ol>
    </template>
  </section>
</template>

<style scoped>
.historial { margin-top: 22px; }
ol { margin-top: 8px; list-style: none; }
li { padding: 9px 0; }
li + li { border-top: 1px solid var(--g-linea); }
small { display: block; color: var(--g-tinta-suave); font-size: 14px; }
</style>
