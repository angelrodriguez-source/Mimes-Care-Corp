import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import { reactive } from 'vue'

const s = vi.hoisted(() => ({
  descargar: vi.fn(), subirCampo: vi.fn(), subirLiga: vi.fn(), subirInvitado: vi.fn(),
  subirPartida: vi.fn(), subirCambios: vi.fn(), subirGolpes: vi.fn(), subirGreen: vi.fn(), subirPerfil: vi.fn(),
  subirFoto: vi.fn(), verFotos: vi.fn(),
}))
vi.mock('../services/golfService', () => s)
const golf = reactive({ identidad: null as { userId: string; id: string } | null, ponerPerfil: () => {}, ponerAlDia: vi.fn() })
vi.mock('../stores/golfStore', () => ({ useGolfStore: () => golf }))

import { useFotosStore } from '../stores/fotosStore'
import { usePartidasStore } from '../stores/partidasStore'

const BIEN = { datos: null, fallo: null }
const SIN_RED = { datos: null, fallo: { tipo: 'conexion', codigo: '' } }
const rechazo = (codigo: string) => ({ datos: null, fallo: { tipo: 'rechazo', codigo } })
const NADA = { ahora: '2026-12-26T10:00:00Z', jugadores: [], campos: [], ligas: [], partidas: [] }
const HOYOS = Array.from({ length: 9 }, (_, i) => ({ n: i + 1, par: 4, hcp: i + 1 }))

let disco: Map<string, string>
type Lote = { jugador: string; hoyo: number; version: number }[]
const aceptar = (_p: string, _d: string, lote: Lote) =>
  Promise.resolve({ datos: lote.map(g => ({ jugador: g.jugador, hoyo: g.hoyo, version: g.version + 1 })), fallo: null })

let pinia: Pinia
/** Como cerrar la app y volver a abrirla */
function abrir() {
  if (pinia) disposePinia(pinia)
  setActivePinia(pinia = createPinia())
  return usePartidasStore()
}
function conPartida(store = abrir()) {
  const id = store.crearPartida({
    campoId: null, campo: 'Prueba', fecha: '2026-12-26', hoyos: HOYOS, modalidad: 'stableford', porcentaje: 100, ligaId: null,
    jugadores: [{ id: 'j1', indice: 10, barra: null, hcp: 5 }],
  })
  return { store, id }
}
const comoServidor = (store: ReturnType<typeof abrir>, id: string, cambios = {}) => {
  const { golpes, ...cabecera } = JSON.parse(JSON.stringify(store.datos.partidas[id]))
  const lista = Object.entries(golpes as Record<string, object>).map(([k, g]) => ({ jugador: k.split(':')[0], hoyo: Number(k.split(':')[1]), ...g }))
  return { ...cabecera, golpes: lista, ...cambios }
}

beforeEach(() => {
  vi.useFakeTimers()
  disco = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => disco.get(k) ?? null, setItem: (k: string, v: string) => disco.set(k, v), removeItem: (k: string) => disco.delete(k),
  })
  vi.stubGlobal('window', { addEventListener: () => {} })
  golf.identidad = { userId: 'u1', id: 'j1' }
  Object.values(s).forEach(f => f.mockReset().mockResolvedValue(BIEN))
  s.descargar.mockResolvedValue({ datos: NADA, fallo: null })
  s.subirGolpes.mockImplementation(aceptar)
})
afterEach(() => { vi.useRealTimers() })

