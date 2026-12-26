import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'

const servicio = vi.hoisted(() => ({ subirMomento: vi.fn(), verMomentos: vi.fn(), verMuro: vi.fn(), gustar: vi.fn(), verMomento: vi.fn(), borrarMomento: vi.fn() }))
vi.mock('../services/golfService', () => servicio)
const golf = reactive({ identidad: null as { userId: string; id: string } | null })
vi.mock('../stores/golfStore', () => ({ useGolfStore: () => golf }))
// Del almacen de partidas solo se mira que partidas hay y cuales esperan aun en la cola
const partidas = reactive({
  datos: { desde: null as string | null, partidas: {} as Record<string, object>, cola: [] as { tipo: string; grupo: string }[] },
  fallo: null as object | null,
})
vi.mock('../stores/partidasStore', () => ({ usePartidasStore: () => partidas }))

import { textoDePublicacion, useMomentosStore } from '../stores/momentosStore'
import * as baul from '../utils/baul'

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
  servicio.verMuro.mockResolvedValue({ datos: [], fallo: null })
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
    expect(servicio.verMomentos).toHaveBeenLastCalledWith('p1', [])

    servicio.verMomentos.mockResolvedValueOnce({ datos: [momento('bb', 'mini-b'), momento('a', null)], fallo: null })
    await m.cargar('p1')
    expect(servicio.verMomentos).toHaveBeenLastCalledWith('p1', ['a'])
    expect(m.de('p1').map(x => x.mini)).toEqual(['mini-b', 'mini-a'])
  })

  it('una foto que llega sin miniatura y no esta en el movil no se pinta rota', async () => {
    const m = await abrir()
    servicio.verMomentos.mockResolvedValueOnce({ datos: [momento('a', null), momento('bb', 'mini-b')], fallo: null })
    await m.cargar('p1')
    expect(m.de('p1').map(x => x.id)).toEqual(['bb'])
  })
})

