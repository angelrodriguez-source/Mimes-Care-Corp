<script setup lang="ts">
/**
 * RecorridoGuiado.vue — La tarjeta que acompaña al recorrido de ejemplo.
 * Cuenta cada paso, abre su pantalla y rodea lo que explica; la app de
 * debajo sigue siendo la de verdad y se puede tocar entera.
 */
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PASO_GUARDADO, recordarPaso, salirDeEjemplo } from '../guia/modo'
import { PASOS } from '../guia/recorrido'
import IconoLinea from './IconoLinea.vue'

const router = useRouter()
const route = useRoute()

const n = ref(Math.min(PASO_GUARDADO, PASOS.length - 1))
const paso = computed(() => PASOS[n.value]!)
const ultimo = computed(() => n.value === PASOS.length - 1)
const plegada = ref(false)
/** Donde cae en la pantalla lo que se explica */
const marco = ref<{ top: string; left: string; width: string; height: string } | null>(null)
/** La tarjeta va abajo, salvo que el paso la pida arriba o tape lo que explica */
const arriba = ref(false)
const tarjeta = ref<HTMLElement>()

const HOLGURA = 6
const AIRE = 14
const ESPERA_MS = 2500
let turno = 0

/** Espera a que la pantalla nueva pinte lo que se busca */
function esperar(selector: string, mio: number): Promise<HTMLElement | null> {
  const hasta = Date.now() + ESPERA_MS
  return new Promise((resolver) => {
    const mirar = () => {
      const el = document.querySelector<HTMLElement>(selector)
      if (el || mio !== turno || Date.now() > hasta) resolver(mio === turno ? el : null)
      else setTimeout(mirar, 80)
    }
    mirar()
  })
}

/** La franja de pantalla que la tarjeta deja a la vista */
function zonaLibre(): [number, number] {
  const caja = plegada.value ? undefined : tarjeta.value?.getBoundingClientRect()
  if (!caja) return [0, innerHeight]
  return arriba.value ? [caja.bottom + AIRE, innerHeight] : [0, caja.top - AIRE]
}

/** Lo que flota en la pantalla (el (+)) se aparta de la tarjeta: se le dice cuanto le quita por arriba y por abajo */
const raiz = document.documentElement.style
function reservar() {
  const [desde, hasta] = zonaLibre()
  raiz.setProperty('--g-guia-arriba', `${desde}px`)
  raiz.setProperty('--g-guia-abajo', `${innerHeight - hasta}px`)
}

/** Rodea lo que se explica, sin meterse nunca debajo de la tarjeta */
function medir() {
  reservar()
  const el = paso.value.foco ? document.querySelector<HTMLElement>(paso.value.foco) : null
  const caja = el?.getBoundingClientRect()
  const [desde, hasta] = zonaLibre()
  const top = Math.max(caja ? caja.top - HOLGURA : 0, desde - AIRE + 4)
  const bottom = Math.min(caja ? caja.bottom + HOLGURA : 0, hasta)
  if (!caja || !caja.width || bottom - top < 28) return void (marco.value = null)
  marco.value = {
    top: `${top}px`, left: `${Math.max(2, caja.left - HOLGURA)}px`,
    width: `${Math.min(innerWidth - 4, caja.width + HOLGURA * 2)}px`, height: `${bottom - top}px`,
  }
}

async function situar() {
  const mio = ++turno
  const { ruta, pulsa, foco } = paso.value
  recordarPaso(n.value)
  marco.value = null
  if (ruta) await router.push(ruta).catch(() => undefined)
  if (pulsa) {
    const boton = await esperar(pulsa, mio)
    if (boton && boton.getAttribute('aria-pressed') !== 'true') boton.click()
  }
  const el = foco ? await esperar(foco, mio) : null
  if (mio !== turno) return
  arriba.value = paso.value.sitio === 'arriba'
  if (!el) return
  await nextTick()
  // Lo explicado se lleva al centro de lo que la tarjeta deja libre; si no cabe, se ve su principio
  const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches
  const [desde, hasta] = zonaLibre()
  const caja = el.getBoundingClientRect()
  const destino = desde + Math.max(HOLGURA + 8, (hasta - desde - caja.height) / 2)
  window.scrollBy({ top: caja.top - destino, behavior: suave ? 'smooth' : 'auto' })
  setTimeout(() => {
    if (mio !== turno) return
    // La pagina no daba mas de si y ha quedado tapado: la tarjeta se cambia de lado
    const quedo = el.getBoundingClientRect()
    const [libreDesde, libreHasta] = zonaLibre()
    if (quedo.top > libreHasta - 40 || quedo.bottom < libreDesde + 40) arriba.value = !arriba.value
    void nextTick(medir)
  }, suave ? 450 : 0)
}

function ir(a: number) {
  n.value = Math.max(0, Math.min(PASOS.length - 1, a))
  plegada.value = false
}

let reloj: ReturnType<typeof setInterval>
onMounted(() => {
  watch(n, situar, { immediate: true })
  // Lo rodeado se mueve con la pantalla: al desplazar, al girar el movil o al cambiar su contenido
  reloj = setInterval(medir, 250)
  window.addEventListener('scroll', medir, { passive: true, capture: true })
})
onUnmounted(() => {
  turno++
  clearInterval(reloj)
  raiz.removeProperty('--g-guia-arriba')
  raiz.removeProperty('--g-guia-abajo')
  window.removeEventListener('scroll', medir, { capture: true })
})

