<script setup lang="ts">
/**
 * GuiaView.vue — Como se usa MimesGolf: un recorrido de ejemplo, pantalla a
 * pantalla, con capturas reales y cada cosa señalada con su numero.
 * Es publica: sirve tambien para quien aun no ha entrado.
 */
import { computed } from 'vue'
import { AVISOS, CAPITULOS, CAPTURA, marcasDe } from '../guia/contenido'
import { useGolfStore } from '../stores/golfStore'
import IconoLinea from '../components/IconoLinea.vue'
import '../golf.css'

const golf = useGolfStore()
const vuelta = computed(() => (golf.identidad ? { name: 'golf-inicio' } : { name: 'portada' }))
const captura = (imagen: string) => `${import.meta.env.BASE_URL}guia/${imagen}.webp`
const dosCifras = (n: number) => String(n).padStart(2, '0')

// Con el router en modo hash no hay anclas: se va al capitulo a mano
function ir(id: string) {
  const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(`guia-${id}`)?.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' })
}
</script>

<template>
  <div class="guia">
    <header class="cubierta">
      <RouterLink :to="vuelta" class="marca"><IconoLinea nombre="atras" :lado="20" /> MimesGolf</RouterLink>
      <h1>Cómo se usa</h1>
      <p class="lema">Un recorrido de ejemplo por toda la app: Ana, Luis, Eva y Primo juegan 18 hoyos en el Campo de Prueba. Todas las pantallas son las de verdad.</p>
      <p class="leyenda"><span class="marca-n" aria-hidden="true">1</span> Cada número de una pantalla se explica a su lado.</p>
    </header>

    <main class="cuerpo">
      <nav class="g-tarjeta indice" aria-label="Capítulos">
        <h2 class="g-rotulo">Capítulos</h2>
        <ol>
          <li v-for="(c, i) in CAPITULOS" :key="c.id">
            <button type="button" @click="ir(c.id)"><b>{{ dosCifras(i + 1) }}</b>{{ c.titulo }}</button>
          </li>
          <li><button type="button" @click="ir('avisos')"><b><IconoLinea nombre="info" :lado="18" /></b>Lo que conviene saber</button></li>
        </ol>
      </nav>

      <section v-for="(c, i) in CAPITULOS" :id="`guia-${c.id}`" :key="c.id" class="capitulo">
        <p class="numero" aria-hidden="true">{{ dosCifras(i + 1) }}</p>
        <h2>{{ c.titulo }}</h2>
        <p class="entrada">{{ c.entrada }}</p>

        <article v-for="p in c.pasos" :key="p.imagen" class="paso">
          <figure class="movil">
            <img :src="captura(p.imagen)" :alt="`Pantalla de la app: ${p.titulo}`" :width="CAPTURA.ancho" :height="CAPTURA.alto" loading="lazy" decoding="async" />
            <span v-for="m in marcasDe(p.imagen)" :key="m.n" class="marca-n sobre" :style="{ left: `${m.x}%`, top: `${m.y}%` }" aria-hidden="true">{{ m.n }}</span>
          </figure>
          <div class="explica">
            <h3>{{ p.titulo }}</h3>
            <p>{{ p.texto }}</p>
            <ol v-if="p.marcas" class="marcas">
              <li v-for="(texto, n) in p.marcas" :key="n"><span class="marca-n" aria-hidden="true">{{ n + 1 }}</span><span>{{ texto }}</span></li>
            </ol>
            <p v-if="p.truco" class="truco"><IconoLinea nombre="rayo" :lado="18" /><span>{{ p.truco }}</span></p>
          </div>
        </article>
      </section>

      <section id="guia-avisos" class="capitulo">
        <p class="numero" aria-hidden="true"><IconoLinea nombre="info" :lado="26" /></p>
        <h2>Lo que conviene saber</h2>
        <ul class="g-tarjeta avisos">
          <li v-for="a in AVISOS" :key="a.titulo"><strong>{{ a.titulo }}</strong>{{ a.texto }}</li>
        </ul>
      </section>

      <footer class="fin">
        <RouterLink :to="vuelta" class="g-boton ancho"><IconoLinea nombre="bandera" /> {{ golf.identidad ? 'Volver a la app' : 'Ir a la portada' }}</RouterLink>
        <button type="button" class="g-enlace" @click="ir('entrar')">Volver arriba</button>
      </footer>
    </main>
  </div>
