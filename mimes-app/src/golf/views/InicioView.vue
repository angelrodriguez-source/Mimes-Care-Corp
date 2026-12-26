<script setup lang="ts">
/** InicioView.vue — Lo que hay en juego, repetir la ultima de un toque y el historial. */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { calcularJuego, formatoDe, juegoPrincipal, juegosDe } from '../logica/motor/catalogo'
import { avanceDe, enMarcha, enPausa, esADistancia, hoyosCompletos, puedeTocar, repetir } from '../logica/partida'
import { fechaCorta, hoy } from '../logica/texto'
import type { Partida } from '../logica/tipos'
import AvisoRechazo from '../components/AvisoRechazo.vue'
import FichaJugador from '../components/FichaJugador.vue'
import IconoLinea from '../components/IconoLinea.vue'

const router = useRouter()
const golf = useGolfStore()
const store = usePartidasStore()

const POR_PAGINA = 12
const mostrar = ref(POR_PAGINA)
const miId = computed(() => golf.identidad?.id)

const estado = computed(() => {
  if (store.sincronizando) return 'Actualizando…'
  if (store.pendientes) return 'Hay cambios en el móvil que aún no han subido'
  return store.datos.desde ? 'Todo subido' : ''
})

/** Lo que se ensena de una partida en las listas */
function fichaDe(p: Partida) {
  return {
    p, hechos: hoyosCompletos(p),
    juegos: juegosDe(p).map(j => formatoDe(j.formato).nombre),
    marcha: calcularJuego(p, juegoPrincipal(p), store.apodo).estado,
    ids: p.jugadores.map(j => j.id),
  }
}
const enJuego = computed(() => store.enJuego.filter(enMarcha).map(fichaDe))
const enPausaAhora = computed(() => store.enJuego.filter(enPausa).map(p => ({ ...fichaDe(p), mia: puedeTocar(p, miId.value, golf.esAdmin) })))
/** A distancia: por donde va cada uno, y lo que le queda a quien mira */
const aDistancia = computed(() => store.enJuego.filter(p => esADistancia(p) && !enPausa(p)).map((p) => {
  const avance = avanceDe(p)
  const mio = avance.find(f => f.miembros.includes(miId.value ?? ''))
  const total = p.hoyos.length
  return {
    ...fichaDe(p), total,
    avance: avance.map(f => ({ id: f.id, miembros: f.miembros, hechos: f.hechos })),
    loMio: !mio ? '' : mio.hechos === total ? 'Ya has hecho todos tus hoyos' : mio.hechos ? `Llevas ${mio.hechos} de ${total}: te toca el siguiente` : 'Aún no has empezado',
    vencida: !!p.ajustes?.hasta && p.ajustes.hasta < hoy(),
  }
}))
function reanudar(id: string) {
  store.pausar(id, false)
  void router.push({ name: 'golf-partida', params: { id } })
}
const cerradas = computed(() => store.partidas.filter(p => p.estado === 'cerrada'))
const recientes = computed(() => cerradas.value.slice(0, mostrar.value).map(fichaDe))
const conDudas = computed(() => store.partidas.filter(p => store.dudasDe(p)))

// ---------- Repetir la ultima ----------

const ultima = computed(() => store.partidas.find(p => p.jugadores.some(j => j.id === miId.value)) ?? store.partidas[0])
const otraVez = computed(() => {
  const p = ultima.value
  return p ? repetir(p, store.datos.campos.find(c => c.id === p.campoId), store.datos.jugadores, hoy()) : null
})
const resumenUltima = computed(() => {
  const p = otraVez.value
  if (!p) return ''
  const juegos = p.juegos!.map(j => formatoDe(j.formato).nombre).join(' + ')
  return `${p.campo} · ${p.jugadores.map(j => store.apodo(j.id)).join(', ')} · ${juegos}`
})
// Un segundo toque mientras se abre la partida no crea otra
let repitiendo = false
function repetirUltima() {
  if (!otraVez.value || repitiendo) return
  repitiendo = true
  void router.push({ name: 'golf-partida', params: { id: store.crearPartida(otraVez.value) } })
}

const plantillas = computed(() => golf.identidad?.perfil?.plantillas ?? [])
</script>

