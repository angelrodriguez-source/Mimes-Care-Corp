/**
 * fotosStore.ts — Las fotos de perfil del grupo, guardadas en el movil.
 *
 * La descarga de siempre solo dice que version de foto tiene cada jugador;
 * aqui se piden las que faltan o han cambiado y se guardan para verlas sin
 * cobertura. Son pequenas: caben todas en el almacen del navegador.
 */
import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { verFotos } from '../services/golfService'
import { urlDeImagen } from '../utils/imagen'
import { almacen } from '../guia/modo'
import { useGolfStore } from './golfStore'

interface Foto {
  /** Version del servidor; 0 = puesta aqui y aun sin subir */
  v: number
  imagen: string
}

/** Por cuenta: las fotos son del grupo de quien ha entrado */
const clave = (userId: string) => `mimesgolf-fotos-${userId}`

function leer(userId: string): Record<string, Foto> {
  try {
    return JSON.parse(almacen.getItem(clave(userId)) ?? '{}')
  } catch {
    return {}
  }
}

export const useFotosStore = defineStore('golf-fotos', () => {
  const golf = useGolfStore()
  const fotos = ref<Record<string, Foto>>({})
  let userId: string | null = null
  let pidiendo = false

  watch(() => golf.identidad?.userId ?? null, (nuevo) => {
    // Al salir se borra lo descargado, salvo que haya una foto puesta aqui y aun sin subir
    if (userId && !nuevo && !Object.values(fotos.value).some(f => !f.v)) almacen.removeItem(clave(userId))
    userId = nuevo
    fotos.value = nuevo ? leer(nuevo) : {}
  }, { immediate: true, flush: 'sync' })

  function guardar() {
    if (!userId) return
    try {
      almacen.setItem(clave(userId), JSON.stringify(fotos.value))
    } catch {
      // Sin espacio: se quedan en memoria y se vuelven a pedir otro dia
    }
  }

  /** La foto de un jugador lista para un <img>, si la tiene */
  const urlDe = (id: string) => {
    const f = fotos.value[id]
    return f ? urlDeImagen(f.imagen) : undefined
  }

  /** La pone (o la quita, sin imagen) en este movil, a la espera de subir */
  function poner(id: string, imagen: string | null) {
    if (imagen) fotos.value[id] = { v: 0, imagen }
    else delete fotos.value[id]
    guardar()
  }

  // Otra pestaña ha cambiado las fotos: esta se queda con lo mismo, para no pisarlas al guardar
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (userId && e.key === clave(userId)) fotos.value = leer(userId)
    })
  }

  /**
   * La foto puesta en este movil que aun no ha subido: la cola solo guarda de
   * quien es. Si no esta en memoria se mira lo guardado, que la cola es de todas
   * las pestañas y la foto pudo ponerse en otra.
   */
  function porSubir(id: string) {
    const f = fotos.value[id]?.v === 0 ? fotos.value[id] : userId ? leer(userId)[id] : undefined
    return f?.v === 0 ? f.imagen : null
  }

  /**
   * Con lo que dice la ultima descarga: quita las de quien ya no tiene y pide
   * las nuevas. `intactas` da los jugadores con un cambio de foto aun por
   * subir; se pregunta otra vez al llegar cada respuesta, por si cambia mientras.
   */
  async function alDia(jugadores: { id: string; foto?: number | null }[], intactas: () => Set<string>) {
    const faltan: string[] = []
    const quietas = intactas()
    const quien = userId
    let cambio = false
    for (const j of jugadores) {
      if (quietas.has(j.id)) continue
      const tengo = fotos.value[j.id]
      if (!j.foto) {
        if (tengo) { delete fotos.value[j.id]; cambio = true }
      } else if (tengo?.v !== j.foto) {
        faltan.push(j.id)
      }
    }
    if (cambio) guardar()
    if (!faltan.length || pidiendo) return
    pidiendo = true
    try {
      // De 40 en 40, que es lo que da el servidor por llamada
      for (let i = 0; i < faltan.length; i += 40) {
        const { datos } = await verFotos(faltan.slice(i, i + 40))
        if (!datos || userId !== quien) return
        const ahora = intactas()
        for (const f of datos) if (!ahora.has(f.id)) fotos.value[f.id] = { v: f.v, imagen: f.imagen }
        guardar()
      }
    } finally {
      pidiendo = false
    }
  }

  return { fotos, urlDe, poner, porSubir, alDia }
})