describe('guardar primero en el movil', () => {
  it('sin red, lo apuntado sobrevive a cerrar la app y sube al volver', async () => {
    s.subirPartida.mockResolvedValue(SIN_RED)
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 5 })
    await store.sincronizar()
    expect(store.fallo).not.toBeNull()

    const otra = abrir()
    expect(otra.datos.partidas[id]!.golpes['j1:1']!.golpes).toBe(5)
    s.subirPartida.mockResolvedValue(BIEN)
    s.descargar.mockResolvedValue({ datos: { ...NADA, partidas: [comoServidor(otra, id)] }, fallo: null })
    await otra.sincronizar()
    expect(s.subirGolpes).toHaveBeenCalledTimes(1)
    expect([otra.pendientes, otra.fallo]).toEqual([0, null])
  })

  it('cambiar un hoyo mientras sube no pierde el cambio', async () => {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 5 })
    s.subirGolpes.mockImplementationOnce((p, d, lote) => {
      store.apuntar(id, 'j1', 1, { golpes: 6 })
      return aceptar(p, d, lote)
    })
    s.descargar.mockResolvedValue(SIN_RED)
    await store.sincronizar()
    expect(s.subirGolpes.mock.calls.map(c => [c[2][0].golpes, c[2][0].version])).toEqual([[5, 0], [6, 1]])
    expect(store.datos.partidas[id]!.golpes['j1:1']).toMatchObject({ golpes: 6, version: 2 })
    expect(store.datos.partidas[id]!.golpes['j1:1']!.sucio).toBeUndefined()
  })

  it('sube en orden: la partida, los golpes y por ultimo el cierre', async () => {
    const orden: string[] = []
    s.subirPartida.mockImplementation(async () => { orden.push('partida'); return BIEN })
    s.subirGolpes.mockImplementation((p, d, l) => { orden.push('golpes'); return aceptar(p, d, l) })
    s.subirCambios.mockImplementation(async () => { orden.push('cierre'); return BIEN })
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 5 })
    store.apuntar(id, 'j1', 2, { golpes: 4 })
    store.editarPartida(id, { estado: 'cerrada' })
    await store.sincronizar()
    expect(orden).toEqual(['partida', 'golpes', 'cierre'])
  })

  it('no borra lo que no ha subido si la sesion se cierra sola', async () => {
    const { store, id } = conPartida()
    golf.identidad = null
    expect(store.partidas).toEqual([])
    golf.identidad = { userId: 'u1', id: 'j1' }
    expect(store.datos.partidas[id]).toBeDefined()

    s.descargar.mockResolvedValue({ datos: { ...NADA, partidas: [comoServidor(store, id)] }, fallo: null })
    await store.sincronizar()
    golf.identidad = null
    expect(disco.has('mimesgolf-datos-u1')).toBe(false)
  })
})

