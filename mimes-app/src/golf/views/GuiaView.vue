<script setup lang="ts">
/**
 * GuiaView.vue — Como se usa MimesGolf: la puerta al recorrido de ejemplo,
 * que es la app de verdad con una peña inventada. Es publica: sirve tambien
 * para quien aun no ha entrado.
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { EN_EJEMPLO, entrarEnEjemplo } from '../guia/modo'
import { PASOS, PREGUNTAS, QUE_SE_VE } from '../guia/recorrido'
import { useGolfStore } from '../stores/golfStore'
import IconoLinea from '../components/IconoLinea.vue'
import '../golf.css'

const router = useRouter()
const golf = useGolfStore()
const vuelta = computed(() => (golf.identidad ? { name: 'golf-inicio' } : { name: 'portada' }))

const preparando = ref(false)
const error = ref('')
async function empezar() {
  preparando.value = true
  error.value = ''
  try {
    await entrarEnEjemplo()
  } catch {
    // Navegacion privada muy cerrada: sin almacen de pestaña no hay donde poner el ejemplo
    preparando.value = false
    error.value = 'Este navegador no deja preparar el ejemplo. Prueba fuera del modo privado.'
  }
}
</script>

<template>
  <div class="guia">
    <header class="cubierta">
      <RouterLink :to="vuelta" class="marca"><IconoLinea nombre="atras" :lado="20" /> MimesGolf</RouterLink>
      <h1>Cómo se usa</h1>
      <p class="lema">Mejor que leerlo, pruébalo: el recorrido abre la app de verdad con una peña inventada y te va señalando cada cosa. Se toca todo y no se guarda nada.</p>
      <button v-if="EN_EJEMPLO" class="g-boton fuerte ancho" @click="router.push({ name: 'golf-inicio' })">
        Seguir el recorrido <IconoLinea nombre="adelante" />
      </button>
      <button class="g-boton ancho" :class="EN_EJEMPLO ? 'otra' : 'fuerte'" :disabled="preparando" @click="empezar">
        <template v-if="preparando">Preparando el ejemplo…</template>
        <template v-else-if="EN_EJEMPLO">Empezarlo de nuevo</template>
        <template v-else>Empezar el recorrido <IconoLinea nombre="adelante" /></template>
      </button>
      <p v-if="error" class="fallo" role="alert">{{ error }}</p>
      <p class="nota">{{ PASOS.length }} pasos, unos cinco minutos. Se sale cuando quieras y tus datos de verdad no se tocan.</p>
    </header>

    <main class="cuerpo">
      <h2 class="g-rotulo">Lo que vas a ver</h2>
      <ul class="temas">
        <li v-for="t in QUE_SE_VE" :key="t.titulo" class="g-tarjeta">
          <span class="sello"><IconoLinea :nombre="t.icono" :lado="22" /></span>
          <strong>{{ t.titulo }}</strong>
          <small>{{ t.texto }}</small>
        </li>
      </ul>

      <h2 class="g-rotulo">Antes de preguntar</h2>
      <div class="g-tarjeta preguntas">
        <details v-for="p in PREGUNTAS" :key="p.titulo">
          <summary>{{ p.titulo }} <IconoLinea nombre="abajo" :lado="20" /></summary>
          <p>{{ p.texto }}</p>
        </details>
      </div>

      <RouterLink :to="vuelta" class="g-boton claro ancho volver">{{ golf.identidad ? 'Volver a la app' : 'Volver a la portada' }}</RouterLink>
    </main>
  </div>
</template>

<style scoped>
.guia { min-height: 100dvh; background: var(--g-papel); }

.cubierta { padding: calc(14px + env(safe-area-inset-top)) 20px 26px; background: linear-gradient(165deg, #17573d, var(--g-bosque) 55%, #0a3324); color: #fff; }
.cubierta > * { max-width: 560px; margin-inline: auto; }
.marca { display: flex; align-items: center; gap: 6px; min-height: 44px; color: #cfe6d8; font-weight: 600; text-decoration: none; }
h1 { margin-top: 18px; font-family: var(--g-titular); font-size: clamp(58px, 17vw, 88px); font-weight: 700; line-height: 0.86; letter-spacing: -0.01em; }
.lema { margin-top: 16px; margin-bottom: 22px; color: #e3f0e8; font-size: 19px; line-height: 1.4; text-wrap: pretty; }
.cubierta .g-boton { display: flex; }
.cubierta .g-boton + .g-boton { margin-top: 10px; }
.otra { border: 1.5px solid rgb(255 255 255 / 40%); background: none; color: #fff; }
.nota { margin-top: 14px; color: #cfe6d8; font-size: 15px; line-height: 1.35; }
.fallo { margin-top: 12px; color: #ffd0c4; font-weight: 600; }

.cuerpo { max-width: 600px; margin: 0 auto; padding: 6px 16px calc(32px + env(safe-area-inset-bottom)); }
.temas { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; list-style: none; }
.temas li { display: grid; gap: 4px; padding: 14px; }
.sello { display: grid; place-items: center; width: 40px; height: 40px; margin-bottom: 4px; border-radius: 12px; background: var(--g-rocio); color: var(--g-bosque); }
.temas strong { font-size: 18px; font-weight: 600; }
.temas small { color: var(--g-tinta-suave); font-size: 14.5px; line-height: 1.3; }

.preguntas { padding: 2px 16px; }
details + details { border-top: 1px solid var(--g-linea); }
summary { display: flex; justify-content: space-between; align-items: center; gap: 10px; min-height: 54px; font-size: 17px; font-weight: 600; list-style: none; cursor: pointer; }
summary::-webkit-details-marker { display: none; }
summary svg { flex: none; color: var(--g-tinta-suave); transition: transform 0.15s; }
details[open] summary svg { transform: rotate(180deg); }
details p { padding-bottom: 14px; color: var(--g-tinta-suave); line-height: 1.45; text-wrap: pretty; }
.volver { display: flex; margin-top: 22px; }
</style>
