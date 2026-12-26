<script setup lang="ts">
/** ContadorGolpes.vue — Numero con − y + para dedos. Vacio, el primer toque pone `inicial`. */
const props = withDefaults(defineProps<{
  nombre: string
  inicial?: number
  min?: number
  max?: number
  grande?: boolean
  /** Vacio se ve `inicial` en gris y los botones ya cuentan desde ahi */
  propuesto?: boolean
}>(), { inicial: 0, min: 0, max: 20 })
const valor = defineModel<number | null>({ required: true })

function sumar(paso: number) {
  const desde = valor.value ?? (props.propuesto ? props.inicial : null)
  valor.value = desde === null ? props.inicial : Math.min(props.max, Math.max(props.min, desde + paso))
}
</script>

<template>
  <div class="contador" :class="{ grande }" role="group" :aria-label="nombre">
    <button type="button" :aria-label="`Uno menos: ${nombre}`" @click="sumar(-1)">−</button>
    <!-- El numero va con clave: al cambiar entra de nuevo y da su saltito -->
    <output :class="{ vacio: valor === null }" @click="valor === null && sumar(0)"><span :key="valor ?? -1">{{ valor ?? (propuesto ? inicial : '–') }}</span></output>
    <button type="button" :aria-label="`Uno más: ${nombre}`" @click="sumar(1)">+</button>
  </div>
</template>

<style scoped>
.contador { display: inline-flex; align-items: center; }
button {
  width: 48px;
  height: 48px;
  /* Es lo que mas se toca: gordo, con canto, y se hunde */
  margin-bottom: 3px;
  border: var(--g-grosor) solid var(--g-trazo);
  border-radius: 14px;
  background: var(--g-tarjeta);
  box-shadow: 0 3px 0 var(--g-trazo);
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 0.07s ease-out, box-shadow 0.07s ease-out;
}
button:active { background: var(--g-rocio); transform: translateY(3px); box-shadow: 0 0 0 var(--g-trazo); }
output { min-width: 46px; text-align: center; font-family: var(--g-titular); font-size: 28px; line-height: 1; }
output span { display: inline-block; animation: saltar 0.22s cubic-bezier(0.3, 1.8, 0.5, 1); }
@keyframes saltar { from { scale: 0.7; } }
.vacio { color: var(--g-apagado); }
.grande button { width: 60px; height: 60px; font-size: 32px; }
.grande output { min-width: 62px; font-size: 46px; }
</style>
