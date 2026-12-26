import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

// El recorrido de ejemplo: la app habla con un servidor de mentira y nunca con el de verdad
const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../services/supabase', () => ({
  supabase: { rpc, from: rpc, auth: { onAuthStateChange: vi.fn(), getSession: vi.fn() } },
}))
vi.mock('../guia/modo', async () => {
  const memoria = new Map<string, string>()
  return {
    EN_EJEMPLO: true,
    almacen: {
      getItem: (k: string) => memoria.get(k) ?? null,
      setItem: (k: string, v: string) => void memoria.set(k, v),
      removeItem: (k: string) => void memoria.delete(k),
    },
  }
})

import { datosDeEjemplo, IDENTIDAD, PARTIDA_EN_JUEGO, USUARIO, YO } from '../guia/ejemplo'
import * as servidor from '../guia/servidorFalso'
import * as servicio from '../services/golfService'
import { almacen } from '../guia/modo'
import { useGolfStore } from '../stores/golfStore'
import { usePartidasStore } from '../stores/partidasStore'
import { useFotosStore } from '../stores/fotosStore'
import { claveGolpe } from '../logica/tipos'

const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD'

async function abrir() {
  vi.stubGlobal('window', { addEventListener: () => {} })
  const { momentos, ...datos } = datosDeEjemplo()
  almacen.setItem('mimesgolf-identidad', JSON.stringify(IDENTIDAD))
  almacen.setItem(`mimesgolf-datos-${USUARIO}`, JSON.stringify({ ...datos, desde: new Date().toISOString(), cola: [], rechazos: {}, pasos: [], esquema: 2 }))
  await servidor.limpiar()
  await servidor.sembrar({ fotos: {}, momentos: momentos.map(m => ({ ...m, mini: JPEG, imagen: JPEG })) })
  setActivePinia(createPinia())
  const golf = useGolfStore()
  await golf.comprobar()
  return { golf, store: usePartidasStore(), fotos: useFotosStore() }
}

