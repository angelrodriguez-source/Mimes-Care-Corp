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
    <output :class="{ vacio: valor === null }" @click="valor === null && sumar(0)">{{ valor ?? (propuesto ? inicial : '–') }}</output>
    <button type="button" :aria-label="`Uno más: ${nombre}`" @click="sumar(1)">+</button>
  </div>
</template>

<style scoped>
.contador { display: inline-flex; align-items: center; }
button {
  width: 48px;
  height: 48px;
  border: 1.5px solid #8ba193;
  border-radius: 12px;
  background: #fff;
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
  touch-action: manipulation;
}
button:active { background: #e0ebe0; }
output { min-width: 46px; text-align: center; font-family: var(--g-titular); font-size: 28px; line-height: 1; }
.vacio { color: #8ba193; }
.grande button { width: 60px; height: 60px; font-size: 32px; }
.grande output { min-width: 62px; font-size: 46px; }
</style>
