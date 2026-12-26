/**
 * hojaJugador.ts — La hoja de un jugador: desde ella se le escribe, se le
 * suelta un insulto o un halago y se va a sus numeros. Hay una sola en toda
 * la app (la pinta `HojaJugador.vue`); cualquier pantalla la abre con `verJugador`.
 */
import { ref } from 'vue'

/** El jugador cuya hoja esta abierta */
export const jugadorALaVista = ref<string | null>(null)
export const verJugador = (id: string) => { jugadorALaVista.value = id }