const saliendo = ref(false)
function salir() {
  saliendo.value = true
  void salirDeEjemplo()
}
</script>

<template>
  <div v-if="marco && !plegada" class="anillo" :style="marco" aria-hidden="true" />

  <aside ref="tarjeta" class="guia" :class="{ arriba, plegada, 'con-barra': !route.meta.sinBarra }" aria-label="Recorrido de ejemplo">
    <button v-if="plegada" class="pastilla" @click="plegada = false">
      <IconoLinea nombre="info" :lado="18" /> Recorrido · {{ n + 1 }} de {{ PASOS.length }}
    </button>
    <template v-else>
      <header>
        <span class="cuenta">Ejemplo · {{ n + 1 }} de {{ PASOS.length }}</span>
        <button class="plegar" aria-label="Plegar el recorrido" @click="plegada = true"><IconoLinea nombre="abajo" :lado="20" /></button>
      </header>
      <div aria-live="polite">
        <h2>{{ paso.titulo }}</h2>
        <p>{{ paso.texto }}</p>
        <p v-if="paso.prueba" class="prueba"><b>Prueba:</b> {{ paso.prueba }}</p>
      </div>
      <div class="avance" role="presentation"><i :style="{ width: `${((n + 1) / PASOS.length) * 100}%` }" /></div>
      <footer>
        <button class="salir" :disabled="saliendo" @click="salir">Salir del ejemplo</button>
        <button v-if="n" class="paso" aria-label="Paso anterior" @click="ir(n - 1)"><IconoLinea nombre="atras" :lado="20" /></button>
        <button v-if="!ultimo" class="paso sigue" @click="ir(n + 1)">Siguiente <IconoLinea nombre="adelante" :lado="18" /></button>
        <button v-else class="paso sigue" :disabled="saliendo" @click="salir">Entrar de verdad <IconoLinea nombre="adelante" :lado="18" /></button>
      </footer>
    </template>
  </aside>
</template>

<style scoped>
.anillo {
  position: fixed;
  z-index: 40;
  border: 3px solid var(--g-bandera);
  border-radius: 18px;
  box-shadow: 0 0 0 4px rgb(248 104 88 / 22%), 0 0 0 200vmax rgb(23 54 90 / 10%);
  pointer-events: none;
  transition: top 0.12s, left 0.12s, width 0.12s, height 0.12s;
  animation: latir 1.6s ease-in-out infinite;
}
@keyframes latir {
  50% { box-shadow: 0 0 0 9px rgb(248 104 88 / 10%), 0 0 0 200vmax rgb(23 54 90 / 10%); }
}

.guia {
  position: fixed;
  z-index: 41;
  right: 10px;
  bottom: calc(10px + env(safe-area-inset-bottom));
  left: 10px;
  max-width: 520px;
  margin-inline: auto;
  padding: 8px 14px 10px;
  border: 2px solid var(--g-blanco);
  border-radius: 20px;
  /* Marino en los dos modos: es la voz del recorrido, no una caja mas */
  background: var(--g-tinta-fija);
  box-shadow: 0 6px 0 rgb(23 54 90 / 30%), 0 12px 30px rgb(23 54 90 / 35%);
  color: var(--g-blanco);
}
.guia.con-barra { bottom: calc(82px + env(safe-area-inset-bottom)); }
.guia.arriba { top: calc(10px + env(safe-area-inset-top)); bottom: auto; }
.guia.plegada { right: auto; left: 10px; padding: 0; border-radius: 999px; }
.guia.plegada.arriba { top: auto; bottom: calc(10px + env(safe-area-inset-bottom)); }
.guia.plegada.arriba.con-barra { bottom: calc(82px + env(safe-area-inset-bottom)); }

header { display: flex; justify-content: space-between; align-items: center; }
.cuenta { color: var(--g-sol); font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.plegar { display: grid; place-items: center; width: 44px; height: 32px; margin-right: -8px; border: 0; background: none; color: var(--g-cielo-fijo); cursor: pointer; }
h2 { font-family: var(--g-titular); font-size: 22px; line-height: 1.1; }
p { margin-top: 5px; color: var(--g-cielo-fijo); font-size: 15px; line-height: 1.34; text-wrap: pretty; }
.prueba { color: var(--g-blanco); }
.prueba b { color: var(--g-sol); }

.avance { height: 3px; margin-top: 9px; border-radius: 2px; background: rgb(255 255 255 / 16%); overflow: hidden; }
.avance i { display: block; height: 100%; border-radius: 2px; background: var(--g-sol); transition: width 0.25s; }

footer { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
.salir { margin-right: auto; padding: 10px 0; min-height: 44px; border: 0; background: none; color: var(--g-cielo-fijo); font: inherit; font-size: 15px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.paso {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-width: 44px; min-height: 44px; padding: 0 12px;
  border: 2px solid rgb(255 255 255 / 45%); border-radius: 14px; background: none; color: var(--g-blanco); font: inherit; font-weight: 600; cursor: pointer;
}
.paso.sigue { padding: 0 16px; border-color: var(--g-blanco); background: var(--g-sol); color: var(--g-tinta-fija); font-family: var(--g-titular); font-size: 17px; }
.pastilla {
  display: inline-flex; align-items: center; gap: 8px; min-height: 46px; padding: 0 16px; border: 0; border-radius: 999px;
  background: none; color: var(--g-blanco); font: inherit; font-size: 15px; font-weight: 600; cursor: pointer;
}
@media (prefers-reduced-motion: reduce) { .anillo { animation: none; transition: none; } }
</style>
