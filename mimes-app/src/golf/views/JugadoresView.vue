<script setup lang="ts">
/**
 * JugadoresView.vue — El grupo. Todos ven los apodos; el admin ademas ve
 * los correos, anade gente, corrige y da de baja.
 */
import { onMounted, ref } from 'vue'
import { useGolfStore } from '../stores/golfStore'
import { cambiarActivo, guardarJugador, listarJugadores, type Jugador } from '../services/golfService'

const golf = useGolfStore()

const jugadores = ref<Jugador[]>([])
const cargando = ref(true)
const error = ref('')

// Formulario del admin: null = cerrado; sin id = jugador nuevo
const ficha = ref<{ id?: string; apodo: string; email: string } | null>(null)
const guardando = ref(false)
const errorFicha = ref('')

async function cargar() {
  const res = await listarJugadores(golf.esAdmin)
  jugadores.value = res.jugadores
  error.value = res.error ?? ''
  cargando.value = false
}
onMounted(cargar)

function abrirFicha(j?: Jugador) {
  errorFicha.value = ''
  ficha.value = { id: j?.id, apodo: j?.apodo ?? '', email: j?.email ?? '' }
}

async function guardar() {
  if (!ficha.value) return
  guardando.value = true
  errorFicha.value = (await guardarJugador(ficha.value)) ?? ''
  guardando.value = false
  if (errorFicha.value) return
  ficha.value = null
  await cargar()
}

async function alternarActivo(j: Jugador) {
  const fallo = await cambiarActivo(j.id, !j.activo)
  await cargar()
  if (fallo) error.value = fallo
}

function detalle(j: Jugador) {
  if (!j.activo) return 'De baja'
  if (j.rol === 'admin') return 'Lleva la lista'
  if (golf.esAdmin) return j.email ?? 'Invitado, sin acceso a la app'
  return ''
}
</script>

<template>
  <header class="cabecera">
    <h1 class="g-titulo">Jugadores</h1>
    <button v-if="golf.esAdmin && !ficha" class="g-boton" @click="abrirFicha()">Añadir</button>
  </header>

  <form v-if="ficha" class="ficha" @submit.prevent="guardar">
    <label for="apodo">Apodo</label>
    <input id="apodo" v-model="ficha.apodo" required maxlength="30" autocomplete="off" />

    <label for="email">Correo de Google</label>
    <input id="email" v-model="ficha.email" type="email" autocomplete="off" aria-describedby="ayuda-email" />
    <p id="ayuda-email" class="ayuda">Solo quien tenga aquí su correo puede entrar. Déjalo vacío para un invitado al que le apuntáis vosotros.</p>

    <p v-if="errorFicha" class="error" role="alert">{{ errorFicha }}</p>
    <div class="botones">
      <button class="g-boton" :disabled="guardando">{{ guardando ? 'Guardando…' : 'Guardar' }}</button>
      <button type="button" class="g-enlace" @click="ficha = null">Cancelar</button>
    </div>
  </form>

  <p v-if="error" class="error" role="alert">
    {{ error }} <button class="g-enlace" @click="cargar">Reintentar</button>
  </p>
  <p v-else-if="cargando" class="ayuda">Cargando…</p>

  <ul v-if="jugadores.length" class="lista">
    <li v-for="j in jugadores" :key="j.id" :class="{ baja: !j.activo }">
      <div class="quien">
        <strong>{{ j.apodo }}</strong>
        <span v-if="detalle(j)">{{ detalle(j) }}</span>
      </div>
      <template v-if="golf.esAdmin && j.id !== golf.identidad?.id">
        <button class="g-enlace" :aria-label="`Editar a ${j.apodo}`" @click="abrirFicha(j)">Editar</button>
        <button class="g-enlace" :aria-label="`${j.activo ? 'Dar de baja' : 'Dar de alta'} a ${j.apodo}`" @click="alternarActivo(j)">
          {{ j.activo ? 'Baja' : 'Alta' }}
        </button>
      </template>
    </li>
  </ul>
</template>

<style scoped>
.cabecera { display: flex; justify-content: space-between; align-items: center; min-height: 52px; }

.ficha { margin-top: 20px; padding: 20px; border: 1px solid var(--g-linea); border-radius: 14px; background: var(--g-tarjeta); }
.ficha label { display: block; margin-bottom: 4px; font-weight: 600; }
.ficha input {
  width: 100%;
  min-height: 50px;
  margin-bottom: 14px;
  padding: 0 14px;
  border: 1.5px solid #8ba193;
  border-radius: 10px;
  background: #fff;
  user-select: text;
}
.ayuda { color: var(--g-tinta-suave); font-size: 15px; }
.ficha .ayuda { margin-top: -6px; }
.botones { display: flex; align-items: center; gap: 18px; margin-top: 18px; }
.error { margin-top: 14px; color: var(--g-error); }

.lista { margin-top: 20px; list-style: none; border-top: 1px solid var(--g-linea); }
.lista li { display: flex; align-items: center; gap: 14px; min-height: 68px; padding: 8px 0; border-bottom: 1px solid var(--g-linea); }
.quien { flex: 1; min-width: 0; }
.quien strong { display: block; font-size: 19px; font-weight: 600; overflow-wrap: anywhere; }
.quien span { display: block; color: var(--g-tinta-suave); font-size: 15px; overflow-wrap: anywhere; }
.baja strong { color: var(--g-tinta-suave); text-decoration: line-through; }
</style>
