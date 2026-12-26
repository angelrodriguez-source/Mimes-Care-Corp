<script setup lang="ts">
/** PerfilView.vue — Lo de cada uno: como se llama, su indice, su ficha y cuanto apunta. */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '../../stores/userStore'
import { useGolfStore } from '../stores/golfStore'
import { useFotosStore } from '../stores/fotosStore'
import { useMomentosStore } from '../stores/momentosStore'
import { usePartidasStore } from '../stores/partidasStore'
import { golpesEnCsv } from '../logica/exportar'
import { COLORES, colorDe, escribirIndice, hoy, inicialesDe, leerIndice } from '../logica/texto'
import type { Perfil } from '../logica/tipos'
import { FOTO_PERFIL } from '../utils/imagen'
import { apagar } from '../utils/avisos'
import { EN_EJEMPLO, salirDeEjemplo } from '../guia/modo'
import ElegirFoto from '../components/ElegirFoto.vue'
import AvisosMovil from '../components/AvisosMovil.vue'
import IconoLinea from '../components/IconoLinea.vue'

const router = useRouter()
const userStore = useUserStore()
const golf = useGolfStore()
const store = usePartidasStore()
const momentos = useMomentosStore()
const fotos = useFotosStore()

const yo = computed(() => golf.identidad!)
const bienvenida = golf.esNuevo

const DETALLES: { valor: NonNullable<Perfil['detalle']>; texto: string; ayuda: string }[] = [
  { valor: 'rapido', texto: 'Rápido', ayuda: 'Solo los golpes. Lo demás, si un juego lo pide.' },
  { valor: 'normal', texto: 'Normal', ayuda: 'Golpes y putts.' },
  { valor: 'completo', texto: 'Completo', ayuda: 'Golpes, putts y salida a la vista, y el golpe a golpe a un toque.' },
]

// Lo que habia al abrir: solo se manda lo que se cambie aqui, para no pisar lo que llegue mientras tanto
const alAbrir = { apodo: yo.value.apodo, indice: escribirIndice(yo.value.indice) }
const apodo = ref(alAbrir.apodo)
const indice = ref(alAbrir.indice)
const perfil = ref<Perfil>({ ...yo.value.perfil })
const color = computed(() => colorDe(yo.value.id, perfil.value.color))
const barras = computed(() => [...new Set(store.camposVivos.flatMap(c => c.barras.map(b => b.nombre)))])

const foto = computed(() => fotos.urlDe(yo.value.id))
const errorFoto = ref('')
function ponerFoto(imagen: string | null) {
  errorFoto.value = ''
  store.ponerFoto(yo.value.id, imagen)
}

const error = ref('')
const guardado = ref(false)

