<script setup lang="ts">
/** GolfLayout.vue — Marco de la app privada: aviso de conexion y navegacion. */
import { onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '../../stores/userStore'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { explicarFallo } from '../services/golfService'
import { guardarDestino } from '../utils/destino'
import '../golf.css'

const router = useRouter()
const golf = useGolfStore()
const userStore = useUserStore()
const partidas = usePartidasStore()

// Se ha cerrado la sesion o han dado de baja al jugador mientras miraba
watch(() => golf.identidad, id => { if (!id) router.replace({ name: 'portada' }) })

function reintentar() {
  void golf.comprobar()
  void partidas.sincronizar()
}

// Con una partida en marcha se mira cada poco lo que apuntan los demas
const CADA_MS = 20000
let reloj: ReturnType<typeof setInterval>
const alVolver = () => { if (!document.hidden) void partidas.sincronizar() }

onMounted(() => {
  void partidas.sincronizar()
  reloj = setInterval(() => { if (partidas.enJuego.length || partidas.pendientes) alVolver() }, CADA_MS)
  window.addEventListener('online', reintentar)
  document.addEventListener('visibilitychange', alVolver)
})
onUnmounted(() => {
  clearInterval(reloj)
  window.removeEventListener('online', reintentar)
  document.removeEventListener('visibilitychange', alVolver)
})

// No se olvida la identidad: si cancela en Google, sigue dentro
function volverAEntrar() {
  guardarDestino('golf')
  void userStore.signInWithGoogle()
}
</script>

<template>
  <div class="marco">
    <p v-if="partidas.sinEspacio" class="franja" role="alert">
      El móvil no deja guardar. No cierres la app hasta tener cobertura.
      <button @click="reintentar">Subir ya</button>
    </p>
    <p v-else-if="golf.estado === 'error' || (golf.estado === 'miembro' && partidas.fallo)" class="franja">
      {{ explicarFallo(partidas.fallo?.codigo) }} Lo que apuntes se guarda en el móvil.
      <button @click="reintentar">Reintentar</button>
    </p>
    <p v-else-if="golf.estado === 'sin_sesion'" class="franja">
      Tu sesión ha caducado.
      <button @click="volverAEntrar">Volver a entrar</button>
    </p>

    <main class="contenido"><RouterView /></main>

    <nav class="barra" aria-label="MimesGolf">
      <RouterLink :to="{ name: 'golf-inicio' }" exact-active-class="activo">Inicio</RouterLink>
      <RouterLink :to="{ name: 'golf-ligas' }" exact-active-class="activo">Ligas</RouterLink>
      <RouterLink :to="{ name: 'golf-numeros' }" exact-active-class="activo">Números</RouterLink>
      <RouterLink :to="{ name: 'golf-jugadores' }" exact-active-class="activo">Jugadores</RouterLink>
    </nav>
  </div>
</template>

<style scoped>
.marco { min-height: 100dvh; background: var(--g-papel); }

.contenido {
  max-width: 640px;
  margin: 0 auto;
  padding: calc(28px + env(safe-area-inset-top)) 20px calc(100px + env(safe-area-inset-bottom));
}

.franja {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: calc(4px + env(safe-area-inset-top)) 20px 4px;
  background: #ffd23f;
  font-size: 15px;
}
.franja button { min-height: 44px; border: 0; background: none; font-weight: 600; text-decoration: underline; cursor: pointer; }

.barra {
  position: fixed;
  inset: auto 0 0;
  display: flex;
  padding-bottom: env(safe-area-inset-bottom);
  background: var(--g-bosque);
}
.barra a {
  flex: 1;
  display: grid;
  place-items: center;
  min-height: 60px;
  border-top: 4px solid transparent;
  color: #d5e6db;
  font-size: 16px;
  font-weight: 600;
  text-decoration: none;
}
.barra a.activo { border-top-color: var(--g-bandera); color: #fff; }
.barra a:focus-visible { outline-offset: -4px; }
</style>
