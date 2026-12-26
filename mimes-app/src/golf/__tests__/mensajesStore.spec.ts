import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'

const servicio = vi.hoisted(() => ({
  bajarMensajes: vi.fn(), mensajesAntes: vi.fn(), enviarMensaje: vi.fn(), leerMensajes: vi.fn(), borrarMensaje: vi.fn(),
  bajarFrases: vi.fn(), guardarFrase: vi.fn(), retirarFrase: vi.fn(),
}))
vi.mock('../services/golfService', () => servicio)
const golf = reactive({ identidad: null as { userId: string; id: string } | null })
vi.mock('../stores/golfStore', () => ({ useGolfStore: () => golf }))

import { useMensajesStore } from '../stores/mensajesStore'
import { PENA, type Mensaje } from '../logica/mensajes'

const BIEN = { datos: null, fallo: null }
const SIN_RED = { datos: null, fallo: { tipo: 'conexion', codigo: 'LIMITE' } }
const rechazo = (codigo: string) => ({ datos: null, fallo: { tipo: 'rechazo', codigo } })
const pausa = () => new Promise(r => setTimeout(r, 5))
const YO = 'ana'; const LUIS = 'luis'; const EVA = 'eva'

// ---- Un servidor de mentira con las reglas de `golf_mensajes` y `golf_mensajes_antes` ----
interface Fila extends Mensaje { cambiado: string }
let filas: Fila[] = []
let ahora = ''
const minuto = (n: number) => new Date(Date.parse('2027-01-01T00:00:00Z') + n * 60000).toISOString()
const fila = (id: string, de: string, min: number, mas: Partial<Fila> = {}): Fila =>
  ({ id, de, para: null, privado: false, texto: `texto ${id}`, en: minuto(min), cambiado: minuto(min), ...mas })
const visible = (m: Fila) => !m.privado || m.de === YO || m.para === YO
const otro = (m: Fila) => (m.de === YO ? m.para : m.de)
const porCreado = (a: Fila, b: Fila) => Date.parse(a.en) - Date.parse(b.en) || a.id.localeCompare(b.id)
const sale = ({ cambiado: _, ...m }: Fila): Mensaje => ({ ...m, borrado: !!m.borrado })

function bajar(desde: string | null) {
  const veo = filas.filter(visible)
  if (desde === null) {
    const vivos = veo.filter(m => !m.borrado).sort(porCreado)
    const ultimos = new Map(vivos.filter(m => m.privado).map(m => [otro(m), m]))
    const lista = [...new Set([...vivos.slice(-300), ...ultimos.values()])].sort(porCreado)
    return { datos: { hasta: ahora, mas: false, mensajes: lista.map(sale), leidos: {} }, fallo: null }
  }
  const tanda = veo.filter(m => Date.parse(m.cambiado) >= Date.parse(desde) - 60000)
    .sort((a, b) => Date.parse(a.cambiado) - Date.parse(b.cambiado) || a.id.localeCompare(b.id)).slice(0, 300)
  const llena = tanda.length === 300
  const hasta = llena ? new Date(Date.parse(tanda.at(-1)!.cambiado) + 60000).toISOString() : ahora
  return { datos: { hasta, mas: llena, mensajes: tanda.sort(porCreado).map(sale), leidos: {} }, fallo: null }
}
function antes(hilo: string, momento: string) {
  const suyos = filas.filter(m => !m.borrado && Date.parse(m.en) < Date.parse(momento))
    .filter(m => (hilo === PENA ? !m.privado : m.privado && visible(m) && otro(m) === hilo))
  return { datos: suyos.sort(porCreado).slice(-50).map(sale), fallo: null }
}

let disco: Map<string, string>
let cuenta = 0
function abrir(userId = `u${++cuenta}`) {
  setActivePinia(createPinia())
  golf.identidad = { userId, id: YO }
  return useMensajesStore()
}
/** Una llamada que se queda en el aire hasta que la prueba la suelta */
function enVuelo(llamada: ReturnType<typeof vi.fn>) {
  let soltar!: (v: unknown) => void
  llamada.mockReturnValueOnce(new Promise((r) => { soltar = r }))
  return (respuesta: unknown = BIEN) => soltar(respuesta)
}

beforeEach(() => {
  disco = new Map()
  vi.stubGlobal('localStorage', { getItem: (k: string) => disco.get(k) ?? null, setItem: (k: string, v: string) => disco.set(k, v), removeItem: (k: string) => disco.delete(k) })
  vi.stubGlobal('window', { addEventListener: () => {} })
  filas = []
  ahora = minuto(0)
  Object.values(servicio).forEach(f => f.mockReset().mockResolvedValue(BIEN))
  servicio.bajarMensajes.mockImplementation(async (desde: string | null) => bajar(desde))
  servicio.mensajesAntes.mockImplementation(async (hilo: string, momento: string) => antes(hilo, momento))
  golf.identidad = null
})

