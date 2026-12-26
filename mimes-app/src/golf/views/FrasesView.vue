<script setup lang="ts">
/**
 * FrasesView.vue — La lista de insultos y halagos de la peña: es de todos,
 * cualquiera añade y cada uno quita las suyas (el administrador, cualquiera).
 */
import { computed, onMounted, ref } from 'vue'
import { useGolfStore } from '../stores/golfStore'
import { useMensajesStore } from '../stores/mensajesStore'
import { usePartidasStore } from '../stores/partidasStore'
import { explicarFallo } from '../services/golfService'
import { CLASES, EMOJIS, LARGO_FRASE, esEmoji, frasesDe, limpiarFrase, type Clase, type Frase } from '../logica/piques'
import IconoLinea from '../components/IconoLinea.vue'

const golf = useGolfStore()
const store = usePartidasStore()
const mensajes = useMensajesStore()

const clase = ref<Clase>('insulto')
const lista = computed(() => frasesDe(mensajes.frases, clase.value))
const puedeQuitar = (f: Frase) => golf.esAdmin || (!!f.de && f.de === golf.identidad?.id)

// ---------- Añadir ----------

const emoji = ref(EMOJIS.insulto[0]!)
const texto = ref('')
const error = ref('')
const ocupado = ref(false)
const vale = computed(() => esEmoji(emoji.value.trim()) && limpiarFrase(texto.value) !== null)

function cambiar(a: Clase) {
  clase.value = a
  emoji.value = EMOJIS[a][0]!
  error.value = ''
}

const RECHAZOS: Record<string, string> = {
  GF003: 'Solo la quita quien la puso o un administrador.',
  GF009: 'Ya hay muchas frases nuevas por hoy. Mañana más.',
  22023: 'Revisa la frase y el emoticono: el emoticono va solo, sin letras.',
}
const motivo = (codigo: string | undefined) => RECHAZOS[codigo ?? ''] ?? explicarFallo(codigo)

async function anadir() {
  const frase = limpiarFrase(texto.value)
  if (!frase || ocupado.value) return
  ocupado.value = true
  const fallo = await mensajes.anadirFrase({ clase: clase.value, emoji: emoji.value.trim(), texto: frase })
  ocupado.value = false
  error.value = fallo ? `No se ha podido añadir. ${motivo(fallo.codigo)}` : ''
  if (!fallo) texto.value = ''
}

async function quitar(f: Frase) {
  if (!confirm(`¿Quitamos «${f.texto}» de la lista? Los que ya se han mandado se quedan.`)) return
  const fallo = await mensajes.quitarFrase(f.id)
  error.value = fallo ? `No se ha podido quitar. ${motivo(fallo.codigo)}` : ''
}

/** Si ha llegado la lista del servidor; null mientras se pide */
const bajada = ref<boolean | null>(null)
onMounted(async () => { bajada.value = await mensajes.cargarFrases() })
</script>

<template>
  <header class="cabeza">
    <RouterLink :to="{ name: 'golf-yo' }" class="g-icono" aria-label="Volver al perfil"><IconoLinea nombre="atras" /></RouterLink>
    <div>
      <h1 class="g-titulo">Insultos y halagos</h1>
      <p class="g-ayuda">La lista es de toda la peña. Se sueltan tocando a un jugador.</p>
    </div>
  </header>

  <div class="clases" role="tablist" aria-label="Clase de frase">
    <button
      v-for="(c, nombre) in CLASES" :key="nombre" type="button" role="tab" :aria-selected="clase === nombre"
      :class="{ activa: clase === nombre }" @click="cambiar(nombre)"
    >
      <span aria-hidden="true">{{ c.emoji }}</span> {{ c.plural }}
    </button>
  </div>

  <form class="g-tarjeta nueva" @submit.prevent="anadir">
    <h2 class="g-rotulo">Añadir un {{ CLASES[clase].nombre.toLowerCase() }}</h2>
    <div class="emojis" role="group" aria-label="Emoticono">
      <button v-for="e in EMOJIS[clase]" :key="e" type="button" :class="{ elegido: emoji === e }" :aria-pressed="emoji === e" @click="emoji = e">{{ e }}</button>
      <input v-model="emoji" class="g-control" aria-label="Otro emoticono" maxlength="16" autocomplete="off" />
    </div>
    <textarea v-model="texto" class="g-control" rows="2" :maxlength="LARGO_FRASE" :placeholder="clase === 'insulto' ? 'Con cariño, que somos amigos' : 'Algo bonito, para variar'" aria-label="Frase" />
    <p v-if="error" class="g-error" role="alert">{{ error }}</p>
    <button class="g-boton ancho bajo" :disabled="!vale || ocupado"><IconoLinea nombre="mas" :lado="20" /> {{ ocupado ? 'Añadiendo…' : 'Añadir a la lista' }}</button>
  </form>

  <h2 class="g-rotulo">{{ CLASES[clase].plural }} <span>{{ lista.length }}</span></h2>
  <p v-if="!lista.length" class="g-ayuda">{{ bajada === false ? 'Sin cobertura no se puede ver la lista. Vuelve a entrar cuando la haya.' : bajada ? 'Aún no hay ninguno. Estrena la lista.' : '' }}</p>
  <ul v-else class="g-tarjeta frases">
    <li v-for="f in lista" :key="f.id">
      <span class="emoji" aria-hidden="true">{{ f.emoji }}</span>
      <span class="g-crece">{{ f.texto }}<small>{{ f.de ? `De ${store.apodo(f.de)}` : 'De serie' }}</small></span>
      <button v-if="puedeQuitar(f)" type="button" class="g-icono" :aria-label="`Quitar «${f.texto}»`" @click="quitar(f)"><IconoLinea nombre="papelera" :lado="20" /></button>
    </li>
  </ul>
</template>

<style scoped>
.cabeza { display: flex; align-items: center; gap: 12px; }
.cabeza .g-titulo { font-size: 28px; }
.cabeza .g-ayuda { margin: 0; font-size: 14px; }

.clases { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 16px; padding: 4px; border: var(--g-grosor) solid var(--g-trazo); border-radius: 18px; background: var(--g-tarjeta); }
.clases button { min-height: 44px; border: 0; border-radius: 12px; background: none; color: var(--g-tinta); font: inherit; font-weight: 600; cursor: pointer; }
.clases .activa { background: var(--g-cesped); color: var(--g-tinta-fija); }

.nueva { margin-top: 14px; }
.nueva .g-rotulo { margin-top: 0; }
.emojis { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 10px 0; }
.emojis button { width: 42px; height: 42px; border: 2px solid transparent; border-radius: 12px; background: var(--g-papel); font-size: 22px; line-height: 1; cursor: pointer; }
.emojis .elegido { border-color: var(--g-trazo); background: var(--g-sol); }
.emojis input { width: 76px; min-height: 42px; margin: 0; padding: 0 8px; font-size: 22px; text-align: center; }
.nueva textarea { min-height: 64px; margin-bottom: 10px; }

.frases { padding: 4px 16px; list-style: none; }
.frases li { display: flex; align-items: center; gap: 12px; min-height: 58px; padding: 8px 0; }
.frases li + li { border-top: 1px solid var(--g-linea); }
.frases .emoji { flex: none; font-size: 26px; line-height: 1; }
.frases small { display: block; color: var(--g-tinta-suave); font-size: 13px; }
</style>
