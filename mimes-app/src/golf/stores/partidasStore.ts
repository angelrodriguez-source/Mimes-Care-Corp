/**
 * partidasStore.ts — Partidas, campos y ligas, guardados primero en el movil.
 *
 * Todo cambio se escribe en el movil al momento y se apunta en una cola que
 * se sube cuando hay red, en orden. Repetir una subida no duplica nada: los
 * ids los pone el movil y el servidor reconoce lo que ya tiene.
 *
 * Los golpes no van dentro de la cola: cada hoyo lleva su marca `sucio` y en
 * la cola solo hay un aviso de "sube los golpes de esta partida". Asi se
 * puede seguir apuntando mientras una subida esta en marcha.
 */
import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import * as servicio from '../services/golfService'
import type { CambiosPartida, CambiosPerfil, Fallo, HoyoSubido, Novedades } from '../services/golfService'
import {
  claveGolpe, fundir, limpiarExtra, SIN_APUNTAR,
  type Apunte, type Campo, type Golpe, type JugadorBasico, type Liga, type Partida, type Punto, type Reto,
} from '../logica/tipos'
import { huellaDe } from '../logica/campos'
import { filasDe } from '../logica/motor/catalogo'
import { enMarcha as estaEnMarcha, enPausa, esADistancia } from '../logica/partida'
import { useFotosStore } from './fotosStore'
import { almacen } from '../guia/modo'
import { useGolfStore } from './golfStore'

/** `grupo`: si una operacion se rechaza, las siguientes del mismo grupo esperan */
type Operacion = { grupo: string } & (
  | { tipo: 'campo'; campo: Campo }
  | { tipo: 'liga'; liga: Liga }
  | { tipo: 'invitado'; apodo: string }
  | { tipo: 'partida'; partida: Omit<Partida, 'golpes'> }
  | { tipo: 'cambios'; cambios: CambiosPartida }
  | { tipo: 'golpes' }
  | { tipo: 'green'; hoyo: number; punto: Punto | null }
  /** Varios greens de una vez: con punto se ponen, con null se borran */
  | { tipo: 'greens'; greens: Record<string, Punto | null> }
  | { tipo: 'retirar'; si: boolean }
  | { tipo: 'perfil'; cambios: CambiosPerfil }
  | { tipo: 'reto'; reto: Reto | { id: string; borrado: true } }
  /** Foto de perfil de `jugador`, JPEG en base64; sin imagen, se quita */
  /** La imagen no viaja en la cola: la guarda el almacen de fotos hasta que sube */
  | { tipo: 'foto'; jugador: string; quitar?: true }
)

/** Un cambio de golpes hecho en este movil, para poder deshacerlo */
export interface Paso {
  partida: string
  hoyo: number
  cuando: number
  /** Lo que habia antes, por clave `jugador:hoyo` */
  antes: Record<string, Apunte>
  /** Lo que dejo este paso en cada clave: si ya hay otra cosa, alguien lo ha cambiado despues */
  dejado?: Record<string, Apunte>
  /** Pasos guardados por una version anterior: solo la marca que dejo este movil */
  despues?: Record<string, number>
}

interface Datos {
  desde: string | null
  jugadores: JugadorBasico[]
  campos: Campo[]
  ligas: Liga[]
  retos: Reto[]
  partidas: Record<string, Partida>
  cola: Operacion[]
  /** Grupos cuya subida ha rechazado el servidor, con el codigo */
  rechazos: Record<string, string>
  /** Ultimos cambios de golpes, del mas antiguo al mas nuevo */
  pasos: Paso[]
  /** Forma de lo guardado: si cambia, se vuelve a descargar todo */
  esquema: number
}

// 2: cada hoyo guarda tambien su `extra`
const ESQUEMA = 2
const vacio = (): Datos => ({
  desde: null, jugadores: [], campos: [], ligas: [], retos: [], partidas: {}, cola: [], rechazos: {}, pasos: [], esquema: ESQUEMA,
})
const MAX_PASOS = 60
// Varios toques seguidos en el mismo hoyo de un jugador son un solo paso
const MISMO_PASO_MS = 6000
const claveDatos = (userId: string) => `mimesgolf-datos-${userId}`
const CLAVE_DISPOSITIVO = 'mimesgolf-dispositivo'
const ESPERA_MS = 1200
// Margen por si otra subida empezo antes de la ultima descarga y acabo despues
const SOLAPE_MS = 2 * 60 * 1000

