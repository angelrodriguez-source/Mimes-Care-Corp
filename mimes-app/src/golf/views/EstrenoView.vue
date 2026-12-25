<script setup lang="ts">
/** EstrenoView.vue — El primer administrador se da de alta con un enlace de un solo uso. */
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '../../stores/userStore'
import { useGolfStore } from '../stores/golfStore'
import { estrenar, explicarFallo } from '../services/golfService'
import { guardarDestino } from '../utils/destino'
import '../golf.css'

// Se guarda porque el paso por Google vuelve sin el codigo en la direccion
const CLAVE = 'mimesgolf-estreno'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const golf = useGolfStore()

const apodo = ref('')
const ocupado = ref(true)
const error = ref('')

onMounted(async () => {
  if (route.params.codigo) {
    localStorage.setItem(CLAVE, String(route.params.codigo))
    await router.replace({ name: 'estreno', params: { codigo: '' } })
  }
  await userStore.waitUntilReady()
  ocupado.value = false
})

async function irAGoogle() {
  ocupado.value = true
  guardarDestino('estreno')
  if (await userStore.signInWithGoogle(true)) {
    error.value = 'No se ha podido abrir Google. Vuelve a intentarlo.'
    ocupado.value = false
  }
}

async function empezar() {
  ocupado.value = true
  error.value = ''
  const { res, codigo } = await estrenar(localStorage.getItem(CLAVE) ?? '', apodo.value)
  if (res === 'sin_google') return irAGoogle()
  if (res === 'ok') {
    localStorage.removeItem(CLAVE)
    await golf.comprobar()
    return router.replace({ name: golf.identidad ? 'golf-inicio' : 'portada' })
  }
  error.value = res === 'no_vale' ? 'Este enlace ya se ha usado o no está completo.' : `${explicarFallo(codigo)} Vuelve a intentarlo.`
  ocupado.value = false
}
</script>

<template>
  <main class="estreno">
    <h1 class="g-titulo">Estrena MimesGolf</h1>
    <p>Con este enlace quedas como administrador: tú decides qué correos entran.</p>

    <button v-if="!userStore.isLoggedIn" class="g-boton ancho" :disabled="ocupado" @click="irAGoogle">Entrar con Google</button>
    <form v-else @submit.prevent="empezar">
      <p>Entras con <strong>{{ userStore.user?.email }}</strong>. <button type="button" class="g-enlace" @click="irAGoogle">Usar otra cuenta</button></p>
      <label class="g-dato">Tu apodo<input v-model="apodo" class="g-control" required maxlength="30" autocomplete="off" /></label>
      <button class="g-boton ancho" :disabled="ocupado">{{ ocupado ? 'Un momento…' : 'Empezar' }}</button>
    </form>
    <p v-if="error" class="g-error" role="alert">{{ error }}</p>
  </main>
</template>

<style scoped>
.estreno { max-width: 480px; margin: 0 auto; padding: calc(40px + env(safe-area-inset-top)) 20px 40px; }
.estreno > p { margin-top: 12px; }
.g-boton { margin-top: 22px; }
form { margin-top: 18px; overflow-wrap: anywhere; }
</style>
