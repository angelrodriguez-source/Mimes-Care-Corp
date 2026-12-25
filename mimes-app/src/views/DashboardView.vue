<script setup lang="ts">
/**
 * DashboardView.vue — Pantalla principal despues de login
 *
 * Secciones:
 *   1. Header: nombre del jugador, puntos, logout
 *   2. Mis Mimes: tarjetas de tus 3 Mimes (con opcion de compartir)
 *   3. Mimes a mi cargo: Mimes de otros que estas cuidando
 *   4. Adoptar: input para introducir un codigo de compartir
 */
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import MimeCard from '../components/MimeCard.vue'
import DailyRewardModal from '../components/DailyRewardModal.vue'
import VideoBonusModal from '../components/VideoBonusModal.vue'
import PmHistoryModal from '../components/PmHistoryModal.vue'
import { useUserStore } from '../stores/userStore'
import { useTutorialStore } from '../stores/tutorialStore'
import { useSfx } from '../composables/useSfx'
import { toStats, copyToClipboard } from '../utils/helpers'
import { shareAchievement } from '../utils/shareCard'
import {
  DAILY_REWARDS,
  ACCESSORIES,
  LEGENDARY_CESIONES_REQUIRED,
  VIDEO_BONUS_MAX_PER_DAY,
  isWeekendBoost,
} from '../constants/gameConstants'
import {
  loadDashboardData,
  generateShareCode,
  claimMime,
  releaseMime,
  resetAllMimes,
  renameMime,
  applyLazyDecay,
  checkAbandon,
  checkCesionExpiry,
  getCesionDaysLeft,
  claimDailyReward,
  sendMimeMessage,
  subscribeMimesChanges,
  getOwnedAccessories,
  buyAccessory,
  addPoints,
  claimVideoBonus,
  unlockLegendary,
  type MimeWithNames,
  type MimeFromDB,
} from '../services/mimeService'

const router = useRouter()
const userStore = useUserStore()
const tutorialStore = useTutorialStore()
const sfx = useSfx()

// Boton de reset: solo visible en desarrollo
const isDev = import.meta.env.DEV

const myMimes = ref<MimeWithNames[]>([])
const caringMimes = ref<MimeWithNames[]>([])
const loading = ref(true)
const claimCode = ref('')
const claimLoading = ref(false)
const claimMessage = ref('')
const shareModal = ref<{ mimeId: string; code: string; nombre: string } | null>(null)
const renameModal = ref<{ mimeId: string; nombre: string } | null>(null)
const renameInput = ref('')
const messageModal = ref<{ mimeId: string; nombre: string; cuidador: string } | null>(null)
const messageInput = ref('')
const messageSending = ref(false)
const pmHistoryOpen = ref(false)
const shopOpen = ref(false)
const ownedAccessories = ref<string[]>([])
const shopBuying = ref('')
const shopMessage = ref('')
const dailyModal = ref<{
  streakPreview: number
  rewardPreview: number
  phase: 'offer' | 'claimed'
} | null>(null)
const dailyLoading = ref(false)

// Devuelve YYYY-MM-DD en la TZ local del navegador (truco 'sv-SE')
function getLocalDateISO(): string {
  return new Date().toLocaleDateString('sv-SE')
}

/**
 * Calcula la racha y recompensa que le tocaria al usuario si reclamase ahora.
 * Devuelve null si ya reclamo hoy.
 */
function computeNextDailyReward(
  p: { last_daily_claim_date: string | null; daily_streak: number },
): { streakPreview: number; rewardPreview: number } | null {
  const today = getLocalDateISO()
  if (p.last_daily_claim_date === today) return null

  const y = new Date()
  y.setDate(y.getDate() - 1)
  const yesterday = y.toLocaleDateString('sv-SE')

  const nextStreak = p.last_daily_claim_date === yesterday
    ? Math.min(p.daily_streak + 1, 7)
    : 1

  // nextStreak esta en 1..7, asi que el indice 0..6 siempre es valido
  return {
    streakPreview: nextStreak,
    rewardPreview: DAILY_REWARDS[nextStreak - 1]!,
  }
}

