import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import { reactive } from 'vue'

const s = vi.hoisted(() => ({
  descargar: vi.fn(), subirCampo: vi.fn(), subirLiga: vi.fn(), subirInvitado: vi.fn(),
  subirPartida: vi.fn(), subirCambios: vi.fn(), subirGolpes: vi.fn(),
}))
vi.mock('../services/golfService', () => s)
const golf = reactive({ identidad: null as { userId: string; id: string } | null })
vi.mock('../stores/golfStore', () => ({ useGolfStore: () => golf }))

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
