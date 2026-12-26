<script setup lang="ts">
/**
 * AdminView.vue — Quien puede entrar. Solo para quien lleva la lista: la
 * base de datos no le da estos datos a nadie mas.
 */
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { cambiarActivo, guardarJugador, listarJugadores, type Jugador } from '../services/golfService'
import FichaJugador from '../components/FichaJugador.vue'
import IconoLinea from '../components/IconoLinea.vue'
import BotonMas from '../components/BotonMas.vue'
import { traerALaVista, type AccionMas } from '../utils/botonMas'

const golf = useGolfStore()
const store = usePartidasStore()

const jugadores = ref<Jugador[]>([])
const cargando = ref(true)
const error = ref('')

async function cargar() {
  const res = await listarJugadores(true)
  jugadores.value = res.jugadores
  error.value = res.error ?? ''
  cargando.value = false
  void store.sincronizar() // que las fichas y los nombres esten al dia en el resto de la app
}
onMounted(cargar)

// ---------- Como esta cada uno ----------

type Situacion = 'dentro' | 'pendiente' | 'invitado' | 'baja'
const SITUACIONES: Record<Situacion, { texto: string; clase: string }> = {
  dentro: { texto: 'Ya ha entrado', clase: '' },
  pendiente: { texto: 'Aún no ha entrado', clase: 'aviso' },
  invitado: { texto: 'Invitado, sin acceso', clase: 'gris' },
  baja: { texto: 'De baja', clase: 'gris' },
}
const situacion = (j: Jugador): Situacion => (!j.activo ? 'baja' : !j.email ? 'invitado' : j.visto_en ? 'dentro' : 'pendiente')
const hace = (cuando: string) => {
  const dias = Math.floor((Date.now() - Date.parse(cuando)) / 86_400_000)
  return dias < 1 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`
}
const lista = computed(() => {
  const orden: Situacion[] = ['pendiente', 'dentro', 'invitado', 'baja']
  return jugadores.value
    .map(j => ({ ...j, situacion: situacion(j) }))
    .sort((a, b) => orden.indexOf(a.situacion) - orden.indexOf(b.situacion) || a.apodo.localeCompare(b.apodo, 'es'))
})
const cuenta = computed(() => {
  const de = (s: Situacion) => lista.value.filter(j => j.situacion === s).length
  return [`${de('dentro')} dentro`, de('pendiente') ? `${de('pendiente')} por entrar` : '', de('invitado') ? `${de('invitado')} invitados` : ''].filter(Boolean).join(' · ')
})

// ---------- Anadir y corregir ----------

// null = cerrado; sin id = jugador nuevo
const ficha = ref<{ id?: string; apodo: string; email: string } | null>(null)
const guardando = ref(false)
const errorFicha = ref('')

const formulario = ref<HTMLElement>()
function abrirFicha(j?: Jugador) {
  errorFicha.value = ''
  ficha.value = { id: j?.id, apodo: j?.apodo ?? '', email: j?.email ?? '' }
  traerALaVista(() => formulario.value)
}
const mas = computed<AccionMas[]>(() => (ficha.value ? [] : [{ texto: 'Añadir jugador', icono: 'persona', hacer: () => abrirFicha() }]))
// Desde el (+) de «Peña» se llega ya con la ficha de alta abierta
if (useRoute().query.nuevo) abrirFicha()
// Con el correo basta. El apodo no sale del correo: lo ve todo el grupo y seria ensenarlo
function apodoProvisional() {
  const usados = new Set(jugadores.value.map(j => j.apodo.trim().toLowerCase()))
  let n = jugadores.value.length + 1
  while (usados.has(`jugador ${n}`)) n++
  return `Jugador ${n}`
}

async function guardar() {
  if (!ficha.value) return
  // Solo al dar de alta: a quien ya tiene apodo no se le cambia por dejarlo en blanco
  if (!ficha.value.id && !ficha.value.apodo.trim()) ficha.value.apodo = apodoProvisional()
  guardando.value = true
  errorFicha.value = (await guardarJugador(ficha.value)) ?? ''
  guardando.value = false
  if (errorFicha.value) return
  ficha.value = null
  await cargar()
}

async function alternarActivo(j: Jugador) {
  if (j.activo && !confirm(`${j.apodo} dejará de poder entrar. Sus partidas se conservan. ¿Darle de baja?`)) return
  const fallo = await cambiarActivo(j.id, !j.activo)
  await cargar()
  if (fallo) error.value = fallo
}
</script>

<template>
  <header class="g-cabecera">
    <RouterLink :to="{ name: 'golf-yo' }" class="g-icono atras" aria-label="Volver a tu perfil"><IconoLinea nombre="atras" /></RouterLink>
    <h1 class="g-titulo">Administración</h1>
  </header>
  <p class="g-ayuda">Solo entra en MimesGolf quien tenga aquí su correo de Google. Esta pantalla solo la ves tú.</p>

  <form v-if="ficha" ref="formulario" class="g-tarjeta ficha" @submit.prevent="guardar">
    <h2>{{ ficha.id ? 'Corregir jugador' : 'Nuevo jugador' }}</h2>
    <label class="g-dato">
      Correo de Google
      <input v-model="ficha.email" class="g-control" type="email" autocomplete="off" placeholder="nombre@gmail.com" />
    </label>
    <p class="g-ayuda">Déjalo vacío para un invitado al que le apuntáis vosotros: no podrá entrar.</p>
    <label class="g-dato">Apodo<input v-model="ficha.apodo" class="g-control" data-primero maxlength="30" autocomplete="off" /></label>
    <p v-if="!ficha.id" class="g-ayuda">Si lo dejas vacío entra como «Jugador» con un número, y cada uno pone el suyo y su índice al entrar.</p>
    <p v-if="errorFicha" class="g-error" role="alert">{{ errorFicha }}</p>
    <div class="botones">
      <button class="g-boton" :disabled="guardando || (!ficha.email.trim() && !ficha.apodo.trim())">{{ guardando ? 'Guardando…' : 'Guardar' }}</button>
      <button type="button" class="g-enlace" @click="ficha = null">Cancelar</button>
    </div>
  </form>

  <p v-if="error" class="g-error" role="alert">{{ error }} <button class="g-enlace" @click="cargar">Reintentar</button></p>
  <p v-else-if="cargando" class="g-ayuda">Cargando…</p>

  <template v-if="lista.length">
    <h2 class="g-rotulo">La lista <span>{{ cuenta }}</span></h2>
    <ul class="jugadores">
      <li v-for="j in lista" :key="j.id" class="g-tarjeta" :class="{ baja: !j.activo }">
        <FichaJugador :ids="j.id" />
        <div class="datos">
          <strong>{{ j.apodo }} <IconoLinea v-if="j.rol === 'admin'" nombre="escudo" :lado="16" /></strong>
          <span v-if="j.email" class="correo">{{ j.email }}</span>
          <span v-if="j.perfil?.licencia" class="correo">Licencia {{ j.perfil.licencia }}</span>
          <span class="g-chip" :class="SITUACIONES[j.situacion].clase">
            {{ SITUACIONES[j.situacion].texto }}<template v-if="j.situacion === 'dentro' && j.visto_en">, {{ hace(j.visto_en) }}</template>
          </span>
        </div>
        <div v-if="j.id !== golf.identidad?.id" class="acciones">
          <button class="g-icono" :aria-label="`Corregir a ${j.apodo}`" @click="abrirFicha(j)"><IconoLinea nombre="lapiz" :lado="20" /></button>
          <button class="g-enlace" :aria-label="`${j.activo ? 'Dar de baja' : 'Dar de alta'} a ${j.apodo}`" @click="alternarActivo(j)">{{ j.activo ? 'Baja' : 'Alta' }}</button>
        </div>
      </li>
    </ul>
  </template>
  <BotonMas :acciones="mas" />
</template>

<style scoped>
.g-cabecera { justify-content: flex-start; margin-left: -10px; }
.ficha { margin-top: 16px; }
.ficha h2 { font-family: var(--g-titular); font-size: 26px; line-height: 1; }
.ficha .g-ayuda { margin-top: 6px; }
.botones { display: flex; align-items: center; gap: 18px; margin-top: 18px; }
.g-rotulo span { font-family: 'Barlow', sans-serif; font-size: 14px; letter-spacing: 0; text-transform: none; }

.jugadores { display: grid; gap: 8px; list-style: none; }
.jugadores li { display: flex; align-items: center; gap: 12px; padding: 12px 8px 12px 14px; }
.datos { flex: 1; min-width: 0; }
.datos strong { display: flex; align-items: center; gap: 6px; font-size: 19px; font-weight: 600; overflow-wrap: anywhere; }
.correo { display: block; color: var(--g-tinta-suave); font-size: 15px; overflow-wrap: anywhere; }
.datos .g-chip { margin-top: 6px; }
.g-chip.gris { border-color: var(--g-tinta-suave); background: var(--g-papel); color: var(--g-tinta-suave); }
.baja strong { color: var(--g-tinta-suave); text-decoration: line-through; }
.acciones { flex: none; display: flex; align-items: center; }
</style>