async function loadData() {
  loading.value = true
  const userId = userStore.user?.id
  if (!userId) { loading.value = false; return }

  const data = await loadDashboardData(userId)

  // Aplicar lazy decay a todos los Mimes y checkear abandono
  const decayedOwn = await Promise.all(data.myMimes.map(m => applyLazyDecay(m)))
  const decayedCaring = await Promise.all(data.caringMimes.map(m => applyLazyDecay(m)))

  // Checkear cesion expirada y abandono en Mimes propios con cuidador
  // (en paralelo: cada Mime es independiente, no hace falta serializar)
  // Si vence una cesion propia, los PM son MIOS (v14): hay que refrescar perfil
  let cobrado = false
  await Promise.all(decayedOwn.map(async mime => {
    if (!mime.cuidador_id) return
    // Primero: cesion de 7 dias expirada?
    const { expired, reward, cuidadorName } = await checkCesionExpiry(mime)
    if (expired) {
      const cuidador = cuidadorName ?? mime.cuidador_name ?? 'su cuidador'
      mime.cuidador_id = null
      mime.cuidador_name = undefined
      mime.afinidad = 0
      mime.cesion_start = null
      cobrado = true
      claimMessage.value = `🎁 ${mime.nombre} ha vuelto de su cesion con ${cuidador}! Ganaste ${reward} PM`
      setTimeout(() => (claimMessage.value = ''), 5000)
      return
    }
    // Segundo: abandono por afinidad baja
    const { abandoned } = await checkAbandon(mime)
    if (abandoned) {
      mime.cuidador_id = null
      mime.cuidador_name = undefined
      mime.afinidad = 0
    }
  }))

  // Checkear cesion expirada en Mimes a cargo (el cuidador lo ve)
  const expiredIds = new Set<string>()
  // Mimes iniciales graduados: dejan de estar cedidos y pasan a ser propios
  const graduados: MimeWithNames[] = []
  await Promise.all(decayedCaring.map(async mime => {
    const { expired, reward, graduated } = await checkCesionExpiry(mime)
    if (!expired) return

    expiredIds.add(mime.id)
    if (graduated) {
      graduados.push({
        ...mime,
        dueno_id: userId,
        cuidador_id: null,
        cuidador_name: undefined,
        is_starter: false,
        afinidad: 0,
        cesion_start: null,
      })
      claimMessage.value = `🌱 ${mime.nombre} ha crecido! Ahora es tuyo y ganaste ${reward} PM`
    } else {
      // Desde la v14 los PM de una cesion normal son para el dueno
      claimMessage.value =
        `Cuidaste a ${mime.nombre} durante su semana. ${mime.dueno_name ?? 'Su dueno'} gano ${reward} PM gracias a ti!`
    }
    setTimeout(() => (claimMessage.value = ''), 5000)
  }))
  // Refrescar perfil si cambiaron mis PM (cesion propia cobrada o Mime
  // inicial graduado) o mi contador de cesiones completadas
  if (cobrado || expiredIds.size > 0) await userStore.fetchProfile()
  const activeCaring = decayedCaring.filter(m => !expiredIds.has(m.id))

  // Los graduados se muestran ya en "Mis Mimes" sin esperar otra recarga
  myMimes.value = [...decayedOwn, ...graduados]
  caringMimes.value = activeCaring
  loading.value = false

  // Dar al tutorial el id del primer Mime propio para que la pantalla de
  // cuidado se pueda visitar durante el recorrido.
  // Preferir el Mime inicial (el que de verdad se cuida) para el recorrido
  const starter = activeCaring.find(m => m.is_starter) ?? activeCaring[0]
  tutorialStore.setCareMimeId(starter?.id ?? decayedOwn[0]?.id ?? null)
}

async function handleShare(mimeId: string, nombre: string) {
  const { data } = await generateShareCode(mimeId)
  if (data?.error) { claimMessage.value = data.error; return }
  if (data?.code) shareModal.value = { mimeId, code: data.code, nombre }
}

/** Codigo secreto: escribirlo en el input de adoptar regala 100 PM */
const CHEAT_CODE = 'MIMESTATS'
const CHEAT_REWARD = 100

async function handleClaim() {
  if (!claimCode.value.trim()) return
  // Guard doble-envio: Enter repetido saltaba el disabled del boton
  if (claimLoading.value) return

  // Truquito 🤫
  if (claimCode.value.trim().toUpperCase() === CHEAT_CODE) {
    claimCode.value = ''
    if (!userStore.user) return
    claimLoading.value = true
    const { error } = await addPoints(userStore.user.id, CHEAT_REWARD, 'truco')
    claimLoading.value = false
    if (!error) {
      sfx.play('coin')
      await userStore.fetchProfile()
      claimMessage.value = `Truco activado! +${CHEAT_REWARD} PM 🎉`
    } else {
      claimMessage.value = 'El truco no funciono... intenta luego'
    }
    setTimeout(() => (claimMessage.value = ''), 3000)
    return
  }

  claimLoading.value = true
  claimMessage.value = ''

  const { data, error: rpcError } = await claimMime(claimCode.value)

  if (rpcError) {
    // Error de red o del RPC: sin esto el usuario no veia nada
    claimMessage.value = 'No se pudo adoptar. Revisa tu conexion.'
  } else if (data?.error) {
    claimMessage.value = data.error
  } else if (data?.success) {
    claimMessage.value = `Ahora cuidas a ${data.mime_name}!`
    claimCode.value = ''
    await loadData()
  }

  claimLoading.value = false
}

