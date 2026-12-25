<script setup lang="ts">
/**
 * PlanoHoyo.vue — Un hoyo visto desde arriba, como en una libreta de campo.
 * Decorativo: par 4 inventado, con dos golpes y sus metros.
 */
const ARBOLES = [
  [20, 232, 16], [46, 254, 12], [16, 276, 19], [44, 300, 14], [18, 330, 17], [40, 362, 15], [12, 388, 18],
  [376, 34, 17], [366, 172, 15], [382, 200, 18], [244, 26, 13], [222, 46, 11],
  [196, 392, 13], [226, 378, 16], [380, 372, 18], [352, 390, 14],
] as const

// Dogleg a la derecha, de la salida al green
const CALLE =
  'M78 346 C78 300 112 262 158 240 C206 218 246 200 262 142 L336 146 ' +
  'C336 214 300 262 246 286 C196 308 152 312 142 350 Z'
</script>

<template>
  <svg class="plano" viewBox="0 0 390 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <clipPath id="recorte-calle"><path :d="CALLE" /></clipPath>
    </defs>

    <rect width="390" height="400" fill="#0d4a33" />

    <!-- Calle con las franjas del cortacesped -->
    <path :d="CALLE" fill="#2f8a4e" />
    <g clip-path="url(#recorte-calle)" fill="#3a9a59">
      <rect v-for="i in 9" :key="i" :x="10 + i * 42" y="60" width="21" height="380" transform="rotate(24 200 240)" />
    </g>

    <!-- Agua, bunkers y green -->
    <path d="M276 300 C300 282 344 286 350 312 C356 340 322 358 292 352 C262 346 254 318 276 300Z" fill="#3b8fb5" />
    <path d="M346 116 C362 110 374 122 370 138 C366 152 348 152 344 138 C341 128 340 120 346 116Z" fill="#ecd9a0" />
    <path d="M176 192 C192 184 206 194 202 206 C196 218 174 218 169 206 C167 199 170 195 176 192Z" fill="#ecd9a0" />
    <ellipse cx="300" cy="112" rx="50" ry="38" fill="#5cb565" />
    <ellipse cx="300" cy="112" rx="40" ry="29" fill="#9bd67f" />

    <!-- Salida -->
    <rect x="90" y="358" width="40" height="24" rx="5" fill="#5cb565" />
    <circle cx="97" cy="364" r="2.5" fill="#ffd23f" />
    <circle cx="123" cy="364" r="2.5" fill="#ffd23f" />

    <g fill="#0a3b29">
      <circle v-for="([x, y, r], i) in ARBOLES" :key="i" :cx="x" :cy="y" :r="r" />
    </g>

    <!-- Dos golpes -->
    <g fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round">
      <path d="M110 368 Q124 278 246 242" pathLength="100" class="golpe" />
      <path d="M246 242 Q310 196 306 118" pathLength="100" class="golpe segundo" />
    </g>
    <circle cx="246" cy="242" r="5" fill="#fff" />
    <g class="metros" text-anchor="middle">
      <text x="178" y="296">214</text>
      <text x="322" y="206">136</text>
    </g>

    <!-- Bandera -->
    <path d="M306 116V48" stroke="#fff" stroke-width="3" stroke-linecap="round" />
    <path d="M308 48 L344 61 L308 75Z" fill="#ff5a36" />
    <circle cx="306" cy="117" r="3.4" fill="#0a3b29" />
  </svg>
</template>

<style scoped>
.plano { display: block; width: 100%; height: 100%; }

.metros text {
  fill: #fff;
  font: 700 20px 'Barlow Condensed', 'Arial Narrow', sans-serif;
  paint-order: stroke;
  stroke: #1d6b3d;
  stroke-width: 5px;
  stroke-linejoin: round;
}

.golpe {
  stroke-dasharray: 100;
  animation: volar 1s ease-out both;
}
.golpe.segundo { animation-delay: 0.9s; animation-duration: 0.7s; }

@keyframes volar {
  from { stroke-dashoffset: 100; opacity: 0; }
  1% { opacity: 1; }
  to { stroke-dashoffset: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .golpe { animation: none; }
}
</style>