describe('escribir', () => {
  it('sin cobertura espera en el movil y sube despues con el mismo id: ni se pierde ni se duplica', async () => {
    const s = abrir('uA')
    servicio.enviarMensaje.mockResolvedValueOnce(SIN_RED)
    s.enviar('uno', null, false); s.enviar('dos', EVA, true)
    await s.alDia()
    expect(s.todos.map(m => m.texto)).toEqual(['uno', 'dos'])
    expect(s.todos.every(m => s.esPendiente(m.id))).toBe(true)
    expect(JSON.parse(disco.get('mimesgolf-mensajes-uA')!).pendientes).toHaveLength(2)

    await s.alDia()
    const ids = servicio.enviarMensaje.mock.calls.map(c => c[0].id)
    expect(ids).toHaveLength(3)
    expect(new Set(ids).size).toBe(2)
    expect(s.todos.some(m => s.esPendiente(m.id))).toBe(false)
    expect(s.hilos.map(h => h.hilo)).toEqual([PENA, EVA])
  })

  it('lo escrito mientras se sincroniza no espera a la siguiente vez', async () => {
    const s = abrir()
    const soltar = enVuelo(servicio.bajarMensajes)
    const vuelta = s.alDia(); await pausa()
    s.enviar('a mitad de vuelta', null, false)
    soltar(bajar(null)); await vuelta
    expect(servicio.enviarMensaje).toHaveBeenCalledTimes(1)
    expect(s.esPendiente(s.todos[0]!.id)).toBeUndefined()
  })

  it('lo que el servidor rechaza no se reintenta solo; a mano, si', async () => {
    const s = abrir()
    servicio.enviarMensaje.mockResolvedValueOnce(rechazo('GF009'))
    s.enviar('uno de mas', null, false); await s.alDia(); await s.alDia()
    const id = s.todos[0]!.id
    expect(servicio.enviarMensaje).toHaveBeenCalledTimes(1)
    expect(s.esPendiente(id)?.rechazo).toBe('GF009')
    s.reintentar(id); await s.alDia()
    expect(servicio.enviarMensaje).toHaveBeenCalledTimes(2)
    expect(s.esPendiente(id)).toBeUndefined()
  })

  it('quitar uno que ya estaba subiendo lo borra tambien del servidor', async () => {
    const s = abrir()
    const soltar = enVuelo(servicio.enviarMensaje)
    s.enviar('me arrepiento', EVA, true); await pausa()
    const id = s.todos[0]!.id
    await s.borrar(id)
    expect(s.todos).toHaveLength(0)
    soltar(); await s.alDia()
    expect(servicio.borrarMensaje).toHaveBeenCalledWith(id)
    expect(s.todos).toHaveLength(0)
  })
})

