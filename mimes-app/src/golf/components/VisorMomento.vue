<script setup lang="ts">
/** VisorMomento.vue — Una foto a pantalla completa, con quien la hizo, donde y su pie. */
import { computed, ref, watch } from 'vue'
import { useGolfStore } from '../stores/golfStore'
import { useMomentosStore, type Pendiente } from '../stores/momentosStore'
import { usePartidasStore } from '../stores/partidasStore'
import { explicarFallo } from '../services/golfService'
import { fechaCorta } from '../logica/texto'
import type { Momento } from '../logica/tipos'
import { urlDeImagen } from '../utils/imagen'
import FichaJugador from './FichaJugador.vue'
import IconoLinea from './IconoLinea.vue'

const props = defineProps<{ momento: Momento | Pendiente | null; conPartida?: boolean }>()
const emit = defineEmits<{ cerrar: [] }>()
const golf = useGolfStore()
const store = usePartidasStore()
const momentos = useMomentosStore()

const dialogo = ref<HTMLDialogElement>()
const imagen = ref<string | null>(null)
const sinImagen = ref(false)
const error = ref('')

watch([() => props.momento, dialogo], async ([m, el]) => {
  if (!el) return
  if (!m) return void (el.open && el.close())
  if (!el.open) el.showModal()
  imagen.value = null
  sinImagen.value = false
  error.value = ''
  const datos = await momentos.imagenDe(m.id)
  if (props.momento?.id !== m.id) return
  imagen.value = datos
  sinImagen.value = !datos
}, { flush: 'post', immediate: true })

const donde = computed(() => {
  const m = props.momento
  return m ? [m.campo, m.hoyo ? `hoyo ${m.hoyo}` : ''].filter(Boolean).join(' · ') || 'Muro de la peña' : ''
})
const partida = computed(() => (props.momento?.partida ? store.datos.partidas[props.momento.partida] : undefined))
// La quita quien la hizo, quien creo la partida o el admin
const puedeQuitar = computed(() => {
  const m = props.momento
  const yo = golf.identidad?.id
  return !!m && (m.autor === yo || golf.esAdmin || partida.value?.creadaPor === yo)
})

async function quitar() {
  const m = props.momento
  if (!m || !confirm('¿Quitar esta foto? Desaparece para toda la peña.')) return
  const fallo = await momentos.borrar(m.id)
  if (fallo) error.value = fallo.codigo === 'GF003' ? 'Esta foto solo la quita quien la subió.' : `${explicarFallo(fallo.codigo)} Prueba otra vez con cobertura.`
  else emit('cerrar')
}
</script>

<template>
  <dialog ref="dialogo" class="visor" aria-label="Foto" @close="emit('cerrar')" @click.self="emit('cerrar')">
    <template v-if="momento">
      <header>
        <button type="button" class="g-icono" aria-label="Cerrar la foto" @click="emit('cerrar')"><IconoLinea nombre="cerrar" /></button>
        <strong>{{ donde }}</strong>
        <button v-if="puedeQuitar" type="button" class="g-icono" aria-label="Quitar esta foto" @click="quitar"><IconoLinea nombre="papelera" /></button>
      </header>
      <div class="lienzo">
        <img :src="urlDeImagen(imagen ?? momento.mini)" :class="{ borrosa: !imagen }" :alt="momento.texto || `Foto de ${donde}`" />
      </div>
      <footer>
        <p v-if="error" class="aviso" role="alert">{{ error }}</p>
        <p v-else-if="sinImagen" class="aviso">Sin cobertura solo se ve en pequeño.</p>
        <div class="pie">
          <FichaJugador :ids="momento.autor" :lado="36" />
          <div>
            <p v-if="momento.texto" class="texto">{{ momento.texto }}</p>
            <small>{{ store.apodo(momento.autor) }} · {{ fechaCorta(momento.fecha) }}</small>
          </div>
        </div>
        <div class="acciones">
          <RouterLink v-if="conPartida && partida" :to="{ name: 'golf-partida', params: { id: partida.id } }" class="g-boton claro bajo">Ver la partida</RouterLink>
          <a v-if="imagen" :href="urlDeImagen(imagen)" :download="`mimesgolf-${momento.fecha}.jpg`" class="g-boton claro bajo">Guardar en el móvil</a>
        </div>
      </footer>
    </template>
  </dialog>
</template>

<style scoped>
.visor {
  width: 100vw;
  max-width: none;
  height: 100dvh;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: #06140e;
  color: #fff;
}
.visor[open] { display: flex; flex-direction: column; }
.visor::backdrop { background: #06140e; }
header { display: flex; align-items: center; gap: 8px; padding: calc(6px + env(safe-area-inset-top)) 8px 6px; }
header strong { flex: 1; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
header .g-icono { color: #fff; }
.lienzo { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); place-items: center; overflow: hidden; }
.lienzo img { max-width: 100%; max-height: 100%; object-fit: contain; }
.lienzo .borrosa { width: 100%; filter: blur(6px); }
footer { padding: 12px 16px calc(14px + env(safe-area-inset-bottom)); }
.pie { display: flex; align-items: center; gap: 12px; }
/* Un texto largo no le quita el sitio a la foto: se desplaza dentro de su hueco */
.texto { max-height: 32dvh; overflow-y: auto; font-size: 18px; line-height: 1.3; overflow-wrap: anywhere; white-space: pre-line; }
small { color: #b9cfc2; font-size: 14px; }
.aviso { margin-bottom: 8px; color: var(--g-aviso); font-size: 15px; }
.acciones { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.acciones:empty { display: none; }
/* Sobre el fondo oscuro del visor, los botones claros van en blanco */
.acciones .g-boton { border-color: rgba(255, 255, 255, 0.55); background: transparent; color: #fff; }
</style>
