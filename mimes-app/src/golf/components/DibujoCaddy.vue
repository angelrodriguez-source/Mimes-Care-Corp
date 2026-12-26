<script setup lang="ts">
/**
 * DibujoCaddy.vue — La cara del caddy virtual. Es un dibujo provisional: cuando
 * haya el definitivo, se cambia aqui y sale en el boton y en su hoja.
 */
defineProps<{ lado?: number }>()
</script>

<template>
  <svg :width="lado ?? 60" :height="lado ?? 60" viewBox="0 0 60 60" aria-hidden="true">
    <circle cx="30" cy="30" r="30" fill="#0d4a33" />
    <!-- Hombros y polo -->
    <path d="M9 60c1-11 9-17 21-17s20 6 21 17z" fill="#f3f5ee" />
    <path d="M24 43.5l6 7 6-7" fill="none" stroke="#0d4a33" stroke-width="2" stroke-linejoin="round" />
    <!-- Cara -->
    <circle cx="30" cy="29" r="12.5" fill="#f2c9a0" />
    <circle cx="25.5" cy="30" r="1.6" fill="#12261d" />
    <circle cx="34.5" cy="30" r="1.6" fill="#12261d" />
    <path d="M25 35.5c3 2.6 7 2.6 10 0" fill="none" stroke="#12261d" stroke-width="1.8" stroke-linecap="round" />
    <!-- Gorra -->
    <path d="M17.5 25.5c0-8 5.5-13 12.5-13s12.5 5 12.5 13z" fill="#ff5a36" />
    <path d="M17 25.5h31.5c1.6 0 2.5 1 2.5 2.2H17z" fill="#d94320" />
    <circle cx="30" cy="12.6" r="1.7" fill="#d94320" />
  </svg>
</template>
