import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'

const servicio = vi.hoisted(() => ({ subirMomento: vi.fn(), verMomentos: vi.fn(), verMomento: vi.fn(), borrarMomento: vi.fn() }))
vi.mock('../services/golfService', () => servicio)
const golf = reactive({ identidad: null as { userId: string; id: string } | null })
vi.mock('../stores/golfStore', () => ({ useGolfStore: () => golf }))
// Del almacen de partidas solo se mira que partidas hay y cuales esperan aun en la cola
const partidas = reactive({
  datos: { desde: null as string | null, partidas: {} as Record<string, object>, cola: [] as { tipo: string; grupo: string }[] },
  fallo: null as object | null,
})
vi.mock('../stores/partidasStore', () => ({ usePartidasStore: () => partidas }))

import { useMomentosStore } from '../stores/momentosStore'

const BIEN = { datos: null, fallo: null }
const SIN_RED = { datos: null, fallo: { tipo: 'conexion', codigo: 'LIMITE' } }
const rechazo = (codigo: string) => ({ datos: null, fallo: { tipo: 'rechazo', codigo } })
const P = { id: 'p1', campo: 'Prueba', fecha: '2026-12-26' }
const pausa = () => new Promise(r => setTimeout(r, 5))
/** Una subida que se queda en el aire hasta que la prueba la suelta */
function enVuelo() {
  let soltar!: (v: unknown) => void
  servicio.subirMomento.mockReturnValueOnce(new Promise((r) => { soltar = r }))
  return (respuesta: unknown = BIEN) => soltar(respuesta)
}

let cuenta = 0
async function abrir() {
  setActivePinia(createPinia())
  // El baul es de todo el proceso: cada prueba, con su cuenta
  golf.identidad = { userId: `u${++cuenta}`, id: 'j1' }
  const store = useMomentosStore()
  await pausa()
  return store
}

beforeEach(() => {
  Object.values(servicio).forEach(f => f.mockReset().mockResolvedValue(BIEN))
  servicio.verMomentos.mockResolvedValue({ datos: [], fallo: null })
  partidas.datos = { desde: '2026-12-26T10:00:00Z', partidas: { p1: {} }, cola: [] }
  partidas.fallo = null
})

