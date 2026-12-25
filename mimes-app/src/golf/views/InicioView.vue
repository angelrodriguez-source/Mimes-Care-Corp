<script setup lang="ts">
/** InicioView.vue — Primera pantalla tras entrar. */
import { useUserStore } from '../../stores/userStore'
import { useGolfStore } from '../stores/golfStore'

const userStore = useUserStore()
const golf = useGolfStore()
</script>

<template>
  <h1 class="g-titulo">Hola, {{ golf.identidad?.apodo }}</h1>

  <section class="vacio">
    <h2>Todavía no hay partidas</h2>
    <p>Apuntar una partida hoyo a hoyo es lo siguiente que llega. De momento puedes ver quién está en el grupo.</p>
    <RouterLink :to="{ name: 'golf-jugadores' }" class="g-boton">Ver jugadores</RouterLink>
  </section>

  <button class="g-enlace salir" @click="userStore.signOut()">Cerrar sesión</button>
</template>

<style scoped>
.vacio {
  margin-top: 24px;
  padding: 22px 20px;
  border: 1px solid var(--g-linea);
  border-radius: 14px;
  background: var(--g-tarjeta);
}
.vacio h2 { font-size: 20px; font-weight: 600; }
.vacio p { margin: 6px 0 18px; color: var(--g-tinta-suave); }
.salir { margin-top: 20px; }
</style>