async function handleRelease(mimeId: string) {
  const { data } = await releaseMime(mimeId)
  if (data?.success) await loadData()
}

function goToCare(mimeId: string) {
  router.push({ name: 'care', params: { id: mimeId } })
}

async function handleLogout() {
  await userStore.signOut()
  router.push({ name: 'login' })
}

async function copyCode(code: string) {
  const ok = await copyToClipboard(code)
  claimMessage.value = ok ? 'Codigo copiado!' : `Codigo: ${code}`
  if (ok) setTimeout(() => (claimMessage.value = ''), 2000)
}

/** Compartir el codigo por WhatsApp/Telegram/etc. via share nativo del movil */
async function shareCodeNative(code: string, nombre: string) {
  const text =
    `Cuida a mi Mime "${nombre}" en Mimes Care Corp 🐾\n` +
    `Codigo de adopcion: ${code}\n` +
    `https://angelrodriguez-source.github.io/Mimes-Care-Corp/#/mimes`
  if (navigator.share) {
    try {
      await navigator.share({ text })
    } catch {
      /* el usuario cancelo el share, no es un error */
    }
  } else {
    // Desktop sin Web Share API: copiar el texto completo
    const ok = await copyToClipboard(text)
    claimMessage.value = ok ? 'Invitacion copiada!' : `Codigo: ${code}`
    setTimeout(() => (claimMessage.value = ''), 2000)
  }
}

async function handleReset() {
  const userId = userStore.user?.id
  if (!userId) return

  await resetAllMimes(userId)
  await userStore.fetchProfile()
  await loadData()
  claimMessage.value = 'Reset completado!'
  setTimeout(() => (claimMessage.value = ''), 2000)
}

function openRename(mimeId: string, nombre: string) {
  renameModal.value = { mimeId, nombre }
  renameInput.value = nombre
}

async function handleRename() {
  if (!renameModal.value || !renameInput.value.trim()) return
  const newName = renameInput.value.trim()
  await renameMime(renameModal.value.mimeId, newName)
  renameModal.value = null
  await loadData()
}

async function handleClaimDaily() {
  if (!dailyModal.value) return
  dailyLoading.value = true
  const res = await claimDailyReward()
  dailyLoading.value = false

  if (res.error) {
    console.error('claim_daily_reward:', res.error)
    dailyModal.value = null
    return
  }

  // Refrescar el perfil para que el badge del header muestre los nuevos PM
  await userStore.fetchProfile()

  if (res.already_claimed) {
    dailyModal.value = null
    return
  }

  sfx.play('coin')

  // Fase celebracion con los valores confirmados por el servidor
  dailyModal.value = {
    streakPreview: res.streak,
    rewardPreview: res.reward,
    phase: 'claimed',
  }
}

// --- MENSAJES AL CUIDADOR ---

function openMessage(mime: MimeWithNames) {
  messageModal.value = {
    mimeId: mime.id,
    nombre: mime.nombre,
    cuidador: mime.cuidador_name ?? 'su cuidador',
  }
  messageInput.value = ''
}

async function handleSendMessage() {
  if (!messageModal.value || !messageInput.value.trim()) return
  messageSending.value = true
  const { error } = await sendMimeMessage(messageModal.value.mimeId, messageInput.value)
  messageSending.value = false

  claimMessage.value = error
    ? 'No se pudo enviar el mensaje'
    : `${messageModal.value.nombre} le dara tu mensaje a ${messageModal.value.cuidador}!`
  messageModal.value = null
  setTimeout(() => (claimMessage.value = ''), 4000)
}

// --- BONUS DE VIDEO (+5 PM, max 3/dia) ---

const videoModalOpen = ref(false)

/** Bonus de video que le quedan hoy al usuario (el RPC es la autoridad) */
const videoBonusRemaining = computed(() => {
  const p = userStore.profile
  if (!p) return 0
  const today = getLocalDateISO()
  const usados = p.video_bonus_date === today ? (p.video_bonus_count ?? 0) : 0
  return Math.max(0, VIDEO_BONUS_MAX_PER_DAY - usados)
})

async function handleVideoClaim() {
  const res = await claimVideoBonus()
  if (res.error) {
    claimMessage.value = res.error
    setTimeout(() => (claimMessage.value = ''), 3000)
    return
  }
  sfx.play('coin')
  await userStore.fetchProfile()
}

// --- MIME LEGENDARIO (desbloqueo tras 3 cesiones) ---

const legendaryUnlocking = ref(false)

const canUnlockLegendary = computed(() => {
  const completadas = userStore.profile?.cesiones_completadas ?? 0
  const yaLoTiene = myMimes.value.some(m => m.color_theme === 'dorado')
  return completadas >= LEGENDARY_CESIONES_REQUIRED && !yaLoTiene
})