describe('varios moviles', () => {
  async function conConflicto() {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 5 })
    s.subirGolpes.mockResolvedValueOnce({
      datos: [{ jugador: 'j1', hoyo: 1, version: 3, conflicto: { golpes: 7, raya: false, putts: null, salida: null, penalidad: null, bunker: false, por: 'Luis' } }], fallo: null,
    })
    const jugadores = [{ id: 'j2', apodo: 'Luis', activo: true, indice: null }]
    s.descargar.mockResolvedValue({ datos: { ...NADA, jugadores, partidas: [comoServidor(store, id, { golpes: [{ jugador: 'j1', hoyo: 1, golpes: 7, raya: false, version: 3, por: 'j2' }] })] }, fallo: null })
    await store.sincronizar()
    return { store, id }
  }

  it('deshacer con el hoyo en duda no elige por su cuenta: lo del otro movil se queda', async () => {
    const { store, id } = await conConflicto()
    store.deshacer(id)
    expect(store.datos.partidas[id]!.golpes['j1:1']).toMatchObject({ golpes: 5, conflicto: { golpes: 7 } })
    expect(store.avisoSuelto).toBe('deshacer')
  })

  it('si apuntan distinto no pisa a nadie: pregunta', async () => {
    const { store, id } = await conConflicto()
    expect(store.datos.partidas[id]!.golpes['j1:1']).toMatchObject({ golpes: 5, conflicto: { golpes: 7, por: 'Luis' } })
  })
  it('quedarse con lo mio lo sube sobre la version del otro', async () => {
    const { store, id } = await conConflicto()
    store.resolver(id, 'j1:1', true)
    await store.sincronizar()
    expect(s.subirGolpes.mock.lastCall![2][0]).toMatchObject({ golpes: 5, version: 3 })
  })
  it('quedarse con lo del otro no sube nada', async () => {
    const { store, id } = await conConflicto()
    store.resolver(id, 'j1:1', false)
    await store.sincronizar()
    expect(s.subirGolpes).toHaveBeenCalledTimes(1)
    expect(store.datos.partidas[id]!.golpes['j1:1']).toMatchObject({ golpes: 7, version: 3 })
  })

  it('si el otro corrige mientras dudo, "lo suyo" es lo ultimo', async () => {
    const { store, id } = await conConflicto()
    s.descargar.mockResolvedValue({ datos: { ...NADA, partidas: [comoServidor(store, id, { golpes: [{ jugador: 'j1', hoyo: 1, golpes: 4, raya: false, version: 4, por: 'j2' }] })] }, fallo: null })
    await store.sincronizar()
    store.resolver(id, 'j1:1', false)
    expect(store.datos.partidas[id]!.golpes['j1:1']).toMatchObject({ golpes: 4, version: 4 })
  })
  it('no cierra una partida con hoyos en duda', async () => {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 5 })
    store.editarPartida(id, { estado: 'cerrada' })
    s.subirGolpes.mockResolvedValueOnce({ datos: [{ jugador: 'j1', hoyo: 1, version: 3, conflicto: { golpes: 7, por: 'Luis' } }], fallo: null })
    s.descargar.mockResolvedValue(SIN_RED)
    await store.sincronizar()
    expect(s.subirCambios).toHaveBeenCalledWith(id, {})
    expect(store.datos.partidas[id]!.estado).toBe('en_juego')
    expect(store.dudasDe(store.datos.partidas[id]!)).toBe(1)
  })
  it('una duda sin aclarar no se borra al cerrarse la sesion', async () => {
    const { store, id } = await conConflicto()
    golf.identidad = null
    golf.identidad = { userId: 'u1', id: 'j1' }
    expect(store.datos.partidas[id]!.golpes['j1:1']!.conflicto).toBeDefined()
  })
  it('descartar durante una descarga no vacia el historial', async () => {
    const { store, id } = conPartida()
    const completa = { datos: { ...NADA, partidas: [comoServidor(store, id)] }, fallo: null }
    s.descargar.mockResolvedValue(completa)
    await store.sincronizar()
    s.descargar.mockImplementationOnce(async () => {
      store.descartar('otra')
      return { datos: NADA, fallo: null } // parcial: nada nuevo
    })
    await store.sincronizar()
    expect(s.descargar.mock.lastCall![0]).toBeNull()
    expect(store.datos.partidas[id]).toBeDefined()
  })
  it('cada correccion lleva una marca mayor, aunque el reloj se atrase', () => {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 5 })
    const antes = store.datos.partidas[id]!.golpes['j1:1']!.marca!
    vi.setSystemTime(Date.now() - 60000)
    store.apuntar(id, 'j1', 1, { golpes: 6 })
    expect(store.datos.partidas[id]!.golpes['j1:1']!.marca).toBe(antes + 1)
  })

  it('la descarga trae lo de los demas sin tocar lo mio pendiente', async () => {
    const { store, id } = conPartida()
    const servidor = comoServidor(store, id, { golpes: [{ jugador: 'j1', hoyo: 1, golpes: 9, version: 1 }, { jugador: 'j1', hoyo: 2, golpes: 3, version: 1 }] })
    s.descargar.mockImplementation(async () => {
      store.apuntar(id, 'j1', 1, { golpes: 5 }) // toca mientras se descarga
      return { datos: { ...NADA, partidas: [servidor] }, fallo: null }
    })
    await store.sincronizar()
    expect(store.datos.partidas[id]!.golpes).toMatchObject({ 'j1:1': { golpes: 5, sucio: true }, 'j1:2': { golpes: 3 } })
  })

  it('cerrada en otro movil: conserva lo mio y permite reabrir', async () => {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 5 })
    s.subirGolpes.mockResolvedValueOnce(rechazo('GF001'))
    s.descargar.mockResolvedValue({ datos: { ...NADA, partidas: [comoServidor(store, id, { estado: 'cerrada', golpes: [] })] }, fallo: null })
    await store.sincronizar()
    expect(store.datos.rechazos[id]).toBe('GF001')
    expect(store.datos.partidas[id]).toMatchObject({ estado: 'cerrada', golpes: { 'j1:1': { golpes: 5 } } })

    s.descargar.mockResolvedValue(SIN_RED)
    store.reintentar(id, true)
    await store.sincronizar()
    expect(s.subirCambios).toHaveBeenCalledWith(id, { estado: 'en_juego' })
    expect(s.subirGolpes).toHaveBeenCalledTimes(2)
    expect(store.pendientes).toBe(0)
  })

  it('un rechazo no atasca las demas partidas', async () => {
    const store = abrir()
    const { id: mala } = conPartida(store)
    const { id: buena } = conPartida(store)
    s.subirPartida.mockImplementation(async (p: { id: string }) => (p.id === mala ? rechazo('23514') : BIEN))
    s.descargar.mockResolvedValue(SIN_RED)
    await store.sincronizar()
    expect(Object.keys(store.datos.rechazos)).toEqual([mala])
    expect(s.subirPartida.mock.calls.map(c => c[0].id)).toEqual([mala, buena])
    expect(store.pendientes).toBe(1)
  })

  it('borrada por otro: desaparece', async () => {
    const { store, id } = conPartida()
    s.descargar.mockResolvedValue({ datos: { ...NADA, partidas: [comoServidor(store, id, { estado: 'borrada' })] }, fallo: null })
    await store.sincronizar()
    expect(store.partidas).toEqual([])
  })
})

