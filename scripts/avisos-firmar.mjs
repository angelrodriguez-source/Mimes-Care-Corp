#!/usr/bin/env node
/**
 * avisos-firmar.mjs — Deja en la base de datos las firmas con las que se
 * envian los avisos (notificaciones push) de MimesGolf.
 *
 * Cada llamada a un servicio de avisos (el de Google, el de Apple...) va
 * firmada con una clave nuestra (VAPID). La base de datos no sabe firmar,
 * asi que este trabajo deja firmas ya hechas, que valen unas horas, y la
 * base de datos las usa mientras no caduquen. Lo lanza
 * .github/workflows/avisos.yml cada pocas horas y tras cada publicacion.
 *
 * La primera vez crea el par de claves y lo guarda en la base de datos:
 * la clave privada no sale de ahi ni se escribe nunca en el registro.
 *
 * Uso:  SUPABASE_DB_URL='postgresql://...' node scripts/avisos-firmar.mjs
 */
import { execFileSync } from 'node:child_process'
import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto'

const DB = process.env.SUPABASE_DB_URL
if (!DB) {
  console.error('ERROR: define la variable SUPABASE_DB_URL')
  process.exit(1)
}

/** Lo que vale cada firma. El maximo que admiten los servicios es 24 h */
const HORAS = 20
/** A quien escribir si nuestros avisos dan guerra: lo piden los servicios. La web, no un correo */
const CONTACTO = process.env.AVISOS_CONTACTO || 'https://angelrodriguez-source.github.io/Mimes-Care-Corp/'

function sql(consulta, entrada) {
  try {
    return execFileSync('psql', [DB, '-qAtX', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=terse', ...(entrada === undefined ? ['-c', consulta] : ['-f', '-'])],
      { input: entrada, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] }).trim()
  } catch (e) {
    // El error de Node lleva la orden entera, con la cadena de conexion: no se imprime
    console.error(`ERROR: psql ha fallado (codigo ${e.status ?? '?'})`)
    process.exit(1)
  }
}
const lit = texto => `'${String(texto).replace(/'/g, "''")}'`
const b64 = dato => Buffer.from(dato).toString('base64url')

if (sql("SELECT to_regclass('public.golf_avisos_claves') IS NOT NULL") !== 't') {
  console.log('La base de datos aun no tiene los avisos: nada que firmar.')
  process.exit(0)
}

// ---------- El par de claves: se crea una vez ----------
let privada = sql('SELECT privada FROM public.golf_avisos_claves')
if (!privada) {
  const par = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const jwk = par.privateKey.export({ format: 'jwk' })
  // La publica, como la quiere el navegador: el punto de la curva sin comprimir
  const publica = b64(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]))
  sql(null, `INSERT INTO public.golf_avisos_claves (publica, privada) VALUES (${lit(publica)}, ${lit(JSON.stringify(jwk))}) ON CONFLICT DO NOTHING;`)
  privada = sql('SELECT privada FROM public.golf_avisos_claves')
  console.log('Par de claves creado.')
}
const clave = createPrivateKey({ key: JSON.parse(privada), format: 'jwk' })

// ---------- Una firma por servicio ----------
const origenes = sql('SELECT public.golf_avisos_origenes()').split('\n').filter(o => /^https:\/\/[a-z0-9.-]+$/.test(o))
const caduca = Math.floor(Date.now() / 1000) + HORAS * 3600
const filas = origenes.map((origen) => {
  const datos = `${b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${b64(JSON.stringify({ aud: origen, exp: caduca, sub: CONTACTO }))}`
  const firma = sign('sha256', Buffer.from(datos), { key: clave, dsaEncoding: 'ieee-p1363' })
  return `(${lit(origen)}, ${lit(`${datos}.${b64(firma)}`)}, to_timestamp(${caduca}))`
})
sql(null, `INSERT INTO public.golf_avisos_firmas (origen, token, caduca) VALUES ${filas.join(', ')}
  ON CONFLICT (origen) DO UPDATE SET token = EXCLUDED.token, caduca = EXCLUDED.caduca;`)
console.log(`Firmas renovadas para ${origenes.length} servicios, validas ${HORAS} horas.`)

// ---------- Limpieza y resumen (sin datos de nadie) ----------
console.log('Estado:', sql('SELECT public.golf_avisos_limpiar()'))
