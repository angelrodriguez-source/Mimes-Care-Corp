import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const falso = vi.hoisted(() => ({
  getSession: vi.fn(),
  quienSoy: vi.fn(),
  avisar: (() => {}) as (evento: string, sesion: unknown) => void,
}))
vi.mock('../services/golfService', () => ({ quienSoy: falso.quienSoy }))
vi.mock('../../services/supabase', () => ({
  supabase: { auth: { getSession: falso.getSession, onAuthStateChange: (cb: typeof falso.avisar) => { falso.avisar = cb } } },
}))

import { useGolfStore } from '../stores/golfStore'

const LUIS = { userId: 'u1', id: 'j1', apodo: 'Luis', rol: 'jugador' }

function preparar(guardada: unknown = null) {
  const datos = new Map<string, string>(guardada ? [['mimesgolf-identidad', JSON.stringify(guardada)]] : [])
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => datos.set(k, v),
    removeItem: (k: string) => datos.delete(k),
  })
  setActivePinia(createPinia())
  return useGolfStore()
}

beforeEach(() => {
  falso.getSession.mockReset().mockResolvedValue({ data: { session: { user: { id: 'u1' } } }, error: null })
  falso.quienSoy.mockReset()
})

describe('identidad en MimesGolf', () => {
  it('guarda en el movil al jugador confirmado', async () => {
    const golf = preparar()
    falso.quienSoy.mockResolvedValue({ estado: 'miembro', id: 'j1', apodo: 'Luis', rol: 'jugador' })
    await golf.comprobar()
    expect(golf.identidad).toEqual(LUIS)
    expect(JSON.parse(localStorage.getItem('mimesgolf-identidad')!)).toEqual(LUIS)
  })

  it.each(['no_invitado', 'sin_google'])('la borra si el servidor responde %s', async estado => {
    const golf = preparar(LUIS)
    falso.quienSoy.mockResolvedValue({ estado })
    await golf.comprobar()
    expect(golf.identidad).toBeNull()
    expect(localStorage.getItem('mimesgolf-identidad')).toBeNull()
  })

  it('la conserva sin cobertura, aunque supabase-js no responda nunca', async () => {
    vi.useFakeTimers()
    const golf = preparar(LUIS)
    falso.getSession.mockReturnValue(new Promise(() => {}))
    const comprobacion = golf.comprobar()
    await vi.advanceTimersByTimeAsync(8000)
    await comprobacion
    vi.useRealTimers()
    expect(golf.estado).toBe('error')
    expect(golf.identidad).toEqual(LUIS)
  })

  it('sin red no dice que la sesion ha caducado', async () => {
    const golf = preparar(LUIS)
    falso.getSession.mockResolvedValue({ data: { session: null }, error: { name: 'AuthRetryableFetchError' } })
    await golf.comprobar()
    expect(golf.estado).toBe('error')
    expect(golf.identidad).toEqual(LUIS)
  })

  it('la conserva si la sesion ha caducado', async () => {
    const golf = preparar(LUIS)
    falso.getSession.mockResolvedValue({ data: { session: null }, error: null })
    await golf.comprobar()
    expect(golf.estado).toBe('sin_sesion')
    expect(golf.identidad).toEqual(LUIS)
  })

  it('la olvida al cerrar sesion o al entrar con otra cuenta', () => {
    const golf = preparar(LUIS)
    falso.avisar('TOKEN_REFRESHED', { user: { id: 'u1' } })
    expect(golf.identidad).toEqual(LUIS)
    falso.avisar('SIGNED_IN', { user: { id: 'u2' } })
    expect(golf.identidad).toBeNull()

    const otra = preparar(LUIS)
    falso.avisar('SIGNED_OUT', null)
    expect(otra.identidad).toBeNull()
  })
})
