/**
 * dibujos.ts — Los dibujos de la app, por nombre. Los maestros (512 px, fondo
 * transparente) estan en design/golf/iconos; aqui van sus copias ligeras.
 */
import inicio from '../assets/dibujos/inicio.webp'
import campos from '../assets/dibujos/campos.webp'
import ligas from '../assets/dibujos/ligas.webp'
import estadisticas from '../assets/dibujos/estadisticas.webp'
import pena from '../assets/dibujos/pena.webp'
import yo from '../assets/dibujos/yo.webp'

export const DIBUJOS = { inicio, campos, ligas, estadisticas, pena, yo } as const

export type NombreDibujo = keyof typeof DIBUJOS
