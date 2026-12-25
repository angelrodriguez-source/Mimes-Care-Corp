import { beforeEach, describe, expect, it, vi } from 'vitest'
import { consumirDestino, guardarDestino } from '../utils/destino'

beforeEach(() => {
  const datos = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => datos.set(k, v),
    removeItem: (k: string) => datos.delete(k),
  })
})

describe('destino del login', () => {
  it('sirve una sola vez', () => {
    guardarDestino('mimes')
    expect(consumirDestino()).toBe('mimes')
    expect(consumirDestino()).toBeNull()
  })

  it('caduca: un login cancelado no desvia al siguiente', () => {
    guardarDestino('mimes', 0)
    expect(consumirDestino(11 * 60 * 1000)).toBeNull()
  })

  it('ignora valores rotos o desconocidos', () => {
    localStorage.setItem('destino-login', '{roto')
    expect(consumirDestino()).toBeNull()
    localStorage.setItem('destino-login', JSON.stringify({ destino: 'otro', ahora: Date.now() }))
    expect(consumirDestino()).toBeNull()
  })
})
