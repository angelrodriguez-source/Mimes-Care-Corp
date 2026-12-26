<script setup lang="ts">
/**
 * HojaJugador.vue — Lo que se abre al tocar a un jugador en cualquier pantalla:
 * escribirle, soltarle un insulto o un halago y ver sus numeros.
 */
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { useMensajesStore } from '../stores/mensajesStore'
import { usePartidasStore } from '../stores/partidasStore'
import { CLASES, type Clase, type Frase } from '../logica/piques'
import { escribirIndice } from '../logica/texto'
import { jugadorALaVista } from '../utils/hojaJugador'
import ElegirFrase from './ElegirFrase.vue'
import FichaJugador from './FichaJugador.vue'
import HojaInferior from './HojaInferior.vue'
import IconoLinea from './IconoLinea.vue'

const route = useRoute()
const golf = useGolfStore()
const store = usePartidasStore()
const mensajes = useMensajesStore()

const jugador = computed(() => store.datos.jugadores.find(j => j.id === jugadorALaVista.value))
const cerrar = () => { jugadorALaVista.value = null }
// Solo se abre para alguien que se conoce
const abierta = computed({ get: () => !!jugador.value, set: (si) => { if (!si) cerrar() } })
const soyYo = computed(() => jugador.value?.id === golf.identidad?.id)
/** Se le escribe a quien tiene cuenta y sigue de alta */
const recibe = computed(() => !!jugador.value && jugador.value.activo && !jugador.value.invitado && !soyYo.value)
const sinLeer = computed(() => mensajes.hilos.find(h => h.hilo === jugador.value?.id)?.sinLeer ?? 0)

/** Eligiendo que soltarle */
const clase = ref<Clase | null>(null)
const soloEl = ref(false)
/** Lo que se acaba de mandar, para decirlo */
const enviado = ref<{ clase: Clase; privado: boolean } | null>(null)

watch(jugadorALaVista, () => {
  clase.value = null
  soloEl.value = false
  enviado.value = null
})
// Al ir a otra pantalla se cierra; y al tocar un enlace suyo, aunque lleve a donde ya se esta
watch(() => route.fullPath, cerrar)

function soltar(frase: Frase) {
  if (!jugador.value || !clase.value) return
  mensajes.enviar(frase.texto, jugador.value.id, soloEl.value, { clase: clase.value, emoji: frase.emoji })
  enviado.value = { clase: clase.value, privado: soloEl.value }
  clase.value = null
}
</script>

