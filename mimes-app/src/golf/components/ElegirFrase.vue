<script setup lang="ts">
/** ElegirFrase.vue — La lista de insultos o de halagos de la peña, para soltarle uno a alguien. */
import { computed, onMounted, ref } from 'vue'
import { useMensajesStore } from '../stores/mensajesStore'
import { alAzar, frasesDe, type Clase, type Frase } from '../logica/piques'

const props = defineProps<{ clase: Clase }>()
const emit = defineEmits<{ elegida: [frase: Frase] }>()
const mensajes = useMensajesStore()

const lista = computed(() => frasesDe(mensajes.frases, props.clase))
function azar() {
  const frase = alAzar(mensajes.frases, props.clase)
  if (frase) emit('elegida', frase)
}
/** Si ha llegado la lista del servidor; null mientras se pide */
const bajada = ref<boolean | null>(null)
onMounted(async () => { bajada.value = await mensajes.cargarFrases() })
</script>

<template>
  <div class="frases">
    <p v-if="!lista.length" class="g-ayuda">{{ bajada === false ? 'Sin cobertura no se puede ver la lista. Prueba cuando la haya.' : bajada ? 'Aún no hay ninguno en la lista. Añade el primero desde tu perfil, en «Insultos y halagos».' : '' }}</p>
    <template v-else>
      <button type="button" class="g-boton claro bajo ancho" @click="azar"><span aria-hidden="true">🎲</span> Uno al azar</button>
      <ul :aria-label="clase === 'insulto' ? 'Insultos' : 'Halagos'">
        <li v-for="f in lista" :key="f.id">
          <button type="button" class="frase" @click="emit('elegida', f)"><span class="emoji" aria-hidden="true">{{ f.emoji }}</span> <span>{{ f.texto }}</span></button>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
ul { display: grid; gap: 8px; margin-top: 12px; list-style: none; }
.frase {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 56px;
  padding: 8px 14px;
  border: 1px solid var(--g-linea);
  border-radius: 14px;
  background: var(--g-tarjeta);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.frase:active { background: var(--g-rocio); }
.emoji { flex: none; font-size: 28px; line-height: 1; }
</style>