<template>
  <header class="saludo">
    <RouterLink :to="{ name: 'golf-yo' }" aria-label="Tu perfil"><FichaJugador v-if="miId" :ids="miId" :lado="52" /></RouterLink>
    <div>
      <h1 class="g-titulo">Hola, {{ golf.identidad?.apodo }}</h1>
      <p v-if="estado" class="g-ayuda" role="status"><IconoLinea nombre="nube" :lado="16" /> {{ estado }}</p>
    </div>
  </header>

  <AvisoRechazo v-for="(_, grupo) in store.datos.rechazos" :key="grupo" :grupo="String(grupo)" />
  <p v-for="p in conDudas" :key="p.id" class="g-error" role="alert">
    En {{ p.campo }} hay hoyos en los que dos móviles no coinciden.
    <RouterLink :to="{ name: 'golf-partida', params: { id: p.id } }" class="g-enlace">Aclararlos</RouterLink>
  </p>

  <RouterLink v-for="f in enJuego" :key="f.p.id" :to="{ name: 'golf-partida', params: { id: f.p.id } }" class="g-panel en-juego">
    <span class="g-rotulo">En juego <span>{{ f.hechos }} de {{ f.p.hoyos.length }} hoyos</span></span>
    <strong>{{ f.p.campo }}</strong>
    <span class="marcha">{{ f.marcha }}</span>
    <span class="abajo">
      <FichaJugador :ids="f.ids.slice(0, 4)" :lado="32" />
      <span v-if="f.ids.length > 4" class="mas">+{{ f.ids.length - 4 }}</span>
      <span class="juegos">{{ f.juegos.join(' + ') }}</span>
      <span class="seguir">Seguir <IconoLinea nombre="adelante" :lado="18" /></span>
    </span>
  </RouterLink>

  <RouterLink v-for="f in aDistancia" :key="f.p.id" :to="{ name: 'golf-partida', params: { id: f.p.id } }" class="g-tarjeta distancia">
    <span class="g-rotulo">A distancia</span>
    <strong>{{ f.p.campo }}</strong>
    <small v-if="f.p.ajustes?.hasta" :class="{ vencida: f.vencida }">{{ f.vencida ? 'Plazo cumplido el' : 'Hasta el' }} {{ fechaCorta(f.p.ajustes.hasta) }}</small>
    <span v-if="f.loMio" class="marcha">{{ f.loMio }}</span>
    <span class="avance">
      <span v-for="a in f.avance" :key="a.id"><FichaJugador :ids="a.miembros" :lado="26" /> {{ a.hechos }}/{{ f.total }}</span>
    </span>
  </RouterLink>

  <div v-for="f in enPausaAhora" :key="f.p.id" class="g-tarjeta pausada">
    <RouterLink :to="{ name: 'golf-partida', params: { id: f.p.id } }">
      <span class="g-rotulo">En pausa</span>
      <strong>{{ f.p.campo }}</strong>
      <small>{{ f.hechos }} de {{ f.p.hoyos.length }} hoyos · {{ fechaCorta(f.p.fecha) }}</small>
    </RouterLink>
    <button v-if="f.mia" class="g-boton bajo" @click="reanudar(f.p.id)"><IconoLinea nombre="reanudar" :lado="18" /> Reanudar</button>
  </div>

  <div class="empezar">
    <button v-if="otraVez && !store.enJuego.length" class="g-boton fuerte repetir" @click="repetirUltima">
      <IconoLinea nombre="rayo" />
      <span><strong>Repetir la última</strong><small>{{ resumenUltima }}</small></span>
    </button>
    <RouterLink :to="{ name: 'golf-nueva' }" class="g-boton ancho" :class="{ claro: store.enJuego.length || otraVez }"><IconoLinea nombre="mas" /> Nueva partida</RouterLink>
  </div>

  <template v-if="plantillas.length">
    <h2 class="g-rotulo">Tus plantillas</h2>
    <div class="plantillas">
      <RouterLink v-for="pl in plantillas" :key="pl.id" :to="{ name: 'golf-nueva', query: { plantilla: pl.id } }" class="g-chip">
        <IconoLinea nombre="estrella" :lado="16" /> {{ pl.nombre }}
      </RouterLink>
    </div>
  </template>

  <h2 class="g-rotulo">Últimas partidas</h2>
  <ul v-if="recientes.length" class="partidas">
    <li v-for="f in recientes" :key="f.p.id">
      <RouterLink :to="{ name: 'golf-partida', params: { id: f.p.id } }" class="g-tarjeta">
        <span class="fila">
          <strong>{{ f.p.campo }}</strong>
          <small>{{ fechaCorta(f.p.fecha) }}</small>
        </span>
        <span class="marcha">{{ f.marcha }}</span>
        <span class="abajo">
          <FichaJugador :ids="f.ids.slice(0, 4)" :lado="28" />
          <span v-if="f.ids.length > 4" class="mas">+{{ f.ids.length - 4 }}</span>
          <span class="juegos">{{ f.juegos.join(' + ') }}</span>
        </span>
      </RouterLink>
    </li>
  </ul>
  <template v-else>
    <p class="g-ayuda">Aquí quedarán las partidas que cerréis.</p>
    <RouterLink :to="{ name: 'golf-guia' }" class="g-enlace">¿Primera vez? Mira cómo se usa</RouterLink>
  </template>
  <button v-if="cerradas.length > mostrar" class="g-enlace" @click="mostrar += POR_PAGINA">Ver más</button>

  <h2 class="g-rotulo">Campos <RouterLink :to="{ name: 'golf-campo' }" class="g-enlace anadir">Añadir</RouterLink></h2>
  <ul v-if="store.datos.campos.length" class="g-tarjeta campos">
    <li v-for="c in store.datos.campos" :key="c.id">
      <RouterLink :to="{ name: 'golf-campo', params: { id: c.id } }">
        <IconoLinea nombre="bandera" :lado="20" />
        <span>{{ c.nombre }}</span>
        <small>{{ c.hoyos.length }} hoyos</small>
      </RouterLink>
    </li>
  </ul>
  <p v-else class="g-ayuda">Aún no hay campos. El primero se copia de la tarjeta y queda para todos.</p>
