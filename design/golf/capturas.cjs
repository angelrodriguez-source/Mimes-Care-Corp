// capturas.cjs — Fotografia las pantallas de MimesGolf en el modo de ejemplo (sin red ni base de datos).
// Uso: (cd mimes-app && npm run build && npx vite preview --port 4173 --strictPort) y, aparte,
//   SALIDA=/ruta/claro node design/golf/capturas.cjs               -> en modo claro
//   SALIDA=/ruta/oscuro TEMA=oscuro node design/golf/capturas.cjs  -> en modo oscuro
// Necesita Playwright con su Chromium. Sirve para repasar las pantallas en los dos modos al
// cambiar el aspecto, y para comparar antes y despues.
const { chromium, devices } = require('playwright'); const fs = require('fs')
const BASE = 'http://localhost:4173/Mimes-Care-Corp/'; const TEMA = process.env.TEMA || 'claro'; const OUT = process.env.SALIDA; if (!OUT) throw new Error('Falta SALIDA: la carpeta donde dejar las capturas')
;(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true })
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES' })
  await ctx.route('**/*.supabase.co/**', r => r.abort())
  await ctx.addInitScript(tema => localStorage.setItem('mimesgolf-tema', tema), TEMA)
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('dialog', d => d.accept())
  const css = 'aside.guia, .anillo, .velo-guia { display: none !important; } html { --g-guia-abajo: 0px !important; --g-guia-arriba: 0px !important; }'
  const vestir = () => p.addStyleTag({ content: css })
  const shot = async (n, entera = true) => { await vestir(); if (!entera) await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: entera }); console.log('  ' + n) }
  const nav = async t => { await p.getByRole('navigation', { name: 'MimesGolf' }).getByRole('link', { name: t }).click(); await p.waitForTimeout(500) }
  await p.goto(BASE); await p.getByRole('heading', { name: /Mimes/ }).waitFor(); await shot('00-portada', false)
  await p.goto(BASE + '#/guia'); await p.getByRole('button', { name: /Empezar el recorrido/ }).waitFor(); await shot('00b-guia')
  await p.getByRole('button', { name: /Empezar el recorrido/ }).click(); await p.getByText('Hola, Ana').waitFor(); await vestir()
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
  // Las hojas de abajo y las pantallas de segundo nivel
  await paso('hojas', async () => {
    await p.goto(BASE + '#/golf'); await nav('Peña'); await p.locator('button.flotante.mas').click(); await p.locator('dialog.hoja[open]').waitFor(); await shot('16-hoja-anadir', false); await p.keyboard.press('Escape')
    await p.locator('.socios .acciones button').first().click(); await p.locator('dialog.hoja[open]').waitFor(); await shot('17-hoja-jugador', false); await p.keyboard.press('Escape')
  })
  await paso('campo', async () => { await nav('Campos'); await p.locator('main a[href*="campo"]').first().click(); await p.waitForTimeout(600); await shot('18-campo') })
  await paso('frases', async () => { await p.goto(BASE + '#/golf/frases'); await p.waitForTimeout(600); await shot('19-frases') })
  await paso('admin', async () => { await p.goto(BASE + '#/golf/admin'); await p.waitForTimeout(600); await shot('20-admin') })
  await b.close()
})()
