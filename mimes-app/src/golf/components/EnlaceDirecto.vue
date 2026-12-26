<script setup lang="ts">
/**
 * EnlaceDirecto.vue — El enlace para que alguien de fuera siga la partida:
 * pedirlo, mandarlo y anularlo. Hace falta cobertura: el enlace lo da el
 * servidor y no se guarda en el movil; aqui solo se sabe si lo hay.
 */
import { computed, ref } from 'vue'
import { compartirPartida, explicarFallo, type Fallo } from '../services/golfService'
import { usePartidasStore } from '../stores/partidasStore'
import { direccionDe } from '../logica/directo'
import type { Partida } from '../logica/tipos'
import IconoLinea from './IconoLinea.vue'

const props = defineProps<{ partida: Partida }>()
const store = usePartidasStore()

const FALLOS: Record<string, string> = {
  GF002: 'La partida aún no ha subido al servidor. Prueba otra vez en cuanto haya cobertura.',
  GF003: 'Solo puede compartirla quien juega en ella.',
}
const explicar = (fallo: Fallo) => (fallo.tipo === 'conexion' ? 'Hace falta cobertura para esto.' : FALLOS[fallo.codigo] ?? explicarFallo(fallo.codigo))

const enlace = ref<string | null>(null)
const ocupado = ref(false)
const aviso = ref('')
const error = ref('')
const direccion = computed(() => (enlace.value ? direccionDe(enlace.value, location.origin + import.meta.env.BASE_URL) : ''))
const puedeMandar = typeof navigator.share === 'function'

async function pedir(si: boolean) {
  ocupado.value = true
  aviso.value = error.value = ''
  const { datos, fallo } = await compartirPartida(props.partida.id, si)
  ocupado.value = false
  if (fallo) return void (error.value = explicar(fallo))
  enlace.value = datos
  store.marcarCompartida(props.partida.id, si)
  if (!si) aviso.value = 'Enlace anulado: quien lo tenía ya no ve la partida.'
}
function anular() {
  if (confirm('Quien tenga el enlace dejará de ver la partida. ¿Anularlo?')) void pedir(false)
}

// Mandar y copiar salen del toque, sin esperas por medio: si no, el movil no deja abrir el menu
async function mandar() {
  try {
    await navigator.share({ title: `MimesGolf · ${props.partida.campo}`, text: `Sigue nuestra partida en ${props.partida.campo}`, url: direccion.value })
  } catch {
    // Ha cerrado el menu de compartir
  }
}
async function copiar() {
  try {
    await navigator.clipboard.writeText(direccion.value)
    aviso.value = 'Enlace copiado.'
  } catch {
    error.value = 'No se ha podido copiar. Mantén pulsado el enlace para copiarlo a mano.'
  }
}
</script>

<template>
  <section class="directo" aria-label="Seguir en directo">
    <div v-if="enlace" class="g-tarjeta enlace">
      <h3><IconoLinea nombre="ojo" :lado="20" /> Enlace para seguirla</h3>
      <p class="g-ayuda">Quien lo abra ve el marcador y la tarjeta al momento, sin cuenta y sin poder tocar nada. Las cuentas no se enseñan.</p>
      <p class="direccion">{{ direccion }}</p>
      <div class="botones">
        <button v-if="puedeMandar" class="g-boton bajo" @click="mandar"><IconoLinea nombre="compartir" :lado="18" /> Mandar</button>
        <button class="g-boton bajo" :class="{ claro: puedeMandar }" @click="copiar">Copiar</button>
        <button class="g-enlace" :disabled="ocupado" @click="anular">Anular</button>
      </div>
    </div>
    <!-- Otro del grupo ya la ha compartido: se ve, y cualquiera de la partida puede anularlo -->
    <div v-else-if="partida.compartida" class="g-tarjeta enlace">
      <h3><IconoLinea nombre="ojo" :lado="20" /> Se puede seguir desde fuera</h3>
      <p class="g-ayuda">Hay un enlace con el que se ve esta partida sin cuenta.</p>
      <div class="botones">
        <button class="g-boton bajo" :disabled="ocupado" @click="pedir(true)">{{ ocupado ? 'Un momento…' : 'Ver el enlace' }}</button>
        <button class="g-enlace" :disabled="ocupado" @click="anular">Anular</button>
      </div>
    </div>
    <button v-else class="g-boton claro ancho" :disabled="ocupado" @click="pedir(true)">
      <IconoLinea nombre="ojo" /> {{ ocupado ? 'Un momento…' : 'Que la sigan en directo' }}
    </button>
    <p v-if="aviso" class="g-ayuda" role="status">{{ aviso }}</p>
    <p v-if="error" class="g-error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.directo { display: grid; gap: 8px; }
.enlace { padding: 14px; }
h3 { display: flex; align-items: center; gap: 8px; font-size: 19px; font-weight: 600; }
.g-ayuda { margin-top: 4px; }
.direccion { margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: var(--g-rocio); color: var(--g-bosque); font-size: 14px; overflow-wrap: anywhere; user-select: all; }
.botones { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; margin-top: 12px; }
</style>
