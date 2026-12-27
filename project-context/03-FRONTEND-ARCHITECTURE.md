# 03 - Arquitectura Frontend

## Entry Point

**`src/main.ts`** — Crea la app Vue, registra Pinia y Router, monta en `#app`, luego inicializa auth en background.

```
createApp(App) -> app.use(createPinia()) -> app.use(router) -> app.mount('#app') -> userStore.init()
```

Se monta ANTES de inicializar auth para que siempre se muestre algo en pantalla (evita blank page).

**`src/App.vue`** — Solo contiene `<RouterView />`. No tiene navegacion global; cada vista gestiona su propia cabecera.

## Routing (`src/router/index.ts`)

Hash mode (`createWebHashHistory`) para compatibilidad con GitHub Pages.

| Ruta | Nombre | Vista | Protegida | Descripcion |
|------|--------|-------|-----------|-------------|
| `/` | portada | golf/PortadaView | No | Portada de MimesGolf (el acceso a Mimes esta oculto por ahora) |
| `/golf` | golf-inicio | golf/InicioView | Lista de jugadores | Inicio de MimesGolf |
| `/estreno/:codigo?` | estreno | golf/EstrenoView | No | Alta del primer administrador |
| `/guia` | golf-guia | golf/GuiaView | No | Como se usa: lanza el recorrido de ejemplo dentro de la app |
| `/ver/:enlace` | golf-ver | golf/EnDirectoView | No | Seguir una partida con su enlace, en solo lectura |
| `/golf/nueva` | golf-nueva | golf/NuevaPartidaView | Lista de jugadores | Empezar una partida |
| `/golf/partida/:id` | golf-partida | golf/PartidaView | Lista de jugadores | Apuntar, resultado y tarjeta |
| `/golf/campo/:id?` | golf-campo | golf/CampoView | Lista de jugadores | Crear o corregir un campo |
| `/golf/ligas` | golf-ligas | golf/LigasView | Lista de jugadores | Clasificaciones |
| `/golf/retos` | golf-retos | golf/RetosView | Lista de jugadores | Retos de la peña y personales, e insignias |
| `/golf/numeros` | golf-numeros | golf/NumerosView | Lista de jugadores | Estadisticas |
| `/golf/jugadores` | golf-jugadores | golf/JugadoresView | Lista de jugadores | La peña y el cara a cara |
| `/golf/yo` | golf-yo | golf/PerfilView | Lista de jugadores | Perfil propio, copia de datos y cerrar sesion |
| `/golf/admin` | golf-admin | golf/AdminView | Solo el administrador | Lista de correos permitidos |
| `/mimes` | login | LoginView | No* | Login/registro. Redirige a /dashboard si ya logueado |
| `/mimes/dashboard` | dashboard | DashboardView | Si | Hub principal: mis mimes, mimes a cargo, adoptar |
| `/mimes/care/:id` | care | CareScreen | Si | Cuidar un Mime especifico (por UUID) |
| `/mimes/explore` | explore | HomeView | No | Preview de 3 mimes demo sin login |

Las rutas anteriores (`/dashboard`, `/care/:id`, `/explore`) redirigen a las nuevas. El login con Google vuelve siempre a `/`; `golf/utils/destino.ts` recuerda a que app se queria entrar.

*Guard*: `router.beforeEach` espera `userStore.waitUntilReady()` antes de decidir (la ruta `explore` es la unica que no espera). Rutas protegidas redirigen a login si no hay sesion; login redirige a dashboard si ya la hay. Ya no existe el gap durante la inicializacion de auth.

## MimesGolf (`src/golf/`)