</template>

<style scoped>
.saludo { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; }
.saludo a { flex: none; border-radius: 50%; text-decoration: none; }
.saludo .g-ayuda { display: flex; align-items: center; gap: 6px; }

.en-juego { display: block; margin-top: 12px; color: #fff; text-decoration: none; }
.en-juego > * { display: block; }
.en-juego .g-rotulo { display: flex; }
.en-juego .g-rotulo span { color: #c5dccd; letter-spacing: 0.04em; }
.en-juego strong { margin: 10px 0 2px; font-family: var(--g-titular); font-size: 36px; line-height: 1.02; overflow-wrap: anywhere; }
.marcha { display: block; font-weight: 600; }
/* A distancia y en pausa: abiertas, pero no hay nadie esperando el hoyo */
.distancia, .pausada { display: block; margin-top: 12px; color: var(--g-tinta); text-decoration: none; }
.distancia > *, .pausada a > * { display: block; }
.distancia .g-rotulo, .pausada .g-rotulo { display: flex; margin: 0 0 6px; }
.distancia strong, .pausada strong { font-family: var(--g-titular); font-size: 26px; line-height: 1.05; overflow-wrap: anywhere; }
.distancia .marcha { margin-top: 2px; color: var(--g-calle); }
.distancia .avance { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 10px; color: var(--g-tinta-suave); font-variant-numeric: tabular-nums; }
.distancia .avance span { display: flex; align-items: center; gap: 6px; }
.pausada { display: flex; align-items: center; gap: 12px; }
.pausada a { flex: 1; min-width: 0; color: inherit; text-decoration: none; }
.distancia small, .pausada small { color: var(--g-tinta-suave); }
.distancia small.vencida { color: var(--g-error); }
.pausada .g-boton { flex: none; }
.en-juego .marcha { color: var(--g-green); }
.abajo { display: flex !important; align-items: center; gap: 8px; margin-top: 12px; }
.mas { font-size: 14px; font-weight: 600; }
.juegos { flex: 1; min-width: 0; font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.en-juego .juegos { color: #c5dccd; }
.seguir { display: inline-flex; align-items: center; gap: 2px; padding: 8px 8px 8px 14px; border-radius: 999px; background: var(--g-bandera); color: var(--g-bandera-tinta); font-weight: 600; }

.empezar { display: grid; gap: 10px; margin-top: 14px; }
.repetir { justify-content: flex-start; gap: 14px; height: auto; min-height: 72px; padding: 12px 18px; text-align: left; }
.repetir > span { min-width: 0; }
.repetir strong { display: block; font-size: 20px; }
.repetir small { display: block; font-size: 14px; font-weight: 400; line-height: 1.25; opacity: 0.9; }

.plantillas { display: flex; flex-wrap: wrap; gap: 8px; }
.plantillas .g-chip { min-height: 44px; padding: 0 16px; font-size: 16px; text-decoration: none; }

.partidas { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; list-style: none; }
.partidas a { display: block; padding: 14px 16px; color: inherit; text-decoration: none; }
.partidas a:active { background: var(--g-rocio); }
.fila { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
.fila strong { font-size: 19px; font-weight: 600; overflow-wrap: anywhere; }
.fila small { flex: none; color: var(--g-tinta-suave); font-size: 14px; }
.partidas .marcha { margin-top: 2px; color: var(--g-bosque); }
.partidas .abajo { margin-top: 10px; }
.partidas .juegos { color: var(--g-tinta-suave); }

.anadir { min-height: 0; font-family: 'Barlow', sans-serif; font-size: 16px; letter-spacing: 0; text-transform: none; }
.campos { padding: 4px 16px; list-style: none; }
.campos li + li { border-top: 1px solid var(--g-linea); }
.campos a { display: flex; align-items: center; gap: 10px; min-height: 54px; color: inherit; text-decoration: none; }
.campos span { flex: 1; min-width: 0; font-weight: 600; overflow-wrap: anywhere; }
.campos small { color: var(--g-tinta-suave); font-size: 15px; }
.campos svg { flex: none; color: var(--g-calle); }
</style>