let idDispositivo: string | null = null
function dispositivo(): string {
  idDispositivo ??= almacen.getItem(CLAVE_DISPOSITIVO) ?? crypto.randomUUID()
  try {
    almacen.setItem(CLAVE_DISPOSITIVO, idDispositivo)
  } catch {
    // Sin espacio: vale el de memoria para poder subir lo que hay
  }
  return idDispositivo
}

function leer(userId: string): Datos {
  try {
    const guardado = JSON.parse(almacen.getItem(claveDatos(userId)) ?? '{}') as Partial<Datos>
    // Lo que guardo una version anterior de la app no trae todo: se descarga entero otra vez
    return { ...vacio(), ...guardado, esquema: ESQUEMA, desde: guardado.esquema === ESQUEMA ? guardado.desde ?? null : null }
  } catch {
    return vacio()
  }
}

/**
 * Deja en la pestaña la peña del recorrido de ejemplo, como si ya se hubiera
 * descargado. Se siembra antes de entrar en el modo: por eso no usa `almacen`.
 */
export function sembrarDatos(userId: string, ejemplo: Pick<Datos, 'jugadores' | 'campos' | 'ligas' | 'retos' | 'partidas'>) {
  sessionStorage.setItem(claveDatos(userId), JSON.stringify({ ...vacio(), ...ejemplo, desde: new Date().toISOString() } satisfies Datos))
}

/**
 * `extra` sin definir = este movil no lo sabe (lo guardo una version
 * anterior de la app): se conserva asi para no borrar el del servidor.
 */
function apunteDe(g: Apunte): Apunte {
  const { golpes, raya, putts, salida, penalidad, bunker, extra } = g
  return { golpes, raya, putts, salida, penalidad, bunker, extra: extra === undefined ? undefined : limpiarExtra(extra) }
}
/** Los greens de un campo con varios puestos (o borrados, con null) */
function conGreens(greens: Campo['greens'], cambios: Record<string, Punto | null>): NonNullable<Campo['greens']> {
  const puestos = Object.entries({ ...greens, ...cambios }).filter((par): par is [string, Punto] => par[1] !== null)
  return Object.fromEntries(puestos)
}

/** Los greens de un campo con uno marcado (o borrado, sin punto) */
function conGreen(greens: Campo['greens'], hoyo: number, punto: Punto | null): NonNullable<Campo['greens']> {
  const { [hoyo]: _anterior, ...resto } = greens ?? {}
  return punto ? { ...resto, [hoyo]: punto } : resto
}
const iguales = (a: Apunte, b: Apunte) => JSON.stringify(apunteDe(a)) === JSON.stringify(apunteDe(b))
/** Aviso suelto: al deshacer se ha respetado lo que cambio otro movil */
export const AVISO_DESHACER = 'deshacer'

const marcaNueva = (g: Golpe) => Math.max(Date.now(), (g.marca ?? 0) + 1)
const copia = <T>(valor: T): T => JSON.parse(JSON.stringify(valor))

