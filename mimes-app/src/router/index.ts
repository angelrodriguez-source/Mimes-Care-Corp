import { createRouter, createWebHashHistory } from 'vue-router'
import { useUserStore } from '../stores/userStore'
import { useGolfStore } from '../golf/stores/golfStore'
import { consumirDestino } from '../golf/utils/destino'
import { PENA } from '../golf/logica/mensajes'

/**
 * Dos apps en un mismo sitio:
 *   /          portada de MimesGolf
 *   /golf/*    MimesGolf, solo para jugadores de la lista
 *   /mimes/*   Mimes Care Corp
 */
const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'portada',
      component: () => import('../golf/views/PortadaView.vue'),
      meta: { golf: true },
    },
    {
      // Enlace de un solo uso para el primer administrador
      path: '/estreno/:codigo?',
      name: 'estreno',
      component: () => import('../golf/views/EstrenoView.vue'),
      meta: { golf: true },
    },
    {
      // Como se usa: publica, para ensenarla tambien a quien aun no ha entrado
      path: '/guia',
      name: 'golf-guia',
      component: () => import('../golf/views/GuiaView.vue'),
      meta: { golf: true },
    },
    {
      // Seguir una partida con su enlace: sin cuenta y en solo lectura
      path: '/ver/:enlace',
      name: 'golf-ver',
      component: () => import('../golf/views/EnDirectoView.vue'),
      meta: { golf: true },
    },
    {
      path: '/golf',
      component: () => import('../golf/views/GolfLayout.vue'),
      meta: { golf: true, soloJugadores: true },
      children: [
        { path: '', name: 'golf-inicio', component: () => import('../golf/views/InicioView.vue') },
        // `sinBarra`: pantallas de trabajo, a toda la altura y con su propia flecha de volver
        { path: 'nueva', name: 'golf-nueva', component: () => import('../golf/views/NuevaPartidaView.vue'), meta: { sinBarra: true } },
        { path: 'partida/:id', name: 'golf-partida', component: () => import('../golf/views/PartidaView.vue'), meta: { sinBarra: true } },
        { path: 'campos', name: 'golf-campos', component: () => import('../golf/views/CamposView.vue') },
        { path: 'campo/:id?', name: 'golf-campo', component: () => import('../golf/views/CampoView.vue'), meta: { sinBarra: true } },
        { path: 'ligas', name: 'golf-ligas', component: () => import('../golf/views/LigasView.vue') },
        { path: 'retos', name: 'golf-retos', component: () => import('../golf/views/RetosView.vue') },
        { path: 'numeros', name: 'golf-numeros', component: () => import('../golf/views/NumerosView.vue') },
        { path: 'jugadores', name: 'golf-jugadores', component: () => import('../golf/views/JugadoresView.vue') },
        { path: 'mensajes/:hilo?', name: 'golf-mensajes', component: () => import('../golf/views/MensajesView.vue'), meta: { sinBarra: true } },
        { path: 'frases', name: 'golf-frases', component: () => import('../golf/views/FrasesView.vue'), meta: { sinBarra: true } },
        { path: 'yo', name: 'golf-yo', component: () => import('../golf/views/PerfilView.vue') },
        { path: 'admin', name: 'golf-admin', component: () => import('../golf/views/AdminView.vue'), meta: { soloAdmin: true } },
      ],
    },

    {
      path: '/mimes',
      name: 'login',
      component: () => import('../views/LoginView.vue'),
    },
    {
      path: '/mimes/dashboard',
      name: 'dashboard',
      component: () => import('../views/DashboardView.vue'),
      meta: { requiereLogin: true },
    },
    {
      path: '/mimes/care/:id',
      name: 'care',
      component: () => import('../views/CareScreen.vue'),
      meta: { requiereLogin: true },
    },
    {
      path: '/mimes/explore',
      name: 'explore',
      component: () => import('../views/HomeView.vue'),
    },

    // Enlaces de antes de que MimesGolf ocupara la portada
    { path: '/dashboard', redirect: { name: 'dashboard' } },
    { path: '/care/:id', redirect: to => ({ name: 'care', params: { id: to.params.id } }) },
    { path: '/explore', redirect: { name: 'explore' } },
    { path: '/:resto(.*)*', redirect: { name: 'portada' } },
  ],
})

router.beforeEach(async (to) => {
  const userStore = useUserStore()

  if (to.name === 'portada') {
    // Solo hay destino pendiente al volver de Google. En una visita normal
    // la portada se pinta sin esperar a nada.
    const destino = consumirDestino()
    if (!destino) return true
    if (destino === 'estreno') return { name: 'estreno' }
    await userStore.waitUntilReady()
    if (destino === 'mimes') return { name: userStore.isLoggedIn ? 'dashboard' : 'login' }
    return userStore.isLoggedIn ? { name: 'golf-inicio' } : true
  }

  if (to.meta.soloJugadores) {
    const golf = useGolfStore()
    // La base de datos es quien de verdad cierra la administracion; esto evita ensenar la pantalla
    const paso = () => (to.meta.soloAdmin && golf.identidad?.rol !== 'admin' ? { name: 'golf-inicio' } : true)
    if (golf.identidad) {
      // Ya conocido en este movil: entra ya y se confirma por detras
      if (golf.estado !== 'miembro') void golf.comprobar()
      return paso()
    }
    await golf.comprobar()
    return golf.identidad ? paso() : { name: 'portada' }
  }

  // Esperar a que la sesion inicial este comprobada. Sin esto, un usuario
  // no autenticado podia ver brevemente el dashboard mientras init() corria.
  if (to.meta.requiereLogin || to.name === 'login') await userStore.waitUntilReady()

  if (to.name === 'login' && userStore.isLoggedIn) return { name: 'dashboard' }
  if (to.meta.requiereLogin && !userStore.isLoggedIn) return { name: 'login' }
  return true
})

router.afterEach((to) => {
  const golf = !!to.meta.golf
  document.body.classList.toggle('es-golf', golf)
  document.title = golf ? 'MimesGolf' : 'Mimes Care Corp'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', golf ? '#0d4a33' : '#5c6bc0')
})

// Tocar un aviso de mensajes nuevos con la app abierta: el service worker dice que
// conversacion abrir. Se escucha aqui y no dentro de golf porque la app puede estar en
// la portada o en Mimes Care Corp, y el service worker no sabe en que pantalla esta
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => {
    const hilo: unknown = e.data?.abrir
    if (typeof hilo === 'string') void router.push({ name: 'golf-mensajes', params: hilo === PENA ? {} : { hilo } })
  })
}

export default router