describe('bajar', () => {
  it('tras una ausencia larga llega por tandas: ni un mensaje de menos, y lo borrado se va', async () => {
    for (let i = 0; i < 100; i++) filas.push(fila(`a${String(i).padStart(3, '0')}`, i % 2 ? LUIS : EVA, i, { para: i % 2 ? null : YO, privado: i % 2 === 0 }))
    ahora = minuto(200)
    const s = abrir(); await s.alDia()
    expect(s.todos).toHaveLength(100)
    // Sin abrir la app: 350 mensajes en privado, y Luis borra uno del chat que ya estaba en el movil
    for (let i = 0; i < 350; i++) filas.push(fila(`b${String(i).padStart(3, '0')}`, EVA, 1000 + i, { para: YO, privado: true }))
    Object.assign(filas.find(m => m.id === 'a051')!, { borrado: true, texto: '', cambiado: minuto(1400) })
    ahora = minuto(2000)
    servicio.bajarMensajes.mockClear()
    await s.alDia()
    expect(servicio.bajarMensajes.mock.calls.length).toBeGreaterThan(1)
    expect(s.todos.some(m => m.id === 'a051')).toBe(false)
    // De cada conversacion se guardan los 200 ultimos; el resto se pide al abrirla
    const deEva = s.todos.filter(m => m.privado)
    expect(deEva).toHaveLength(200)
    expect(deEva.at(-1)!.id).toBe('b349')
    await s.anteriores(EVA, deEva[0]!.en); await s.anteriores(EVA, s.todos.filter(m => m.privado)[0]!.en)
    await s.anteriores(EVA, s.todos.filter(m => m.privado)[0]!.en); await s.anteriores(EVA, s.todos.filter(m => m.privado)[0]!.en)
    expect(filas.filter(m => m.id.startsWith('b')).every(m => s.todos.some(x => x.id === m.id))).toBe(true)
  })

  it('una conversacion privada antigua sale en el buzon aunque el chat tenga cientos despues', async () => {
    filas.push(fila('priv1', EVA, 0, { para: YO, privado: true, texto: 'en privado' }))
    for (let i = 0; i < 320; i++) filas.push(fila(`c${String(i).padStart(3, '0')}`, LUIS, 10 + i))
    ahora = minuto(400)
    const s = abrir(); await s.alDia()
    expect(s.hilos.map(h => `${h.hilo}:${h.sinLeer}`)).toEqual([`${PENA}:200`, `${EVA}:1`])
  })

  it('y un chat muy movido no la echa del movil', async () => {
    filas.push(fila('priv1', EVA, 0, { para: YO, privado: true, texto: 'en privado' }))
    ahora = minuto(5)
    const s = abrir('uA'); await s.alDia()
    for (let tanda = 0; tanda < 3; tanda++) {
      for (let i = 0; i < 200; i++) filas.push(fila(`d${tanda}${String(i).padStart(3, '0')}`, LUIS, 100 + tanda * 300 + i))
      ahora = minuto(100 + tanda * 300 + 250)
      await s.alDia()
    }
    expect(s.hilos.map(h => h.hilo)).toEqual([PENA, EVA])
    expect(s.hilos[1]!.sinLeer).toBe(1)
    expect(JSON.parse(disco.get('mimesgolf-mensajes-uA')!).mensajes).toHaveLength(201)
  })

  it('con menos de una pagina de anteriores, la conversacion ya esta entera', async () => {
    for (let i = 0; i < 60; i++) filas.push(fila(`e${String(i).padStart(2, '0')}`, LUIS, i))
    const s = abrir()
    await s.anteriores(PENA, minuto(1000))
    expect(s.todos).toHaveLength(50)
    expect(s.enteros[PENA]).toBeUndefined()
    await s.anteriores(PENA, s.todos[0]!.en)
    expect(s.todos).toHaveLength(60)
    expect(s.enteros[PENA]).toBe(true)
  })
})

describe('leer', () => {
  it('apunta en el servidor la hora del ultimo mensaje de otro, y una sola vez', async () => {
    filas.push(fila('f1', LUIS, 1), fila('f2', LUIS, 2), fila('f3', EVA, 3, { para: YO, privado: true }))
    ahora = minuto(10)
    const s = abrir(); await s.alDia()
    expect(s.sinLeer).toBe(3)
    s.leer(PENA); await s.alDia()
    expect(servicio.leerMensajes.mock.calls).toEqual([[PENA, minuto(2)]])
    expect(s.sinLeer).toBe(1)
    s.leer(PENA); await s.alDia()
    expect(servicio.leerMensajes).toHaveBeenCalledTimes(1)
  })

  it('un mensaje propio con la hora del movil adelantada no da por leido lo que aun no ha bajado', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    filas.push(fila('g1', LUIS, 0))
    ahora = minuto(10)
    const s = abrir(); await s.alDia()
    // El movil va tres horas por delante; sube el mensaje pero la descarga falla
    vi.setSystemTime(new Date(Date.parse(minuto(10)) + 3 * 3600_000))
    servicio.bajarMensajes.mockResolvedValueOnce(SIN_RED)
    s.enviar('hola', null, false); await s.alDia()
    s.leer(PENA); await s.alDia()
    expect(servicio.leerMensajes.mock.calls).toEqual([[PENA, minuto(0)]])
    // Luis escribio veinte minutos despues: sigue por leer
    filas.push(fila('g2', LUIS, 30))
    ahora = minuto(31)
    await s.alDia()
    expect(s.sinLeer).toBe(1)
    vi.useRealTimers()
  })
})

