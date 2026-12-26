/**
 * mensajesStore.ts — El chat de la peña y los mensajes entre jugadores.
 *
 * Los mensajes se guardan en el movil para leerlos sin cobertura. Lo que se
 * escribe sin red espera aqui y sube solo. Hasta donde ha leido cada uno se
 * apunta en el servidor: el aviso de «sin leer» es el mismo en todos sus moviles.
 */
import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import * as servicio from '../services/golfService'
import { hilosDe, juntar, marcaDe, masLeido, paraMiSinLeer, recortar, sinLeer as contarSinLeer, type Leidos, type Mensaje } from '../logica/mensajes'
import type { Frase, Pique } from '../logica/piques'
import { almacen } from '../guia/modo'
import { useGolfStore } from './golfStore'

/** Un mensaje escrito aqui que aun no ha subido. `rechazo`: el servidor no lo quiere y no va a subir solo */
export type Pendiente = Mensaje & { rechazo?: string }

interface Guardado {
  mensajes: Mensaje[]
  pendientes: Pendiente[]
  leidos: Leidos
  /** Conversaciones cuya marca de leido aun no tiene el servidor */
  porApuntar: string[]
  /** Hasta cuando esta descargado */
  desde: string | null
  /** La lista de insultos y halagos de la peña, para elegir sin cobertura */
  frases: Frase[]
}

/** Los que se guardan en el movil de cada conversacion; los anteriores se piden al abrirla */
const POR_HILO = 200
/** Tandas seguidas que se bajan de una vez tras una ausencia larga */
const TANDAS = 20
/** Lo que trae cada pagina de anteriores: con menos, ya no hay mas */
const PAGINA = 50

const vacio = (): Guardado => ({ mensajes: [], pendientes: [], leidos: {}, porApuntar: [], desde: null, frases: [] })
const clave = (userId: string) => `mimesgolf-mensajes-${userId}`

function cargar(userId: string): Guardado {
  try {
    return { ...vacio(), ...JSON.parse(almacen.getItem(clave(userId)) ?? '{}') }
  } catch {
    return vacio()
  }
}

