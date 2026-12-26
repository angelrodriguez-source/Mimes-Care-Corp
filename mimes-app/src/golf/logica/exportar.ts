/** exportar.ts — Los golpes en una tabla que abre cualquier hoja de calculo. */
import { filasDe, formatoDe, juegoPrincipal } from './motor/catalogo'
import { enPausa, esADistancia } from './partida'
import { claveGolpe, type Partida } from './tipos'

const COLUMNAS = [
  'Fecha', 'Campo', 'Juego', 'Estado', 'Jugador', 'Indice', 'Barra',
  'Hoyo', 'Par', 'Hcp del hoyo', 'Golpes', 'Raya', 'Putts', 'Salida', 'Penalidad', 'Bunker',
]

/**
 * Una celda de texto. Las hojas de calculo ejecutan lo que empieza por = + - @,
 * y un apodo o un campo los escribe cualquiera: se les antepone un apostrofo.
 */
export function celda(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined) return ''
  if (typeof valor === 'number') return String(valor).replace('.', ',')
  const texto = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor
  return /[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
}

/** Una fila por jugador y hoyo apuntado, de la partida mas reciente a la mas antigua */
export function golpesEnCsv(partidas: Partida[], apodo: (id: string) => string): string {
  const filas = [COLUMNAS]
  const ordenadas = [...partidas].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creadaEn.localeCompare(a.creadaEn))
  for (const p of ordenadas) {
    const juego = formatoDe(juegoPrincipal(p).formato).nombre
    const estado = p.estado === 'cerrada' ? 'Cerrada' : enPausa(p) ? 'En pausa' : esADistancia(p) ? 'A distancia' : 'En juego'
    // En una sola bola la tarjeta es del bando: una fila con los dos nombres
    for (const lado of filasDe(p)) {
      const solo = lado.miembros.length === 1 ? p.jugadores.find(j => j.id === lado.id) : undefined
      const quien = lado.miembros.map(apodo).join(' y ')
      for (const h of p.hoyos) {
        const g = p.golpes[claveGolpe(lado.id, h.n)]
        if (!g || (g.golpes === null && !g.raya)) continue
        filas.push([
          p.fecha, p.campo, juego, estado, quien, solo?.indice, solo?.barra,
          h.n, h.par, h.hcp, g.golpes, g.raya ? 'Sí' : '', g.putts, g.salida, g.penalidad, g.bunker ? 'Sí' : '',
        ].map(celda))
      }
    }
  }
  // La marca del principio hace que Excel lea bien las tildes
  return `\uFEFF${filas.map(f => f.join(';')).join('\r\n')}\r\n`
}
