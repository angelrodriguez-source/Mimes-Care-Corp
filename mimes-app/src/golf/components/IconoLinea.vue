<script setup lang="ts">
/** IconoLinea.vue — Iconos de linea propios de MimesGolf, todos sobre una rejilla de 24. */
const circulo = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`

const TRAZOS = {
  bandera: ['M7 21V3l11 4-11 4', 'M3 21c2.4-1.6 5.6-1.6 8 0'],
  copa: ['M8 4h8v5a4 4 0 0 1-8 0z', 'M8 6H5a3 3 0 0 0 3 4', 'M16 6h3a3 3 0 0 1-3 4', 'M12 13v4', 'M8.5 20h7', 'M9.5 17h5'],
  barras: ['M5 20v-8', 'M12 20V4', 'M19 20v-5'],
  grupo: [circulo(9, 8, 3), 'M3 20c0-3.3 2.7-5 6-5s6 1.7 6 5', 'M16 5.2a3 3 0 0 1 0 5.6', 'M17.5 15.2c2.1.5 3.5 2 3.5 4.8'],
  persona: [circulo(12, 8, 4), 'M4 21c0-4 3.6-6 8-6s8 2 8 6'],
  mas: ['M12 5v14', 'M5 12h14'],
  mensaje: ['M4 5h16v11h-9l-5 4v-4H4z'],
  campana: ['M6 17V11a6 6 0 0 1 12 0v6l2 2H4z', 'M10 21h4'],
  corazon: ['M12 20.5 4.6 13a4.6 4.6 0 0 1 6.5-6.5l.9.9.9-.9A4.6 4.6 0 0 1 19.4 13z'],
  pausa: ['M9 5v14', 'M15 5v14'],
  reanudar: ['M8 5l11 7-11 7z'],
  menos: ['M5 12h14'],
  atras: ['M15 5l-7 7 7 7'],
  adelante: ['M9 5l7 7-7 7'],
  abajo: ['M5 9l7 7 7-7'],
  hecho: ['M5 12.5l4.5 4.5L19 7.5'],
  cerrar: ['M6 6l12 12', 'M18 6L6 18'],
  ajustes: ['M4 7h10', 'M18 7h2', 'M4 17h2', 'M10 17h10', circulo(16, 7, 2), circulo(8, 17, 2)],
  ubicacion: ['M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z', circulo(12, 10, 2.5)],
  compartir: ['M12 15V4', 'M8 8l4-4 4 4', 'M5 13v6h14v-6'],
  deshacer: ['M9 7l-4 4 4 4', 'M5 11h9a5 5 0 0 1 0 10h-3'],
  escudo: ['M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z', 'M9 12l2 2 4-4'],
  reloj: [circulo(12, 12, 9), 'M12 7v5l3 2'],
  info: [circulo(12, 12, 9), 'M12 11v5', 'M12 8h.01'],
  lapiz: ['M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z'],
  papelera: ['M5 7h14', 'M10 7V4h4v3', 'M7 7l1 13h8l1-13'],
  rayo: ['M13 3L5 13h6l-1 8 8-10h-6z'],
  mapa: ['M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z', 'M9 4v14', 'M15 6v14'],
  cuentas: ['M4 8h13', 'M14 5l3 3-3 3', 'M20 16H7', 'M10 13l-3 3 3 3'],
  dados: ['M5 5h14v14H5z', 'M9 9h.01', 'M15 15h.01', 'M15 9h.01', 'M9 15h.01', 'M12 12h.01'],
  ojo: ['M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z', circulo(12, 12, 2.5)],
  ciego: ['M4 4l16 16', 'M9.5 6.4A8.6 8.6 0 0 1 12 6c5.5 0 9 6 9 6a15 15 0 0 1-2.6 3.2', 'M6.2 8.3A15 15 0 0 0 3 12s3.5 6 9 6c1 0 2-.2 2.8-.5'],
  tarjeta: ['M5 3h14v18H5z', 'M5 8h14', 'M5 13h14', 'M11 8v13'],
  bola: [circulo(12, 12, 8), 'M10 9h.01', 'M14 9h.01', 'M12 12h.01'],
  estrella: ['M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z'],
  nube: ['M7 18a4 4 0 0 1-.6-8A5.5 5.5 0 0 1 17 9.5a4.2 4.2 0 0 1 .5 8.5z'],
  camara: ['M4 8h3l1.5-2.5h7L17 8h3v11H4z', circulo(12, 13, 3.5)],
  fotos: ['M4 6h16v12H4z', 'M4 15l4.5-4.5 4 4 2.5-2.5 5 5', 'M15.5 9.5h.01'],
  medalla: [circulo(12, 15, 5), 'M9 10.5L6.5 3h4l1.5 4 1.5-4h4L15 10.5', 'M12 13.2v3.6'],
  diana: [circulo(12, 12, 9), circulo(12, 12, 5), 'M12 12h.01'],
  salir: ['M14 4h5v16h-5', 'M10 8l-4 4 4 4', 'M6 12h9'],
} as const

export type NombreIcono = keyof typeof TRAZOS

withDefaults(defineProps<{ nombre: NombreIcono; lado?: number }>(), { lado: 24 })
</script>

<template>
  <svg
    class="icono" :width="lado" :height="lado" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
  >
    <path v-for="(d, i) in TRAZOS[nombre]" :key="i" :d="d" />
  </svg>
</template>

<style scoped>
.icono { flex: none; display: block; }
</style>
