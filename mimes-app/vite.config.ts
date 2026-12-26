import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

/**
 * Genera dist/sw.js a partir de sw/sw.js con la version del build y la
 * lista de archivos que MimesGolf necesita para abrirse sin cobertura:
 * el arranque, todo lo de src/golf/ y sus fuentes. Mimes no se precarga.
 */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    writeBundle(opciones, bundle) {
      const archivos = new Set<string>()
      const anadir = (nombre: string) => {
        const chunk = bundle[nombre]
        if (!chunk || archivos.has(nombre)) return
        archivos.add(nombre)
        if (chunk.type !== 'chunk') return
        chunk.imports.forEach(anadir)
        chunk.viteMetadata?.importedCss.forEach(anadir)
        // Los dibujos (barra, caddy): sin cobertura tambien tienen que salir
        chunk.viteMetadata?.importedAssets.forEach(nombre => { if (nombre.endsWith('.webp')) anadir(nombre) })
      }
      for (const [nombre, chunk] of Object.entries(bundle)) {
        const esGolf = chunk.type === 'chunk' && chunk.moduleIds.some(id => id.includes('/src/golf/'))
        if (esGolf || (chunk.type === 'chunk' && chunk.isEntry)) anadir(nombre)
        if (/(barlow|baloo-2-latin-700).*\.woff2$/.test(nombre)) anadir(nombre)
      }

      const version = createHash('sha256').update(Object.keys(bundle).sort().join()).digest('hex').slice(0, 10)
      const precache = ['./', './manifest.webmanifest', './icon-192.png', './icon-mimes.svg', ...[...archivos].sort()]
      const plantilla = readFileSync(fileURLToPath(new URL('./sw/sw.js', import.meta.url)), 'utf8')
      writeFileSync(
        join(opciones.dir!, 'sw.js'),
        plantilla.replace("'mimes-__VERSION__'", `'mimes-${version}'`).replace('= __PRECACHE__', `= ${JSON.stringify(precache)}`),
      )
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // base: ruta donde se sirve la app en producción.
  // GitHub Pages publica en https://usuario.github.io/Mimes-Care-Corp/
  base: '/Mimes-Care-Corp/',
  plugins: [
    vue(),
    vueDevTools(),
    serviceWorker(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
  },
  server: {
    // host: true hace que Vite escuche en 0.0.0.0 (todas las interfaces de red)
    // en vez de solo localhost (127.0.0.1).
    // Esto permite que otros dispositivos en tu misma red WiFi accedan al servidor.
    host: true,
  },
})