describe('lo extra de cada hoyo', () => {
  const SOLO_LOBO = { golpes: null, raya: false, putts: null, salida: null, penalidad: null, bunker: false, extra: { lobo: 'solo' }, por: 'Luis' }

  it('lo que guardo la version anterior de la app se descarga entero otra vez', async () => {
    const { store, id } = conPartida()
    s.descargar.mockResolvedValue({ datos: { ...NADA, partidas: [comoServidor(store, id)] }, fallo: null })
    await store.sincronizar()
    const guardado = JSON.parse(disco.get('mimesgolf-datos-u1')!)
    expect(guardado.desde).not.toBeNull()
    delete guardado.esquema
    disco.set('mimesgolf-datos-u1', JSON.stringify(guardado))
    await abrir().sincronizar()
    expect(s.descargar).toHaveBeenLastCalledWith(null)
  })

  it('un hoyo del que este movil no conoce lo extra sube sin tocarlo', async () => {
    const { store, id } = conPartida()
    s.descargar.mockResolvedValue({ datos: { ...NADA, partidas: [comoServidor(store, id)] }, fallo: null })
    await store.sincronizar()
    // Asi lo dejo guardado la app anterior: sin `extra`
    const guardado = JSON.parse(disco.get('mimesgolf-datos-u1')!)
    guardado.partidas[id].golpes['j1:1'] = { golpes: 5, raya: false, putts: null, salida: null, penalidad: null, bunker: false, version: 2 }
    disco.set('mimesgolf-datos-u1', JSON.stringify(guardado))
    const otra = abrir()
    otra.apuntar(id, 'j1', 1, { golpes: 6 })
    otra.apuntar(id, 'j1', 2, { golpes: 4 })
    s.descargar.mockResolvedValue(SIN_RED)
    await otra.sincronizar()
    const lote = s.subirGolpes.mock.lastCall![2] as Record<string, unknown>[]
    expect('extra' in lote.find(g => g.hoyo === 1)!).toBe(false)
    expect(lote.find(g => g.hoyo === 2)!.extra).toEqual({})
  })

  it('si un movil puso el lobo y otro los golpes, se juntan sin preguntar', async () => {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 5 })
    s.subirGolpes.mockResolvedValueOnce({ datos: [{ jugador: 'j1', hoyo: 1, version: 3, conflicto: SOLO_LOBO }], fallo: null })
    s.descargar.mockResolvedValue(SIN_RED)
    await store.sincronizar()
    expect(s.subirGolpes.mock.lastCall![2][0]).toMatchObject({ golpes: 5, version: 3, extra: { lobo: 'solo' } })
    expect(store.datos.partidas[id]!.golpes['j1:1']).toMatchObject({ golpes: 5, extra: { lobo: 'solo' }, version: 4 })
    expect(store.dudasDe(store.datos.partidas[id]!)).toBe(0)
  })

  it('dos lobos distintos en el mismo hoyo si se preguntan', async () => {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { extra: { lobo: 'ciego' } })
    s.subirGolpes.mockResolvedValueOnce({ datos: [{ jugador: 'j1', hoyo: 1, version: 3, conflicto: SOLO_LOBO }], fallo: null })
    s.descargar.mockResolvedValue(SIN_RED)
    await store.sincronizar()
    expect(store.dudasDe(store.datos.partidas[id]!)).toBe(1)
  })
})

