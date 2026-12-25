/** Espera a una promesa como mucho `ms`; si no llega (o falla), devuelve `siNo`. */
export function conLimite<T>(promesa: Promise<T>, ms: number, siNo: T): Promise<T> {
  let reloj: ReturnType<typeof setTimeout>
  const limite = new Promise<T>(resolver => { reloj = setTimeout(() => resolver(siNo), ms) })
  return Promise.race([promesa.catch(() => siNo), limite]).finally(() => clearTimeout(reloj))
}
