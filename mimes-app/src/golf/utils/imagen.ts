/**
 * imagen.ts — Las fotos se encogen en el movil antes de guardarlas o subirlas.
 * Siempre salen en JPEG: es lo unico que todos los navegadores saben escribir.
 */

/** Para ensenar una imagen guardada en base64 */
export const urlDeImagen = (base64: string) => `data:image/jpeg;base64,${base64}`

async function abrir(archivo: Blob): Promise<{ fuente: CanvasImageSource; ancho: number; alto: number; soltar: () => void }> {
  // Respeta el giro que guarda la camara del movil
  if ('createImageBitmap' in window) {
    try {
      const mapa = await createImageBitmap(archivo, { imageOrientation: 'from-image' })
      return { fuente: mapa, ancho: mapa.width, alto: mapa.height, soltar: () => mapa.close() }
    } catch {
      // Formato que este navegador no abre asi: se prueba como imagen normal
    }
  }
  const url = URL.createObjectURL(archivo)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return { fuente: img, ancho: img.naturalWidth, alto: img.naturalHeight, soltar: () => URL.revokeObjectURL(url) }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}

export interface Medida {
  /** Lado mayor, en puntos */
  lado: number
  /** Recorta el centro para que quede cuadrada */
  cuadrada?: boolean
  /** Tope de peso, en bytes */
  maximo: number
}

/**
 * Deja la imagen en JPEG, en base64 y dentro del tope: primero baja la
 * calidad y, si no basta, el tamano. Falla si el archivo no es una imagen.
 */
export async function encoger(archivo: Blob, medidas: Medida[]): Promise<string[]> {
  const { fuente, ancho, alto, soltar } = await abrir(archivo)
  try {
    return medidas.map((m) => {
      const corte = m.cuadrada ? Math.min(ancho, alto) : null
      const [w, h] = corte ? [corte, corte] : [ancho, alto]
      let lado = Math.min(m.lado, Math.max(w, h))
      for (let intento = 0; ; intento++) {
        const escala = lado / Math.max(w, h)
        const lienzo = document.createElement('canvas')
        lienzo.width = Math.max(1, Math.round(w * escala))
        lienzo.height = Math.max(1, Math.round(h * escala))
        const ctx = lienzo.getContext('2d')
        if (!ctx) throw new Error('sin lienzo')
        ctx.drawImage(fuente, (ancho - w) / 2, (alto - h) / 2, w, h, 0, 0, lienzo.width, lienzo.height)
        for (const calidad of [0.8, 0.65, 0.5]) {
          const base64 = lienzo.toDataURL('image/jpeg', calidad).split(',')[1] ?? ''
          // Tres letras de base64 son dos bytes y pico
          if (base64 && base64.length * 0.75 <= m.maximo) return base64
        }
        if (intento > 4) throw new Error('no cabe')
        lado = Math.round(lado * 0.75)
      }
    })
  } finally {
    soltar()
  }
}

export const FOTO_PERFIL: Medida = { lado: 192, cuadrada: true, maximo: 55000 }
export const FOTO_MOMENTO: Medida = { lado: 1280, maximo: 300000 }
export const FOTO_MINI: Medida = { lado: 360, cuadrada: true, maximo: 36000 }
/** La de una publicacion del muro, que se ve grande: lo mas nitida que quepa en lo que admite el servidor por miniatura */
export const FOTO_MURO: Medida = { lado: 600, cuadrada: true, maximo: 39000 }
