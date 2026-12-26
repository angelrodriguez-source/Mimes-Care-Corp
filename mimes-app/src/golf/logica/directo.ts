/** directo.ts — La partida que se sigue con un enlace, convertida a lo que entiende el motor. Puro. */
import { claveGolpe, SIN_APUNTAR, type Golpe, type Partida, type PartidaVista } from './tipos'

/** Un enlace es un identificador al azar: lo que no tenga esa forma ni se pregunta al servidor */
export const esEnlace = (texto: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(texto)

/** Direccion publica de una partida, para mandarla */
export const direccionDe = (enlace: string, base: string) => `${base}#/ver/${enlace}`

export function partidaDeVista(v: PartidaVista): Partida {
  const golpes: Record<string, Golpe> = {}
  for (const { jugador, hoyo, ...apunte } of v.golpes) golpes[claveGolpe(jugador, hoyo)] = { ...SIN_APUNTAR, ...apunte, version: 1 }
  return {
    id: 'directo', campoId: null, campo: v.campo, fecha: v.fecha, hoyos: v.hoyos,
    modalidad: v.modalidad, porcentaje: v.porcentaje, estado: v.estado, ligaId: null, creadaPor: '', creadaEn: '',
    jugadores: v.jugadores.map(j => ({ id: j.id, indice: null, barra: null, hcp: j.hcp, hcpCampo: j.hcpCampo })),
    juegos: v.juegos ?? undefined, ajustes: v.ajustes ?? undefined, golpes,
  }
}

/** "hace un momento", "hace 2 min": cuanto hace que se recibio lo que se ve */
export function haceCuanto(desde: number, ahora: number): string {
  const minutos = Math.floor((ahora - desde) / 60_000)
  return minutos < 1 ? 'hace un momento' : minutos < 60 ? `hace ${minutos} min` : `hace ${Math.floor(minutos / 60)} h`
}