async function handleUnlockLegendary() {
  if (legendaryUnlocking.value) return
  legendaryUnlocking.value = true
  const { success, error } = await unlockLegendary()
  legendaryUnlocking.value = false

  if (error || !success) {
    claimMessage.value = error ?? 'No se pudo desbloquear'
    setTimeout(() => (claimMessage.value = ''), 3000)
    return
  }
  sfx.play('success')
  await loadData()
  claimMessage.value = '👑 Mime Legendario desbloqueado!'
  setTimeout(() => (claimMessage.value = ''), 5000)
  // Ofrecer presumir del logro
  void shareAchievement({
    titulo: 'He desbloqueado el Mime Legendario!',
    subtitulo: `Tras ${LEGENDARY_CESIONES_REQUIRED} cesiones completadas 🐾`,
    emoji: '👑',
    colorTheme: 'dorado',
  })
}

// --- PRESUMIR (tarjeta de logro compartible) ---

async function handleBrag(mime: MimeWithNames) {
  const esDorado = mime.color_theme === 'dorado'
  await shareAchievement({
    titulo: esDorado ? `${mime.nombre}, mi Mime Legendario` : `Este es ${mime.nombre}`,
    subtitulo: mime.afinidad > 0
      ? `Afinidad ${Math.round(mime.afinidad)}% · ¿me cuidas el siguiente?`
      : '¿Te animas a cuidarlo?',
    emoji: esDorado ? '👑' : '🐣',
    colorTheme: mime.color_theme,
  })
}

// --- TIENDA DE ACCESORIOS ---

async function openShop() {
  shopMessage.value = ''
  shopOpen.value = true
  if (userStore.user) {
    ownedAccessories.value = await getOwnedAccessories(userStore.user.id)
  }
}

async function handleBuy(accessoryId: string, price: number) {
  if (!userStore.user) return
  if ((userStore.profile?.puntos_mimes ?? 0) < price) return

  shopBuying.value = accessoryId
  const { error } = await buyAccessory(
    userStore.user.id, accessoryId, price, ownedAccessories.value)
  shopBuying.value = ''

  if (error) {
    shopMessage.value = error
    return
  }
  ownedAccessories.value = [...ownedAccessories.value, accessoryId]
  shopMessage.value = 'Comprado! Equipalo desde la pantalla de cuidado'
  sfx.play('coin')
  await userStore.fetchProfile()
}

// --- REALTIME: ver en vivo los cambios de mis Mimes ---

let unsubscribeRealtime: (() => void) | null = null

/** Parchea la tarjeta local cuando el cuidador actualiza el Mime en vivo */
function onMimeRealtimeUpdate(updated: MimeFromDB) {
  const idx = myMimes.value.findIndex(m => m.id === updated.id)
  const current = myMimes.value[idx]
  if (!current) return
  // Conservar los nombres enriquecidos; el resto viene fresco de la DB
  myMimes.value[idx] = { ...current, ...updated }
}

function startTutorial() {
  // Si la recompensa diaria esta abierta, la cerramos para no solapar overlays
  dailyModal.value = null
  tutorialStore.start()
}

onMounted(async () => {
  await loadData()

  // Suscripcion realtime a mis Mimes (requiere migracion v7; si no esta,
  // el canal simplemente no recibe eventos)
  if (userStore.user) {
    unsubscribeRealtime = subscribeMimesChanges(userStore.user.id, onMimeRealtimeUpdate)
  }

  // Si el tutorial ya esta activo (p. ej. volvimos del CareScreen durante
  // el recorrido), no tocamos nada — el TutorialOverlay sigue corriendo.
  if (tutorialStore.active) return

  // Si es la primera vez que entra, lanzar tutorial automaticamente.
  // Si no, ofrecer la recompensa diaria.
  if (userStore.profile && !userStore.profile.tutorial_completed) {
    tutorialStore.start()
    return
  }

  // Chequear recompensa diaria una vez cargados los datos
  if (userStore.profile) {
    const next = computeNextDailyReward(userStore.profile)
    if (next) {
      dailyModal.value = { ...next, phase: 'offer' }
    }
  }
})

onUnmounted(() => {
  unsubscribeRealtime?.()
})
</script>