describe('el muro', () => {
  const delMuro = (id: string, mas: object = {}) => ({ id, partida: null, campo: null, fecha: null, hoyo: null, autor: 'j2', texto: id, en: `2026-12-26T10:00:0${id.length}Z`, mini: `mini-${id}`, gustan: 0, meGusta: false, ...mas })

  it('una publicacion no es de ninguna partida: sube sin esperar a nada y sale la primera', async () => {
    const m = await abrir()
    servicio.verMuro.mockResolvedValueOnce({ datos: [delMuro('a')], fallo: null })
    await m.cargar()
    partidas.datos.cola = [{ tipo: 'partida', grupo: 'p1' }]
    await m.publicar('  Palos nuevos  ', 'IMAGEN', 'mini')
    await pausa()
    expect(servicio.subirMomento).toHaveBeenCalledWith({ id: expect.any(String), partida: null, hoyo: null, texto: 'Palos nuevos', imagen: 'IMAGEN', mini: 'mini' })
    expect(m.pendientes).toHaveLength(0)
    expect(m.muro.map(x => x.texto)).toEqual(['Palos nuevos', 'a'])
    expect(m.muro[0]).toMatchObject({ partida: null, campo: null, autor: 'j1' })
  })

  it('sin cobertura la publicacion se ve en el muro mientras espera, y no se repite al subir', async () => {
    const m = await abrir()
    servicio.verMuro.mockResolvedValueOnce({ datos: [delMuro('a')], fallo: null })
    await m.cargar()
    servicio.subirMomento.mockResolvedValueOnce(SIN_RED)
    await m.publicar('Sin red', 'IMAGEN', 'mini')
    await pausa()
    expect(m.pendientes).toHaveLength(1)
    expect(m.muro.map(x => x.texto)).toEqual(['Sin red', 'a'])
    await m.subir(true)
    await pausa()
    expect(m.pendientes).toHaveLength(0)
    expect(m.muro.map(x => x.texto)).toEqual(['Sin red', 'a'])
  })

  it('las fotos de partida que esperan no se cuelan en el muro', async () => {
    const m = await abrir()
    servicio.subirMomento.mockResolvedValueOnce(SIN_RED)
    await m.anadir(P, 3, 'Del hoyo 3', 'IMAGEN', 'mini')
    await pausa()
    expect(m.de('p1')).toHaveLength(1)
    expect(m.muro).toHaveLength(0)
  })

  it('lo que llega sin dia (una publicacion) toma el del momento en que se colgo', async () => {
    const m = await abrir()
    servicio.verMuro.mockResolvedValueOnce({ datos: [delMuro('a'), { ...delMuro('bb'), partida: 'p1', campo: 'Prueba', fecha: '2026-12-20' }], fallo: null })
    await m.cargar()
    expect(m.muro.map(x => x.fecha)).toEqual([expect.stringMatching(/^2026-12-2[56]$/), '2026-12-20'])
  })

  it('pide lo mas antiguo a partir de lo ultimo que tiene, y sabe cuando no hay mas', async () => {
    const m = await abrir()
    servicio.verMuro.mockResolvedValueOnce({ datos: Array.from({ length: 24 }, (_, i) => delMuro(`m${i}`, { en: `2026-12-26T10:${String(59 - i).padStart(2, '0')}:00Z` })), fallo: null })
    await m.cargar()
    expect(m.muralEntero).toBe(false)
    servicio.verMuro.mockResolvedValueOnce({ datos: [delMuro('vieja', { en: '2026-12-01T10:00:00Z' })], fallo: null })
    await m.masAntiguos()
    expect(servicio.verMuro).toHaveBeenLastCalledWith('2026-12-26T10:36:00Z')
    expect(m.muro).toHaveLength(25)
    servicio.verMuro.mockResolvedValueOnce({ datos: [], fallo: null })
    await m.masAntiguos()
    expect(m.muralEntero).toBe(true)
  })

  it('el «me gusta» se ve al momento y queda como diga el servidor', async () => {
    const m = await abrir()
    servicio.verMuro.mockResolvedValueOnce({ datos: [delMuro('a', { gustan: 2 })], fallo: null })
    await m.cargar()
    let soltar!: (v: unknown) => void
    servicio.gustar.mockReturnValueOnce(new Promise((r) => { soltar = r }))
    const espera = m.gustar('a')
    expect(m.muro[0]).toMatchObject({ gustan: 3, meGusta: true })
    expect(servicio.gustar).toHaveBeenCalledWith('a', true)
    // Entre tanto le ha gustado a alguien mas
    soltar({ datos: { gustan: 4, meGusta: true }, fallo: null })
    expect(await espera).toBeNull()
    expect(m.muro[0]).toMatchObject({ gustan: 4, meGusta: true })

    servicio.gustar.mockResolvedValueOnce({ datos: { gustan: 3, meGusta: false }, fallo: null })
    await m.gustar('a')
    expect(servicio.gustar).toHaveBeenLastCalledWith('a', false)
    expect(m.muro[0]).toMatchObject({ gustan: 3, meGusta: false })
  })

  it('con un «me gusta» de camino, otro toque no cuenta', async () => {
    const m = await abrir()
    servicio.verMuro.mockResolvedValueOnce({ datos: [delMuro('a', { gustan: 2 })], fallo: null })
    await m.cargar()
    let soltar!: (v: unknown) => void
    servicio.gustar.mockReturnValueOnce(new Promise((r) => { soltar = r }))
    const primero = m.gustar('a')
    expect(await m.gustar('a')).toBeNull()
    expect(servicio.gustar).toHaveBeenCalledTimes(1)
    expect(m.muro[0]).toMatchObject({ gustan: 3, meGusta: true })
    soltar({ datos: { gustan: 3, meGusta: true }, fallo: null })
    await primero
    servicio.gustar.mockResolvedValueOnce({ datos: { gustan: 2, meGusta: false }, fallo: null })
    await m.gustar('a')
    expect(servicio.gustar).toHaveBeenCalledTimes(2)
  })

  it('si la foto ya no esta, sale del muro sin perder lo demas', async () => {
    const m = await abrir()
    servicio.verMuro.mockResolvedValueOnce({ datos: [delMuro('a'), delMuro('bb')], fallo: null })
    await m.cargar()
    const noEsta = { datos: null, fallo: { tipo: 'rechazo', codigo: 'GF002' } }
    servicio.gustar.mockResolvedValueOnce(noEsta)
    expect(await m.gustar('a')).toEqual(noEsta.fallo)
    expect(m.muro.map(x => x.id)).toEqual(['bb'])
    expect(servicio.verMuro).toHaveBeenCalledTimes(1)
  })

  it('lo que sube mientras se espera una descarga del muro no desaparece al llegar', async () => {
    const m = await abrir()
    servicio.verMuro.mockResolvedValueOnce({ datos: [delMuro('a')], fallo: null })
    await m.cargar()
    let soltar!: (v: unknown) => void
    servicio.verMuro.mockReturnValueOnce(new Promise((r) => { soltar = r }))
    const descarga = m.cargar()
    await pausa()
    await m.publicar('Recien colgada', 'IMAGEN', 'mini')
    await pausa()
    expect(m.pendientes).toHaveLength(0)
    // La respuesta salio del servidor antes de que llegara la publicacion
    soltar({ datos: [delMuro('a')], fallo: null })
    await descarga
    expect(m.muro.map(x => x.texto)).toEqual(['Recien colgada', 'a'])
    // La siguiente descarga ya manda: si no viene, es que la han quitado
    servicio.verMuro.mockResolvedValueOnce({ datos: [delMuro('a')], fallo: null })
    await m.cargar()
    expect(m.muro.map(x => x.texto)).toEqual(['a'])
  })

  it('«ver más antiguo» solo se ofrece con muro descargado, no con lo que espera a subir', async () => {
    const m = await abrir()
    servicio.verMuro.mockResolvedValueOnce(SIN_RED)
    await m.cargar()
    servicio.subirMomento.mockResolvedValueOnce(SIN_RED)
    await m.publicar('Sin red', 'IMAGEN', 'mini')
    await pausa()
    expect(m.muro).toHaveLength(1)
    expect(m.hayMasAntiguo).toBe(false)
  })

  it('lo que se guarda en el movil se puede copiar: IndexedDB no admite objetos reactivos', async () => {
    const guardar = vi.spyOn(baul, 'guardar')
    const m = await abrir()
    servicio.verMuro.mockResolvedValueOnce({ datos: [delMuro('a'), delMuro('bb')], fallo: null })
    await m.cargar()
    await m.publicar('Nueva', 'IMAGEN', 'mini')
    await pausa()
    servicio.gustar.mockResolvedValueOnce({ datos: { gustan: 1, meGusta: true }, fallo: null })
    await m.gustar('a')
    await m.borrar('bb')
    servicio.verMuro.mockResolvedValueOnce({ datos: [delMuro('a')], fallo: null })
    await m.cargar()
    expect(guardar.mock.calls.filter(([clave]) => clave.includes('lista:')).length).toBeGreaterThanOrEqual(4)
    for (const [clave, valor] of guardar.mock.calls) expect(() => structuredClone(valor), clave).not.toThrow()
    guardar.mockRestore()
  })

  it('el texto de una publicacion no lleva huecos de varias lineas en blanco', () => {
    expect(textoDePublicacion('  Uno\n\n\n \n\nDos\nTres \n\n')).toBe('Uno\n\nDos\nTres')
    expect(textoDePublicacion('x'.repeat(600))).toHaveLength(500)
  })

  it('si el «me gusta» no llega, se deshace y se dice', async () => {
    const m = await abrir()
    servicio.verMuro.mockResolvedValueOnce({ datos: [delMuro('a', { gustan: 2 })], fallo: null })
    await m.cargar()
    servicio.gustar.mockResolvedValueOnce(SIN_RED)
    expect(await m.gustar('a')).toEqual(SIN_RED.fallo)
    expect(m.muro[0]).toMatchObject({ gustan: 2, meGusta: false })
  })
})