describe('deshacer', () => {
  it('confirmar un hoyo para todos es un solo paso y se deshace entero', () => {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 6 })
    store.apuntarHoyo(id, 2, { j1: { golpes: 4 }, j2: { golpes: 5 } })
    expect(store.pasosDe(id)).toHaveLength(2)
    expect(store.deshacer(id)).toBe(2)
    const { golpes } = store.datos.partidas[id]!
    expect([golpes['j1:2']!.golpes, golpes['j2:2']!.golpes, golpes['j1:1']!.golpes]).toEqual([null, null, 6])
    expect(store.deshacer(id)).toBe(1)
    expect(golpes['j1:1']!.golpes).toBeNull()
    expect(store.deshacer(id)).toBeNull()
  })

  it('varios toques seguidos en el mismo hoyo se deshacen de una vez', () => {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 4 })
    store.apuntar(id, 'j1', 1, { golpes: 5 })
    store.apuntar(id, 'j1', 1, { golpes: 6 })
    expect(store.pasosDe(id)).toHaveLength(1)
    store.deshacer(id)
    expect(store.datos.partidas[id]!.golpes['j1:1']!.golpes).toBeNull()
  })

  it('no se lleva por delante lo que otro movil corrigio despues', async () => {
    const { store, id } = conPartida()
    s.descargar.mockImplementation(async () => ({ datos: { ...NADA, partidas: [comoServidor(store, id)] }, fallo: null }))
    store.apuntarHoyo(id, 1, { j1: { golpes: 4 }, j2: { golpes: 4 } })
    await store.sincronizar()
    // Otro movil corrige a j2: llega con su propia marca
    const servidor = comoServidor(store, id)
    servidor.golpes = servidor.golpes.map((g: { jugador: string }) => (g.jugador === 'j2' ? { ...g, golpes: 7, version: 2, marca: 99, por: 'j2' } : { ...g, por: 'j1' }))
    s.descargar.mockResolvedValue({ datos: { ...NADA, partidas: [servidor] }, fallo: null })
    await store.sincronizar()
    expect(store.datos.partidas[id]!.golpes['j2:1']).toMatchObject({ golpes: 7 })

    expect(store.deshacer(id)).toBe(1)
    const { golpes } = store.datos.partidas[id]!
    expect(golpes['j1:1']!.golpes).toBeNull()
    expect(golpes['j2:1']).toMatchObject({ golpes: 7, version: 2 })
    expect(golpes['j2:1']!.sucio).toBeUndefined()
    expect(store.avisoSuelto).toBe('deshacer')
  })

  it('dos cambios separados en la misma casilla se deshacen uno detras de otro', () => {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 5 })
    vi.advanceTimersByTime(60_000)
    store.apuntar(id, 'j1', 1, { golpes: 6 })
    expect(store.pasosDe(id)).toHaveLength(2)
    store.deshacer(id)
    expect(store.datos.partidas[id]!.golpes['j1:1']!.golpes).toBe(5)
    store.deshacer(id)
    expect(store.datos.partidas[id]!.golpes['j1:1']!.golpes).toBeNull()
    expect(store.avisoSuelto).toBeNull()
  })

  it('tocar a uno y luego confirmar el hoyo se deshace en dos pasos, sin culpar a nadie', () => {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 6 })
    store.apuntarHoyo(id, 1, { j1: { putts: 2 }, j2: { golpes: 4 } })
    store.deshacer(id)
    expect(store.datos.partidas[id]!.golpes['j1:1']).toMatchObject({ golpes: 6, putts: null })
    store.deshacer(id)
    expect(store.datos.partidas[id]!.golpes['j1:1']!.golpes).toBeNull()
    expect(store.avisoSuelto).toBeNull()
  })

  it('un paso guardado por la version anterior tampoco pisa lo que cambio otro movil', () => {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 4 })
    // Como lo guardaba la version anterior: la marca que dejo, sin el contenido
    const paso = store.datos.pasos.at(-1)!
    delete paso.dejado
    paso.despues = { 'j1:1': store.datos.partidas[id]!.golpes['j1:1']!.marca! }
    Object.assign(store.datos.partidas[id]!.golpes['j1:1']!, { golpes: 7, marca: 99 })
    store.deshacer(id)
    expect(store.datos.partidas[id]!.golpes['j1:1']!.golpes).toBe(7)
    expect(store.avisoSuelto).toBe('deshacer')
  })

  it('lo deshecho tambien sube', async () => {
    const { store, id } = conPartida()
    s.descargar.mockImplementation(async () => ({ datos: { ...NADA, partidas: [comoServidor(store, id)] }, fallo: null }))
    store.apuntar(id, 'j1', 1, { golpes: 6 })
    await store.sincronizar()
    store.deshacer(id)
    await store.sincronizar()
    expect(s.subirGolpes.mock.lastCall![2][0]).toMatchObject({ hoyo: 1, golpes: null, version: 1 })
  })
})

