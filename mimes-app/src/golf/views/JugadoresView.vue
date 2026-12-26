<script setup lang="ts">
/** JugadoresView.vue — La peña: quien es quien, como vas contra cada uno y lo que os escribis. */
import { computed, ref } from 'vue'
import { useGolfStore } from '../stores/golfStore'
import { useMensajesStore } from '../stores/mensajesStore'
import { usePartidasStore } from '../stores/partidasStore'
import { caraACara } from '../logica/estadisticas'
import { calcularJuego, cuentaParaNumeros, juegoPrincipal } from '../logica/motor/catalogo'
import { escribirIndice } from '../logica/texto'
import { verJugador } from '../utils/hojaJugador'
import { FOTO_PERFIL } from '../utils/imagen'
import ElegirFoto from '../components/ElegirFoto.vue'
import BuzonPena from '../components/BuzonPena.vue'
import FichaJugador from '../components/FichaJugador.vue'
import MuroPena from '../components/MuroPena.vue'
import IconoLinea from '../components/IconoLinea.vue'
import BotonMas from '../components/BotonMas.vue'
import DibujoSeccion from '../components/DibujoSeccion.vue'
import type { AccionMas } from '../utils/botonMas'

const golf = useGolfStore()
const store = usePartidasStore()
const mensajes = useMensajesStore()
const miId = computed(() => golf.identidad?.id ?? '')

const jugadas = computed(() => store.partidas.filter(cuentaParaNumeros))
const principales = computed(() => jugadas.value.map(p => calcularJuego(p, juegoPrincipal(p), store.apodo)))

const fichas = computed(() => store.datos.jugadores.filter(j => j.activo).map((j) => {
  const partidas = jugadas.value.filter(p => p.jugadores.some(x => x.id === j.id)).length
  const duelo = caraACara(miId.value, j.id, principales.value)
  return {
    ...j, partidas, duelo,
    yo: j.id === miId.value,
    // Cuanto del carril es tuyo, para la barra del cara a cara
    mio: duelo.gano + duelo.pierdo ? duelo.gano / (duelo.gano + duelo.pierdo) : 0.5,
  }
}).sort((a, b) => Number(b.yo) - Number(a.yo) || b.partidas - a.partidas || a.apodo.localeCompare(b.apodo, 'es')))
const socios = computed(() => fichas.value.filter(j => !j.invitado))
const invitados = computed(() => fichas.value.filter(j => j.invitado))
// Lo que se añade en la peña: algo en el muro, o algo que decirle al grupo o a uno
const muro = ref<InstanceType<typeof MuroPena>>()
const mas = computed<AccionMas[]>(() => {
  const otros = socios.value.filter(j => !j.yo)
  return [
    { texto: 'Publicar una foto', icono: 'camara', detalle: 'En el muro, con su texto: la ve toda la peña', hacer: () => muro.value?.elegirFoto() },
    { texto: 'Escribir en el chat', icono: 'grupo', detalle: 'Un mensaje para toda la peña', a: { name: 'golf-mensajes' } },
    ...(otros.length ? [{
      texto: 'Decirle algo a uno', icono: 'mensaje' as const, detalle: 'Un mensaje, un insulto o un halago',
      entre: otros.map(j => ({ texto: j.apodo, icono: 'persona' as const, hacer: () => verJugador(j.id) })),
    }] : []),
    ...(golf.esAdmin ? [{ texto: 'Añadir un jugador', icono: 'escudo' as const, detalle: 'A la lista de quien puede entrar', a: { name: 'golf-admin', query: { nuevo: '1' } } }] : []),
  ]
})
/** Privados sin leer con cada uno */
const sinLeer = computed(() => Object.fromEntries(mensajes.hilos.map(h => [h.hilo, h.sinLeer])))
</script>