<template>
  <div class="dashboard">
    <!-- HEADER -->
    <header class="dash-header">
      <div class="header-left">
        <h1 class="app-title">Mimes Care Corp</h1>
        <p class="welcome">Hola, {{ userStore.profile?.display_name || 'Jugador' }}</p>
      </div>
      <div class="header-right">
        <button
          class="puntos-badge"
          data-tutorial="pm-badge"
          title="Ver de donde vienen tus PM"
          @click="pmHistoryOpen = true"
        >
          <span class="puntos-heart">&#9829;</span>
          <span>{{ userStore.profile?.puntos_mimes ?? 0 }} PM</span>
        </button>
        <button
          class="help-btn video-btn"
          :title="`Bonus de video (${videoBonusRemaining} restantes hoy)`"
          @click="videoModalOpen = true"
        >🎬<span v-if="videoBonusRemaining > 0" class="video-badge">{{ videoBonusRemaining }}</span></button>
        <button class="help-btn" data-tutorial="shop-btn" title="Tienda de accesorios" @click="openShop">🛍️</button>
        <button
          class="help-btn"
          data-tutorial="sound-btn"
          :title="sfx.enabled.value ? 'Silenciar sonidos' : 'Activar sonidos'"
          @click="sfx.toggle()"
        >{{ sfx.enabled.value ? '🔊' : '🔇' }}</button>
        <button class="help-btn" title="Ver tutorial" @click="startTutorial">?</button>
        <button class="logout-btn" @click="handleLogout">Salir</button>
      </div>
    </header>

    <!-- EVENTO DE FIN DE SEMANA -->
    <div v-if="isWeekendBoost()" class="event-banner">
      🎪 <strong>¡Finde de mimos!</strong> La afinidad sube x2 todo el fin de semana
    </div>

    <!-- DESBLOQUEO DEL MIME LEGENDARIO -->
    <button
      v-if="!loading && canUnlockLegendary"
      class="legendary-banner"
      :disabled="legendaryUnlocking"
      @click="handleUnlockLegendary"
    >
      👑 <strong>¡Has completado {{ LEGENDARY_CESIONES_REQUIRED }} cesiones!</strong>
      Toca para desbloquear tu Mime Legendario
    </button>

    <!-- LOADING: skeletons con shimmer -->
    <div v-if="loading" class="section">
      <div class="skeleton skeleton-title"></div>
      <div class="cards-list">
        <div v-for="i in 3" :key="i" class="skeleton skeleton-card"></div>
      </div>
    </div>

    <template v-else>
      <!-- MIS MIMES -->
      <section class="section" data-tutorial="my-mimes-section">
        <h2 class="section-title">Mis Mimes</h2>
        <div class="cards-list">
          <MimeCard
            v-for="(mime, idx) in myMimes"
            :key="mime.id"
            :id="mime.id"
            :nombre="mime.nombre"
            :personalidad="mime.personalidad"
            :color-theme="mime.color_theme"
            :stats="toStats(mime)"
            :afinidad="mime.afinidad"
            :cuidador-name="mime.cuidador_name || null"
            :days-left="getCesionDaysLeft(mime.cesion_start)"
            :accessory="mime.accessory"
            mode="own"
            :data-tutorial="idx === 0 ? 'share-btn-first' : undefined"
            @share="handleShare(mime.id, mime.nombre)"
            @rename="openRename(mime.id, mime.nombre)"
            @message="openMessage(mime)"
            @brag="handleBrag(mime)"
          />
        </div>
      </section>

      <!-- MIMES A MI CARGO -->
      <section class="section" data-tutorial="caring-section">
        <h2 class="section-title">Mimes a mi cargo</h2>
        <div v-if="caringMimes.length === 0" class="empty-state">
          <p>No estas cuidando ningun Mime todavia.</p>
          <p class="empty-hint">Pide a alguien que comparta su Mime contigo</p>
          <button class="demo-btn" @click="router.push({ name: 'care', params: { id: 'demo' } })">
            🎮 Probar el modo demo
          </button>
        </div>
        <div v-else class="cards-list">
          <MimeCard
            v-for="mime in caringMimes"
            :key="mime.id"
            :id="mime.id"
            :nombre="mime.nombre"
            :personalidad="mime.personalidad"
            :color-theme="mime.color_theme"
            :stats="toStats(mime)"
            :afinidad="mime.afinidad"
            :dueno-name="mime.dueno_name || null"
            :days-left="getCesionDaysLeft(mime.cesion_start)"
            :accessory="mime.accessory"
            :is-starter="mime.is_starter"
            mode="caring"
            @care="goToCare(mime.id)"
            @release="handleRelease(mime.id)"
          />
        </div>
        <!-- Acceso discreto al demo tambien cuando ya cuidas Mimes -->
        <button
          v-if="caringMimes.length > 0"
          class="demo-link"
          @click="router.push({ name: 'care', params: { id: 'demo' } })"
        >🎮 Modo demo (para ensenar la app, nada se guarda)</button>
      </section>

      <!-- ADOPTAR MIME -->
      <section class="section claim-section" data-tutorial="adopt-section">
        <h2 class="section-title">Adoptar Mime</h2>
        <p class="section-desc">Introduce el codigo que te hayan compartido</p>
        <div class="claim-row">
          <input
            v-model="claimCode"
            class="claim-input"
            type="text"
            placeholder="Ej: A3F2B1"
            maxlength="9"
            @keyup.enter="handleClaim"
          />
          <button
            class="claim-btn"
            :disabled="claimLoading || !claimCode.trim()"
            @click="handleClaim"
          >
            {{ claimLoading ? '...' : 'Adoptar' }}
          </button>
        </div>
        <p v-if="claimMessage" class="claim-msg">{{ claimMessage }}</p>
      </section>
      <!-- RESET (solo visible en desarrollo) -->
      <section v-if="isDev" class="section">
        <button class="reset-btn" @click="handleReset">
          Reset (pruebas): restaurar stats y puntos
        </button>
      </section>
    </template>

    <!-- SHARE MODAL -->
    <div v-if="shareModal" class="modal-overlay" @click.self="shareModal = null">
      <div class="modal-card">
        <h3>Compartir {{ shareModal.nombre }}</h3>
        <p class="modal-desc">Dale este codigo a quien quieras que lo cuide:</p>
        <div class="code-display">
          <span class="code-text">{{ shareModal.code }}</span>
          <button class="copy-btn" @click="copyCode(shareModal.code)">Copiar</button>
        </div>
        <button
          class="claim-btn share-native-btn"
          @click="shareCodeNative(shareModal.code, shareModal.nombre)"
        >📤 Enviar invitacion</button>
        <p class="modal-hint">El codigo es de un solo uso. Cuando alguien lo introduzca, se convertira en el cuidador de tu Mime.</p>
        <button class="modal-close" @click="shareModal = null">Cerrar</button>
      </div>
    </div>

    <!-- RENAME MODAL -->
    <div v-if="renameModal" class="modal-overlay" @click.self="renameModal = null">
      <div class="modal-card">
        <h3>Renombrar Mime</h3>
        <p class="modal-desc">Elige un nuevo nombre para tu Mime:</p>
        <input
          v-model="renameInput"
          class="rename-input"
          type="text"
          maxlength="20"
          placeholder="Nombre..."
          @keyup.enter="handleRename"
        />
        <div class="rename-actions">
          <button class="modal-close" @click="renameModal = null">Cancelar</button>
          <button class="claim-btn" :disabled="!renameInput.trim()" @click="handleRename">Guardar</button>
        </div>
      </div>
    </div>

    <!-- SHOP MODAL -->
    <div v-if="shopOpen" class="modal-overlay" @click.self="shopOpen = false">
      <div class="modal-card shop-card">
        <h3>🛍️ Tienda de accesorios</h3>
        <p class="modal-desc">
          Tienes <strong>{{ userStore.profile?.puntos_mimes ?? 0 }} PM</strong>.
          Lo que compres se equipa desde la pantalla de cuidado.
        </p>
        <div class="shop-list">
          <div v-for="item in ACCESSORIES" :key="item.id" class="shop-item">
            <span class="shop-emoji">{{ item.emoji }}</span>
            <div class="shop-info">
              <span class="shop-label">{{ item.label }}</span>
              <span class="shop-price">{{ item.price }} PM</span>
            </div>
            <button
              v-if="!ownedAccessories.includes(item.id)"
              class="claim-btn shop-buy"
              :disabled="shopBuying !== '' || (userStore.profile?.puntos_mimes ?? 0) < item.price"
              @click="handleBuy(item.id, item.price)"
            >{{ shopBuying === item.id ? '...' : 'Comprar' }}</button>
            <span v-else class="shop-owned">✓ Tuyo</span>
          </div>
        </div>
        <p v-if="shopMessage" class="claim-msg">{{ shopMessage }}</p>
        <button class="modal-close" @click="shopOpen = false">Cerrar</button>
      </div>
    </div>

    <!-- MESSAGE MODAL -->
    <div v-if="messageModal" class="modal-overlay" @click.self="messageModal = null">
      <div class="modal-card">
        <h3>Mensaje para {{ messageModal.cuidador }}</h3>
        <p class="modal-desc">{{ messageModal.nombre }} se lo dira de tu parte:</p>
        <textarea
          v-model="messageInput"
          class="message-textarea"
          maxlength="200"
          rows="3"
          placeholder="Escribe tu mensaje..."
        ></textarea>
        <div class="rename-actions">
          <button class="modal-close" @click="messageModal = null">Cancelar</button>
          <button
            class="claim-btn"
            :disabled="messageSending || !messageInput.trim()"
            @click="handleSendMessage"
          >{{ messageSending ? '...' : 'Enviar' }}</button>
        </div>
      </div>
    </div>

    <!-- HISTORIAL DE PM -->
    <PmHistoryModal
      v-if="pmHistoryOpen"
      :balance="userStore.profile?.puntos_mimes ?? 0"
      @close="pmHistoryOpen = false"
    />

    <!-- VIDEO BONUS MODAL -->
    <VideoBonusModal
      v-if="videoModalOpen"
      :remaining="videoBonusRemaining"
      @claim="handleVideoClaim"
      @close="videoModalOpen = false"
    />

    <!-- DAILY REWARD MODAL -->
    <DailyRewardModal
      v-if="dailyModal"
      :streak-preview="dailyModal.streakPreview"
      :reward-preview="dailyModal.rewardPreview"
      :phase="dailyModal.phase"
      :loading="dailyLoading"
      @claim="handleClaimDaily"
      @close="dailyModal = null"
    />
  </div>
