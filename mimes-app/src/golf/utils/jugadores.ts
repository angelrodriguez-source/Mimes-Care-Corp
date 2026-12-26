/**
 * jugadores.ts — De donde sale el nombre y el color de un jugador.
 * Dentro de la app, del grupo guardado en el movil. La pantalla que sigue una
 * partida desde fuera no tiene grupo: pone los de esa partida con `provide`.
 */
import { inject, type InjectionKey } from 'vue'
import { useFotosStore } from '../stores/fotosStore'
import { usePartidasStore } from '../stores/partidasStore'

export interface Jugadores {
  apodo: (id: string) => string
  /** El color que ha elegido; sin elegir, se le da uno fijo por su id */
  color: (id: string) => string | undefined
  /** Su foto de perfil lista para un <img>, si la tiene y esta en el movil */
  foto?: (id: string) => string | undefined
}

export const JUGADORES: InjectionKey<Jugadores> = Symbol('jugadores')

export function useJugadores(): Jugadores {
  const puestos = inject(JUGADORES, null)
  if (puestos) return puestos
  const store = usePartidasStore()
  const fotos = useFotosStore()
  return { apodo: store.apodo, color: id => store.datos.jugadores.find(j => j.id === id)?.perfil?.color, foto: fotos.urlDe }
}
