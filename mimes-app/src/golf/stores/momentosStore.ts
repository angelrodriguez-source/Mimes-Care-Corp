/**
 * momentosStore.ts — Las fotos del grupo: las de una partida (unidas a un
 * hoyo) y las publicaciones del muro, que no son de ninguna.
 *
 * Una foto hecha en el campo se guarda primero en el movil (en el baul, que
 * aguanta su peso) y sube cuando hay red y la partida ya esta en el
 * servidor. Las listas llevan solo miniaturas; la imagen entera se pide al
 * abrirla y se guarda un tiempo para volver a verla sin cobertura.
 */
import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import * as servicio from '../services/golfService'
import { diaDe, hoy } from '../logica/texto'
import type { Momento, Partida } from '../logica/tipos'
import * as baul from '../utils/baul'
import { useGolfStore } from './golfStore'
import { usePartidasStore } from './partidasStore'

/** Una foto que aun no ha subido. La imagen entera se queda en el baul */
export interface Pendiente extends Momento {
  /** Codigo con el que el servidor la ha rechazado: no va a subir sola */
  rechazo?: string
}
type Guardada = Pendiente & { imagen: string }

/** Lista de todo el grupo */
const MURAL = 'mural'
/** Lo que trae el muro de cada vez: si llegan menos, no hay mas */
const TANDA_MURO = 24
export const LARGO_PUBLICACION = 500
/** El texto de una publicacion como lo guarda el servidor: sin huecos de varias lineas en blanco */
export const textoDePublicacion = (texto: string) => texto.trim().replace(/(\s*\n){3,}/g, '\n\n').slice(0, LARGO_PUBLICACION)
const MAX_IMAGENES = 30
/**
 * Tras un corte no se reintenta enseguida: una foto son muchos datos para
 * gastarlos en vano. Cada corte seguido dobla la espera, hasta una hora.
 */
const ESPERA_TRAS_CORTE_MS = 3 * 60 * 1000
const ESPERA_MAXIMA_MS = 60 * 60 * 1000

