// capturas.cjs — Fotografia las pantallas de MimesGolf en el modo de ejemplo (sin red ni base de datos).
// Uso: (cd mimes-app && npm run build && npx vite preview --port 4173 --strictPort) y, aparte,
//   SALIDA=/ruta/antes node design/golf/capturas.cjs          -> la app tal cual
//   SALIDA=/ruta/despues VIVO=1 node design/golf/capturas.cjs -> con el boceto estilo-vivo.css encima
// Necesita Playwright con su Chromium. Sirve para comparar antes y despues al cambiar el aspecto.
const { chromium, devices } = require('playwright'); const fs = require('fs')
const BASE = 'http://localhost:4173/Mimes-Care-Corp/'; const VIVO = !!process.env.VIVO; const OUT = process.env.SALIDA; if (!OUT) throw new Error('Falta SALIDA: la carpeta donde dejar las capturas')
const DIST = __dirname + '/../../mimes-app/dist/assets/'; const de = re => 'assets/' + fs.readdirSync(DIST).find(f => re.test(f))
;(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true })
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES' })
  await ctx.route('**/*.supabase.co/**', r => r.abort())
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('dialog', d => d.accept())
  let css = 'aside.guia, .anillo, .velo-guia { display: none !important; } html { --g-guia-abajo: 0px !important; --g-guia-arriba: 0px !important; }'
  if (VIVO) css += fs.readFileSync(__dirname + '/estilo-vivo.css', 'utf8').replace('__BALOO__', BASE + de(/^baloo-2-latin-700/)).replace('__DIBUJO_INICIO__', BASE + de(/^inicio-.*webp$/))
  const vestir = () => p.addStyleTag({ content: css })
  const shot = async (n, entera = true) => { await vestir(); if (!entera) await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: entera }); console.log('  ' + n) }
  const nav = async t => { await p.getByRole('navigation', { name: 'MimesGolf' }).getByRole('link', { name: t }).click(); await p.waitForTimeout(500) }
  await p.goto(BASE + '#/guia'); await p.getByRole('button', { name: /Empezar el recorrido/ }).click(); await p.getByText('Hola, Ana').waitFor(); await vestir()
  const paso = async (n, f) => { try { await f() } catch (e) { console.log('  (sin ' + n + ': ' + e.message.split('\n')[0].slice(0, 90) + ')') } }
  await shot('01-inicio'); await shot('01b-inicio-pantalla', false)
  await paso('partida', async () => {
    await p.locator('a.en-juego').first().click(); await p.getByRole('button', { name: 'Confirmar hoyo' }).waitFor(); await shot('02-partida-apuntar'); await shot('02b-partida-pantalla', false)
    for (const [i, t] of ['Marcador', 'Tarjeta', 'Fotos', 'Más'].entries()) { await p.locator('.g-pestanas button', { hasText: t }).click(); await shot(`0${3 + i}-partida-${t.toLowerCase().replace('á', 'a')}`) }
    await p.locator('.g-pestanas button', { hasText: 'Apuntar' }).click(); await p.getByRole('button', { name: 'Caddy' }).click(); await p.getByRole('heading', { name: 'Caddy' }).waitFor(); await shot('07-caddy', false)
    await p.keyboard.press('Escape'); await p.goBack()
  })
  await paso('nueva', async () => { await p.goto(BASE + '#/golf/nueva'); await p.waitForTimeout(600); await shot('08-nueva-partida') })
  await p.goto(BASE + '#/golf'); await p.getByText('Hola, Ana').waitFor()
  for (const [n, t] of [['09-campos', 'Campos'], ['10-ligas', 'Ligas'], ['12-estadisticas', 'Estadísticas'], ['13-pena', 'Peña'], ['15-yo', 'Yo']]) await paso(n, async () => { await nav(t); await shot(n) })
  await paso('retos', async () => { await nav('Ligas'); await p.getByRole('button', { name: 'Retos' }).click(); await p.waitForTimeout(400); await shot('11-retos') })
  await paso('mensajes', async () => { await nav('Peña'); await p.locator('.hilos a').first().click(); await p.waitForTimeout(500); await shot('14-chat', false) })
  await b.close()
})()
