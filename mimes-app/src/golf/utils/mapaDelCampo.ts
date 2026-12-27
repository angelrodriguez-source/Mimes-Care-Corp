/**
 * mapaDelCampo.ts — El plano de un campo, si lo tiene. En la partida se pide al
 * abrirla, no al mirarlo: asi ya esta en el movil cuando en el campo no hay
 * cobertura.
 */
import { ref, watch } from 'vue'
import type { MapaCampo } from '../logica/mapaHoyo'
import type { Campo, Punto } from '../logica/tipos'
import { cargarMapa } from '../services/mapasCampos'

/** El plano del campo que esta en `sitio` o, si no esta situado, el de uno de sus greens */
export function usarMapaEn(donde: () => [sitio: Punto | null, green: Punto | null]) {
  const mapa = ref<MapaCampo | null>(null)
  watch(() => String(donde()), async (clave) => {
    mapa.value = null
    const bajado = await cargarMapa(...donde())
    // Mientras bajaba se ha podido cambiar de campo
    if (String(donde()) === clave) mapa.value = bajado
  }, { immediate: true })
  return mapa
}

export const usarMapaDelCampo = (campo: () => Campo | undefined) => usarMapaEn(() => {
  const c = campo()
  return [c?.lat != null && c.lon != null ? [c.lat, c.lon] : null, Object.values(c?.greens ?? {})[0] ?? null]
})