</template>

<style scoped>
.dashboard {
  min-height: 100vh;
  padding-bottom: 24px;
}

/* HEADER */
.dash-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 16px;
  background: white;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  position: sticky;
  top: 0;
  z-index: 20;
}

.app-title {
  font-size: 18px;
  font-weight: 700;
  color: #5c6bc0;
  margin: 0;
  line-height: 1.2;
}

.welcome {
  font-size: 13px;
  color: #999;
  margin: 0;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.puntos-badge {
  display: flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  font-family: 'Baloo 2', cursive;
  background: #fff3e0;
  padding: 4px 10px;
  border-radius: 16px;
  font-size: 13px;
  font-weight: 700;
  color: #e65100;
  border: 1.5px solid #ffe0b2;
}

.puntos-heart {
  color: #ff7043;
  font-size: 12px;
}

.logout-btn {
  background: none;
  border: 1.5px solid #e0e0e0;
  border-radius: 10px;
  padding: 4px 12px;
  font-size: 12px;
  font-weight: 700;
  color: #999;
  font-family: 'Baloo 2', cursive;
  cursor: pointer;
}

.logout-btn:active {
  background: #f5f5f5;
}

.help-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #e8eaf6;
  border: 1.5px solid #c5cae9;
  font-size: 14px;
  font-weight: 700;
  color: #5c6bc0;
  font-family: 'Baloo 2', cursive;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  line-height: 1;
}