describe('el servidor de mentira del recorrido de ejemplo', () => {
  beforeEach(() => rpc.mockReset())

  it('se entra como la jugadora de ejemplo sin preguntar a nadie', async () => {
    const { golf, store } = await abrir()
    expect(golf.estado).toBe('miembro')
    expect(golf.identidad?.apodo).toBe('Ana')
    expect(golf.esAdmin).toBe(true)
    expect(store.partidas).toHaveLength(6)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('apuntar, confirmar y sincronizar deja todo subido y nada cambia de sitio', async () => {
    const { store } = await abrir()
    const antes = JSON.stringify(store.datos.partidas[PARTIDA_EN_JUEGO]!.jugadores)
    store.apuntarHoyo(PARTIDA_EN_JUEGO, 6, { [YO]: { golpes: 4 } })
    expect(store.pendientes).toBeGreaterThan(0)
    await store.sincronizar()
    expect(store.pendientes).toBe(0)
    expect(store.fallo).toBeNull()
    const g = store.datos.partidas[PARTIDA_EN_JUEGO]!.golpes[claveGolpe(YO, 6)]!
    expect(g).toMatchObject({ golpes: 4, version: 1 })
    expect(g.sucio).toBeUndefined()
    expect(store.partidas).toHaveLength(6)
    expect(store.datos.jugadores).toHaveLength(4)
    expect(store.datos.retos).toHaveLength(2)
    expect(JSON.stringify(store.datos.partidas[PARTIDA_EN_JUEGO]!.jugadores)).toBe(antes)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('una liga, un reto y un invitado nuevos sobreviven a la descarga', async () => {
    const { store } = await abrir()
    store.guardarLiga({ id: 'liga-nueva', nombre: 'Otra', mejores: null, activa: true })
    store.guardarReto({ id: 'reto-nuevo', nombre: 'Mío', tipo: 'vueltas', meta: 3, desde: '2020-01-01', hasta: null, personal: true, creadoPor: YO })
    await store.sincronizar()
    await store.sincronizar()
    expect(store.datos.ligas.map(l => l.id)).toContain('liga-nueva')
    expect(store.datos.retos.map(r => r.id)).toContain('reto-nuevo')
    store.borrarReto('reto-nuevo')
    await store.sincronizar()
    expect(store.datos.retos.map(r => r.id)).not.toContain('reto-nuevo')
  })

  it('la foto de perfil se queda puesta tras subir y se puede quitar', async () => {
    const { store, fotos } = await abrir()
    store.ponerFoto(YO, JPEG)
    await store.sincronizar()
    await store.sincronizar()
    await vi.waitFor(() => expect(fotos.fotos[YO]?.v).toBeGreaterThan(0))
    expect(store.datos.jugadores.find(j => j.id === YO)?.foto).toBeGreaterThan(0)
    store.ponerFoto(YO, null)
    await store.sincronizar()
    await store.sincronizar()
    expect(fotos.urlDe(YO)).toBeUndefined()
  })

  it('las fotos de una partida se listan, se suben, se cuentan y se borran', async () => {
    const { store } = await abrir()
    const mural = (await servicio.verMuro()).datos!
    expect(mural).toHaveLength(5)
    expect(mural.every(m => !('imagen' in m))).toBe(true)
    expect(mural.map(m => m.en)).toEqual([...mural.map(m => m.en)].sort().reverse())
    await servicio.subirMomento({ id: 'm-nuevo', partida: PARTIDA_EN_JUEGO, hoyo: 6, texto: 'Hola', imagen: JPEG, mini: JPEG })
    await servicio.subirMomento({ id: 'm-nuevo', partida: PARTIDA_EN_JUEGO, hoyo: 6, texto: 'Hola', imagen: JPEG, mini: JPEG })
    expect((await servicio.verMomentos(PARTIDA_EN_JUEGO)).datos).toHaveLength(2)
    expect((await servicio.verMomento('m-nuevo')).datos).toBe(JPEG)
    await store.sincronizar()
    expect(store.datos.partidas[PARTIDA_EN_JUEGO]!.fotos).toBe(2)
    await servicio.borrarMomento('m-nuevo')
    expect((await servicio.verMomento('m-nuevo')).datos).toBeNull()
    await store.sincronizar()
    expect(store.datos.partidas[PARTIDA_EN_JUEGO]!.fotos).toBe(1)
    expect(Object.keys(store.datos.partidas[PARTIDA_EN_JUEGO]!.golpes).length).toBe(20)
  })

  it('en el muro se publica sin partida y se da y se quita el «me gusta»', async () => {
    await abrir()
    const antes = (await servicio.verMuro()).datos!
    await servicio.subirMomento({ id: 'm-muro', partida: null, hoyo: null, texto: 'Sin partida', imagen: JPEG, mini: JPEG })
    await servicio.subirMomento({ id: 'm-muro', partida: null, hoyo: null, texto: 'Sin partida', imagen: JPEG, mini: JPEG })
    const muro = (await servicio.verMuro()).datos!
    expect(muro).toHaveLength(antes.length + 1)
    expect(muro[0]).toMatchObject({ id: 'm-muro', partida: null, campo: null, hoyo: null, texto: 'Sin partida', gustan: 0, meGusta: false })
    expect((await servicio.verMomento('m-muro')).datos).toBe(JPEG)

    expect((await servicio.gustar('m-muro', true)).datos).toEqual({ gustan: 1, meGusta: true })
    expect((await servicio.gustar('m-muro', true)).datos).toEqual({ gustan: 1, meGusta: true })
    expect((await servicio.verMuro()).datos![0]).toMatchObject({ gustan: 1, meGusta: true })
    expect((await servicio.gustar('m-muro', false)).datos).toEqual({ gustan: 0, meGusta: false })
    // Lo que ya gustaba a otros no se pierde al quitar el mio
    const deOtros = antes.find(m => (m.gustan ?? 0) > 0)!
    await servicio.gustar(deOtros.id, true)
    expect((await servicio.gustar(deOtros.id, false)).datos).toEqual({ gustan: deOtros.gustan, meGusta: false })

    await servicio.borrarMomento('m-muro')
    expect((await servicio.verMuro()).datos).toHaveLength(antes.length)
  })

  it('el enlace para seguir una partida funciona dentro del ejemplo y se anula', async () => {
    await abrir()
    const enlace = (await servicio.compartirPartida(PARTIDA_EN_JUEGO)).datos!
    expect((await servicio.compartirPartida(PARTIDA_EN_JUEGO)).datos).toBe(enlace)
    const vista = (await servicio.verPartida(enlace)).datos!
    expect(vista.campo).toBe('Golf El Ejemplo')
    expect(vista.jugadores.map(j => j.apodo)).toEqual(['Ana', 'Luis', 'Eva', 'Primo'])
    expect(vista.golpes).toHaveLength(20)
    await servicio.compartirPartida(PARTIDA_EN_JUEGO, false)
    expect((await servicio.verPartida(enlace)).datos).toBeNull()
  })

  it('la lista del administrador es de mentira y no se puede cambiar', async () => {
    await abrir()
    const { jugadores } = await servicio.listarJugadores(true)
    expect(jugadores.map(j => j.email)).toEqual(['ana@ejemplo.test', 'luis@ejemplo.test', 'eva@ejemplo.test', null])
    expect(await servicio.guardarJugador({ apodo: 'Nuevo', email: 'nuevo@ejemplo.test' })).toMatch(/ejemplo/)
    expect(await servicio.cambiarActivo(YO, false)).toMatch(/ejemplo/)
    expect(rpc).not.toHaveBeenCalled()
  })
})
