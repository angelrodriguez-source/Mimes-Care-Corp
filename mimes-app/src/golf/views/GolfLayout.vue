<script setup lang="ts">
/** GolfLayout.vue — Marco de la app privada: aviso de conexion y navegacion. */
import { defineAsyncComponent, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '../../stores/userStore'
import { useGolfStore } from '../stores/golfStore'
import { useMensajesStore } from '../stores/mensajesStore'
import { useMomentosStore } from '../stores/momentosStore'
import { AVISO_DESHACER, usePartidasStore } from '../stores/partidasStore'
import { explicarFallo } from '../services/golfService'
import { escuchar, recoger, repasar } from '../utils/avisos'
import { guardarDestino } from '../utils/destino'
import { EN_EJEMPLO } from '../guia/modo'
import { DIBUJOS, type NombreDibujo } from '../utils/dibujos'
import '../golf.css'

// Aparte del arranque: la hoja de un jugador no hace falta para pintar la primera pantalla
const HojaJugador = defineAsyncComponent(() => import('../components/HojaJugador.vue'))
// Solo se descarga en el recorrido de ejemplo
const RecorridoGuiado = defineAsyncComponent(() => import('../components/RecorridoGuiado.vue'))

const router = useRouter()
const route = useRoute()

// Los dibujos de la barra: los maestros estan en design/golf/iconos
const SECCIONES: { ruta: string; texto: string; dibujo: NombreDibujo; tambien?: string }[] = [
  { ruta: 'golf-inicio', texto: 'Inicio', dibujo: 'inicio' },
  { ruta: 'golf-campos', texto: 'Campos', dibujo: 'campos' },
  { ruta: 'golf-ligas', texto: 'Ligas', dibujo: 'ligas', tambien: 'golf-retos' },
  { ruta: 'golf-numeros', texto: 'Estadísticas', dibujo: 'estadisticas' },
  { ruta: 'golf-jugadores', texto: 'Peña', dibujo: 'pena' },
  { ruta: 'golf-yo', texto: 'Yo', dibujo: 'yo' },
]
const AVISOS: Record<string, string> = {
  GF003: 'Eso solo lo puede cambiar quien lo creó o un administrador: se queda como estaba.',
  GF007: 'Ese apodo ya lo usa otro jugador: se queda el que tenías.',
  [AVISO_DESHACER]: 'Parte de ese hoyo la cambió otro móvil después: eso no se ha deshecho.',
}
const golf = useGolfStore()
const userStore = useUserStore()
const partidas = usePartidasStore()
const mensajes = useMensajesStore()
const momentos = useMomentosStore()
// Las fotos suben detras de lo demas: su partida tiene que estar ya en el servidor
watch(() => partidas.sincronizando, (enMarcha) => { if (!enMarcha && !partidas.fallo && momentos.pendientes.length) void momentos.subir() })

// Se ha cerrado la sesion o han dado de baja al jugador mientras miraba
watch(() => golf.identidad, id => { if (!id) router.replace({ name: 'portada' }) })
// La primera vez, a completar el perfil
watch(() => golf.esNuevo, (nuevo) => { if (nuevo && route.name === 'golf-inicio') router.replace({ name: 'golf-yo' }) }, { immediate: true })

function reintentar() {
  void golf.comprobar()
  // Ha vuelto la red, o lo pide quien mira: las fotos no esperan su turno
  void partidas.sincronizar().then(() => momentos.subir(true))
  void mensajes.alDia()
}

// Con una partida en marcha se mira cada poco lo que apuntan los demas; si solo las
// hay a distancia (o en pausa), de tarde en tarde: nadie esta esperando el hoyo
const CADA_MS = 20000
const VUELTAS_SIN_PRISA = 6
const VUELTAS_MENSAJES = 3
let vueltas = 0
let reloj: ReturnType<typeof setInterval>
function mirar() {
  vueltas++
  const conPrisa = partidas.enMarcha.length || partidas.pendientes
  if (conPrisa || (partidas.enJuego.length && vueltas % VUELTAS_SIN_PRISA === 0)) void partidas.sincronizar()
  // Lo que espera a subir sin depender de una partida (una publicacion del muro) tampoco
  // la espera: el almacen ya deja pasar su tiempo tras cada corte
  if (momentos.pendientes.some(p => !p.rechazo)) void momentos.subir()
  // Los mensajes, cada minuto: el aviso de «sin leer» no espera a que haya partida
  if (vueltas % VUELTAS_MENSAJES === 0) void mensajes.alDia()
}
function alVolver() {
  if (document.hidden) return
  void partidas.sincronizar()
  void mensajes.alDia()
}

// Los avisos: con la app abierta sirven para ponerse al dia ya (tocar uno lo atiende el router)
let dejarDeOir = () => {}
// Leido todo, se recogen las notificaciones; y el icono de la app lleva la cuenta.
// En el recorrido de ejemplo no: sus mensajes son de mentira y los avisos, los de verdad
if (!EN_EJEMPLO) watch(() => mensajes.sinLeer, n => void recoger(n), { immediate: true })

onMounted(() => {
  void partidas.sincronizar()
  void mensajes.alDia()
  if (!EN_EJEMPLO) {
    if (golf.identidad) void repasar(golf.identidad.id)
    dejarDeOir = escuchar(() => void mensajes.alDia())
  }
  reloj = setInterval(mirar, CADA_MS)
  window.addEventListener('online', reintentar)
  document.addEventListener('visibilitychange', alVolver)
})
onUnmounted(() => {
  dejarDeOir()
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

    <p v-if="partidas.avisoSuelto" class="franja" role="alert">
      {{ AVISOS[partidas.avisoSuelto] ?? `Un cambio no se ha podido guardar (código ${partidas.avisoSuelto}).` }}
      <button @click="partidas.avisoSuelto = null">Vale</button>
    </p>

    <!-- Con clave: pasar de una ficha a otra de la misma pantalla (otro campo, otra partida) la monta de nuevo -->
    <main class="contenido" :class="{ entera: route.meta.sinBarra }"><RouterView :key="route.path" /></main>

    <nav v-if="!route.meta.sinBarra" class="barra" aria-label="MimesGolf">
      <RouterLink v-for="s in SECCIONES" :key="s.ruta" :to="{ name: s.ruta }" exact-active-class="activo" :class="{ activo: route.name === s.tambien }">
        <img class="dibujo" :src="DIBUJOS[s.dibujo]" alt="" width="36" height="36" draggable="false" /> {{ s.texto }}
        <b v-if="s.ruta === 'golf-jugadores' && mensajes.sinLeer" class="aviso" :aria-label="`${mensajes.sinLeer} mensajes sin leer`">{{ mensajes.sinLeer > 99 ? '99+' : mensajes.sinLeer }}</b>
      </RouterLink>
    </nav>
    <HojaJugador />
    <RecorridoGuiado v-if="EN_EJEMPLO" />
  </div>
</template>

<style scoped>
.marco { min-height: 100dvh; background: var(--g-papel); }

.contenido {
  max-width: 640px;
  margin: 0 auto;
  padding: calc(22px + env(safe-area-inset-top)) 20px calc(104px + env(safe-area-inset-bottom));
}
.contenido.entera { padding-bottom: calc(28px + env(safe-area-inset-bottom)); }

.franja {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: calc(4px + env(safe-area-inset-top)) 20px 4px;
  border-bottom: var(--g-grosor) solid var(--g-trazo);
  background: var(--g-sol);
  color: var(--g-tinta-fija);
  font-size: 15px;
}
.franja button { min-height: 44px; border: 0; background: none; font-weight: 600; text-decoration: underline; cursor: pointer; }

.barra {
  position: fixed;
  inset: auto 0 0;
  z-index: 3;
  display: flex;
  justify-content: center;
  padding: 0 6px env(safe-area-inset-bottom);
  /* Los dibujos llevan el trazo oscuro: de noche, cada uno va sobre su redondel claro */
  border-top: var(--g-grosor) solid var(--g-trazo);
  background: var(--g-tarjeta);
}
.barra a {
  flex: 1;
  max-width: 128px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  min-width: 0;
  min-height: 64px;
  padding-top: 4px;
  /* Para que el circulo de la activa quede detras del dibujo y no tape el nombre */
  isolation: isolate;
  color: var(--g-tinta-suave);
  font-family: var(--g-titular);
  /* Seis secciones en un movil estrecho: «Estadísticas» tiene que caber en su sexto */
  font-size: clamp(10px, 2.9vw, 13px);
  font-weight: 600;
  white-space: nowrap;
  text-decoration: none;
}
/* La seccion en la que se esta: a todo color sobre un circulo de sol, y da un saltito
   al entrar. Las demas, un poco apagadas. */
.dibujo { border-radius: 50%; background: var(--g-foco); opacity: 0.82; filter: saturate(0.8); }
.barra a { position: relative; }
.barra a.activo { color: var(--g-tinta); }
.barra a.activo .dibujo { opacity: 1; filter: none; animation: saltito 0.45s cubic-bezier(0.3, 1.6, 0.5, 1); }
.barra a.activo::before {
  content: '';
  position: absolute;
  z-index: -1;
  top: 1px;
  left: 50%;
  width: 42px;
  height: 42px;
  translate: -50% 0;
  border-radius: 50%;
  background: var(--g-sol);
}
@keyframes saltito { 0% { translate: 0 6px; scale: 0.8; } 60% { translate: 0 -5px; } 100% { translate: 0 0; } }
.aviso {
  position: absolute;
  top: 4px;
  left: calc(50% + 10px);
  min-width: 20px;
  padding: 0 5px;
  border: 2px solid var(--g-trazo);
  border-radius: 999px;
  background: var(--g-bandera);
  color: var(--g-bandera-tinta);
  font-family: 'Barlow', sans-serif;
  font-size: 12.5px;
  font-weight: 600;
  line-height: 17px;
  text-align: center;
}
.barra a:focus-visible { outline-offset: -4px; }
</style>
