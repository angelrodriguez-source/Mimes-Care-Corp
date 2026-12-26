<script setup lang="ts">
/**
 * AvisosMovil.vue — Encender y apagar en este móvil los avisos de mensajes nuevos.
 * Entera, en el perfil; `breve`, un recordatorio en «Peña» mientras no se hayan encendido.
 */
import { computed, onMounted, ref } from 'vue'
import { useGolfStore } from '../stores/golfStore'
import { explicarFallo } from '../services/golfService'
import { almacen } from '../guia/modo'
import { ajustar, apagar, encender, mirar, probar, type Avisos } from '../utils/avisos'
import IconoLinea from './IconoLinea.vue'

const props = defineProps<{ breve?: boolean }>()
const golf = useGolfStore()
const yo = computed(() => golf.identidad?.id ?? '')

const avisos = ref<Avisos | null>(null)
const soloMios = ref(false)
const ocupado = ref(false)
const nota = ref('')

/** El recordatorio se puede despachar: no vuelve a salir en este móvil */
const VISTO = 'mimesgolf-avisos-visto'
const despachado = ref(almacen.getItem(VISTO) === '1')
function ahoraNo() {
  almacen.setItem(VISTO, '1')
  despachado.value = true
}

/** Por que no se pueden encender, cuando no se puede */
const PEGAS: Partial<Record<Avisos, string>> = {
  'sin-soporte': 'Este navegador no admite avisos.',
  instalar: 'En iPhone y iPad los avisos solo funcionan con la app en la pantalla de inicio: en Safari, toca «Compartir» y «Añadir a pantalla de inicio»; luego ábrela desde su icono y vuelve aquí.',
  bloqueado: 'Los avisos están bloqueados para esta web. Se cambia en los ajustes del navegador, en los permisos de este sitio.',
  'sin-clave': 'Los avisos aún se están preparando. Prueba dentro de un rato.',
}
const pega = computed(() => (avisos.value ? PEGAS[avisos.value] : undefined))
const visible = computed(() => (props.breve ? !despachado.value && (avisos.value === 'apagado' || avisos.value === 'instalar') : avisos.value !== null))

/** Mientras dura, los botones no admiten otro toque; y si algo salta, no se quedan cogidos */
async function ocupando(hacer: () => Promise<void>) {
  ocupado.value = true
  try {
    await hacer()
  } catch {
    nota.value = 'No se ha podido. Prueba de nuevo.'
  } finally {
    ocupado.value = false
  }
}

async function cargar() {
  // El recordatorio ya despachado no pregunta nada
  if (props.breve && despachado.value) return
  const estado = await mirar()
  avisos.value = estado.avisos
  soloMios.value = estado.soloMios
}

async function activar() {
  nota.value = ''
  await ocupando(async () => {
    // El permiso se pide dentro de `encender`, lo primero: tiene que salir de este toque
    const res = await encender(yo.value, soloMios.value)
    avisos.value = res.avisos
    nota.value = res.fallo ? `No se han podido activar. ${explicarFallo(res.fallo.codigo)}` : res.avisos === 'encendido' ? 'Activados. Te avisaremos de los mensajes nuevos.' : ''
  })
}

async function desactivar() {
  nota.value = ''
  await ocupando(apagar)
  await cargar()
}

async function cambiarSoloMios() {
  const fallo = await ajustar(yo.value, soloMios.value)
  nota.value = fallo ? `No se ha guardado. ${explicarFallo(fallo.codigo)}` : ''
}

async function prueba() {
  await ocupando(async () => {
    nota.value = await probar() ? 'Enviado. Debería llegarte en unos segundos.' : 'No se ha podido enviar la prueba. Prueba dentro de un rato.'
  })
}

onMounted(cargar)
</script>

<template>
  <aside v-if="breve && visible" class="g-tarjeta recordatorio">
    <IconoLinea nombre="campana" />
    <div>
      <p><strong>Entérate al momento</strong></p>
      <p class="g-ayuda">{{ pega ?? 'Activa los avisos y te llegará una notificación con cada mensaje nuevo.' }}</p>
      <p v-if="nota" class="g-ayuda" role="status">{{ nota }}</p>
      <div class="botones">
        <button v-if="avisos === 'apagado'" type="button" class="g-boton bajo" :disabled="ocupado" @click="activar">Activar avisos</button>
        <button type="button" class="g-enlace" @click="ahoraNo">{{ avisos === 'apagado' ? 'Ahora no' : 'Entendido' }}</button>
      </div>
    </div>
  </aside>

  <section v-else-if="!breve && visible" class="g-tarjeta avisos" aria-label="Avisos">
    <div class="fila">
      <IconoLinea nombre="campana" />
      <div class="g-crece">
        <strong>Avisos de mensajes</strong>
        <small>{{ avisos === 'encendido' ? 'Activados en este móvil' : 'Una notificación con cada mensaje nuevo' }}</small>
      </div>
      <button v-if="avisos === 'apagado'" type="button" class="g-boton bajo" :disabled="ocupado" @click="activar">Activar</button>
      <button v-else-if="avisos === 'encendido'" type="button" class="g-boton claro bajo" :disabled="ocupado" @click="desactivar">Desactivar</button>
    </div>
    <p v-if="pega" class="g-ayuda">{{ pega }}</p>
    <template v-if="avisos === 'encendido'">
      <label class="casilla"><input v-model="soloMios" type="checkbox" @change="cambiarSoloMios" /> Solo lo que va para mí <small>(privados, insultos, halagos y «Para ti»)</small></label>
      <button type="button" class="g-enlace" :disabled="ocupado" @click="prueba">Enviarme un aviso de prueba</button>
    </template>
    <p v-if="nota" class="g-ayuda" role="status">{{ nota }}</p>
  </section>
</template>

<style scoped>
.recordatorio { display: flex; gap: 12px; margin-top: 12px; padding: 14px 16px; }
.recordatorio > svg { flex: none; margin-top: 2px; color: var(--g-bandera); }
.recordatorio .g-ayuda { margin-top: 2px; }
.botones { display: flex; align-items: center; gap: 16px; margin-top: 10px; }

.avisos { display: grid; gap: 10px; padding: 14px 16px; }
.fila { display: flex; align-items: center; gap: 12px; }
.fila > svg { flex: none; color: var(--g-tinta-suave); }
.fila small { display: block; color: var(--g-tinta-suave); font-size: 14px; }
.casilla { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: 15px; }
.casilla input { width: 20px; height: 20px; accent-color: var(--g-bosque); }
.casilla small { color: var(--g-tinta-suave); }
.avisos .g-enlace { justify-self: start; }
</style>