<template>
  <HojaInferior v-model="abierta" :titulo="jugador?.apodo ?? 'Jugador'">
    <template v-if="jugador">
      <template v-if="!clase">
        <div class="quien">
          <FichaJugador :ids="jugador.id" :lado="64" fijo />
          <p>
            <small v-if="jugador.perfil?.lema" class="lema">«{{ jugador.perfil.lema }}»</small>
            <small>{{ jugador.indice === null ? 'Sin índice' : `Índice ${escribirIndice(jugador.indice)}` }}<template v-if="soyYo"> · eres tú</template><template v-else-if="jugador.invitado"> · invitado</template></small>
          </p>
        </div>
        <p v-if="enviado" class="hecho" role="status">
          <IconoLinea nombre="hecho" :lado="18" /> {{ CLASES[enviado.clase].nombre }} enviado: {{ enviado.privado ? `solo lo ve ${jugador.apodo}` : 'lo ve toda la peña' }}.
          <RouterLink @click="cerrar" :to="{ name: 'golf-mensajes', params: enviado.privado ? { hilo: jugador.id } : {} }" class="g-enlace">Verlo</RouterLink>
        </p>

        <template v-if="recibe">
          <div class="piques">
            <button v-for="(c, nombre) in CLASES" :key="nombre" type="button" class="g-boton claro" @click="clase = nombre">
              <span aria-hidden="true">{{ c.emoji }}</span> {{ c.verbo }}
            </button>
          </div>
          <ul class="g-tarjeta enlaces">
            <li>
              <RouterLink @click="cerrar" :to="{ name: 'golf-mensajes', params: { hilo: jugador.id } }">
                <span><IconoLinea nombre="mensaje" :lado="20" /> Mensajes con {{ jugador.apodo }} <b v-if="sinLeer" class="cuenta" :aria-label="`${sinLeer} sin leer`">{{ sinLeer }}</b></span>
                <IconoLinea nombre="adelante" :lado="20" />
              </RouterLink>
            </li>
            <li>
              <RouterLink @click="cerrar" :to="{ name: 'golf-numeros', query: { jugador: jugador.id } }"><span><IconoLinea nombre="barras" :lado="20" /> Sus estadísticas</span><IconoLinea nombre="adelante" :lado="20" /></RouterLink>
            </li>
          </ul>
        </template>
        <template v-else>
          <ul class="g-tarjeta enlaces">
            <li v-if="soyYo">
              <RouterLink @click="cerrar" :to="{ name: 'golf-yo' }"><span><IconoLinea nombre="persona" :lado="20" /> Tu perfil</span><IconoLinea nombre="adelante" :lado="20" /></RouterLink>
            </li>
            <li>
              <RouterLink @click="cerrar" :to="{ name: 'golf-numeros', query: { jugador: jugador.id } }"><span><IconoLinea nombre="barras" :lado="20" /> {{ soyYo ? 'Tus estadísticas' : 'Sus estadísticas' }}</span><IconoLinea nombre="adelante" :lado="20" /></RouterLink>
            </li>
          </ul>
          <p v-if="!soyYo" class="g-ayuda nota">{{ jugador.invitado ? 'No tiene cuenta: no se le puede escribir.' : 'Ya no está en la peña: no recibe mensajes.' }}</p>
        </template>
      </template>

      <template v-else>
        <button type="button" class="g-enlace volver" @click="clase = null"><IconoLinea nombre="atras" :lado="18" /> Volver</button>
        <h3 class="g-rotulo">{{ CLASES[clase].verbo }} a {{ jugador.apodo }}</h3>
        <label class="casilla"><input v-model="soloEl" type="checkbox" /> Solo lo ve {{ jugador.apodo }} <small>(si no, toda la peña)</small></label>
        <ElegirFrase :clase="clase" @elegida="soltar" />
      </template>
    </template>
  </HojaInferior>
</template>

<style scoped>
.quien { display: flex; align-items: center; gap: 14px; margin: 6px 0 14px; }
.quien p { display: grid; gap: 2px; }
.quien small { color: var(--g-tinta-suave); font-size: 15px; }
.lema { font-style: italic; }
.hecho { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 12px; padding: 10px 12px; border: 2px solid var(--g-trazo); border-radius: 14px; background: var(--g-rocio); font-size: 15px; }
.piques { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
.piques span { font-size: 22px; }
.enlaces { padding: 2px 14px; list-style: none; }
.enlaces li + li { border-top: 1px solid var(--g-linea); }
.enlaces a { display: flex; justify-content: space-between; align-items: center; gap: 10px; min-height: 54px; color: inherit; font-weight: 600; text-decoration: none; }
.enlaces span { display: flex; align-items: center; gap: 10px; }
.cuenta { min-width: 24px; padding: 1px 7px; border-radius: 999px; background: var(--g-bandera); color: var(--g-bandera-tinta); font-size: 14px; text-align: center; }
.nota { margin-top: 10px; }
.volver { display: inline-flex; align-items: center; gap: 4px; }
.g-rotulo { margin-top: 8px; }
.casilla { display: flex; align-items: center; gap: 8px; margin: 10px 0 12px; font-size: 15px; }
.casilla input { width: 20px; height: 20px; accent-color: var(--g-bosque); }
.casilla small { color: var(--g-tinta-suave); }
</style>