<template>
  <header class="g-cabecera">
    <h1 class="g-titulo"><DibujoSeccion cual="pena" /> La peña</h1>
    <RouterLink v-if="golf.esAdmin" :to="{ name: 'golf-admin' }" class="g-boton claro bajo"><IconoLinea nombre="escudo" :lado="18" /> Lista</RouterLink>
  </header>
  <p class="g-ayuda">{{ socios.length }} {{ socios.length === 1 ? 'jugador' : 'jugadores' }}<template v-if="invitados.length"> y {{ invitados.length }} {{ invitados.length === 1 ? 'invitado' : 'invitados' }}</template>.</p>

  <BuzonPena />

  <h2 class="g-rotulo">Jugadores</h2>
  <ul class="socios">
    <li v-for="j in socios" :key="j.id" class="g-tarjeta">
      <div class="ficha">
        <span class="cabeza">
          <FichaJugador :ids="j.id" :lado="48" />
          <span class="nombre">
            <strong>{{ j.apodo }} <small v-if="j.yo" class="g-chip">Tú</small></strong>
            <small v-if="j.perfil?.lema">«{{ j.perfil.lema }}»</small>
          </span>
          <span class="indice"><b>{{ j.indice === null ? '–' : escribirIndice(j.indice) }}</b><small>índice</small></span>
        </span>
        <span v-if="!j.yo && j.duelo.juntos" class="duelo" :aria-label="`Tú ${j.duelo.gano}, ${j.apodo} ${j.duelo.pierdo}, en ${j.duelo.juntos} partidas juntos`">
          <b>Tú {{ j.duelo.gano }}</b>
          <span class="carril"><i :style="{ width: `${j.mio * 100}%` }" /></span>
          <b>{{ j.duelo.pierdo }} {{ j.apodo }}</b>
        </span>
        <span class="pie">{{ j.partidas === 1 ? '1 partida' : `${j.partidas} partidas` }}<template v-if="!j.yo && j.duelo.juntos"> · {{ j.duelo.juntos }} contigo</template></span>
      </div>
      <div class="acciones">
        <template v-if="!j.yo">
          <RouterLink :to="{ name: 'golf-mensajes', params: { hilo: j.id } }" :aria-label="`Mensajes con ${j.apodo}${sinLeer[j.id] ? `, ${sinLeer[j.id]} sin leer` : ''}`">
            <IconoLinea nombre="mensaje" :lado="18" /> Mensajes <b v-if="sinLeer[j.id]" class="cuenta">{{ sinLeer[j.id] }}</b>
          </RouterLink>
          <button type="button" :aria-label="`Insultar o halagar a ${j.apodo}`" @click="verJugador(j.id)"><span aria-hidden="true">😈 😇</span></button>
        </template>
        <RouterLink :to="{ name: 'golf-numeros', query: { jugador: j.id } }">{{ j.yo ? 'Tus estadísticas' : 'Estadísticas' }} <IconoLinea nombre="adelante" :lado="16" /></RouterLink>
      </div>
    </li>
  </ul>

  <MuroPena ref="muro" />

  <template v-if="invitados.length">
    <h2 class="g-rotulo">Invitados</h2>
    <ul class="g-tarjeta invitados">
      <li v-for="j in invitados" :key="j.id">
        <ElegirFoto :medidas="[FOTO_PERFIL]" :nombre="`Poner foto a ${j.apodo}`" @lista="store.ponerFoto(j.id, $event[0]!)"><FichaJugador :ids="j.id" :lado="36" /></ElegirFoto>
        <span>{{ j.apodo }}</span> <small>{{ j.partidas === 1 ? '1 partida' : `${j.partidas} partidas` }}</small>
      </li>
    </ul>
    <p class="g-ayuda nota">No tienen cuenta: les apuntáis vosotros. Toca su círculo para ponerles foto.</p>
  </template>
  <BotonMas :acciones="mas" />
</template>

<style scoped>
.socios { display: grid; gap: 10px; margin-top: 14px; list-style: none; }
.socios li { padding: 0; overflow: hidden; }
.socios .ficha { padding: 14px 16px 12px; }
.cabeza { display: flex; align-items: center; gap: 12px; }
.nombre { flex: 1; min-width: 0; }
.nombre strong { display: flex; align-items: center; gap: 8px; font-family: var(--g-titular); font-size: 22px; line-height: 1.15; overflow-wrap: anywhere; }
.nombre > small { display: block; color: var(--g-tinta-suave); font-size: 15px; font-style: italic; }
.indice { flex: none; text-align: right; }
.indice b { display: block; font-family: var(--g-titular); font-size: 28px; line-height: 1; }
.indice small { color: var(--g-tinta-suave); font-size: 13px; }

.duelo { display: flex; align-items: center; gap: 10px; margin-top: 12px; font-size: 15px; }
.duelo b { flex: none; font-weight: 600; }
/* El cara a cara: cesped contra bandera */
.carril { flex: 1; height: 14px; border: 2px solid var(--g-trazo); border-radius: 999px; background: var(--g-bandera); overflow: hidden; }
.carril i { display: block; height: 100%; border-right: 2px solid var(--g-trazo); background: var(--g-cesped); }
.pie { display: block; margin-top: 10px; color: var(--g-tinta-suave); font-size: 14px; }
.acciones { display: flex; border-top: 2px solid var(--g-trazo); }
.acciones > * {
  flex: 1;
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 6px;
  min-height: 48px;
  padding: 0 8px;
  border: 0;
  background: none;
  color: var(--g-bosque);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
.acciones > * + * { border-left: 2px solid var(--g-trazo); }
.acciones > :active { background: var(--g-rocio); }
.acciones button { flex: 0 0 84px; font-size: 20px; }
.cuenta { min-width: 22px; padding: 1px 6px; border-radius: 999px; background: var(--g-bandera); color: var(--g-bandera-tinta); font-size: 13px; font-weight: 600; text-align: center; }

.invitados { padding: 4px 16px; list-style: none; }
.invitados li { display: flex; align-items: center; gap: 10px; min-height: 50px; }
.invitados li + li { border-top: 1px solid var(--g-linea); }
.invitados span { flex: 1; font-weight: 600; }
.invitados small { color: var(--g-tinta-suave); }
.nota { margin-top: 8px; }
</style>
