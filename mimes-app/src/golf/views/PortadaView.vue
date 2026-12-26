<script setup lang="ts">
/** PortadaView.vue — Landing del sitio: MimesGolf. El acceso a Mimes esta, pero de momento no se enseña. */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '../../stores/userStore'
import { useGolfStore } from '../stores/golfStore'
import { guardarDestino } from '../utils/destino'
import DibujoCaddy from '../components/DibujoCaddy.vue'
import bola from '../assets/dibujos/bola.webp'
import '../golf.css'

const router = useRouter()
const userStore = useUserStore()
const golf = useGolfStore()

// Mimes Care Corp sigue en su direccion de siempre; aqui no se anuncia hasta nuevo aviso
const ENSENAR_MIMES = false

const ocupado = ref(false)
const fallo = ref('')

const aviso = computed(() => {
  if (fallo.value) return fallo.value
  if (golf.estado === 'no_invitado') {
    return `La cuenta ${userStore.user?.email ?? 'con la que has entrado'} no está en la lista. Pide que te añadan con ese correo.`
  }
  if (golf.estado === 'error') {
    return 'No se ha podido comprobar tu acceso. Mira si tienes cobertura y vuelve a intentarlo.'
  }
  return ''
})

async function irAGoogle() {
  fallo.value = ''
  ocupado.value = true
  guardarDestino('golf')
  const error = await userStore.signInWithGoogle(true)
  if (error) {
    fallo.value = 'No se ha podido abrir Google. Vuelve a intentarlo.'
    ocupado.value = false
  }
}

async function entrar() {
  if (golf.identidad) return router.push({ name: 'golf-inicio' })
  if (userStore.isLoggedIn) {
    // Ya hay sesion (por ejemplo de Mimes): quiza sirve sin pasar por Google
    ocupado.value = true
    await golf.comprobar()
    ocupado.value = false
    if (golf.identidad) return router.push({ name: 'golf-inicio' })
    if (golf.estado !== 'sin_google') return
  }
  await irAGoogle()
}
</script>

<template>
  <main class="portada">
    <!-- La escena: cielo, sol y un trozo de campo con la bola y el caddy -->
    <section class="escena">
      <h1 class="nombre">Mimes<br />Golf</h1>
      <i class="sol" aria-hidden="true" />
      <img class="bola" :src="bola" alt="" width="150" height="150" draggable="false" />
      <DibujoCaddy class="caddy" entero :lado="132" />
    </section>

    <section class="acceso">
      <p class="lema">La libreta del grupo: partidas, ligas y piques.</p>
      <p v-if="aviso" class="aviso" role="alert">{{ aviso }}</p>
      <button v-if="golf.estado === 'no_invitado'" class="g-boton fuerte" :disabled="ocupado" @click="irAGoogle">
        Probar con otra cuenta
      </button>
      <button v-else class="g-boton fuerte" :disabled="ocupado" @click="entrar">
        {{ ocupado ? 'Un momento…' : golf.identidad ? `Entrar como ${golf.identidad.apodo}` : 'Entrar con Google' }}
      </button>
      <p class="nota">Solo para jugadores invitados.</p>
      <RouterLink :to="{ name: 'golf-guia' }" class="g-enlace guia">Cómo se usa</RouterLink>
    </section>

    <RouterLink v-if="ENSENAR_MIMES" :to="{ name: 'login' }" class="mimes">
      <img src="/icon-mimes.svg" alt="" width="48" height="48" />
      <span><strong>Mimes Care Corp</strong>El juego de cuidar Mimes está aquí</span>
      <svg viewBox="0 0 10 16" width="10" height="16" aria-hidden="true">
        <path d="M2 2l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </RouterLink>
  </main>
</template>

<style scoped>
.portada {
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  background: var(--g-papel);
}

/* El cielo arriba y dos lomas abajo: el mismo paisaje que los paneles de dentro */
.escena {
  position: relative;
  flex: 1 1 auto;
  min-height: 380px;
  border-bottom: var(--g-grosor) solid var(--g-trazo);
  background:
    radial-gradient(130% 62% at 18% 100%, var(--g-loma) 0 60%, transparent 60.5%),
    radial-gradient(120% 78% at 88% 100%, var(--g-loma-honda) 0 60%, transparent 60.5%),
    linear-gradient(180deg, var(--g-cielo-hondo), var(--g-cielo) 70%);
  overflow: hidden;
}
.nombre {
  position: absolute;
  top: calc(26px + env(safe-area-inset-top));
  left: 20px;
  font-family: var(--g-titular);
  font-size: clamp(68px, 21vw, 96px);
  line-height: 0.86;
  letter-spacing: -0.01em;
}
.sol {
  position: absolute;
  top: calc(34px + env(safe-area-inset-top));
  right: 26px;
  width: 74px;
  height: 74px;
  border: var(--g-grosor) solid var(--g-trazo);
  border-radius: 50%;
  background: var(--g-sol);
  box-shadow: 0 0 0 12px rgb(255 207 74 / 28%);
  animation: brillar 4s ease-in-out infinite;
}
@keyframes brillar { 50% { box-shadow: 0 0 0 20px rgb(255 207 74 / 16%); } }
.bola { position: absolute; bottom: 8%; left: 9%; width: clamp(120px, 36vw, 170px); height: auto; animation: botar 0.7s cubic-bezier(0.3, 1.5, 0.5, 1) both; }
.caddy { position: absolute; right: 7%; bottom: 20%; width: clamp(108px, 32vw, 150px); height: auto; animation: botar 0.7s 0.12s cubic-bezier(0.3, 1.5, 0.5, 1) both; }
@keyframes botar { from { translate: 0 40px; opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .sol, .bola, .caddy { animation: none; } }

.acceso { position: relative; padding: 22px 20px calc(20px + env(safe-area-inset-bottom)); }
.acceso .g-boton { width: 100%; margin-top: 16px; }
.lema { font-size: 20px; font-weight: 600; line-height: 1.3; text-wrap: balance; }
.nota { margin-top: 10px; color: var(--g-tinta-suave); font-size: 15px; text-align: center; }
.guia { display: flex; justify-content: center; }

.aviso {
  margin-top: 14px;
  padding: 12px 14px;
  border: 2px solid var(--g-trazo);
  border-radius: 14px;
  background: var(--g-bandera-clara);
  color: var(--g-bandera-tinta);
  overflow-wrap: anywhere;
}

.mimes {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 20px calc(14px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--g-linea);
  color: var(--g-tinta);
  font-size: 15px;
  text-decoration: none;
}
.mimes img { border-radius: 11px; }
.mimes span { flex: 1; color: var(--g-tinta-suave); }
.mimes strong { display: block; color: var(--g-tinta); font-size: 17px; font-weight: 600; }

@media (min-width: 760px) {
  .portada { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr auto; }
  .escena { grid-row: 1 / -1; border-right: var(--g-grosor) solid var(--g-trazo); border-bottom: 0; }
  .acceso { align-self: center; max-width: 440px; padding: 40px; }
  .nombre { top: 40px; left: 40px; font-size: 120px; }
}
</style>