export const useMomentosStore = defineStore('golf-momentos', () => {
  const golf = useGolfStore()
  const partidas = usePartidasStore()
  const usuario = computed(() => golf.identidad?.userId ?? null)
  const clave = (resto: string) => `${usuario.value}:${resto}`

  /** Por partida (o `mural`), del mas nuevo al mas viejo */
  const listas = ref<Record<string, Momento[]>>({})
  const pendientes = ref<Pendiente[]>([])
  /** No hay mas fotos antiguas que pedir para el mural */
  const muralEntero = ref(false)
  const fallo = ref<servicio.Fallo | null>(null)
  let subiendo: Promise<void> | null = null
  let noAntesDe = 0
  let cortes = 0
  /** Fotos quitadas mientras subian: al llegar arriba hay que borrarlas tambien alli */
  const quitadas = new Set<string>()
  /** Lo subido en esta sesion y cuando: una descarga pedida antes puede no traerlo aun */
  const recien = new Map<string, number>()
  /** Los «me gusta» que estan de camino: otro toque espera a que vuelvan */
  const gustando = new Set<string>()

  watch(usuario, async (quien, antes) => {
    // Al salir, lo descargado se va del movil; lo que aun no ha subido espera a que vuelva
    if (antes) void Promise.all(['lista:', 'imagen'].map(resto => baul.clavesDe(`${antes}:${resto}`))).then(claves => claves.flat().forEach(k => void baul.quitar(k)))
    listas.value = {}
    pendientes.value = []
    muralEntero.value = false
    if (!quien) return
    const guardadas = await Promise.all((await baul.clavesDe(clave('pendiente:'))).map(k => baul.leer<Guardada>(k)))
    if (usuario.value !== quien) return
    pendientes.value = guardadas.flatMap(g => (g ? [sinImagen(g)] : [])).sort((a, b) => a.en.localeCompare(b.en))
  }, { immediate: true })

  const sinImagen = ({ imagen: _imagen, ...resto }: Guardada): Pendiente => resto

  /** Los de una partida: lo que aun no ha subido y lo que ya esta en el servidor */
  function de(partida: string): (Momento | Pendiente)[] {
    const subidos = listas.value[partida] ?? []
    return [...pendientes.value.filter(p => p.partida === partida && !subidos.some(s => s.id === p.id)).reverse(), ...subidos]
  }
  const mural = computed(() => listas.value[MURAL] ?? [])
  /** El muro: las publicaciones que aun no han subido y lo que ya ve toda la peña */
  const muro = computed<(Momento | Pendiente)[]>(() =>
    [...pendientes.value.filter(p => p.partida === null && !mural.value.some(s => s.id === p.id)).reverse(), ...mural.value])

  // ---------- Hacer una foto ----------

  /** Deja la foto guardada en el movil, a la espera de subir, y lo intenta ya */
  async function encolar(datos: Pick<Guardada, 'partida' | 'campo' | 'fecha' | 'hoyo' | 'texto' | 'mini' | 'imagen'>) {
    const nuevo: Guardada = { ...datos, id: crypto.randomUUID(), autor: golf.identidad!.id, en: new Date().toISOString() }
    pendientes.value.push(sinImagen(nuevo))
    await baul.guardar(clave(`pendiente:${nuevo.id}`), nuevo)
    void subir(true)
  }

  const anadir = (partida: Pick<Partida, 'id' | 'campo' | 'fecha'>, hoyo: number | null, texto: string, imagen: string, mini: string) =>
    encolar({ partida: partida.id, campo: partida.campo, fecha: partida.fecha, hoyo, texto: texto.trim().slice(0, 140), mini, imagen })

  /** Cuelga una foto con su texto en el muro: no es de ninguna partida */
  const publicar = (texto: string, imagen: string, mini: string) =>
    encolar({ partida: null, campo: null, fecha: hoy(), hoyo: null, texto: textoDePublicacion(texto), mini, imagen })

  /** Por que una foto no se manda ahora: su partida ya no existe, o aun no ha subido */
  function situacion(partida: string | null): 'sin_partida' | 'espera' | 'lista' {
    // Una publicacion no espera a nada
    if (!partida) return 'lista'
    const d = partidas.datos
    if (!d.partidas[partida]) {
      // Que no este en el movil solo quiere decir que no existe si la ultima descarga
      // fue entera y bien: recien entrado, o sin red, puede estar aun por bajar
      return d.desde !== null && !partidas.fallo ? 'sin_partida' : 'espera'
    }
    return d.cola.some(op => op.tipo === 'partida' && op.grupo === partida) ? 'espera' : 'lista'
  }

  /**
   * Sube lo que espera, en orden. Se para si no hay red y, tras un corte, no
   * vuelve a intentarlo hasta pasado un rato salvo que se le pida (`ya`).
   */
  function subir(ya = false): Promise<void> {
    if (!ya && Date.now() < noAntesDe) return subiendo ?? Promise.resolve()
    subiendo ??= (async () => {
      const quien = usuario.value
      const vistas = new Set<string>()
      // Las quitadas cuya subida acabo en corte: puede que llegaran, asi que se piden borrar
      for (const id of [...quitadas].filter(x => !pendientes.value.some(p => p.id === x))) {
        if ((await servicio.borrarMomento(id)).fallo?.tipo !== 'conexion') quitadas.delete(id)
        if (usuario.value !== quien) return
      }
      for (;;) {
        // Las hechas mientras subia otra entran en la misma tanda
        const p = pendientes.value.find(x => !x.rechazo && !vistas.has(x.id))
        if (!p) return
        vistas.add(p.id)
        const donde = situacion(p.partida)
        // Borrada la partida, su foto ya no tiene adonde ir
        if (donde === 'sin_partida') { soltar(p.id); continue }
        if (donde === 'espera') continue
        const guardada = await baul.leer<Guardada>(clave(`pendiente:${p.id}`))
        if (usuario.value !== quien) return
        // No se ha podido leer: se deja como esta, que puede ser cosa de un momento
        if (!guardada) continue
        const { id, partida, hoyo, texto, imagen, mini } = guardada
        const res = await servicio.subirMomento({ id, partida, hoyo, texto, imagen, mini })
        if (usuario.value !== quien) return
        fallo.value = res.fallo?.tipo === 'conexion' ? res.fallo : null
        if (res.fallo?.tipo === 'conexion') {
          noAntesDe = Date.now() + Math.min(ESPERA_TRAS_CORTE_MS * 2 ** cortes++, ESPERA_MAXIMA_MS)
          return
        }
        noAntesDe = cortes = 0
        if (quitadas.delete(id)) {
          // La quitaron mientras subia: tampoco se queda arriba
          if (!res.fallo) void servicio.borrarMomento(id)
          continue
        }
        if (res.fallo) {
          p.rechazo = res.fallo.codigo
          const i = pendientes.value.findIndex(x => x.id === p.id)
          if (i >= 0) pendientes.value[i] = { ...p }
          await baul.guardar(clave(`pendiente:${p.id}`), { ...guardada, rechazo: res.fallo.codigo })
          continue
        }
        // Ya esta arriba: pasa a las listas y su imagen se queda para verla sin red
        const { rechazo: _rechazo, ...subido } = p
        // En su partida siempre; en el muro, si ya se ha cargado (si no, vendra al cargarlo)
        for (const lista of [partida, MURAL]) {
          if (lista && (listas.value[lista] || lista === partida)) listas.value[lista] = [subido, ...(listas.value[lista] ?? []).filter(m => m.id !== id)]
        }
        recien.set(id, Date.now())
        await recordar(id, imagen)
        soltar(id)
      }
    })().finally(() => { subiendo = null })
    return subiendo
  }

  function soltar(id: string) {
    pendientes.value = pendientes.value.filter(p => p.id !== id)
    void baul.quitar(clave(`pendiente:${id}`))
  }

  // ---------- Ver ----------

  /** Trae los de una partida o, sin ella, lo ultimo del muro. Sin red vale lo guardado */
  async function cargar(partida: string | null = null) {
    const lista = partida ?? MURAL
    const quien = usuario.value
    if (!listas.value[lista]) {
      const guardado = await baul.leer<Momento[]>(clave(`lista:${lista}`))
      if (usuario.value === quien && guardado && !listas.value[lista]) listas.value[lista] = guardado
    }
    // Las miniaturas que ya estan en el movil no se bajan otra vez
    const tengo = new Map(Object.values(listas.value).flat().map(m => [m.id, m.mini]))
    const pedida = Date.now()
    const res = await (partida ? servicio.verMomentos(partida, [...tengo.keys()]) : servicio.verMuro(null, [...tengo.keys()]))
    if (usuario.value !== quien) return
    fallo.value = res.fallo
    if (!res.datos) return
    const bajados = conMiniatura(res.datos, tengo)
    // Lo que ha subido mientras se esperaba la respuesta puede no venir en ella: no se pierde de vista
    const subidosAhora = (listas.value[lista] ?? []).filter(m => (recien.get(m.id) ?? 0) >= pedida && !bajados.some(b => b.id === m.id))
    for (const [id, cuando] of recien) if (cuando < pedida) recien.delete(id)
    listas.value[lista] = [...subidosAhora, ...bajados]
    if (!partida) muralEntero.value = res.datos.length < TANDA_MURO
    guardarLista(lista)
  }
  /** Copia plana: lo que se lee del almacen es reactivo, y eso IndexedDB no sabe guardarlo */
  const guardarLista = (lista: string) => void baul.guardar(clave(`lista:${lista}`), (listas.value[lista] ?? []).map(m => ({ ...m })))
  /** Fuera de todas las listas, tambien de las guardadas: ya no esta en el servidor */
  function quitarDeListas(id: string) {
    recien.delete(id)
    for (const [lista, momentos] of Object.entries(listas.value)) {
      if (!momentos.some(m => m.id === id)) continue
      listas.value[lista] = momentos.filter(m => m.id !== id)
      guardarLista(lista)
    }
    void baul.quitar(clave(`imagen:${id}`))
  }

  /** Como los usa la app: con su miniatura (la que llega o la que ya habia) y siempre con dia */
  const conMiniatura = (lista: servicio.MomentoListado[], tengo = new Map<string, string>()): Momento[] =>
    lista.flatMap((m) => {
      const mini = m.mini ?? tengo.get(m.id)
      return mini ? [{ ...m, mini, fecha: m.fecha ?? diaDe(new Date(m.en)) }] : []
    })

  /** Queda muro por bajar: solo se sabe con lo descargado, no con lo que espera a subir */
  const hayMasAntiguo = computed(() => mural.value.length > 0 && !muralEntero.value)

  /** Mas fotos antiguas del mural */
  async function masAntiguos() {
    const ultimo = mural.value.at(-1)
    if (!ultimo || muralEntero.value) return
    const res = await servicio.verMuro(ultimo.en)
    fallo.value = res.fallo
    if (!res.datos) return
    if (!res.datos.length) muralEntero.value = true
    listas.value[MURAL] = [...mural.value, ...conMiniatura(res.datos).filter(m => !mural.value.some(x => x.id === m.id))]
  }

  /** Guarda una imagen entera y olvida las mas viejas para no llenar el movil */
  async function recordar(id: string, imagen: string) {
    const orden = (await baul.leer<string[]>(clave('imagenes'))) ?? []
    const nuevo = [id, ...orden.filter(x => x !== id)]
    for (const viejo of nuevo.splice(MAX_IMAGENES)) void baul.quitar(clave(`imagen:${viejo}`))
    await baul.guardar(clave(`imagen:${id}`), imagen)
    await baul.guardar(clave('imagenes'), nuevo)
  }

  /** La imagen entera, en base64. null = no se ha podido traer (o ya no esta) */
  async function imagenDe(id: string): Promise<string | null> {
    const pendiente = await baul.leer<Guardada>(clave(`pendiente:${id}`))
    if (pendiente) return pendiente.imagen
    const guardada = await baul.leer<string>(clave(`imagen:${id}`))
    if (guardada) return guardada
    const { datos } = await servicio.verMomento(id)
    if (datos) void recordar(id, datos)
    return datos
  }

  /** Quita una foto. Si ya estaba subida hace falta red: devuelve el fallo */
  async function borrar(id: string): Promise<servicio.Fallo | null> {
    const subida = Object.values(listas.value).some(lista => lista.some(m => m.id === id))
    if (pendientes.value.some(p => p.id === id)) {
      soltar(id)
      if (!subida) {
        // Si esta subiendo ahora mismo, se borra del servidor en cuanto llegue
        if (subiendo) quitadas.add(id)
        return null
      }
    }
    const res = await servicio.borrarMomento(id)
    if (res.fallo) return res.fallo
    quitarDeListas(id)
    return null
  }

  /**
   * Da o quita mi «me gusta». Se ve al momento; si no llega al servidor, se deshace y
   * devuelve el fallo. Si la foto ya no esta (GF002), sale del muro.
   */
  async function gustar(id: string): Promise<servicio.Fallo | null> {
    const poner = (cambio: Pick<Momento, 'gustan' | 'meGusta'>) => {
      for (const [lista, momentos] of Object.entries(listas.value)) {
        if (momentos.some(m => m.id === id)) listas.value[lista] = momentos.map(m => (m.id === id ? { ...m, ...cambio } : m))
      }
    }
    const antes = mural.value.find(m => m.id === id)
    // Con uno de camino, otro toque no cuenta: las respuestas cruzadas dejarian la pantalla distinta del servidor
    if (!antes || gustando.has(id)) return null
    const si = !antes.meGusta
    poner({ meGusta: si, gustan: Math.max(0, (antes.gustan ?? 0) + (si ? 1 : -1)) })
    const quien = usuario.value
    gustando.add(id)
    const res = await servicio.gustar(id, si).finally(() => gustando.delete(id))
    if (usuario.value !== quien) return null
    if (res.fallo?.codigo === 'GF002') quitarDeListas(id)
    else {
      poner(res.datos ?? { meGusta: antes.meGusta, gustan: antes.gustan })
      if (res.datos) guardarLista(MURAL)
    }
    return res.fallo
  }

  /** Vuelve a intentar una foto que el servidor no quiso: puede haber sitio ahora */
  async function reintentar(id: string) {
    const p = pendientes.value.find(x => x.id === id)
    if (!p?.rechazo) return
    delete p.rechazo
    const guardada = await baul.leer<Guardada>(clave(`pendiente:${id}`))
    if (guardada) {
      const { rechazo: _rechazo, ...resto } = guardada
      await baul.guardar(clave(`pendiente:${id}`), resto)
    }
    await subir(true)
  }

  return { pendientes, muro, muralEntero, hayMasAntiguo, fallo, de, anadir, publicar, subir, cargar, masAntiguos, imagenDe, borrar, reintentar, gustar }
})
