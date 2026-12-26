<script setup lang="ts">
/** PortadaView.vue — Landing del sitio: MimesGolf. El acceso a Mimes esta, pero de momento no se enseña. */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '../../stores/userStore'
import { useGolfStore } from '../stores/golfStore'
import { guardarDestino } from '../utils/destino'
import PlanoHoyo from '../components/PlanoHoyo.vue'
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
    <section class="hoyo">
      <PlanoHoyo class="dibujo" />
      <h1 class="nombre">Mimes<br />Golf</h1>
    </section>

    <section class="acceso">
      <img class="logo" src="/icon.svg" alt="" width="92" height="92" />
      <p class="lema">La libreta del grupo: partidas, ligas y piques.</p>
      <p v-if="aviso" class="aviso" role="alert">{{ aviso }}</p>
      <button v-if="golf.estado === 'no_invitado'" class="g-boton" :disabled="ocupado" @click="irAGoogle">
        Probar con otra cuenta
      </button>
      <button v-else class="g-boton" :disabled="ocupado" @click="entrar">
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

.hoyo { position: relative; flex: 1 1 auto; min-height: 380px; background: var(--g-bosque); }
.dibujo { position: absolute; inset: 0; }

.nombre {
  position: absolute;
  top: calc(28px + env(safe-area-inset-top));
  left: 20px;
  color: #fff;
  font-family: var(--g-titular);
  font-weight: 700;
  font-size: clamp(76px, 23vw, 104px);
  line-height: 0.82;
  letter-spacing: -0.01em;
}

.acceso { position: relative; padding: 22px 20px calc(20px + env(safe-area-inset-bottom)); }
/* El logo, a caballo entre el dibujo y el acceso */
.logo { position: absolute; top: -62px; right: 20px; border: 4px solid var(--g-papel); border-radius: 24px; box-shadow: var(--g-sombra); }
.acceso .g-boton { width: 100%; margin-top: 16px; }
.lema { font-size: 20px; font-weight: 600; line-height: 1.3; text-wrap: balance; }
.nota { margin-top: 10px; color: var(--g-tinta-suave); font-size: 15px; text-align: center; }
.guia { display: flex; justify-content: center; }

.aviso {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #fde9e4;
  color: #7a1c0b;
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
  .hoyo { grid-row: 1 / -1; }
  .acceso { align-self: center; max-width: 440px; padding: 40px; }
  .logo { position: static; display: block; margin-bottom: 22px; }
  .nombre { top: 40px; left: 40px; font-size: 128px; }
}
</style>