- `logica/`: tipos, puntuacion, estadisticas y textos. Funciones puras, con tests.
- `services/golfService.ts`: unico sitio que habla con Supabase. Distingue fallo de conexion y rechazo.
- `services/catalogoCampos.ts`: los archivos publicos que se publican con la web: el catalogo de campos (`datos/campos.json`), sus tarjetas (`datos/tarjetas-v1.json`, que casa `logica/tarjetas.ts`) y sus greens (`datos/greens-v1.json`).
- `services/mapasCampos.ts`: el plano de un campo (`datos/mapas-v1/`), con copia en el movil. `logica/mapaHoyo.ts` lo convierte en el dibujo de un hoyo y `components/MapaHoyo.vue` lo pinta en la hoja del caddy y, con `components/PlanoCampo.vue`, en la ficha del campo.
- `logica/campos.ts`: campos que parecen el mismo, autoria, greens del mapa y lectura de un punto pegado. `views/CamposView.vue` es la seccion; `views/CampoView.vue`, la ficha.
- `logica/mensajes.ts` y `stores/mensajesStore.ts`: el chat de la peña y los mensajes privados, con su cola sin cobertura y las marcas de leido. `components/BuzonPena.vue` los lista en «Peña»; `views/MensajesView.vue` es una conversacion.
- `components/FichaJugador.vue` (el disco de un jugador) abre `components/HojaJugador.vue`, la hoja global de un jugador (`utils/hojaJugador.ts`). `logica/piques.ts`, `components/ElegirFrase.vue` y `views/FrasesView.vue`: insultos y halagos y su lista de frases.
- `utils/avisos.ts` y `components/AvisosMovil.vue`: notificaciones push de mensajes nuevos. La otra mitad esta en `sw/sw.js` (eventos `push` y `notificationclick`), que habla con la app por `postMessage` (`'MENSAJES'` para que se ponga al dia, `{abrir: hilo}` al tocar un aviso; los atiende `GolfLayout`).
- `components/BotonFlotante.vue`: el boton redondo que se arrastra y recuerda su sitio (`utils/botonMas.ts`). Lo usan `components/BotonMas.vue` (el (+) de cada seccion: cada pantalla le pasa lo que añade) y `components/CaddyVirtual.vue` (dentro de la partida). `logica/caddy.ts` elige el palo; `utils/alGreen.ts` es la distancia al green que comparten el caddy y `DistanciaGreen.vue`.
- Aspecto: `golf.css` (variables `--g-*` y piezas comunes `g-*`), `utils/tema.ts` (modo claro u oscuro, marcado en `<html data-tema>`) y `utils/dibujos.ts` con `components/DibujoSeccion.vue` y `EstadoVacio.vue`. Las vistas no escriben colores: usan las variables (lo vigila `__tests__/tema.spec.ts`). Ver [11-MIMESGOLF-ESTILO.md](11-MIMESGOLF-ESTILO.md).
- `views/GolfLayout.vue` monta cada pantalla con clave por ruta: pasar de una ficha a otra (otro campo, otra conversacion) la crea de nuevo.
- `stores/golfStore.ts`: quien ha entrado. `stores/partidasStore.ts`: partidas, campos, ligas y
  retos, guardados primero en el movil y subidos con una cola (ver 09-MIMESGOLF.md).
- `stores/fotosStore.ts`: fotos de perfil del grupo (una clave de `localStorage` por cuenta).
  `stores/momentosStore.ts`: fotos de las partidas y publicaciones del muro; las que esperan a subir y las descargadas
  viven en IndexedDB (`utils/baul.ts`, con memoria de respaldo), no en `localStorage`.
- `utils/imagen.ts`: encoge las fotos en el movil antes de guardarlas (perfil 192 px, momento
  1280 px y su miniatura de 360 px).
- `guia/`: el recorrido de ejemplo. `modo.ts` decide al arrancar si la pestaña esta en ejemplo
  (marca en `sessionStorage`) y da el `almacen` que usan los stores; `ejemplo.ts` son los datos
  de mentira; `servidorFalso.ts` contesta a `llamar()` sin salir del movil; `recorrido.ts`
  son los pasos y `components/RecorridoGuiado.vue` la tarjeta que los va señalando.

## Estado Global (`src/stores/userStore.ts`)

Pinia store con Composition API (`defineStore('user', () => {...})`).

### State
| Campo | Tipo | Descripcion |
|-------|------|-------------|
| `user` | `User \| null` | Usuario Supabase Auth (email, id) |
| `profile` | `{ display_name, puntos_mimes, last_daily_claim_date, daily_streak, tutorial_completed } \| null` | Datos del juego |
| `loading` | `boolean` | True mientras se comprueba sesion inicial |

### Computed
- `isLoggedIn`: `!!user`

### Actions
| Accion | Que hace |
|--------|----------|
| `init()` | Comprueba sesion en localStorage, escucha cambios de auth. Resuelve la promesa de `waitUntilReady()` al terminar (siempre, via try/finally) |
| `waitUntilReady()` | Devuelve una promesa que se resuelve cuando la sesion inicial esta comprobada. La usa el router guard |
| `fetchProfile()` | Carga profile desde tabla `profiles` |
| `signUp(email, pass, name)` | Registro (trigger crea profile + 3 mimes) |
| `signIn(email, pass)` | Login |
| `signInWithGoogle()` | Login OAuth con Google (`signInWithOAuth`). El cliente usa `flowType: 'pkce'` para que el retorno llegue como `?code=` y no choque con el hash router |
| `signOut()` | Cierra sesion, limpia state |

