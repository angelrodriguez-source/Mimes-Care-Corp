/**
 * modo.ts — El recorrido de ejemplo: la app de verdad con una peña inventada.
 *
 * En el ejemplo nada sale del movil ni toca lo guardado de verdad: los
 * almacenes escriben en el de la pestaña (`almacen`), que se borra al
 * cerrarla, y el servicio contesta un servidor de mentira
 * (`servidorFalso.ts`). El modo se decide al arrancar y no cambia: entrar o
 * salir recarga la app, y asi ningun almacen mezcla lo real con lo inventado.
 */
const CLAVE = 'mimesgolf-ejemplo'
const PREFIJO = 'mimesgolf-'

function leerPaso(): number | null {
  try {
    const guardado = sessionStorage.getItem(CLAVE)
    return guardado === null ? null : Number(guardado) || 0
  } catch {
    return null
  }
}
const pasoAlArrancar = leerPaso()

export const EN_EJEMPLO = pasoAlArrancar !== null
const sitio = () => (EN_EJEMPLO ? sessionStorage : localStorage)
/** Donde guardan los almacenes de golf lo del movil: en el ejemplo, en la pestaña */
export const almacen: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = {
  getItem: clave => sitio().getItem(clave),
  setItem: (clave, valor) => sitio().setItem(clave, valor),
  removeItem: clave => sitio().removeItem(clave),
}
/** Paso del recorrido en el que se quedo, para seguir tras recargar */
export const PASO_GUARDADO = pasoAlArrancar ?? 0
export const recordarPaso = (paso: number) => sessionStorage.setItem(CLAVE, String(paso))

function vaciarPestana() {
  for (const clave of Object.keys(sessionStorage)) if (clave.startsWith(PREFIJO)) sessionStorage.removeItem(clave)
}

/** Sin pasar por el router: la app que hay ahora no debe reaccionar al cambio de modo */
function recargarEn(ruta: string) {
  history.replaceState(null, '', ruta)
  location.reload()
}

/** Prepara la peña de ejemplo y abre la app con ella */
export async function entrarEnEjemplo() {
  vaciarPestana()
  const { sembrar } = await import('./ejemplo')
  await sembrar()
  recordarPaso(0)
  recargarEn('#/golf')
}

/** Borra el ejemplo y vuelve a la app de verdad */
export async function salirDeEjemplo() {
  vaciarPestana()
  const { limpiar } = await import('./servidorFalso')
  await limpiar()
  recargarEn('#/')
}