export const usePartidasStore = defineStore('golf-partidas', () => {
  const golf = useGolfStore()
  const fotos = useFotosStore()
  const datos = ref<Datos>(vacio())
  const sincronizando = ref(false)
  /** Codigo del ultimo ajuste suelto (perfil, green) que el servidor no admitio */
  const avisoSuelto = ref<string | null>(null)
  const fallo = ref<Fallo | null>(null)
  /** El movil no deja guardar (sin espacio, navegacion privada) */
  const sinEspacio = ref(false)

  let userId: string | null = null
  let reloj: ReturnType<typeof setTimeout> | undefined
  let enCurso: Promise<void> | null = null

  const partidas = computed(() => Object.values(datos.value.partidas)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creadaEn.localeCompare(a.creadaEn)))
  const enJuego = computed(() => partidas.value.filter(p => p.estado === 'en_juego'))
  /** Las que se estan jugando ahora, todos juntos: ni en pausa ni a distancia */
  const enMarcha = computed(() => enJuego.value.filter(estaEnMarcha))
  const golpesCon = (p: Partida, marca: 'sucio' | 'conflicto') => Object.values(p.golpes).filter(g => g[marca]).length
  /** Hoyos en los que este movil y otro no coinciden */
  const dudasDe = (p: Partida) => golpesCon(p, 'conflicto')
  // Un hoyo en duda ya no esta en la cola, pero tampoco esta subido
  const pendientes = computed(() => datos.value.cola.length + partidas.value.reduce((n, p) => n + golpesCon(p, 'sucio'), 0))

  const apodo = (id: string) => datos.value.jugadores.find(j => j.id === id)?.apodo ?? 'Jugador'

  // ---------- Guardado en el movil ----------

  function guardar() {
    if (!userId) return
    try {
      almacen.setItem(claveDatos(userId), JSON.stringify(datos.value))
      sinEspacio.value = false
    } catch {
      sinEspacio.value = true
    }
  }

  watch(() => golf.identidad?.userId ?? null, (nuevo) => {
    // Al salir se borra lo descargado, salvo que quede algo sin subir: la
    // sesion puede cerrarse sola y esos golpes no estan en ningun otro sitio
    if (userId && !nuevo && !pendientes.value) almacen.removeItem(claveDatos(userId))
    userId = nuevo
    datos.value = nuevo ? leer(nuevo) : vacio()
    fallo.value = null
  }, { immediate: true, flush: 'sync' })

  // Otra pestana ha guardado: manda lo ultimo escrito
  window.addEventListener('storage', (e) => {
    if (userId && e.key === claveDatos(userId) && e.newValue) datos.value = leer(userId)
  })

  // ---------- Cambios hechos aqui ----------

  function encolar(op: Operacion) {
    datos.value.cola.push(op)
    guardar()
    pedirSubida()
  }

  function pedirSubida() {
    clearTimeout(reloj)
    reloj = setTimeout(sincronizar, ESPERA_MS)
  }

  function poner<T extends { id: string }>(lista: T[], valor: T) {
    const i = lista.findIndex(x => x.id === valor.id)
    if (i < 0) lista.push(valor)
    else lista[i] = valor
  }

  /** Los campos que se ofrecen: todos menos los retirados */
  const camposVivos = computed(() => datos.value.campos.filter(c => !c.retirado))

  function guardarCampo(campo: Campo) {
    // Guardar sin haber cambiado la tarjeta no sube nada ni lo pone a nombre de quien guarda
    const antes = datos.value.campos.find(c => c.id === campo.id)
    if (antes && huellaDe(antes) === huellaDe(campo)) return
    // Quien y cuando, ya en el movil: el servidor dira lo mismo al subir
    const yo = golf.identidad?.id
    const firmado: Campo = { ...campo, creadoPor: campo.creadoPor ?? yo, editadoPor: yo, editadoEn: new Date().toISOString() }
    poner(datos.value.campos, firmado)
    encolar({ grupo: campo.id, tipo: 'campo', campo: copia(firmado) })
  }

  /** Pone (o borra, con null) el centro de varios greens de una vez */
  function ponerGreens(campoId: string, greens: Record<string, Punto | null>) {
    const campo = datos.value.campos.find(c => c.id === campoId)
    if (!campo || !Object.keys(greens).length) return
    campo.greens = conGreens(campo.greens, greens)
    encolar({ grupo: campoId, tipo: 'greens', greens: copia(greens) })
  }

  /** Retira un campo repetido (o lo recupera): deja de ofrecerse, pero no se borra */
  function retirarCampo(campoId: string, si: boolean) {
    const campo = datos.value.campos.find(c => c.id === campoId)
    if (!campo || !!campo.retirado === si) return
    campo.retirado = si
    encolar({ grupo: campoId, tipo: 'retirar', si })
  }

  /** Marca (o borra, sin punto) el centro de un green */
  function marcarGreen(campoId: string, hoyo: number, punto: Punto | null) {
    const campo = datos.value.campos.find(c => c.id === campoId)
    if (!campo) return
    campo.greens = conGreen(campo.greens, hoyo, punto)
    encolar({ grupo: campoId, tipo: 'green', hoyo, punto })
  }

  /** Lo que cada uno cambia de si mismo */
  function guardarPerfil(cambios: CambiosPerfil) {
    const yo = datos.value.jugadores.find(j => j.id === golf.identidad?.id)
    if (yo) Object.assign(yo, copia(cambios))
    golf.ponerPerfil(cambios)
    encolar({ grupo: 'perfil', tipo: 'perfil', cambios: copia(cambios) })
  }

  /** La foto de perfil propia o la de un invitado: se ve ya y sube cuando haya red */
  function ponerFoto(jugador: string, imagen: string | null) {
    fotos.poner(jugador, imagen)
    encolar({ grupo: `foto:${jugador}`, tipo: 'foto', jugador, ...(imagen ? {} : { quitar: true as const }) })
  }

  function guardarReto(reto: Reto) {
    poner(datos.value.retos, reto)
    encolar({ grupo: reto.id, tipo: 'reto', reto: copia(reto) })
  }

  function borrarReto(id: string) {
    datos.value.retos = datos.value.retos.filter(r => r.id !== id)
    encolar({ grupo: id, tipo: 'reto', reto: { id, borrado: true } })
  }

  function guardarLiga(liga: Liga) {
    poner(datos.value.ligas, liga)
    encolar({ grupo: liga.id, tipo: 'liga', liga: copia(liga) })
  }

  /**
   * El invitado con ese nombre: si ya existe, es ese. null = asi se llama un
   * jugador de la lista, y dos iguales no se distinguirian en la tarjeta.
   */
  function crearInvitado(nombre: string): JugadorBasico | null {
    const igual = (apodo: string) => apodo.trim().toLowerCase() === nombre.trim().toLowerCase()
    const yaEsta = datos.value.jugadores.find(j => j.activo && igual(j.apodo))
    if (yaEsta) return yaEsta.invitado ? yaEsta : null
    const invitado = { id: crypto.randomUUID(), apodo: nombre.trim(), activo: true, indice: null, invitado: true }
    datos.value.jugadores.push(invitado)
    encolar({ grupo: invitado.id, tipo: 'invitado', apodo: invitado.apodo })
    return invitado
  }

  function crearPartida(nueva: Omit<Partida, 'id' | 'estado' | 'creadaPor' | 'creadaEn' | 'golpes'>): string {
    const partida = {
      ...copia(nueva), id: crypto.randomUUID(), estado: 'en_juego' as const,
      creadaPor: golf.identidad!.id, creadaEn: new Date().toISOString(),
    }
    datos.value.partidas[partida.id] = { ...copia(partida), golpes: {} }
    for (const j of partida.jugadores) {
      const jugador = datos.value.jugadores.find(x => x.id === j.id)
      if (jugador && j.indice !== null) jugador.indice = j.indice
    }
    encolar({ grupo: partida.id, tipo: 'partida', partida })
    return partida.id
  }

  function editarPartida(id: string, cambios: CambiosPartida) {
    const p = datos.value.partidas[id]
    if (!p) return
    if (cambios.estado === 'borrada') {
      delete datos.value.partidas[id]
      datos.value.pasos = datos.value.pasos.filter(paso => paso.partida !== id)
    }
    else if (cambios.estado) p.estado = cambios.estado
    if (cambios.ligaId !== undefined) p.ligaId = cambios.ligaId
    // Las filas de la tarjeta cambian si llega alguien o se rehacen los juegos
    // (a distancia cada uno lleva su ritmo: quien llega no tiene nada «ya jugado» por los demas)
    const jugados = (cambios.anadir?.length || cambios.juegos) && !esADistancia(p) ? hoyosJugados(p) : []
    const habia = new Set(filasDe(p).map(f => f.id))
    if (cambios.juegos) p.juegos = copia(cambios.juegos)
    if (cambios.ajustes) p.ajustes = copia(cambios.ajustes)
    for (const nuevo of cambios.anadir ?? []) {
      if (!p.jugadores.some(j => j.id === nuevo.id)) p.jugadores.push(copia(nuevo))
    }
    for (const j of p.jugadores) {
      j.hcp = cambios.hcp?.[j.id] ?? j.hcp
      j.hcpCampo = cambios.hcpCampo?.[j.id] ?? j.hcpCampo
    }
    encolar({ grupo: id, tipo: 'cambios', cambios: copia(cambios) })
    // Una fila que llega tarde no ha jugado lo de antes: con raya, esos hoyos siguen acabados para todos
    let rayas = 0
    for (const f of jugados.length ? filasDe(p) : []) {
      for (const hoyo of jugados) {
        if (habia.has(f.id) || apuntado(p.golpes[claveGolpe(f.id, hoyo)])) continue
        escribir(p, f.id, hoyo, { raya: true })
        rayas++
      }
    }
    if (rayas) pedirGolpes(id)
  }

  const apuntado = (g?: Golpe) => !!g && (g.raya || g.golpes !== null)

  /** Deja en pausa una partida abierta, o la retoma */
  function pausar(id: string, si: boolean) {
    const p = datos.value.partidas[id]
    if (!p || p.estado !== 'en_juego' || enPausa(p) === si) return
    const { pausa: _pausa, ...resto } = p.ajustes ?? {}
    editarPartida(id, { ajustes: si ? { ...resto, pausa: new Date().toISOString() } : resto })
  }

  /** Reabre una cerrada para corregirla. Vuelve en juego: sin una pausa que se quedara atras */
  function reabrir(id: string) {
    const p = datos.value.partidas[id]
    if (!p || p.estado !== 'cerrada') return
    const { pausa, ...resto } = p.ajustes ?? {}
    editarPartida(id, pausa ? { estado: 'en_juego', ajustes: resto } : { estado: 'en_juego' })
  }

  /** Da la partida por acabada con lo jugado. Cerrada ya no esta en pausa */
  function terminar(id: string) {
    const p = datos.value.partidas[id]
    if (!p || p.estado !== 'en_juego') return
    const { pausa, ...resto } = p.ajustes ?? {}
    editarPartida(id, pausa ? { estado: 'cerrada', ajustes: resto } : { estado: 'cerrada' })
  }

  /** El servidor acaba de dar o anular el enlace de esa partida: se apunta sin esperar a la siguiente descarga */
  function marcarCompartida(id: string, si: boolean) {
    const p = datos.value.partidas[id]
    if (!p) return
    p.compartida = si
    guardar()
  }

  /** Los hoyos que ya tienen apuntadas todas las filas de la tarjeta */
  function hoyosJugados(p: Partida): number[] {
    const filas = filasDe(p)
    return p.hoyos.filter(h => filas.every(f => apuntado(p.golpes[claveGolpe(f.id, h.n)]))).map(h => h.n)
  }

  /** Cambia el apunte de un jugador en un hoyo y devuelve lo que habia */
  function escribir(p: Partida, jugador: string, hoyo: number, cambios: Partial<Apunte>): Apunte {
    const clave = claveGolpe(jugador, hoyo)
    const antes: Golpe = p.golpes[clave] ?? { ...SIN_APUNTAR, version: 0 }
    const ahora: Golpe = { ...antes, ...cambios, marca: marcaNueva(antes), sucio: true }
    // Cambiarlo despues de ver el conflicto es elegir lo de este movil
    if (antes.conflicto) {
      ahora.version = antes.conflicto.version
      delete ahora.conflicto
    }
    p.golpes[clave] = ahora
    return apunteDe(antes)
  }

  function recordar(p: Partida, hoyo: number, antes: Record<string, Apunte>) {
    const pasos = datos.value.pasos
    const ultimo = pasos.at(-1)
    const claves = Object.keys(antes)
    const dejado = Object.fromEntries(claves.map(clave => [clave, apunteDe(p.golpes[clave] ?? SIN_APUNTAR)]))
    const sigue = ultimo && ultimo.partida === p.id && Date.now() - ultimo.cuando < MISMO_PASO_MS
      && claves.length === 1 && Object.keys(ultimo.antes).join() === claves[0]
    if (sigue) Object.assign(ultimo, { cuando: Date.now(), dejado })
    else pasos.push({ partida: p.id, hoyo, cuando: Date.now(), antes, dejado })
    if (pasos.length > MAX_PASOS) pasos.splice(0, pasos.length - MAX_PASOS)
  }

  /** Apunta un hoyo para uno o varios jugadores a la vez: es un solo paso */
  function apuntarHoyo(partidaId: string, hoyo: number, porJugador: Record<string, Partial<Apunte>>) {
    const p = datos.value.partidas[partidaId]
    const jugadores = Object.keys(porJugador)
    if (!p || p.estado !== 'en_juego' || !jugadores.length) return
    const antes: Record<string, Apunte> = {}
    for (const jugador of jugadores) antes[claveGolpe(jugador, hoyo)] = escribir(p, jugador, hoyo, porJugador[jugador]!)
    recordar(p, hoyo, antes)
    pedirGolpes(partidaId)
  }

  const apuntar = (partidaId: string, jugador: string, hoyo: number, cambios: Partial<Apunte>) =>
    apuntarHoyo(partidaId, hoyo, { [jugador]: cambios })

  const pasosDe = (partidaId: string) => datos.value.pasos.filter(paso => paso.partida === partidaId)

  /**
   * Deshace el ultimo cambio de golpes hecho aqui en esa partida. Devuelve el hoyo.
   * Lo que otro movil haya corregido despues no se toca: deshacer es quitar lo mio.
   */
  function deshacer(partidaId: string): number | null {
    const p = datos.value.partidas[partidaId]
    const i = datos.value.pasos.map(paso => paso.partida).lastIndexOf(partidaId)
    if (!p || p.estado !== 'en_juego' || i < 0) return null
    const [paso] = datos.value.pasos.splice(i, 1)
    let ajenos = 0
    for (const [clave, antes] of Object.entries(paso!.antes)) {
      const hay = p.golpes[clave]
      const mio = paso!.dejado?.[clave]
      const marca = paso!.despues?.[clave]
      const cambiado = mio ? !iguales(hay ?? SIN_APUNTAR, mio) : marca !== undefined && (hay?.marca ?? 0) !== marca
      // Con una duda abierta, o con algo distinto de lo que dejo este paso, ya no es solo mio
      if (hay?.conflicto || cambiado) ajenos++
      else escribir(p, clave.split(':')[0]!, paso!.hoyo, antes)
    }
    if (ajenos) avisoSuelto.value = AVISO_DESHACER
    pedirGolpes(partidaId)
    return paso!.hoyo
  }

  function pedirGolpes(partidaId: string) {
    // El ultimo aviso de la partida sirve si aun no hay nada detras de el
    const ultima = datos.value.cola.filter(op => op.grupo === partidaId).at(-1)
    if (ultima?.tipo !== 'golpes') return encolar({ grupo: partidaId, tipo: 'golpes' })
    guardar()
    pedirSubida()
  }

  /** Dos moviles apuntaron distinto: quedarse con lo de aqui o con lo del otro */
  function resolver(partidaId: string, clave: string, conLoMio: boolean) {
    const g = datos.value.partidas[partidaId]?.golpes[clave]
    if (!g?.conflicto) return
    const { version, por: _por, ...suyo } = g.conflicto
    datos.value.partidas[partidaId]!.golpes[clave] = conLoMio
      ? { ...apunteDe(g), version, marca: marcaNueva(g), sucio: true }
      : { ...apunteDe(suyo), version }
    pedirGolpes(partidaId)
  }

  // ---------- Subida y descarga ----------

  function hoyosPorSubir(p: Partida | undefined): HoyoSubido[] {
    // El servidor no admite golpes de quien aun no esta en la partida: esperan a que suba su alta
    const sinAlta = new Set(datos.value.cola.flatMap(op =>
      (op.tipo === 'cambios' && op.grupo === p?.id ? (op.cambios.anadir ?? []).map(j => j.id) : [])))
    return Object.entries(p?.golpes ?? {})
      .filter(([clave, g]) => g.sucio && !g.conflicto && !sinAlta.has(clave.split(':')[0]!))
      .map(([clave, g]) => {
        const [jugador, hoyo] = clave.split(':')
        const { extra, ...apunte } = apunteDe(g)
        return {
          jugador: jugador!, hoyo: Number(hoyo), version: g.version, marca: g.marca ?? 0, ...apunte,
          ...(extra === undefined ? {} : { extra: extra ?? {} }),
        }
      })
  }

  async function subirGolpes(partidaId: string): Promise<Fallo | null> {
    for (;;) {
      const lote = hoyosPorSubir(datos.value.partidas[partidaId])
      if (!lote.length) return null
      const { datos: respuesta, fallo } = await servicio.subirGolpes(partidaId, dispositivo(), lote)
      if (fallo) return fallo
      const golpes = datos.value.partidas[partidaId]?.golpes
      if (!golpes) return null
      for (const r of respuesta) {
        const clave = claveGolpe(r.jugador, r.hoyo)
        const g = golpes[clave]
        const enviado = lote.find(x => claveGolpe(x.jugador, x.hoyo) === clave)
        if (!g || !enviado) continue
        if (r.conflicto) {
          // Si lo de los dos moviles se puede juntar, se junta y sube en el lote siguiente
          const junto = fundir(apunteDe(g), apunteDe(r.conflicto))
          if (junto) Object.assign(g, junto, { version: r.version, marca: marcaNueva(g) })
          else g.conflicto = { ...r.conflicto, version: r.version }
          if (junto && iguales(junto, r.conflicto)) delete g.sucio
          continue
        }
        g.version = r.version
        // Si se cambio mientras subia, sigue sucio y va en el lote siguiente
        if (iguales(g, enviado)) delete g.sucio
      }
      guardar()
    }
  }

  async function subir(op: Operacion): Promise<Fallo | null> {
    switch (op.tipo) {
      case 'campo': return (await servicio.subirCampo(op.campo)).fallo
      case 'liga': return (await servicio.subirLiga(op.liga)).fallo
      case 'reto': return (await servicio.subirReto(op.reto)).fallo
      case 'foto': {
        const imagen = op.quitar ? null : fotos.porSubir(op.jugador)
        // Se cambio de idea antes de subirla: ya no hay foto que mandar
        if (!op.quitar && !imagen) return null
        return (await servicio.subirFoto(imagen, op.jugador === golf.identidad?.id ? null : op.jugador)).fallo
      }
      case 'green': return (await servicio.subirGreen(op.grupo, op.hoyo, op.punto)).fallo
      case 'greens': return (await servicio.subirGreens(op.grupo, op.greens)).fallo
      case 'retirar': return (await servicio.subirRetiro(op.grupo, op.si)).fallo
      case 'perfil': return (await servicio.subirPerfil(op.cambios)).fallo
      case 'invitado': return (await servicio.subirInvitado(op.grupo, op.apodo)).fallo
      case 'partida': return (await servicio.subirPartida(op.partida)).fallo
      case 'cambios': {
        // No se cierra una partida con hoyos en duda: cada movil veria un ganador
        const p = datos.value.partidas[op.grupo]
        if (op.cambios.estado === 'cerrada' && p && dudasDe(p)) {
          delete op.cambios.estado
          p.estado = 'en_juego'
        }
        return (await servicio.subirCambios(op.grupo, op.cambios)).fallo
      }
      case 'golpes': return subirGolpes(op.grupo)
    }
  }

  /** Vacia la cola en orden. Se para si no hay conexion. */
  async function vaciarCola(): Promise<Fallo | null> {
    const usuario = userId
    for (;;) {
      const op = datos.value.cola.find(o => !(o.grupo in datos.value.rechazos))
      if (!op) return null
      const f = await subir(op)
      if (userId !== usuario) return null // ha cambiado la cuenta a mitad
      if (f?.tipo === 'conexion') return f
      if (f && (op.tipo === 'green' || op.tipo === 'greens' || op.tipo === 'retirar' || op.tipo === 'perfil' || op.tipo === 'foto')) {
        // Ajustes sueltos: si el servidor no los quiere, se dejan ir y vale lo que el tenga
        datos.value.cola.splice(datos.value.cola.indexOf(op), 1)
        avisoSuelto.value = f.codigo
      } else if (f) {
        datos.value.rechazos[op.grupo] = f.codigo
      } else {
        // Por contenido: otra pestana puede haber recargado la cola entera
        const texto = JSON.stringify(op)
        const i = datos.value.cola.findIndex(o => JSON.stringify(o) === texto)
        const quedan = op.tipo === 'golpes' && hoyosPorSubir(datos.value.partidas[op.grupo]).length > 0
        if (i >= 0 && !quedan) datos.value.cola.splice(i, 1)
        // Los golpes de quien acaba de entrar esperaban a su alta
        if (op.tipo === 'cambios' && op.cambios.anadir?.length && hoyosPorSubir(datos.value.partidas[op.grupo]).length) pedirGolpes(op.grupo)
      }
      guardar()
    }
  }

  function mezclar(n: Novedades, completa: boolean) {
    const d = datos.value
    const pendiente = (tipo: Operacion['tipo'], id: string) => d.cola.some(op => op.tipo === tipo && op.grupo === id)
    const conLoPendiente = <T extends { id: string }>(suyos: T[], mios: T[], tipo: Operacion['tipo']) => [
      ...suyos.map(s => (pendiente(tipo, s.id) && mios.find(m => m.id === s.id)) || s),
      ...mios.filter(m => pendiente(tipo, m.id) && !suyos.some(s => s.id === m.id)),
    ]
    d.jugadores = conLoPendiente(n.jugadores, d.jugadores, 'invitado')
    d.campos = conLoPendiente(n.campos, d.campos, 'campo')
    d.ligas = conLoPendiente(n.ligas, d.ligas, 'liga')
    // Un reto borrado aqui y aun sin subir no vuelve a aparecer
    const borrados = new Set(d.cola.flatMap(op => (op.tipo === 'reto' && 'borrado' in op.reto ? [op.grupo] : [])))
    d.retos = conLoPendiente(n.retos ?? [], d.retos, 'reto').filter(r => !borrados.has(r.id))
    void fotos.alDia(d.jugadores, () => new Set(datos.value.cola.flatMap(op => (op.tipo === 'foto' ? [op.jugador] : []))))
    // Greens y perfil suben como cambios sueltos: lo que sigue en cola se vuelve a poner encima
    for (const op of d.cola) {
      if (op.tipo === 'green' || op.tipo === 'greens' || op.tipo === 'retirar') {
        const campo = d.campos.find(c => c.id === op.grupo)
        if (!campo) continue
        if (op.tipo === 'green') campo.greens = conGreen(campo.greens, op.hoyo, op.punto)
        else if (op.tipo === 'greens') campo.greens = conGreens(campo.greens, op.greens)
        else campo.retirado = op.si
      } else if (op.tipo === 'perfil') {
        const yo = d.jugadores.find(j => j.id === golf.identidad?.id)
        if (yo) Object.assign(yo, copia(op.cambios))
      }
    }
    const yo = d.jugadores.find(j => j.id === golf.identidad?.id)
    if (yo) golf.ponerAlDia(copia(yo))

    // Descarga completa: lo que el servidor no trae y no esta por subir, sobra
    if (completa) {
      const vigentes = new Set([...n.partidas.map(p => p.id), ...d.cola.map(op => op.grupo)])
      for (const id of Object.keys(d.partidas)) if (!vigentes.has(id)) delete d.partidas[id]
    }

    for (const { golpes, ...cabecera } of n.partidas) {
      const { id, estado } = cabecera
      const cambiada = pendiente('cambios', id)
      const mia = d.partidas[id]
      if (estado === 'borrada') {
        delete d.partidas[id]
        d.cola = d.cola.filter(op => op.grupo !== id)
        delete d.rechazos[id]
        continue
      }
      if (!mia && cambiada) continue // borrada aqui, aun sin subir
      const suyos: Record<string, Golpe> = {}
      const autores: Record<string, string> = {}
      for (const { jugador, hoyo, version, marca, por, ...apunte } of golpes) {
        suyos[claveGolpe(jugador, hoyo)] = { ...apunteDe(apunte), version, marca }
        autores[claveGolpe(jugador, hoyo)] = apodo(por)
      }
      for (const [clave, g] of Object.entries(mia?.golpes ?? {})) {
        const suyo = suyos[clave]
        if (!g.sucio || (suyo && iguales(suyo, g))) continue
        // El otro movil puede haber corregido despues de aparecer la duda
        if (g.conflicto && suyo) g.conflicto = { ...apunteDe(suyo), version: suyo.version, por: autores[clave]! }
        suyos[clave] = g
      }
      d.partidas[id] = { ...(mia && cambiada ? { ...mia, compartida: cabecera.compartida } : { ...cabecera, estado }), golpes: suyos }
    }
    d.desde = new Date(Date.parse(n.ahora) - SOLAPE_MS).toISOString()
  }

  /** Sube lo pendiente y baja lo nuevo. Llamadas simultaneas comparten la misma. */
  function sincronizar(): Promise<void> {
    if (!userId) return Promise.resolve()
    clearTimeout(reloj)
    enCurso ??= (async () => {
      sincronizando.value = true
      const usuario = userId
      fallo.value = await vaciarCola()
      if (fallo.value || userId !== usuario) return
      for (;;) {
        const { desde } = datos.value
        const res = await servicio.descargar(desde)
        if (userId !== usuario) return
        // Se ha pedido empezar de cero (descartar) con esta descarga en marcha
        if (datos.value.desde !== desde) continue
        fallo.value = res.fallo
        if (!res.datos) return
        mezclar(res.datos, desde === null)
        guardar()
        return
      }
    })().finally(() => {
      sincronizando.value = false
      enCurso = null
      // Lo cambiado durante la descarga no puede esperar al siguiente toque
      if (!fallo.value && datos.value.cola.some(op => !(op.grupo in datos.value.rechazos))) pedirSubida()
    })
    return enCurso
  }

  /** Vuelve a intentar un grupo rechazado, reabriendo la partida si hace falta */
  function reintentar(grupo: string, reabrir = false) {
    delete datos.value.rechazos[grupo]
    if (reabrir) {
      const p = datos.value.partidas[grupo]
      if (p) p.estado = 'en_juego'
      datos.value.cola.unshift({ grupo, tipo: 'cambios', cambios: { estado: 'en_juego' } })
    }
    guardar()
    void sincronizar()
  }

  /** Renuncia a lo que no se ha podido subir y se queda con lo del servidor */
  function descartar(grupo: string) {
    delete datos.value.rechazos[grupo]
    delete datos.value.partidas[grupo]
    datos.value.cola = datos.value.cola.filter(op => op.grupo !== grupo)
    datos.value.pasos = datos.value.pasos.filter(paso => paso.partida !== grupo)
    datos.value.desde = null
    guardar()
    void sincronizar()
  }

  /** Todo lo que hay en el movil, para la copia de seguridad */
  function exportar(): string {
    const { jugadores, campos, ligas, retos, partidas } = datos.value
    return JSON.stringify({ app: 'MimesGolf', fecha: new Date().toISOString(), jugadores, campos, ligas, retos, partidas }, null, 1)
  }

  return {
    datos, partidas, enJuego, enMarcha, pendientes, dudasDe, sincronizando, fallo, sinEspacio, avisoSuelto,
    apodo, camposVivos, guardarCampo, marcarGreen, ponerGreens, retirarCampo, guardarPerfil, ponerFoto, guardarLiga, guardarReto, borrarReto, crearInvitado, crearPartida, editarPartida, pausar, terminar, reabrir, marcarCompartida,
    apuntar, apuntarHoyo, pasosDe, deshacer, resolver,
    sincronizar, reintentar, descartar, exportar,
  }
})