### Flujo de Auth
1. `main.ts` llama `userStore.init()`
2. `init()` hace `supabase.auth.getSession()` (comprueba localStorage)
3. Si hay sesion, setea `user` y llama `fetchProfile()`
4. Registra `onAuthStateChange` para reaccionar a login/logout/token refresh
5. Pone `loading = false`

## Modelo de Datos (`src/models/MimeModel.ts`)

Archivo de **logica pura** (sin side-effects, sin DOM, sin Supabase). Solo tipos, constantes y funciones.

### Tipos exportados
```typescript
type Personality = 'aventurero' | 'tranquilo' | 'picaro'
type ColorTheme = 'celeste' | 'lila' | 'melocoton'
type StatName = 'hambre' | 'higiene' | 'diversion' | 'carino' | 'energia' | 'apariencia'
type CareAction = 'alimentar' | 'limpiar' | 'jugar' | 'carino' | 'descansar' | 'vestir'
type Mood = 'euforico' | 'feliz' | '' | 'triste' | 'dormido' | 'hambriento'
interface MimeStats { hambre, higiene, diversion, carino, energia, apariencia: number }
interface Mime { id, duenoId, cuidadorId, nombre, personalidad, colorTheme, stats, afinidad, lastDecayAt }
```

### Constantes exportadas
| Constante | Descripcion |
|-----------|-------------|
| `DECAY_PER_HOUR = 2` | Puntos que pierde cada stat por hora (base) |
| `PERSONALITY_MODIFIERS` | Multiplicadores de decay por personalidad (>1 = decae mas rapido) |
| `ACTION_PRIMARY_STAT` | Mapa accion -> stat principal (alimentar -> hambre) |
| `ACTION_EFFECTS` | Cuanto sube: primary (+18 a +30) y secondary (+1 a +5) |
| `ACTION_COSTS` | Coste en PM: 3-8 por accion |
| `ACTION_SECONDARY_STATS` | Stats secundarios que sube cada accion |
| `MOOD_THRESHOLDS` | Promedio >= 80 euforico, >= 55 feliz, >= 30 normal, < 30 triste |

### Funciones exportadas
| Funcion | Input | Output | Descripcion |
|---------|-------|--------|-------------|
| `getStatsAverage(stats)` | MimeStats | number | Media de los 6 stats |
| `deriveMood(stats)` | MimeStats | Mood | Mood segun stats (energia<20 = dormido, hambre<20 = hambriento, si no por promedio) |
| `applyDecay(stats, personality, hours)` | ... | MimeStats | Stats tras decay temporal |
| `applyCareAction(stats, action)` | ... | MimeStats | Stats tras accion de cuidado |
| `updateAffinity(current, stats, weight=0.1)` | ... | number | Afinidad nueva (media ponderada lenta) |
| `createInitialStats()` | - | MimeStats | Todos a 70 |
| `shouldAbandon(afinidad)` | number | boolean | True si afinidad < 10% |

## Servicios (`src/services/`)

### `supabase.ts`
Crea y exporta una unica instancia de `createClient(URL, ANON_KEY)`.

### `mimeService.ts`
Centraliza TODAS las llamadas a Supabase para Mimes. Los componentes no usan `supabase.from()` directamente.

