<script setup lang="ts">
/**
 * ElegirRitmo.vue — Como se juega la partida: todos juntos, o a distancia.
 *
 * A distancia cada uno hace sus hoyos cuando puede, en dias distintos si hace
 * falta, y la partida sigue abierta hasta que se da por terminada.
 */
import { hoy } from '../logica/texto'
import type { Ajustes } from '../logica/tipos'

const ajustes = defineModel<Ajustes>({ required: true })

function poner(aDistancia: boolean) {
  if (!!ajustes.value.aDistancia === aDistancia) return
  const nuevos = { ...ajustes.value }
  delete nuevos.hasta
  if (aDistancia) {
    // Una partida a distancia no se pausa: ya va al ritmo de cada uno
    delete nuevos.pausa
    nuevos.aDistancia = true
  } else {
    delete nuevos.aDistancia
  }
  ajustes.value = nuevos
}
function ponerHasta(fecha: string) {
  const nuevos = { ...ajustes.value }
  if (fecha) nuevos.hasta = fecha
  else delete nuevos.hasta
  ajustes.value = nuevos
}
</script>

<template>
  <div class="ritmo" role="group" aria-label="Cómo se juega">
    <div class="g-opciones">
      <button type="button" :aria-pressed="!ajustes.aDistancia" @click="poner(false)">Juntos</button>
      <button type="button" :aria-pressed="!!ajustes.aDistancia" @click="poner(true)">A distancia</button>
    </div>
    <template v-if="ajustes.aDistancia">
      <p class="g-ayuda">Cada uno juega sus hoyos cuando pueda y apunta solo lo suyo. La partida sigue abierta, días o semanas, hasta que la deis por terminada.</p>
      <label class="g-dato">
        Hasta cuándo (opcional)
        <input class="g-control" type="date" :min="hoy()" :value="ajustes.hasta ?? ''" @change="ponerHasta(($event.target as HTMLInputElement).value)" />
      </label>
    </template>
    <p v-else class="g-ayuda">Todos en el campo a la vez: se apunta el hoyo del grupo entero.</p>
  </div>
</template>

<style scoped>
.g-ayuda { margin-top: 8px; }
.g-dato { margin-top: 12px; }
</style>