describe('salir y entrar otro', () => {
  it('al salir, lo descargado se va del movil; lo escrito sin subir espera a su dueño', async () => {
    filas.push(fila('h1', EVA, 0, { para: YO, privado: true, texto: 'recibido en privado' }))
    const s = abrir('uA'); await s.alDia()
    servicio.enviarMensaje.mockResolvedValue(SIN_RED)
    s.enviar('sin enviar', EVA, true); await s.alDia()
    golf.identidad = null
    const guardado = JSON.parse(disco.get('mimesgolf-mensajes-uA')!)
    expect(guardado.mensajes).toEqual([])
    expect(guardado.pendientes.map((p: Mensaje) => p.texto)).toEqual(['sin enviar'])
    expect(s.todos).toEqual([])

    // Entra otra persona en ese movil: ni ve ni manda lo del primero
    servicio.enviarMensaje.mockClear().mockResolvedValue(BIEN)
    filas = []
    golf.identidad = { userId: 'uB', id: LUIS }
    await s.alDia()
    expect(s.todos).toEqual([])
    expect(servicio.enviarMensaje).not.toHaveBeenCalled()

    // Y cuando vuelve el primero, sube lo suyo
    golf.identidad = null
    golf.identidad = { userId: 'uA', id: YO }
    await s.alDia()
    expect(servicio.enviarMensaje.mock.calls.map(c => c[0].texto)).toEqual(['sin enviar'])
  })

  it('sin nada pendiente, al salir no queda rastro', async () => {
    filas.push(fila('i1', LUIS, 0))
    const s = abrir('uA'); await s.alDia()
    expect(disco.has('mimesgolf-mensajes-uA')).toBe(true)
    golf.identidad = null
    expect(disco.has('mimesgolf-mensajes-uA')).toBe(false)
    expect(s.todos).toEqual([])
  })

  it('un envio que estaba en el aire al cambiar de cuenta no acaba en la del segundo', async () => {
    const s = abrir('uA')
    const soltar = enVuelo(servicio.enviarMensaje)
    s.enviar('de la primera cuenta', EVA, true); await pausa()
    golf.identidad = null
    golf.identidad = { userId: 'uB', id: LUIS }
    soltar(); await pausa(); await s.alDia()
    expect(s.todos).toEqual([])
    expect(JSON.parse(disco.get('mimesgolf-mensajes-uB') ?? '{"pendientes":[],"mensajes":[]}').mensajes).toEqual([])
  })
})

describe('piques: insultos y halagos', () => {
  const FRASES = [
    { id: 'f1', clase: 'insulto', emoji: '🌲', texto: 'Conoces mejor el bosque que la calle', de: null },
    { id: 'f2', clase: 'halago', emoji: '🔥', texto: 'Hoy estás que te sales', de: LUIS },
  ]

  it('un pique sube con su clase y su emoticono, y se queda con ellos', async () => {
    const m = abrir()
    m.enviar('Conoces mejor el bosque que la calle', LUIS, false, { clase: 'insulto', emoji: '🌲' })
    await m.alDia()
    expect(servicio.enviarMensaje).toHaveBeenCalledWith(expect.objectContaining({ para: LUIS, privado: false, clase: 'insulto', emoji: '🌲' }))
    expect(m.todos).toHaveLength(1)
    expect(m.todos[0]).toMatchObject({ clase: 'insulto', emoji: '🌲', para: LUIS })
    expect(m.todos[0]).not.toHaveProperty('rechazo')
    expect(m.esPendiente(m.todos[0]!.id)).toBeUndefined()
  })

  it('sin destinatario no hay pique', () => {
    const m = abrir()
    m.enviar('Para nadie', null, false, { clase: 'halago', emoji: '🔥' })
    expect(m.todos).toHaveLength(0)
  })

  it('la lista de frases se guarda en el movil y aguanta sin cobertura', async () => {
    servicio.bajarFrases.mockResolvedValue({ datos: FRASES, fallo: null })
    const m = abrir('fijo')
    await m.cargarFrases()
    expect(m.frases).toHaveLength(2)

    servicio.bajarFrases.mockResolvedValue(SIN_RED)
    const otra = abrir('fijo')
    await otra.cargarFrases()
    expect(otra.frases.map(f => f.id)).toEqual(['f1', 'f2'])
  })

  it('añadir vuelve a traer la lista; si el servidor no quiere, lo dice y no cambia nada', async () => {
    servicio.bajarFrases.mockResolvedValue({ datos: FRASES, fallo: null })
    servicio.guardarFrase.mockResolvedValue({ datos: 'f2', fallo: null })
    const m = abrir()
    expect(await m.anadirFrase({ clase: 'halago', emoji: '🔥', texto: 'Hoy estás que te sales' })).toBeNull()
    expect(m.frases).toHaveLength(2)

    servicio.guardarFrase.mockResolvedValue(rechazo('GF009'))
    expect((await m.anadirFrase({ clase: 'halago', emoji: '🔥', texto: 'Otra' }))?.codigo).toBe('GF009')
    expect(servicio.bajarFrases).toHaveBeenCalledTimes(1)
  })

  it('quitar la saca de la lista solo si el servidor la quita', async () => {
    servicio.bajarFrases.mockResolvedValue({ datos: FRASES, fallo: null })
    const m = abrir()
    await m.cargarFrases()
    servicio.retirarFrase.mockResolvedValue(rechazo('GF003'))
    expect((await m.quitarFrase('f1'))?.codigo).toBe('GF003')
    expect(m.frases).toHaveLength(2)
    servicio.retirarFrase.mockResolvedValue(BIEN)
    expect(await m.quitarFrase('f2')).toBeNull()
    expect(m.frases.map(f => f.id)).toEqual(['f1'])
  })
})