</template>

<style scoped>
.guia { min-height: 100dvh; background: var(--g-papel); }

.cubierta { padding: calc(14px + env(safe-area-inset-top)) 20px 26px; background: linear-gradient(165deg, #17573d, var(--g-bosque) 55%, #0a3324); color: #fff; }
.cubierta > * { max-width: 760px; margin-inline: auto; }
.marca { display: flex; align-items: center; gap: 6px; min-height: 44px; color: #cfe6d8; font-weight: 600; text-decoration: none; }
h1 { margin-top: 18px; font-family: var(--g-titular); font-size: clamp(58px, 17vw, 88px); font-weight: 700; line-height: 0.86; letter-spacing: -0.01em; }
.lema { margin-top: 16px; color: #e3f0e8; font-size: 19px; line-height: 1.4; text-wrap: pretty; }
.leyenda { display: flex; align-items: center; gap: 10px; margin-top: 16px; color: #cfe6d8; font-size: 16px; }

.cuerpo { max-width: 800px; margin: 0 auto; padding: 18px 16px calc(32px + env(safe-area-inset-bottom)); }

/* El numero que une la captura con su explicacion */
.marca-n {
  flex: none; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%;
  background: var(--g-bandera); color: #fff; font-size: 15px; font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums;
}
.marca-n.sobre { position: absolute; transform: translate(-50%, -50%); box-shadow: 0 0 0 2.5px #fff, 0 3px 8px rgb(0 0 0 / 35%); }

.indice { padding: 16px; }
.indice .g-rotulo { margin-top: 0; }
.indice ol { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 0 14px; margin-top: 6px; list-style: none; }
.indice button {
  display: flex; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 4px 2px; border: 0; border-bottom: 1px solid var(--g-linea);
  background: none; color: var(--g-tinta); font: inherit; font-size: 17px; font-weight: 600; text-align: left; cursor: pointer;
}
.indice b { display: grid; place-items: center; width: 30px; color: var(--g-bandera); font-family: var(--g-titular); font-size: 22px; }

.capitulo { margin-top: 44px; scroll-margin-top: 12px; }
.numero { display: flex; align-items: center; gap: 10px; color: var(--g-bandera); font-family: var(--g-titular); font-size: 30px; font-weight: 700; line-height: 1; }
.numero::after { content: ''; flex: 1; height: 2px; background: var(--g-linea); }
.capitulo h2 { margin-top: 8px; font-family: var(--g-titular); font-size: clamp(38px, 10vw, 50px); font-weight: 700; line-height: 0.95; }
.entrada { margin-top: 10px; color: var(--g-tinta-suave); font-size: 19px; line-height: 1.4; text-wrap: pretty; }

.paso { display: grid; gap: 18px; margin-top: 26px; }
.movil {
  position: relative; justify-self: center; width: min(100%, 300px); border: 7px solid #10241b; border-radius: 30px;
  background: #10241b; box-shadow: 0 18px 36px -18px rgb(16 36 27 / 55%);
}
.movil img { display: block; width: 100%; height: auto; border-radius: 23px; background: var(--g-papel); }

.explica h3 { font-size: 23px; font-weight: 700; line-height: 1.2; }
.explica > p { margin-top: 6px; font-size: 17px; line-height: 1.45; }
.marcas { display: grid; gap: 12px; margin-top: 14px; list-style: none; }
.marcas li { display: flex; align-items: flex-start; gap: 12px; font-size: 17px; line-height: 1.4; }
.marcas .marca-n { margin-top: -1px; }
.explica .truco { display: flex; gap: 10px; margin-top: 16px; padding: 12px 14px; border-radius: 12px; background: var(--g-rocio); color: var(--g-bosque); font-size: 16px; }
.truco svg { flex: none; margin-top: 2px; }

.avisos { display: grid; margin-top: 16px; padding: 4px 16px; list-style: none; }
.avisos li { padding: 14px 0; font-size: 17px; line-height: 1.4; }
.avisos li + li { border-top: 1px solid var(--g-linea); }
.avisos strong { display: block; }

.fin { display: grid; justify-items: center; gap: 14px; margin-top: 44px; }
.fin .g-boton { text-decoration: none; }

@media (width >= 700px) {
  .paso { grid-template-columns: 300px 1fr; gap: 32px; align-items: start; }
  .explica { padding-top: 14px; }
}
</style>