describe('ajustes sueltos', () => {
  it('un perfil que el servidor no admite no atasca los siguientes', async () => {
    const store = abrir()
    s.subirPerfil.mockResolvedValueOnce(rechazo('GF007'))
    store.guardarPerfil({ apodo: 'Ana' })
    await store.sincronizar()
    expect([store.pendientes, store.avisoSuelto]).toEqual([0, 'GF007'])
    store.guardarPerfil({ apodo: 'Anita' })
    await store.sincronizar()
    expect(s.subirPerfil).toHaveBeenLastCalledWith({ apodo: 'Anita' })
  })

  it('a quien llega tarde se le apunta raya en lo ya jugado, y sube despues de su alta', async () => {
    const { store, id } = conPartida()
    store.apuntar(id, 'j1', 1, { golpes: 4 })
    store.apuntar(id, 'j1', 2, { golpes: 5 })
    store.apuntar(id, 'j1', 4, { golpes: 5 }) // se saltaron el 3
    const pasos = store.pasosDe(id).length
    store.editarPartida(id, { anadir: [{ id: 'j2', indice: null, barra: null, hcp: 0 }] })
    const { golpes } = store.datos.partidas[id]!
    expect([1, 2, 3, 4, 5].map(n => golpes[`j2:${n}`]?.raya ?? false)).toEqual([true, true, false, true, false])
    // No es un paso que se pueda deshacer por descuido
    expect(store.pasosDe(id)).toHaveLength(pasos)
    const orden: string[] = []
    s.subirCambios.mockImplementation(async () => { orden.push('alta'); return BIEN })
    s.subirGolpes.mockImplementation((p, d, lote: Lote) => { orden.push('golpes'); return aceptar(p, d, lote) })
    await store.sincronizar()
    // Lo de j1 estaba pendiente de antes: sube sin lo de j2, que espera a su alta
    expect(orden).toEqual(['golpes', 'alta', 'golpes'])
    const [antes, despues] = s.subirGolpes.mock.calls.map(c => (c[2] as Lote).map(g => g.jugador))
    expect([antes, despues]).toEqual([['j1', 'j1', 'j1'], ['j2', 'j2', 'j2']])
    expect(store.pendientes).toBe(0)
  })

  it('a distancia, quien llega tarde no recibe rayas: cada uno juega a su ritmo', () => {
    const { store, id } = conPartida()
    store.editarPartida(id, { ajustes: { aDistancia: true } })
    store.apuntar(id, 'j1', 1, { golpes: 4 })
    store.editarPartida(id, { anadir: [{ id: 'j2', indice: null, barra: null, hcp: 0 }] })
    expect(store.datos.partidas[id]!.golpes['j2:1']).toBeUndefined()
  })

  it('pausar y reanudar no tocan lo demas, y terminar una partida en pausa le quita la pausa', async () => {
    const { store, id } = conPartida()
    store.editarPartida(id, { ajustes: { unidad: '€' } })

    store.pausar(id, true)
    store.pausar(id, true) // dos toques no son dos cambios
    expect(store.datos.partidas[id]!.ajustes).toEqual({ unidad: '€', pausa: expect.any(String) })
    expect(store.enJuego).toHaveLength(1)
    expect(store.enMarcha).toHaveLength(0)

    store.pausar(id, false)
    expect(store.datos.partidas[id]!.ajustes).toEqual({ unidad: '€' })
    expect(store.enMarcha).toHaveLength(1)

    store.pausar(id, true)
    store.terminar(id)
    expect(store.datos.partidas[id]).toMatchObject({ estado: 'cerrada', ajustes: { unidad: '€' } })
    // Cerrada no se pausa
    store.pausar(id, true)
    expect(store.datos.partidas[id]!.ajustes).toEqual({ unidad: '€' })
    // Si otro movil dejo la marca de pausa en una cerrada, reabrirla la quita: vuelve en juego de verdad
    store.datos.partidas[id]!.ajustes = { unidad: '€', pausa: 'x' }
    store.reabrir(id)
    expect(store.datos.partidas[id]).toMatchObject({ estado: 'en_juego', ajustes: { unidad: '€' } })
    expect(store.enMarcha).toHaveLength(1)
    store.terminar(id)
    await store.sincronizar()
    expect(s.subirCambios.mock.calls.map(c => c[1])).toEqual([
      { ajustes: { unidad: '€' } }, { ajustes: { unidad: '€', pausa: expect.any(String) } }, { ajustes: { unidad: '€' } },
      { ajustes: { unidad: '€', pausa: expect.any(String) } }, { estado: 'cerrada', ajustes: { unidad: '€' } },
      { estado: 'en_juego', ajustes: { unidad: '€' } }, { estado: 'cerrada' },
    ])

  })

  it('en una sola bola, el equipo que se forma tarde tambien recibe raya en lo ya jugado', () => {
    const store = abrir()
    const scramble = (bandos: string[][]) => [{ id: 'g1', formato: 'scramble', bandos }]
    const id = store.crearPartida({
      campoId: null, campo: 'Prueba', fecha: '2026-12-26', hoyos: HOYOS, modalidad: 'stableford', porcentaje: 100, ligaId: null,
      jugadores: ['j1', 'j2'].map(j => ({ id: j, indice: null, barra: null, hcp: 0 })), juegos: scramble([['j1', 'j2']]),
    })
    store.apuntar(id, 'j1', 1, { golpes: 4 })
    store.apuntar(id, 'j1', 2, { golpes: 5 })
    // Llegan dos, aun sin equipo: no tienen fila en la tarjeta
    store.editarPartida(id, { anadir: ['j3', 'j4'].map(j => ({ id: j, indice: null, barra: null, hcp: 0 })) })
    expect(store.datos.partidas[id]!.golpes['j3:1']).toBeUndefined()
    // Al hacerles equipo, lo jugado sigue acabado; quien ya llevaba tarjeta no se toca
    store.editarPartida(id, { juegos: scramble([['j1', 'j2'], ['j3', 'j4']]) })
    const { golpes } = store.datos.partidas[id]!
    expect([1, 2, 3].map(n => golpes[`j3:${n}`]?.raya ?? false)).toEqual([true, true, false])
    expect([golpes['j1:1']!.golpes, golpes['j1:1']!.raya, golpes['j4:1']]).toEqual([4, false, undefined])
  })

  it('que una partida esta compartida lo dice el servidor, y se apunta al momento al pedir o anular el enlace', async () => {
    const { store, id } = conPartida()
    s.descargar.mockImplementation(async () => ({ datos: { ...NADA, partidas: [comoServidor(store, id, { compartida: true })] }, fallo: null }))
    await store.sincronizar()
    expect(store.datos.partidas[id]!.compartida).toBe(true)
    store.marcarCompartida(id, false)
    expect(store.datos.partidas[id]!.compartida).toBe(false)
    // Con un cambio mio aun por subir se conserva mi cabecera, pero no lo que solo sabe el servidor
    s.subirCambios.mockResolvedValue(rechazo('GF003'))
    store.editarPartida(id, { ligaId: null })
    await store.sincronizar()
    expect(store.datos.partidas[id]!.compartida).toBe(true)
  })

  it('un invitado no se confunde con un jugador de la lista que se llama igual', async () => {
    const store = abrir()
    s.descargar.mockResolvedValue({ datos: { ...NADA, jugadores: [{ id: 'j9', apodo: 'Luis', activo: true, indice: 12 }] }, fallo: null })
    await store.sincronizar()
    expect(store.crearInvitado(' luis ')).toBeNull()
    const primo = store.crearInvitado('Primo')!
    expect(primo.invitado).toBe(true)
    // El mismo invitado otra vez es el mismo, no otro
    expect(store.crearInvitado('primo')!.id).toBe(primo.id)
  })

  it('lo que el servidor sabe de mi llega a mi identidad, con lo mio pendiente encima', async () => {
    const store = abrir()
    const yo = { id: 'j1', apodo: 'Ana', activo: true, indice: 15.2, perfil: { lema: 'viejo', plantillas: [] } }
    s.descargar.mockResolvedValue({ datos: { ...NADA, jugadores: [yo] }, fallo: null })
    await store.sincronizar()
    expect(golf.ponerAlDia).toHaveBeenLastCalledWith(expect.objectContaining({ indice: 15.2, perfil: { lema: 'viejo', plantillas: [] } }))
    // Un cambio mio hecho mientras baja manda sobre lo que baja; lo demas viene del servidor
    s.descargar.mockImplementationOnce(async () => {
      store.guardarPerfil({ perfil: { lema: 'nuevo' } })
      return { datos: { ...NADA, jugadores: [{ ...yo, indice: 14 }] }, fallo: null }
    })
    await store.sincronizar()
    expect(golf.ponerAlDia).toHaveBeenLastCalledWith(expect.objectContaining({ indice: 14, perfil: { lema: 'nuevo' } }))
  })

  it('la foto de perfil se guarda una sola vez en el movil y sube desde ahi', async () => {
    const store = abrir()
    const imagen = 'F'.repeat(5000)
    store.ponerFoto('j1', imagen)
    store.ponerFoto('inv', imagen)
    expect(disco.get('mimesgolf-datos-u1')).not.toContain(imagen)
    expect(disco.get('mimesgolf-fotos-u1')).toContain(imagen)
    await store.sincronizar()
    // La mia va sin decir de quien; la de un invitado, con su id
    expect(s.subirFoto.mock.calls).toEqual([[imagen, null], [imagen, 'inv']])
    expect(store.datos.cola).toEqual([])

    store.ponerFoto('inv', null)
    await store.sincronizar()
    expect(s.subirFoto).toHaveBeenLastCalledWith(null, 'inv')
  })

  it('una foto que baja no pisa la que se acaba de poner y aun no ha subido', async () => {
    const store = abrir()
    const fotos = useFotosStore()
    const yo = { id: 'j1', apodo: 'Yo', rol: 'jugador', indice: 10, perfil: {}, foto: 7 }
    s.descargar.mockResolvedValue({ datos: { ...NADA, jugadores: [yo] }, fallo: null })
    s.subirFoto.mockResolvedValue(SIN_RED)
    // La respuesta con la foto vieja llega cuando ya hay una nueva puesta en este movil
    s.verFotos.mockImplementationOnce(async () => {
      store.ponerFoto('j1', 'NUEVA')
      return { datos: [{ id: 'j1', v: 7, imagen: 'VIEJA' }], fallo: null }
    })
    await store.sincronizar()
    await vi.advanceTimersByTimeAsync(0)
    expect(fotos.fotos.j1).toEqual({ v: 0, imagen: 'NUEVA' })
  })

  it('la foto puesta en otra pestaña sube igual: se lee de lo guardado', async () => {
    const store = abrir()
    // La otra pestaña guardo la foto y la cola; a esta solo le llega la cola
    disco.set('mimesgolf-fotos-u1', JSON.stringify({ j1: { v: 0, imagen: 'DE-LA-OTRA' } }))
    store.datos.cola.push({ grupo: 'foto:j1', tipo: 'foto', jugador: 'j1' })
    await store.sincronizar()
    expect(s.subirFoto).toHaveBeenCalledWith('DE-LA-OTRA', null)
  })

  it('las fotos del grupo son de la cuenta que ha entrado', async () => {
    const store = abrir()
    const fotos = useFotosStore()
    store.ponerFoto('j1', 'MIA')
    await store.sincronizar()
    golf.identidad = { userId: 'u2', id: 'j9' }
    expect(fotos.urlDe('j1')).toBeUndefined()
    golf.identidad = { userId: 'u1', id: 'j1' }
    expect(fotos.urlDe('j1')).toContain('MIA')
  })

  it('un green marcado mientras llega una descarga no desaparece', async () => {
    const store = abrir()
    const campo = { id: 'c1', nombre: 'Campo', hoyos: HOYOS, barras: [] }
    const conCampo = { datos: { ...NADA, campos: [campo] }, fallo: null }
    s.descargar.mockResolvedValue(conCampo)
    await store.sincronizar()
    s.descargar.mockImplementationOnce(async () => {
      store.marcarGreen('c1', 3, [40.1, -3.2])
      return conCampo
    })
    await store.sincronizar()
    expect(store.datos.campos[0]!.greens).toEqual({ 3: [40.1, -3.2] })
  })
})
