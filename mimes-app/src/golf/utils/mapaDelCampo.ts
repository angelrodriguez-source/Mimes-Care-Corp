/**
 * mapaDelCampo.ts — El plano del campo en el que se juega, si lo tiene. Se pide
 * al abrir la partida, no al mirarlo: asi ya esta en el movil cuando en el
 * campo no hay cobertura.
 */
import { ref, watch } from 'vue'
import type { MapaCampo } from '../logica/mapaHoyo'
import type { Campo, Punto } from '../logica/tipos'
import { cargarMapa } from '../services/mapasCampos'

export function usarMapaDelCampo(campo: () => Campo | undefined) {
  const mapa = ref<MapaCampo | null>(null)
  /** Donde esta el campo y, por si no esta situado, uno de sus greens */
  const donde = (): [Punto | null, Punto | null] => {
    const c = campo()
    return [c?.lat != null && c.lon != null ? [c.lat, c.lon] : null, Object.values(c?.greens ?? {})[0] ?? null]
  }
  watch(() => String(donde()), async (clave) => {
    mapa.value = null
    const bajado = await cargarMapa(...donde())
    // Mientras bajaba se ha podido cambiar de campo
    if (String(donde()) === clave) mapa.value = bajado
  }, { immediate: true })
  return mapa
}