| Funcion | Descripcion |
|---------|-------------|
| `fetchMimeById(id)` | Carga un Mime por UUID |
| `updateMimeStats(mimeId, stats, afinidad)` | Actualiza stats de un Mime |
| `logCareAction(mimeId, cuidadorId, action, cost)` | Registra accion en care_actions |
| `updateUserPoints(userId, puntos)` | Actualiza PM del usuario |
| `resetMime(mimeId, userId)` | Reset stats a 70, PM a 100 |
| `resetAllMimes(userId)` | Reset de TODOS los mimes del usuario |
| `loadDashboardData(userId)` | Carga mimes propios + a cargo + nombres |
| `generateShareCode(mimeId)` | RPC para generar codigo |
| `claimMime(code)` | RPC para adoptar |
| `releaseMime(mimeId)` | RPC para soltar |
| `loadAllMimes()` | Carga todos los mimes (para HomeView) |
| `applyLazyDecay(mime)` | Calcula decay acumulado desde last_decay_at y persiste en Supabase |
| `checkAbandon(mime)` | Si afinidad < 10% y tiene cuidador, lo suelta (cuidador_id = null) |
| `checkCesionExpiry(mime)` | Si pasaron 7 dias desde cesion_start: devuelve Mime al dueno + da PM al cuidador |
| `getCesionDaysLeft(cesionStart)` | Dias restantes de cesion (null si no hay cesion activa) |
| `getCesionDay(cesionStart)` | Dia actual de cesion (1-7), usado para calcular escala de crecimiento |
| `renameMime(mimeId, nombre)` | Actualiza nombre del Mime en Supabase |
| `persistCareActionResult(...)` | Guarda resultado completo de mini-juego (stats + action + PM). Devuelve `{ error: string \| null }`; CareScreen muestra un toast si fallo |
| `claimDailyReward()` | Llama al RPC `claim_daily_reward` enviando la fecha local del cliente (`toLocaleDateString('sv-SE')`). Devuelve `DailyRewardResult` con `{ already_claimed, streak, reward, puntos_mimes }` |
| `markTutorialCompleted()` | Llama al RPC `mark_tutorial_completed` para persistir que el usuario ya completo el tutorial. Devuelve `{ error? }` |
| `addPoints(userId, delta)` | Delta atomico de PM via RPC `add_points` (v7), con fallback a lectura+escritura absoluta si el RPC no existe |
| `sendMimeMessage(mimeId, content)` | Inserta mensaje `sender_type='dueno'` (max 200 chars) |
| `fetchUnreadMessages(mimeId)` | Mensajes no leidos de un Mime (los que el Mime "dira") |
| `markMessageRead(messageId)` | Marca un mensaje como leido (policy v7) |
| `subscribeMimesChanges(userId, cb)` | Canal realtime de UPDATEs de los mimes del dueno. Devuelve funcion de unsubscribe |
| `subscribeMimeMessages(mimeId, cb)` | Canal realtime de INSERTs de mensajes de un Mime. Devuelve funcion de unsubscribe |
| `getOwnedAccessories(userId)` | Ids de accesorios comprados (pre-v7 devuelve `[]`) |
| `buyAccessory(userId, id, price, owned)` | Cobra con addPoints y anade a la coleccion (devuelve los PM si falla el guardado) |
| `equipAccessory(mimeId, id\|null)` | Equipa/quita el accesorio de un Mime |
| `fetchMessageHistory(mimeId, limit)` | Historial completo de mensajes de un Mime |
| `fetchPmHistory(limit)` | Ultimos movimientos de PM del usuario (tabla `pm_ledger`; RLS filtra por usuario) |
| `claimVideoBonus()` | RPC `claim_video_bonus` (+5 PM, max 3/dia) |
| `unlockLegendary()` | RPC `unlock_legendary` (crea el 4o Mime dorado) |

**Tipos exportados**: `MimeFromDB` (incluye `cesion_start`), `MimeWithNames`, `CesionResult` — interfaces que mapean las columnas de la tabla.

## Store del tutorial (`src/stores/tutorialStore.ts`)

Pinia store que controla el tutorial interactivo. Se consume desde `DashboardView` (para lanzarlo) y desde `TutorialOverlay` (para pintarlo).

### State
| Campo | Tipo | Descripcion |
|-------|------|-------------|
| `active` | `boolean` | True cuando el overlay esta visible |
| `stepIndex` | `number` | Indice del paso actual (0..N-1) |
| `careMimeId` | `string \| null` | Id del Mime propio a usar cuando el tutorial navega a `/care/:id` (lo setea DashboardView tras `loadData()`) |

### Computed
- `currentStep`: `TutorialStep | null` — paso actual, o null si no esta activo
- `totalSteps`, `isFirstStep`, `isLastStep`

### Actions
| Accion | Que hace |
|--------|----------|
| `start()` | Arranca desde el paso 0 y activa el overlay |
| `setCareMimeId(id)` | Setea el Mime que usara el tutorial para la pantalla de cuidado |
| `next()` | Avanza un paso (o llama a `finish()` si es el ultimo) |
| `prev()` | Retrocede un paso (si se puede) |
| `skip()` | Cierra el overlay sin persistir nada en DB |
| `finish()` | Llama al RPC `mark_tutorial_completed`, actualiza `profile.tutorial_completed` y cierra |

Los pasos estan definidos en `src/constants/tutorialSteps.ts` (ver seccion siguiente).

## Composables (`src/composables/`)

### `useCharacterMovement.ts`
Logica de movimiento del Mime por la habitacion.

| Retorna | Tipo | Descripcion |
|---------|------|-------------|
| `mimeX` | ref(number) | Posicion X en % (20-80) |
| `mimeDirection` | ref(1\|-1) | Direccion de caminar |
| `isWalking` | ref(boolean) | Si esta caminando (para animacion bobble) |
| `startWalking()` | function | Inicia intervalo de movimiento |
| `stopWalking()` | function | Para el intervalo |
| `pauseWalking(ms)` | function | Para y reanuda tras N ms |