describe('subir fotos', () => {
  it('la foto sube en cuanto se hace y pasa a la lista de la partida', async () => {
    const m = await abrir()
    await m.anadir(P, 3, '  Birdie  ', 'IMAGEN', 'mini')
    await pausa()
    expect(servicio.subirMomento).toHaveBeenCalledWith({ id: expect.any(String), partida: 'p1', hoyo: 3, texto: 'Birdie', imagen: 'IMAGEN', mini: 'mini' })
    expect(m.pendientes).toHaveLength(0)
    expect(m.de('p1').map(x => x.texto)).toEqual(['Birdie'])
  })

  it('espera a que su partida haya subido: antes no se manda', async () => {
    const m = await abrir()
    partidas.datos.cola = [{ tipo: 'partida', grupo: 'p1' }]
    await m.anadir(P, 1, 'a', 'IMAGEN', 'mini')
    await pausa()
    expect(servicio.subirMomento).not.toHaveBeenCalled()
    expect(m.pendientes).toHaveLength(1)

    partidas.datos.cola = []
    await m.subir()
    expect(servicio.subirMomento).toHaveBeenCalledTimes(1)
    expect(m.pendientes).toHaveLength(0)
  })

  it('si la partida ya no existe, la foto se suelta sin mandarla', async () => {
    const m = await abrir()
    partidas.datos.cola = [{ tipo: 'partida', grupo: 'p1' }]
    await m.anadir(P, 1, 'a', 'IMAGEN', 'mini')
    await pausa()
    partidas.datos.partidas = {}
    partidas.datos.cola = []
    await m.subir()
    expect(servicio.subirMomento).not.toHaveBeenCalled()
    expect(m.pendientes).toHaveLength(0)
  })

  it('que la partida aun no haya bajado no es que no exista: la foto espera', async () => {
    const m = await abrir()
    servicio.subirMomento.mockResolvedValue(SIN_RED)
    await m.anadir(P, 1, 'a', 'IMAGEN', 'mini')
    await pausa()
    // Se sale y se vuelve a entrar: el movil esta vacio hasta la primera descarga
    partidas.datos = { desde: null, partidas: {}, cola: [] }
    await m.subir(true)
    expect(m.pendientes).toHaveLength(1)
    // Y si esa descarga falla, tampoco se sabe
    partidas.datos.desde = '2026-12-26T10:00:00Z'
    partidas.fallo = { tipo: 'conexion' }
    await m.subir(true)
    expect(m.pendientes).toHaveLength(1)
    expect(servicio.subirMomento).toHaveBeenCalledTimes(1)

    partidas.fallo = null
    partidas.datos.partidas = { p1: {} }
    servicio.subirMomento.mockResolvedValue(BIEN)
    await m.subir(true)
    expect(m.pendientes).toHaveLength(0)
    expect(m.de('p1')).toHaveLength(1)
  })

  it('una foto rechazada se puede reintentar cuando haya sitio', async () => {
    const m = await abrir()
    servicio.subirMomento.mockResolvedValue(rechazo('GF009'))
    await m.anadir(P, 1, 'a', 'IMAGEN', 'mini')
    await pausa()
    expect(m.pendientes[0]?.rechazo).toBe('GF009')
    servicio.subirMomento.mockResolvedValue(BIEN)
    await m.reintentar(m.pendientes[0]!.id)
    expect(m.pendientes).toHaveLength(0)
    expect(m.de('p1')).toHaveLength(1)
  })

  it('un rechazo (tambien el de partida inexistente) queda marcado y no se reenvia', async () => {
    for (const codigo of ['GF002', 'GF009']) {
      const m = await abrir()
      servicio.subirMomento.mockReset().mockResolvedValue(rechazo(codigo))
      await m.anadir(P, 1, 'a', 'IMAGEN', 'mini')
      await pausa()
      for (let i = 0; i < 5; i++) await m.subir(true)
      expect(servicio.subirMomento).toHaveBeenCalledTimes(1)
      expect(m.pendientes[0]?.rechazo).toBe(codigo)
    }
  })

  it('tras un corte no insiste en cada vuelta; si se pide, o pasado un rato, si', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const m = await abrir()
      servicio.subirMomento.mockResolvedValue(SIN_RED)
      await m.anadir(P, 1, 'a', 'IMAGEN', 'mini')
      await pausa()
      expect(servicio.subirMomento).toHaveBeenCalledTimes(1)
      expect(m.fallo?.tipo).toBe('conexion')

      // Cada sincronizacion (20 s con una partida en juego) llama a subir()
      for (let i = 0; i < 5; i++) await m.subir()
      expect(servicio.subirMomento).toHaveBeenCalledTimes(1)

      vi.setSystemTime(Date.now() + 4 * 60 * 1000)
      await m.subir()
      expect(servicio.subirMomento).toHaveBeenCalledTimes(2)

      // Otro corte seguido: la espera se dobla
      vi.setSystemTime(Date.now() + 4 * 60 * 1000)
      await m.subir()
      expect(servicio.subirMomento).toHaveBeenCalledTimes(2)
      vi.setSystemTime(Date.now() + 3 * 60 * 1000)
      await m.subir()
      expect(servicio.subirMomento).toHaveBeenCalledTimes(3)

      servicio.subirMomento.mockResolvedValue(BIEN)
      await m.subir(true)
      expect(m.pendientes).toHaveLength(0)
      expect(m.fallo).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('la foto hecha mientras sube otra sale en la misma tanda', async () => {
    const m = await abrir()
    const soltar = enVuelo()
    await m.anadir(P, 1, 'a', 'IMAGEN', 'mini')
    await pausa()
    await m.anadir(P, 2, 'b', 'IMAGEN', 'mini')
    soltar()
    await pausa()
    await pausa()
    expect(servicio.subirMomento).toHaveBeenCalledTimes(2)
    expect(m.pendientes).toHaveLength(0)
    expect(m.de('p1')).toHaveLength(2)
  })

  it('quitada mientras subia, se borra tambien del servidor y no vuelve a la lista', async () => {
    const m = await abrir()
    const soltar = enVuelo()
    await m.anadir(P, 1, 'no la quiero', 'IMAGEN', 'mini')
    await pausa()
    const id = m.pendientes[0]!.id
    expect(await m.borrar(id)).toBeNull()
    expect(m.de('p1')).toHaveLength(0)
    soltar()
    await pausa()
    expect(servicio.borrarMomento).toHaveBeenCalledWith(id)
    expect(m.de('p1')).toHaveLength(0)
  })

  it('quitada mientras subia y con la subida cortada: se pide borrar en la siguiente vuelta, por si llego', async () => {
    const m = await abrir()
    const soltar = enVuelo()
    await m.anadir(P, 1, 'a', 'IMAGEN', 'mini')
    await pausa()
    const id = m.pendientes[0]!.id
    await m.borrar(id)
    soltar(SIN_RED)
    await pausa()
    expect(servicio.borrarMomento).not.toHaveBeenCalled()
    await m.subir(true)
    expect(servicio.borrarMomento).toHaveBeenCalledWith(id)
    await m.subir(true)
    expect(servicio.borrarMomento).toHaveBeenCalledTimes(1)
  })

  it('quitada antes de subir, ni sube ni se pide borrarla', async () => {
    const m = await abrir()
    servicio.subirMomento.mockResolvedValue(SIN_RED)
    await m.anadir(P, 1, 'a', 'IMAGEN', 'mini')
    await pausa()
    await m.borrar(m.pendientes[0]!.id)
    servicio.subirMomento.mockResolvedValue(BIEN)
    await m.subir(true)
    expect(servicio.subirMomento).toHaveBeenCalledTimes(1)
    expect(servicio.borrarMomento).not.toHaveBeenCalled()
  })
})

describe('listas de fotos', () => {
  const momento = (id: string, mini: string | null) => ({ id, partida: 'p1', campo: 'Prueba', fecha: '2026-12-26', hoyo: 1, autor: 'j2', texto: id, en: `2026-12-26T10:00:0${id.length}Z`, mini })

  it('las miniaturas que ya estan en el movil no se piden otra vez', async () => {
    const m = await abrir()
    servicio.verMomentos.mockResolvedValueOnce({ datos: [momento('a', 'mini-a')], fallo: null })
    await m.cargar('p1')
    expect(servicio.verMomentos).toHaveBeenLastCalledWith('p1', null, [])

    servicio.verMomentos.mockResolvedValueOnce({ datos: [momento('bb', 'mini-b'), momento('a', null)], fallo: null })
    await m.cargar('p1')
    expect(servicio.verMomentos).toHaveBeenLastCalledWith('p1', null, ['a'])
    expect(m.de('p1').map(x => x.mini)).toEqual(['mini-b', 'mini-a'])
  })

  it('una foto que llega sin miniatura y no esta en el movil no se pinta rota', async () => {
    const m = await abrir()
    servicio.verMomentos.mockResolvedValueOnce({ datos: [momento('a', null), momento('bb', 'mini-b')], fallo: null })
    await m.cargar('p1')
    expect(m.de('p1').map(x => x.id)).toEqual(['bb'])
  })
})