.help-btn:active {
  background: #c5cae9;
}

/* BANNERS DE EVENTO Y LEGENDARIO */
.event-banner {
  margin: 12px 16px 0;
  padding: 10px 14px;
  background: linear-gradient(90deg, #fff3e0, #ffe0b2);
  border: 1.5px solid #ffcc80;
  border-radius: 14px;
  font-size: 13px;
  color: #e65100;
  text-align: center;
}

.legendary-banner {
  display: block;
  width: calc(100% - 32px);
  margin: 12px 16px 0;
  padding: 14px;
  background: linear-gradient(90deg, #fff8e1, #ffecb3, #fff8e1);
  border: 2px solid #ffd700;
  border-radius: 16px;
  font-size: 14px;
  color: #8d6e00;
  font-family: 'Baloo 2', cursive;
  cursor: pointer;
  text-align: center;
  animation: legendary-glow 2s ease-in-out infinite;
}

.legendary-banner:active { transform: scale(0.98); }
.legendary-banner:disabled { opacity: 0.6; cursor: wait; }

@keyframes legendary-glow {
  0%, 100% { box-shadow: 0 0 8px rgba(255, 215, 0, 0.4); }
  50% { box-shadow: 0 0 18px rgba(255, 215, 0, 0.8); }
}

/* Boton de video con contador */
.video-btn { position: relative; }

.video-badge {
  position: absolute;
  top: -4px;
  right: -4px;
  background: #ef5350;
  color: white;
  font-size: 9px;
  font-weight: 700;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

/* SECTIONS */
.section {
  padding: 16px;
}

.section-title {
  font-size: 16px;
  font-weight: 700;
  color: #333;
  margin: 0 0 12px;
}

.section-desc {
  font-size: 13px;
  color: #999;
  margin: -8px 0 12px;
}

.cards-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* EMPTY STATE */
/* Botones del modo demo */
.demo-btn {
  margin-top: 12px;
  padding: 10px 20px;
  background: #5c6bc0;
  color: white;
  border: none;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 700;
  font-family: 'Baloo 2', cursive;
  cursor: pointer;
}

.demo-btn:active { background: #3f51b5; }

.demo-link {
  display: block;
  margin: 10px auto 0;
  background: none;
  border: none;
  color: #9fa8da;
  font-size: 12px;
  font-family: 'Baloo 2', cursive;
  cursor: pointer;
  text-decoration: underline;
}

.empty-state {
  text-align: center;
  padding: 20px;
  background: #f5f5f5;
  border-radius: 12px;
}

.empty-state p {
  margin: 0;
  font-size: 14px;
  color: #888;
}

.empty-hint {
  font-size: 12px !important;
  color: #bbb !important;
  margin-top: 4px !important;
}

/* CLAIM / ADOPT */
.claim-section {
  background: #f8f9ff;
  margin: 0 16px;
  border-radius: 16px;
  padding: 16px !important;
}

.claim-row {
  display: flex;
  gap: 8px;
}

.claim-input {
  flex: 1;
  padding: 10px 14px;
  border: 2px solid #e0e0e0;
  border-radius: 12px;
  font-size: 16px;
  font-family: 'Baloo 2', cursive;
  text-transform: uppercase;
  letter-spacing: 2px;
  text-align: center;
  outline: none;
}

.claim-input:focus {
  border-color: #5c6bc0;
}

.claim-btn {
  padding: 10px 20px;
  background: #5c6bc0;
  color: white;
  border: none;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 700;
  font-family: 'Baloo 2', cursive;
  cursor: pointer;
}

.claim-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.claim-btn:active:not(:disabled) {
  background: #3f51b5;
}

.claim-msg {
  margin-top: 8px;
  font-size: 13px;
  font-weight: 700;
  color: #5c6bc0;
  text-align: center;
}

/* LOADING: skeletons */
.skeleton {
  border-radius: 16px;
  background: linear-gradient(90deg, #eeeeee 25%, #f7f7f7 50%, #eeeeee 75%);
  background-size: 200% 100%;
  animation: shimmer 1.2s ease-in-out infinite;
}

.skeleton-title {
  width: 120px;
  height: 20px;
  border-radius: 8px;
  margin-bottom: 12px;
}

.skeleton-card { height: 110px; }

@keyframes shimmer {
  from { background-position: 200% 0; }
  to { background-position: -200% 0; }
}

/* RESET BUTTON */
.reset-btn {
  width: 100%;
  padding: 12px;
  background: #ffebee;
  color: #c62828;
  border: 1.5px dashed #ef9a9a;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 700;
  font-family: 'Baloo 2', cursive;
  cursor: pointer;
}

.reset-btn:active {
  background: #ffcdd2;
}

/* SHARE MODAL */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 24px;
}

.modal-card {
  background: white;
  border-radius: 20px;
  padding: 24px;
  width: 100%;
  max-width: 340px;
  text-align: center;
}

.modal-card h3 {
  font-size: 18px;
  color: #333;
  margin: 0 0 8px;
}

.modal-desc {
  font-size: 13px;
  color: #999;
  margin: 0 0 16px;
}

.code-display {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin: 16px 0;
}

.code-text {
  font-size: 32px;
  font-weight: 700;
  letter-spacing: 4px;
  color: #5c6bc0;
}

.copy-btn {
  padding: 6px 14px;
  background: #e8eaf6;
  border: none;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 700;
  color: #5c6bc0;
  font-family: 'Baloo 2', cursive;
  cursor: pointer;
}

.copy-btn:active {
  background: #c5cae9;
}

.modal-hint {
  font-size: 11px;
  color: #bbb;
  margin: 0 0 16px;
}

.share-native-btn {
  display: block;
  width: 100%;
  margin-bottom: 12px;
}

.modal-close {
  padding: 10px 32px;
  background: #5c6bc0;
  color: white;
  border: none;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 700;
  font-family: 'Baloo 2', cursive;
  cursor: pointer;
}

.modal-close:active {
  background: #3f51b5;
}

.rename-input {
  width: 100%;
  padding: 10px 14px;
  border: 2px solid #e0e0e0;
  border-radius: 12px;
  font-size: 16px;
  font-family: 'Baloo 2', cursive;
  text-align: center;
  outline: none;
  margin: 12px 0;
  box-sizing: border-box;
}
.rename-input:focus { border-color: #5c6bc0; }

.message-textarea {
  width: 100%;
  padding: 10px 14px;
  border: 2px solid #e0e0e0;
  border-radius: 12px;
  font-size: 15px;
  font-family: 'Baloo 2', cursive;
  outline: none;
  margin: 12px 0;
  box-sizing: border-box;
  resize: none;
}
.message-textarea:focus { border-color: #5c6bc0; }

/* TIENDA */
.shop-card { text-align: left; }
.shop-card h3 { text-align: center; }
.shop-card .modal-desc { text-align: center; }

.shop-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 12px 0 16px;
}

.shop-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  background: #f8f9ff;
  border-radius: 12px;
}

.shop-emoji { font-size: 28px; line-height: 1; }

.shop-info {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.shop-label { font-size: 14px; font-weight: 700; color: #333; }
.shop-price { font-size: 12px; color: #e65100; font-weight: 700; }

.shop-buy { padding: 6px 14px; font-size: 12px; }

.shop-owned {
  font-size: 12px;
  font-weight: 700;
  color: #2e7d32;
}

.shop-card .modal-close {
  display: block;
  margin: 0 auto;
}

.rename-actions {
  display: flex;
  gap: 10px;
  justify-content: center;
}
</style>