Configuracion por defecto: tick cada 100ms, rango 20%-80%, paso 0.5, 3% chance de girar, 60% chance de caminar.

### `useHeartBurst.ts`
Animacion de explosion de emojis (corazones, besos).

| Retorna | Descripcion |
|---------|-------------|
| `showKissBurst()` | Explosion de besos (accion carino) |
| `showClickBurst(event)` | Explosion de corazones (click en Mime) |

Crea elementos DOM dinamicos con animacion CSS (`heart-fly`). Se auto-eliminan tras 1200ms.

### `useSfx.ts`
Efectos de sonido sintetizados con Web Audio (sin archivos de audio) + vibracion movil. Estado on/off a nivel de modulo, persistido en localStorage (`mimes-sfx-enabled`).

| Retorna | Descripcion |
|---------|-------------|
| `enabled` | ref(boolean) compartido por toda la app |
| `play(name)` | Reproduce 'tap' \| 'success' \| 'fail' \| 'coin' + vibracion |
| `toggle()` | Cambia on/off y persiste |

Usado por: MiniGameShell (resultado), CareScreen (acciones), Dashboard (recompensa diaria, tienda, toggle 🔊/🔇 del header).

### `useDayNight.ts`
Ciclo dia/noche segun hora real del usuario. Actualiza cada minuto.

| Retorna | Tipo | Descripcion |
|---------|------|-------------|
| `phase` | computed('dawn'\|'day'\|'dusk'\|'night') | Fase actual del dia |
| `hour` | ref(number) | Hora actual (0-23) |
| `nightOverlay` | computed(number) | Opacidad del overlay nocturno (0 = dia, 0.35 = noche) |
| `skyTint` | computed(string) | Color rgba para mezclar con la pared |

Fases: dawn (6-10h), day (10-18h), dusk (18-21h), night (21-6h).

## Constantes (`src/constants/gameConstants.ts`)

Centraliza etiquetas, colores y configuraciones usadas en multiples componentes:

| Export | Descripcion |
|--------|-------------|
| `MOOD_LABELS` | Record<string, string> (mood -> etiqueta en espanol) |
| `getMoodLabel(mood)` | Helper que retorna la etiqueta |
| `PERSONALITY_LABELS` | Record<Personality, string> |
| `PERSONALITY_COLORS` | Record<Personality, string> (hex) |
| `getHealthColor(value)` | Verde/naranja/rojo segun valor 0-100 |
| `STAT_CONFIG` | Array de { key, label, icon } para barras de stats |
| `ACTION_CONFIG` | Array de { action, label, icon } para botones de accion |
| `INITIAL_PUNTOS = 100` | PM iniciales / de reset |
| `CESION_DURATION_DAYS = 7` | Duracion de una cesion en dias |
| `PM_PER_AFFINITY = 100` | Multiplicador: PM = afinidad * este valor |
| `DAILY_REWARDS` | Array readonly `[10, 15, 20, 25, 35, 50, 75]` — PM de recompensa diaria segun dia de racha (1..7+) |
| `TUTORIAL_STEPS` (en `tutorialSteps.ts`) | Array declarativo de pasos del tutorial interactivo — cada paso tiene `id`, `target?`, `route?`, `title`, `body`, `placement?` |
| `FEEDBACK_DURATION_MS = 800` | Duracion del emoji flotante |
| `REST_PAUSE_DURATION_MS = 5000` | Pausa de caminar al descansar |
| `ROOM_THEMES` | Record<Personality, RoomTheme> — tema de habitacion por personalidad (colores pared/suelo, objetos) |
| `RoomObject` / `RoomTheme` | Interfaces para configuracion de habitaciones |

## Utils (`src/utils/helpers.ts`)

| Funcion | Descripcion |
|---------|-------------|
| `toStats(m)` | Convierte registro plano de DB a MimeStats |
| `statsToDbFields(stats)` | Convierte MimeStats a objeto para update de Supabase |
| `copyToClipboard(text)` | Copia al portapapeles con fallback |
| `formatRelativeDate(date)` | Fecha relativa en español ("hace 5 min", "ayer", "12 mar"). Compartida por los historiales de mensajes y de PM |

## Estilos Globales (`src/assets/`)

### `base.css`
- Font: `Baloo 2` (Google Fonts, importada via @import url)
- Box-sizing: border-box global
- Body: fondo `#fefce8` con gradientes radiales dorados/azules
- `user-select: none` global (es un juego, no un documento)

### `main.css`
- Importa `base.css`
- `#app` a full viewport