function guardar() {
  const nombre = apodo.value.trim()
  const numero = leerIndice(indice.value)
  if (!nombre) return void (error.value = 'Pon un apodo: es como te verán los demás.')
  if (numero === undefined || (numero != null && (numero < -10 || numero > 54))) {
    return void (error.value = 'Revisa el índice: un número hasta 54, o con + delante si es mejor que 0.')
  }
  const otroApodo = nombre !== alAbrir.apodo
  const repetido = otroApodo && store.datos.jugadores.some(j => j.id !== yo.value.id && j.activo && j.apodo.trim().toLowerCase() === nombre.toLowerCase())
  if (repetido) return void (error.value = 'Ese apodo ya lo usa otro jugador. Añade una inicial para distinguiros.')

  // La licencia se guarda como en el carne: letras y cifras, sin espacios ni guiones
  const licencia = (perfil.value.licencia ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (licencia && !/^[A-Z0-9]{6,12}$/.test(licencia)) return void (error.value = 'Revisa la licencia: son entre 6 y 12 letras y cifras, como en tu carné.')

  error.value = ''
  const { color: suColor, barra, detalle, lema } = perfil.value
  store.guardarPerfil({
    ...(otroApodo ? { apodo: nombre } : {}),
    ...(indice.value.trim() !== alAbrir.indice ? { indice: numero ?? null } : {}),
    // Las plantillas no se tocan aqui: van las que haya ahora, vengan de donde vengan
    perfil: { ...yo.value.perfil, color: suColor, barra, detalle, lema: lema?.trim() || undefined, licencia: licencia || undefined },
  })
  Object.assign(alAbrir, { apodo: nombre, indice: indice.value.trim() })
  perfil.value.licencia = licencia || undefined
  guardado.value = true
  if (bienvenida) void router.replace({ name: 'golf-inicio' })
}

const plantillas = computed(() => yo.value.perfil?.plantillas ?? [])
function quitarPlantilla(id: string) {
  store.guardarPerfil({ perfil: { ...yo.value.perfil, plantillas: plantillas.value.filter(p => p.id !== id) } })
}

function bajar(contenido: string, tipo: string, extension: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }))
  Object.assign(document.createElement('a'), { href: url, download: `mimesgolf-${hoy()}.${extension}` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
const guardarCopia = () => bajar(store.exportar(), 'application/json', 'json')
const guardarGolpes = () => bajar(golpesEnCsv(store.partidas, store.apodo), 'text/csv;charset=utf-8', 'csv')

async function salir() {
  if (EN_EJEMPLO) return salirDeEjemplo()
  if ((store.pendientes || momentos.pendientes.length) && !confirm('Hay cambios sin subir. Se quedan en este móvil hasta que vuelvas a entrar. ¿Cerrar sesión?')) return
  // Antes de salir, que aun hay sesion: este móvil deja de recibir los avisos de esta cuenta
  await apagar().catch(() => {})
  await userStore.signOut()
}
</script>

<template>
  <header class="quien">
    <ElegirFoto :medidas="[FOTO_PERFIL]" :nombre="foto ? 'Cambiar tu foto' : 'Poner tu foto'" @lista="ponerFoto($event[0]!)" @fallo="errorFoto = $event">
      <span class="disco" :style="{ background: color }">
        <img v-if="foto" :src="foto" alt="" />
        <template v-else>{{ inicialesDe(apodo || '?') }}</template>
      </span>
      <span class="camara"><IconoLinea nombre="camara" :lado="18" /></span>
    </ElegirFoto>
    <div>
      <h1 class="g-titulo">{{ bienvenida ? 'Bienvenido' : 'Tu perfil' }}</h1>
      <p class="g-ayuda">{{ bienvenida ? 'Repasa tus datos y a jugar. Los puedes cambiar cuando quieras.' : yo.rol === 'admin' ? 'Llevas la lista de jugadores.' : 'Así te ven los demás.' }}</p>
      <p v-if="errorFoto" class="g-error" role="alert">{{ errorFoto }}</p>
      <button v-else-if="foto" type="button" class="g-enlace quitar" @click="ponerFoto(null)">Quitar la foto</button>
      <p v-else class="g-ayuda">Toca el círculo para poner tu foto.</p>
    </div>
  </header>

  <form class="g-tarjeta" @submit.prevent="guardar">
    <label class="g-dato primero">Apodo<input v-model="apodo" class="g-control" maxlength="30" autocomplete="off" required @input="guardado = false" /></label>
    <label class="g-dato">
      Índice de hándicap
      <input v-model="indice" class="g-control" inputmode="decimal" placeholder="Sin índice" autocomplete="off" @input="guardado = false" />
    </label>
    <p class="g-ayuda">El tuyo de la federación, o el que uséis entre vosotros. Con él se calculan los golpes en cada campo.</p>
    <label class="g-dato">
      Licencia federativa
      <input v-model="perfil.licencia" class="g-control" maxlength="14" placeholder="Opcional" autocomplete="off" autocapitalize="characters" spellcheck="false" @input="guardado = false" />
    </label>
    <p class="g-ayuda">La de tu carné de la federación. La ve la peña, nadie más.</p>

    <label v-if="barras.length" class="g-dato">
      Barras desde las que sueles salir
      <select v-model="perfil.barra" class="g-control" @change="guardado = false">
        <option :value="undefined">Las primeras de cada campo</option>
        <option v-for="b in barras" :key="b">{{ b }}</option>
      </select>
    </label>

    <div class="g-dato" role="group" aria-label="Color de tu ficha">
      Color de tu ficha
      <div class="colores">
        <button
          v-for="c in COLORES" :key="c" type="button" :style="{ background: c }" :aria-label="`Color ${c}`" :aria-pressed="color === c"
          @click="perfil.color = c; guardado = false"
        ><IconoLinea v-if="color === c" nombre="hecho" :lado="20" /></button>
      </div>
    </div>

    <div class="g-dato" role="group" aria-label="Cuánto apuntas de cada hoyo">
      Cuánto apuntas de cada hoyo
      <div class="g-opciones">
        <button v-for="d in DETALLES" :key="d.valor" type="button" :aria-pressed="(perfil.detalle ?? 'rapido') === d.valor" @click="perfil.detalle = d.valor; guardado = false">{{ d.texto }}</button>
      </div>
      <p class="g-ayuda">{{ DETALLES.find(d => d.valor === (perfil.detalle ?? 'rapido'))!.ayuda }} Cuanto más apuntes, más te dirán tus números.</p>
    </div>

    <label class="g-dato">Lema<input v-model="perfil.lema" class="g-control" maxlength="60" placeholder="Opcional. Lo ve la peña" autocomplete="off" @input="guardado = false" /></label>

    <p v-if="error" class="g-error" role="alert">{{ error }}</p>
    <button class="g-boton ancho guardar" :class="{ fuerte: bienvenida }">
      <IconoLinea nombre="hecho" /> {{ bienvenida ? 'Guardar y entrar' : guardado ? 'Guardado' : 'Guardar' }}
    </button>
  </form>

  <template v-if="!bienvenida">
    <template v-if="plantillas.length">
      <h2 class="g-rotulo">Tus plantillas</h2>
      <ul class="g-tarjeta enlaces">
        <li v-for="p in plantillas" :key="p.id">
          <span><IconoLinea nombre="estrella" :lado="20" /> {{ p.nombre }}</span>
          <button class="g-icono" :aria-label="`Borrar la plantilla ${p.nombre}`" @click="quitarPlantilla(p.id)"><IconoLinea nombre="papelera" :lado="20" /></button>
        </li>
      </ul>
    </template>

    <template v-if="!EN_EJEMPLO">
      <h2 class="g-rotulo">Avisos</h2>
      <AvisosMovil />
    </template>

    <h2 class="g-rotulo">Más</h2>
    <ul class="g-tarjeta enlaces">
      <li v-if="golf.esAdmin">
        <RouterLink :to="{ name: 'golf-admin' }"><span><IconoLinea nombre="escudo" :lado="20" /> Administración</span><IconoLinea nombre="adelante" :lado="20" /></RouterLink>
      </li>
      <li>
        <RouterLink :to="{ name: 'golf-frases' }"><span><span class="emoji" aria-hidden="true">😈</span> Insultos y halagos</span><IconoLinea nombre="adelante" :lado="20" /></RouterLink>
      </li>
      <li>
        <RouterLink :to="{ name: 'golf-guia' }"><span><IconoLinea nombre="info" :lado="20" /> Cómo se usa</span><IconoLinea nombre="adelante" :lado="20" /></RouterLink>
      </li>
      <li><button @click="guardarCopia"><span><IconoLinea nombre="tarjeta" :lado="20" /> Guardar una copia de todo</span></button></li>
      <li><button @click="guardarGolpes"><span><IconoLinea nombre="barras" :lado="20" /> Golpes para hoja de cálculo</span></button></li>
      <li><button @click="salir"><span><IconoLinea nombre="salir" :lado="20" /> {{ EN_EJEMPLO ? 'Salir del ejemplo' : 'Cerrar sesión' }}</span></button></li>
    </ul>
    <p class="g-ayuda pie">Tus datos son tuyos: la copia lleva todas las partidas, campos y ligas que hay en este móvil, y la hoja de cálculo, cada golpe apuntado.</p>
  </template>
</template>

<style scoped>
.quien { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; }
.disco { flex: none; display: grid; place-items: center; width: 84px; height: 84px; overflow: hidden; border-radius: 50%; color: #fff; font-family: var(--g-titular); font-size: 38px; }
.disco img { width: 100%; height: 100%; object-fit: cover; }
.camara { position: absolute; right: -4px; bottom: -2px; display: grid; place-items: center; width: 34px; height: 34px; border: 3px solid var(--g-papel); border-radius: 50%; background: var(--g-bosque); color: #fff; }
.quitar { margin-top: 2px; font-size: 14px; }
.primero { margin-top: 0; }
.colores { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
.colores button { display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; color: #fff; cursor: pointer; }
.colores button[aria-pressed='true'] { outline: 3px solid var(--g-tinta); outline-offset: 2px; }
.g-dato .g-ayuda { margin-top: 6px; font-weight: 400; }
.guardar { margin-top: 20px; }

.enlaces { padding: 4px 16px; list-style: none; }
.enlaces li { display: flex; align-items: center; min-height: 56px; }
.enlaces li + li { border-top: 1px solid var(--g-linea); }
.enlaces li > span, .enlaces a, .enlaces li > button:not(.g-icono) {
  flex: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 56px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-weight: 600;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.enlaces span { display: inline-flex; align-items: center; gap: 10px; }
.enlaces svg { color: var(--g-tinta-suave); }
.enlaces .emoji { width: 20px; font-size: 18px; line-height: 1; text-align: center; }
.pie { margin-top: 10px; }
</style>