export const useMensajesStore = defineStore('golf-mensajes', () => {
  const golf = useGolfStore()
  const yo = computed(() => golf.identidad?.id ?? '')
  const datos = ref<Guardado>(vacio())
  /** Paginas de mensajes antiguos pedidas a mano: no se guardan en el movil */
  const viejos = ref<Mensaje[]>([])
  /** Conversaciones de las que ya no quedan anteriores que pedir */
  const enteros = ref<Record<string, boolean>>({})
  const fallo = ref<servicio.Fallo | null>(null)
  let userId: string | null = null
  let enCurso: Promise<void> | null = null
  let otraVuelta = false

  function guardar() {
    if (!userId) return
    try {
      almacen.setItem(clave(userId), JSON.stringify(datos.value))
    } catch {
      // Sin espacio: siguen en memoria y se vuelven a descargar otro dia
    }
  }

  watch(() => golf.identidad?.userId ?? null, (nuevo) => {
    // Al salir, lo descargado se va del movil; lo escrito sin subir espera a que vuelva
    if (userId && !nuevo) {
      datos.value = { ...vacio(), pendientes: datos.value.pendientes }
      if (datos.value.pendientes.length) guardar()
      else almacen.removeItem(clave(userId))
    }
    userId = nuevo
    datos.value = nuevo ? cargar(nuevo) : vacio()
    viejos.value = []
    enteros.value = {}
    fallo.value = null
  }, { immediate: true, flush: 'sync' })

  // Otra pestaña ha cambiado los mensajes: esta se queda con lo mismo, para no pisarlos al guardar
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (userId && e.key === clave(userId)) datos.value = cargar(userId)
    })
  }

  /** Todos los que hay en el movil, del mas viejo al mas nuevo: los descargados y los que esperan a subir */
  const todos = computed(() => juntar(viejos.value, [...datos.value.mensajes, ...datos.value.pendientes]))
  const hilos = computed(() => hilosDe(todos.value, yo.value, datos.value.leidos))
  const sinLeer = computed(() => contarSinLeer(datos.value.mensajes, yo.value, datos.value.leidos))
  /** De lo que queda por leer en la peña, cuantos van para quien mira */
  const paraMi = computed(() => paraMiSinLeer(datos.value.mensajes, yo.value, datos.value.leidos))
  const esPendiente = (id: string) => datos.value.pendientes.find(p => p.id === id)

  /** Lo deja escrito en el movil y lo sube en cuanto puede. Con `pique` es un insulto o un halago para alguien */
  function enviar(texto: string, para: string | null, privado: boolean, pique?: Pique) {
    if (!yo.value || (pique && !para)) return
    // Dos escritos en el mismo instante conservan su orden: el segundo va un pelo despues
    const anterior = datos.value.pendientes.at(-1)?.en
    const en = new Date(Math.max(Date.now(), anterior ? Date.parse(anterior) + 1 : 0)).toISOString()
    datos.value.pendientes.push({ id: crypto.randomUUID(), de: yo.value, para, privado: privado && !!para, texto, en, ...pique })
    guardar()
    void alDia()
  }

  /** Da por leida una conversacion hasta su ultimo mensaje recibido */
  function leer(hilo: string) {
    // Solo con los que vienen del servidor: su hora no depende del reloj del movil
    const marca = marcaDe(datos.value.mensajes, yo.value, hilo, datos.value.leidos)
    if (!marca) return
    datos.value.leidos = { ...datos.value.leidos, [hilo]: marca }
    if (!datos.value.porApuntar.includes(hilo)) datos.value.porApuntar.push(hilo)
    guardar()
    void alDia()
  }

  /** Quita un mensaje: el que aun no ha subido, solo de aqui; el subido, tambien del servidor */
  async function borrar(id: string): Promise<servicio.Fallo | null> {
    if (esPendiente(id)) {
      datos.value.pendientes = datos.value.pendientes.filter(p => p.id !== id)
      guardar()
      return null
    }
    const { fallo: f } = await servicio.borrarMensaje(id)
    // GF002: ya no estaba alli
    if (f && f.codigo !== 'GF002') return f
    datos.value.mensajes = datos.value.mensajes.filter(m => m.id !== id)
    viejos.value = viejos.value.filter(m => m.id !== id)
    guardar()
    return null
  }

  /** Vuelve a intentar uno que el servidor rechazo */
  function reintentar(id: string) {
    const p = esPendiente(id)
    if (!p) return
    delete p.rechazo
    guardar()
    void alDia()
  }

  /** Pide los anteriores a un momento de una conversacion: el del mas viejo que se tiene */
  async function anteriores(hilo: string, antes: string): Promise<void> {
    const { datos: lista } = await servicio.mensajesAntes(hilo, antes)
    if (!lista) return
    viejos.value = juntar(viejos.value, lista)
    if (lista.length < PAGINA) enteros.value = { ...enteros.value, [hilo]: true }
  }

  /**
   * Sube lo escrito y lo leido, y baja lo nuevo. Si ya esta en ello no empieza
   * otra a la vez: al acabar da una vuelta mas, que lo escrito mientras tanto
   * no espere a la siguiente.
   */
  function alDia(): Promise<void> {
    if (enCurso) {
      otraVuelta = true
      return enCurso
    }
    enCurso = (async () => {
      let vueltas = 0
      do {
        otraVuelta = false
        await vuelta()
      } while (otraVuelta && ++vueltas < TANDAS && fallo.value?.tipo !== 'conexion')
    })().finally(() => { enCurso = null })
    return enCurso
  }

  async function vuelta() {
    const quien = userId
    if (!quien) return
    const sigue = () => userId === quien

    for (const p of datos.value.pendientes.filter(x => !x.rechazo)) {
      const { fallo: f } = await servicio.enviarMensaje(p)
      if (!sigue()) return
      if (f?.tipo === 'conexion') return void (fallo.value = f)
      const suyo = esPendiente(p.id)
      // Lo quitaron mientras subia: que tampoco quede en el servidor
      if (!suyo && !f) void servicio.borrarMensaje(p.id)
      if (f && suyo) suyo.rechazo = f.codigo
      // Subido: pasa a los descargados tal cual, hasta que la descarga traiga el del servidor
      else if (suyo) {
        datos.value.pendientes = datos.value.pendientes.filter(x => x.id !== p.id)
        const { rechazo: _, ...subido } = p
        datos.value.mensajes = juntar(datos.value.mensajes, [subido])
      }
      guardar()
    }

    for (const hilo of [...datos.value.porApuntar]) {
      const hasta = datos.value.leidos[hilo]
      const { fallo: f } = hasta ? await servicio.leerMensajes(hilo, hasta) : { fallo: null }
      if (!sigue()) return
      if (f?.tipo === 'conexion') return void (fallo.value = f)
      // Rechazada o apuntada, no se repite
      datos.value.porApuntar = datos.value.porApuntar.filter(h => h !== hilo)
      guardar()
    }

    const { datos: nuevo, fallo: f } = await servicio.bajarMensajes(datos.value.desde)
    if (!sigue()) return
    fallo.value = f
    if (!nuevo) return
    datos.value.mensajes = recortar(juntar(datos.value.mensajes, nuevo.mensajes), yo.value, POR_HILO)
    viejos.value = juntar(viejos.value, nuevo.mensajes.filter(m => m.borrado))
    datos.value.leidos = masLeido(datos.value.leidos, nuevo.leidos)
    datos.value.desde = nuevo.hasta
    guardar()
    // Tras una ausencia larga viene por tandas: se pide la siguiente sin esperar
    if (nuevo.mas) otraVuelta = true
  }

  // ---------- La lista de insultos y halagos ----------

  const frases = computed(() => datos.value.frases)

  /** Trae la lista de la peña y dice si ha llegado. Sin cobertura se queda la que habia */
  async function cargarFrases(): Promise<boolean> {
    const quien = userId
    const { datos: lista } = await servicio.bajarFrases()
    if (!lista || userId !== quien) return false
    datos.value.frases = lista
    guardar()
    return true
  }

  /** Añade una frase a la lista de todos. Devuelve el fallo, si lo hay */
  async function anadirFrase(frase: Pick<Frase, 'clase' | 'emoji' | 'texto'>): Promise<servicio.Fallo | null> {
    const { fallo: f } = await servicio.guardarFrase(frase)
    if (!f) await cargarFrases()
    return f
  }

  async function quitarFrase(id: string): Promise<servicio.Fallo | null> {
    const { fallo: f } = await servicio.retirarFrase(id)
    if (!f) {
      datos.value.frases = datos.value.frases.filter(x => x.id !== id)
      guardar()
    }
    return f
  }

  return {
    todos, hilos, sinLeer, paraMi, enteros, fallo, esPendiente, enviar, leer, borrar, reintentar, anteriores, alDia,
    frases, cargarFrases, anadirFrase, quitarFrase,
  }
})
