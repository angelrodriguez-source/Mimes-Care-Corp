# 08 - Trabajo Pendiente, Issues Conocidos y Proximos Pasos

## Ramas remotas por borrar

Al borrar desde la CLI con `git push origin --delete` el servidor devuelve 403
(restriccion del entorno de Claude Code). Hay que borrarlas manualmente desde
la UI de GitHub en Settings > Branches o desde la vista de ramas del repo:

- [ ] `claude/tutorial-interactivo` — mergeada en main (feature: tutorial interactivo con spotlight, v6)

## Accion requerida del usuario

- [ ] **Abrir el enlace de estreno de MimesGolf** despues de publicar, para quedar como
  administrador (ver [09-MIMESGOLF.md](09-MIMESGOLF.md))
- [ ] Borrar en GitHub la rama `claude/tutorial-interactivo`

## MimesGolf

Primera version hecha el 2026-12-26. Version completa en marcha sobre la definicion
funcional: alcance y rondas en [10-MIMESGOLF-ALCANCE.md](10-MIMESGOLF-ALCANCE.md).

Ya publicado: motor de 34 formatos con varios juegos por partida, rediseno,
pantalla de juego con confirmar hoyo y deshacer, perfil, peña con cara a cara,
administracion de la lista de correos, campos por ubicacion, distancia al green,
handicap amistoso, racha y palmares, exportar los golpes a CSV y el enlace para
seguir una partida en directo sin cuenta (v21). Con la v22: foto de perfil, golpe a golpe
para cualquier jugador, fotos unidas al hoyo (album de la partida y muro de la peña),
retos e insignias, y la guia de uso (`#/guia`) convertida en un recorrido de ejemplo
dentro de la app de verdad, que se toca y no guarda nada.

Despues de la v22, sin tocar la base de datos: boton «Terminar» siempre a la vista en la
partida (terminar, pausa o seguir), partidas en pausa, partidas a distancia (cada uno
juega sus hoyos cuando puede), licencia federativa en el perfil, logo nuevo (bola de golf
y jarra) y el acceso a Mimes Care Corp oculto en la portada. Detalle en
[09-MIMESGOLF.md](09-MIMESGOLF.md).

Y tambien sin tocar la base: las tarjetas de los campos de España (par, handicap, barras
y metros por hoyo de 450 campos, en `datos/tarjetas*`) dentro de la app: «Nuevo campo»
sale relleno al elegir el campo y el hoyo dice lo que mide. Detalle en
[09-MIMESGOLF.md](09-MIMESGOLF.md), seccion «Tarjetas de los campos».

Con la v23: seccion **Campos** en la barra (un campo para todos, quien lo dio de alta y
quien lo cambio, historial, aviso de repetidos y retirar el que sobra) y el centro del
green de cada hoyo en la ficha del campo, con los que trae OpenStreetMap ya puestos.
Detalle en [09-MIMESGOLF.md](09-MIMESGOLF.md), seccion «Seccion Campos».

Sin tocar la base: **mas palos**. Maderas e hibridos con numero, hierro 3, pitching y wedges
por grados; cada jugador elige su bolsa en «Yo» (salen los corrientes y añade o quita) y al
apuntar ve los suyos. Detalle en
[09-MIMESGOLF.md](09-MIMESGOLF.md), «El caddy virtual».

Sin tocar la base: **el plano del hoyo** en la hoja del caddy, campo a campo segun se pida
(`datos/mapas/pedidos.json`), con lo que OpenStreetMap tiene dibujado y el jugador situado
encima; tambien en la ficha del campo, hoyo a hoyo. Un campo que el mapa no tiene dibujado
se traza a mano sobre la ortofoto publica: Castropol es el primero. Detalle en [09-MIMESGOLF.md](09-MIMESGOLF.md), «El plano del hoyo».

Sin tocar la base ni la app: **greens aportados**. El fichero de greens y salidas de 213
campos (`datos/greens-campos-espana.md`) se suma al catalogo: rellena los hoyos que el
mapa no numeraba (unos 300 greens en un centenar de campos, y el doble de campos con los
18) sin cambiar los que ya habia. Detalle en [09-MIMESGOLF.md](09-MIMESGOLF.md), «Greens
aportados».

Con la v24: **mensajes en «Peña»**: chat del grupo, mensajes para uno a la vista de todos
y conversaciones privadas, con aviso de sin leer en la barra y envio sin cobertura.
Una revision independiente no consiguio leer un privado ajeno desde la app y encontro
nueve fallos menores (mensajes que podian faltar tras una ausencia larga, privadas
antiguas que desaparecian del buzon, la marca de leido, el tope diario); estan
corregidos, con sus pruebas (`__tests__/mensajesStore.spec.ts`, `supabase/tests/golf_mensajes.sql`).
Detalle en [09-MIMESGOLF.md](09-MIMESGOLF.md), seccion «Mensajes de la peña».

Con la v25: **tocar a un jugador** en cualquier pantalla abre su hoja (mensajes con el,
sus numeros) y las tarjetas de «Peña» llevan sus mensajes; e **insultos y halagos**: una
frase con emoticono para un compañero, de una lista de la peña que se amplia en «Yo».
Detalle en [09-MIMESGOLF.md](09-MIMESGOLF.md), seccion «Tocar a un jugador: mensajes, insultos y halagos».
Su revision independiente no encontro agujeros de permisos; si un filtro de emoticonos
que dejaba pasar caracteres invisibles (ahora es por lista de lo que vale) y varios
detalles de uso, corregidos con sus pruebas.

**Cambio de aspecto («estilo vivo»), hecho**: toda la app lleva el aire de los dibujos del
dueño (contorno marino, colores planos, botones con canto, paneles como un trozo de campo,
titulares en Baloo 2), con **modo claro y modo oscuro** a elegir en «Yo» → «Aspecto». Las
reglas, las piezas y como comprobar un cambio, en
[11-MIMESGOLF-ESTILO.md](11-MIMESGOLF-ESTILO.md). Solo aspecto: ni base de datos ni logica.
- [x] Base (`golf.css`), repaso pantalla por pantalla, movimiento y dibujos en titulos y vacios
- [x] La portada, con la bola y el caddy en vez del logo de antes
- [x] Modo oscuro, y una prueba que impide escribir colores a mano en las vistas
- [ ] Dibujos que faltan (los hace el dueño): «sin conexion», «partida terminada», insignias
- [ ] Probarlo en un movil de verdad en los dos modos (aqui solo se ha visto en el navegador de pruebas)
- [ ] El caddy flotante puede tapar la ficha de un jugador al apuntar: si molesta, anclarlo junto a «Hoyo N»

Sin tocar la base de datos, despues de la v27: **el (+) flotante** en cada seccion (añade
lo que toca en la pantalla: partida, campo, liga, reto, foto, mensaje, jugador; se arrastra
y recuerda su sitio) y, dentro de la partida, **el caddy virtual**: lo que queda hasta el
centro del green y el palo recomendado, con las distancias que cada uno pone en «Yo».
Detalle en [09-MIMESGOLF.md](09-MIMESGOLF.md), «El boton flotante» y «El caddy virtual».
Pendiente y a saber:
- [ ] Que el caddy aprenda las distancias de lo jugado (hoy el golpe a golpe no guarda metros)
- [ ] Viento, desnivel y obstaculos: sin datos de campos, no los sabe
- [ ] El historial del hoyo no une las dos vueltas de un campo de 9 (el 10 no cuenta como el 1)
- [ ] En un juego de una sola bola, la pareja comparte fila: el caddy da a cada uno su palo,
  pero los golpes que lleva el hoyo son los de la pareja
- Un boton flotante siempre tapa algo: por eso se arrastra. El caddy sale de serie abajo a la
  izquierda (a la derecha estan los + y − de los golpes) y el (+) abajo a la derecha
- La ficha de un reto se salia del ancho de la pantalla por sus campos de fecha: corregido de paso
- Solo cubiertos por el recorrido en navegador (sin prueba unitaria): `BotonFlotante.vue`,
  `CaddyVirtual.vue` y la distancia «desde el tee, segun la tarjeta»

Con la v27: **el muro de la peña**: cualquiera publica una foto con su texto cuando
quiera (no solo jugando), junto a las fotos de las partidas, y a todas se les puede dar
«me gusta». Detalle en [09-MIMESGOLF.md](09-MIMESGOLF.md), «El muro de la peña». Pendiente:
- [ ] Comentarios en las publicaciones y ver a quien le gusta cada una
- [ ] Aviso (notificacion) de publicaciones nuevas: hoy solo avisan los mensajes
- [ ] Publicar solo texto (hoy la foto es obligatoria; el texto solo va por el chat)
- [ ] El «me gusta» no se encola sin cobertura, y su numero solo se refresca al abrir «Peña»
- [ ] Las fotos de partida se ven en el muro a todo el ancho con su miniatura de 360 px
  (solo las publicaciones llevan la de 600)
- [ ] El tope total de fotos (unos 300 MB) lo comparten publicaciones y fotos de partida, y
  las publicaciones no caducan: si se llena, el admin solo puede quitar de una en una

Una revision independiente del muro (sin fallos graves: permisos y compatibilidad bien)
encontro que una publicacion cortada no se reintentaba sola sin partida en juego, que un
texto largo pisaba la foto en el visor y que la misma foto llegando dos veces a la vez
daba error. Corregido con sus pruebas, junto a detalles menores (tope del dia con subidas
simultaneas, toques dobles en «me gusta», huecos de lineas en blanco).

Con la v26: **avisos de mensajes nuevos** (notificaciones push), que se activan en «Yo»
o desde el recordatorio de «Peña». Detalle en [09-MIMESGOLF.md](09-MIMESGOLF.md), seccion
«Avisos de mensajes nuevos». Pendiente y a saber:
- **Probarlo en moviles de verdad** (Android con Chrome y iPhone con la app en la
  pantalla de inicio): desde aqui no se llega a los servicios de avisos. «Enviarme un
  aviso de prueba», en «Yo», hace el camino entero; si no llega, mirar el registro del
  workflow «Avisos MimesGolf».
- Con la app abierta y delante tambien sale la notificacion (en silencio): el navegador
  exige enseñar algo con cada aviso.
- Un servicio de avisos que no este en la lista (`golf_aviso_origen`) no se admite: hoy
  estan los de Chrome/Edge/Android, Firefox, Safari/iOS y Windows.
- Si el secret `SUPABASE_DB_URL` deja de valer, las firmas caducan en 20 h y los avisos
  dejan de salir (los mensajes siguen).
- Comprobar en el panel de Supabase (Settings → API → «Exposed schemas») que el esquema
  `net` no esta expuesto: pg_net da permisos amplios sobre sus tablas y desde aqui no se ve.
- `utils/avisos.ts` y el texto de la notificacion (`redactar`, en `sw/sw.js`) no tienen
  pruebas unitarias; los cubre el recorrido en navegador.
- `p256dh` y `auth` se guardan sin usarse: son para el dia que el aviso lleve contenido cifrado.

Una revision independiente de los avisos (sin fallos graves) encontro que el secreto del
navegador seguia valiendo al cambiar el correo de una ficha, que cerrar sesion desde Mimes
Care Corp no los apagaba, que el aviso de prueba no tenia limite real y que una caida del
servidor podia hacer borrar una suscripcion sana. Corregido, con sus pruebas.

Una revision independiente de las pantallas encontro 12 fallos de comportamiento y
estan corregidos, cada uno con su prueba: quien llega tarde ya no reabre los hoyos
jugados (se le apunta raya) y sus golpes esperan a que suba su alta; deshacer no
borra lo que corrigio otro movil; recolocar equipos en una sola bola no pierde la
tarjeta; cambiar el orden de salida no deshace las parejas; la ubicacion no pisa
el campo elegido a mano; el perfil solo manda lo que se cambia; el apodo ya no se
saca del correo; las plantillas no desbordan el perfil.

Una segunda revision repaso esas correcciones y el enlace en directo. Arreglado:
deshacer dos veces sobre la misma casilla (ahora compara lo que dejo cada paso, no
una marca) y deshacer con el hoyo en duda (no elige por su cuenta); el handicap de
campo de una partida de antes de los juegos vuelve a cambiar los golpes; el equipo
que se forma tarde en una sola bola tambien recibe raya en lo jugado; un invitado no
se confunde con un jugador de la lista que se llama igual; cambiar de recorrido al
montar la partida no borra concursos ni final a ciegas. Del enlace: el grupo ve que
una partida esta compartida y cualquiera de ella puede anularlo, queda en el
historial quien la compartio, no sale lo que vale el punto, y los datos torcidos
tapan de mas antes que ensenar de mas.

La tercera revision ya no encontro nada grave. Corregido: al rehacer equipos en una sola
bola, la tarjeta la lleva quien tiene golpes de verdad (las rayas puestas solas solo
desempatan); la pantalla publica no deja un sondeo vivo si se sale antes de cargar;
los pasos de deshacer guardados por la version anterior tampoco pisan a otro movil; y
cuatro frases de la guia que no eran exactas.

La cuarta revision (v22 y lo nuevo) no encontro ninguna puerta abierta en permisos.
Corregido antes de publicar: la foto de una partida borrada ya no se reenvia sin fin
(se suelta, espera a que suba su partida o queda marcada como rechazada); tras un corte
no se reintenta en cada vuelta y las fotos tienen su propio tiempo de espera; quitar
una foto mientras sube la borra tambien del servidor; lo que no cabe en el disco del
movil se sigue leyendo de memoria; la foto de perfil ya no se guarda dos veces; un
golpe a golpe a medias no se confirma como resultado; las calles cuentan tambien para
quien va golpe a golpe; el enlace publico no ensena el golpe a golpe; los topes de
retos van por jugador; y las pruebas de permisos cubren lo que antes pasaba sin mirar.

Una quinta pasada sobre esas correcciones confirmo los permisos y encontro mas en el
movil, tambien corregido: una foto pendiente ya no se pierde si su partida aun no ha
bajado (recien entrado, o sin red); la foto de perfil puesta en otra pestaña sube igual;
quitar el ultimo golpe del golpe a golpe no borra un total puesto a mano; y una foto
rechazada por falta de sitio se puede reintentar.

- [ ] Las fotos viven en la base de datos del plan gratuito (500 MB): el tope es de unos
  300 MB (unas 1000-2000 fotos). Al acercarse habra que borrar viejas o pasar a Storage
- [ ] Las fotos de perfil no entran en ese tope (son pequeñas: 60 KB por jugador)
- [ ] Una foto borrada puede volver si el movil que la subio reintenta la subida justo
  despues (la subida repetida no sabe que se borro). Y si se quita mientras sube, se
  cierra la app y la subida habia llegado, se queda en el servidor hasta quitarla a mano
- [ ] Pausa y «a distancia» viajan dentro de `ajustes`, que se sustituye entero: si un movil
  con la partida sin actualizar reanuda o termina, pisa lo que otro haya cambiado en los
  ajustes mientras tanto. Cerrarlo bien pide que el servidor mezcle esas claves (migracion)
- [ ] Un movil con la app sin actualizar no sabe de pausa ni de distancia: en una partida a
  distancia enseña todas las filas y «Confirmar hoyo» le pone el par a todos
- [ ] Al terminar una partida a distancia, los hoyos que uno no jugo y otros si le cuentan
  como raya (la hoja de «Terminar» lo avisa con nombres). Los juegos que encadenan hoyos
  (skins, match play) solo cuentan los que han jugado todos, asi que el marcador se mueve
  hacia atras segun se rellenan
- [ ] A distancia, a quien se apunta se elige cada vez que se entra en «Apuntar» (no se recuerda)
- [ ] Cambiar una partida empezada entre «juntos» y «a distancia» no pide confirmacion
- [ ] La licencia federativa solo la pone cada uno en su perfil; el admin la ve pero no la edita
- [ ] Mensajes: no llevan fotos. Con la app abierta llegan al abrirla, al volver a ella y cada
  minuto (cada 12 s con la conversacion abierta); con la app cerrada, por los avisos
- [ ] Mensajes: no se pueden editar, solo borrar; a un invitado (sin cuenta) no se le escribe
- [ ] Insultos y halagos: una frase de la lista no se edita (se quita y se pone otra); el
  emoticono no se comprueba que sea un emoticono de verdad, solo que no sean letras ni cifras
- [ ] Mensajes: «privado» no es cifrado. El administrador podria leerlos haciendose pasar por
  un jugador (cambiando el correo de su ficha), y los cambios de correo no dejan rastro
- [ ] Mensajes: quien entra nuevo en la peña ve como «sin leer» todo el chat anterior
- [ ] Mensajes (y partidas): si la sesion se cierra desde Mimes Care Corp sin abrir golf, lo
  descargado no se borra de ese movil hasta la siguiente entrada
- [ ] Retirar un campo repetido no pasa sus partidas al que se queda: siguen con su copia
  de los hoyos y con el nombre que tenian
- [ ] Los greens del mapa solo existen donde OpenStreetMap tiene los hoyos numerados; si
  el green no esta dibujado se usa el final del trazado del hoyo, que puede no ser el
  centro. Un club con dos recorridos en el mismo recinto se queda sin greens del mapa
  (no se sabe de cual es cada hoyo)
- [ ] Greens aportados que se han quedado fuera, por si alguien los confirma en el campo:
  las filas «dudoso» y «deducido», los campos con muchas de ellas, los clubes con varios
  recorridos y los que salen en dos bloques (`scripts/greens-aportados.py` dice cuales al
  pasarlo). Donde el fichero y el mapa no coinciden se ha dejado lo que habia, sin saber
  cual acierta: Sancti Petri Hills (casi todos los hoyos), La Hacienda Links, y hoyos
  sueltos de Cerdaña (3 y 7), Bellavista (16) y «Front 9» (7); el registro del catalogo
  los lista como AVISO en cada pasada
- [ ] Castropol esta trazado a mano sobre la ortofoto (`datos/mapas/a-mano/`): confirmar en el
  campo las salidas (estan deducidas; la del 4 y la del 9 caen en la tira que baja hacia la
  casa club, la del 8 en la esquina tras la charca del green del 7) y si las tres charcas con
  vegetacion (delante del green del 4, en la calle del 7 y tras su green) y la del 1 son agua
- [ ] El plano no se ha probado en un campo de verdad con el movil: ver si la orientacion y
  el punto del jugador se entienden andando
- [ ] En el plano se ven las calles vecinas igual que la del hoyo: se podrian apagar un poco
- [ ] Las salidas de amarillas del fichero de greens no se usan: servirian para que el
  Caddy diga lo que mide el hoyo desde la salida o para dibujarlo
- [ ] Un hoyo dibujado al reves en el mapa y sin el contorno de su green no se detecta:
  su «green» sale en la salida. Se corrige a mano en la ficha
- [ ] Una plantilla de partida cuyo campo se ha retirado cae sin avisar en otro campo
- [ ] Si la web se publicara sin su migracion, un cambio de greens o una retirada en cola
  frenaria la subida de lo demas (hoy no pasa: se migra antes de publicar)
- [ ] Dos moviles que corrigen la misma tarjeta sin cobertura: vale la ultima que sube
  (la anterior queda en el historial del campo)
- [ ] Las tarjetas de los campos salen de resumenes de busqueda, no de la tarjeta de cada
  campo: hay que repasarlas al guardar. Lo mas flojo es el valor de campo y el slope (y si
  son de caballeros o de damas, que se deduce de la longitud). De los 506 del catalogo,
  51 no tienen tarjeta util (30 sin datos, 13 que no son un campo y 8 incompletas), y
  varios van marcados como dudosos en sus notas
- [ ] Los metros del hoyo solo salen si el campo guardado tiene los mismos pares que la
  tarjeta y la barra se llama igual; no se guardan con el campo ni se ven sin red
- [ ] Los guiones que juntan los lotes de la extraccion (`generar_md.py`, `validar.py`)
  no estan en el repo: lo que queda es su resultado, `datos/tarjetas/tarjetas.json`
- [ ] El modelo de barra no distingue caballeros de damas: va en el nombre («Rojas (damas)»)
- [ ] Los topes de fotos y retos se miran sin bloqueo: dos subidas a la vez pueden pasarse por una
- [ ] No se ha podido probar contra el Supabase de verdad que acepte una foto entera
  (unos 450 KB por llamada): si falla, sale como corte de red y se reintenta cada vez mas tarde
- [ ] El muro solo se refresca al abrir «Peña»; el album de una partida, cuando cambia
  su numero de fotos
- [ ] El progreso de los retos se calcula con las partidas que hay en el movil
- [ ] El recorrido de ejemplo no tiene prueba automatica de pantallas en el repo: si se
  quita un elemento marcado con `data-guia`, ese paso se queda sin señalar
- [ ] Volcado automatico de la base de datos en un sitio privado (ahora: copia manual desde «Yo»)
- [ ] Quitar jugadores de una partida ya empezada (anadir ya se puede, desde «Mas»)
- [ ] La cabecera de la partida (`juegos`, `ajustes`) no lleva version: si dos moviles la
  cambian a la vez, vale el ultimo
- [ ] La ubicacion de un campo se puede cambiar pero no borrar
- [ ] Las ligas solo suman puntos Stableford (aunque la partida tenga otro juego principal)
- [ ] Con el nivel «completo» la salida se marca en la fila; penalidad y bunker siguen en el detalle
- [ ] `golf_crear_invitado` no mira en el servidor si el nombre ya existe (la app reutiliza al
  que ya se llama asi; haria falta una migracion para cerrarlo tambien por la API)
- [ ] Las rayas de quien llega tarde cuentan como hoyos jugados en «Estadisticas» (le bajan la
  media de esa vuelta). Distinguirlas de «levanto la bola» pide guardar el motivo de la raya
- [ ] El enlace en directo no caduca solo: vale hasta que alguien de la partida lo anula o
  se borra la partida. El handicap de campo de cada jugador viaja con el (hace falta para
  el marcador) y de el se puede deducir su indice de forma aproximada
- [ ] En una partida de antes de los juegos, si se editan sus juegos desde «Mas» los golpes
  de cada uno quedan como puestos a mano: cambiar despues el handicap de campo no los mueve
- [ ] Si una casilla se junto sola con lo de otro movil, deshacer no la toca y avisa, aunque
  no haya deshecho nada
- [ ] Si la unica fila sin golpes de un hoyo esta en duda, «Confirmar hoyo» no hace nada y
  no dice por que (el selector «¿Cual vale?» si esta a la vista)
- [ ] Con plantillas muy grandes (8 jugadores, varios juegos) caben menos de 6 y las mas
  antiguas se van sin avisar
- [ ] «Que me juego» solo sale en el primer hoyo sin acabar: si el grupo se salta uno, no
  aparece en los siguientes hasta volver a el

## Pendiente en Mimes (visto el 2026-12-25)

- [ ] Quien entro con Google antes de la v17 tiene su nombre completo en `profiles`,
  visible para cualquier usuario registrado
- [ ] Mover `SUPABASE_DB_URL` a un Environment de GitHub limitado a `main`: ahora puede
  leerlo un workflow de cualquier rama (solo afecta a quien pueda hacer push)
- [ ] El "modo visita" solo esta en la interfaz: por la API, un dueno aun puede cambiar
  stats y afinidad de su Mime cedido (policy `dueno_manages_mime`) y cobrar mas PM
- [ ] Con el modo visita, los pasos `care-actions` y `care-difficulty` del tutorial se
  quedan sin elemento que senalar si el usuario no cuida ningun Mime

## Inmediato (en progreso)

### Mini-juegos avanzados — COMPLETO (2026-07-14)
Las 6 acciones tienen juego avanzado (recompensa x1.5 stats, afinidad peso 0.15):
- [x] `alimentar` → FeedCatchGame (cesta que atrapa comida, evita la podrida)
- [x] `limpiar` → ScrubGame (campo minado con esponja)
- [x] `jugar` → BasketGame (tirachinas con fisica parabolica)
- [x] `carino` → SimonHeartsGame (Simon dice con corazones, 3 rondas)
- [x] `descansar` → LullabyGame (timing en barra oscilante, 3 aciertos)
- [x] `vestir` → OutfitMemoryGame (memoriza 3 prendas y eligelas en grid 3x3)

### Pools aleatorios de mini-juegos (2026-07-19)
- [x] Motor `pickGame(action, difficulty)` con anti-repeticion — elige al azar del pool
- [x] Segunda tanda: 12 juegos nuevos → 2 por pool
- [x] Tercera tanda: 12 juegos mas → **3 por pool, 36 en total**
- [x] Carga perezosa: cada juego es un chunk que se descarga al elegirlo (defineAsyncComponent + precarga en pickGame)
- [ ] Cuarta tanda (si algun dia se quiere mas variedad): anadir un juego = crear el .vue + una linea en el pool

## Bugs conocidos

### ~~RestGame tiene logica invertida~~ RESUELTO (2026-04-06)
- Se anadio `timeoutIsWin` a `MiniGameConfig` en `types.ts`
- `descansar` tiene `timeoutIsWin: true`
- `MiniGameShell` usa `!!config.timeoutIsWin` en vez de `false` fijo cuando el timer llega a 0

### ~~Mini-juegos arrancan antes de la countdown~~ RESUELTO (2026-04-06)
- FeedGame, LoveGame, PlayGame: cambiado `onMounted` por `watch(active)` para iniciar intervalos solo cuando `active=true`

### ~~Estrellas de RestGame con Math.random() en template~~ RESUELTO (2026-04-06)
- Posiciones precalculadas en `onMounted` y guardadas en ref `starPositions`

### ~~vue-tsc: 14 errores de tipos bloqueando `npm run build`~~ RESUELTO (2026-04-11)
- `e.touches[0]` sin guardar en `MimeCharacter.vue` y `CleanGame.vue` — anadido early return
- Acceso aleatorio a arrays (`FOODS[...]`, `HEARTS[...]`, `CLOTHES[...]`, `EMOJIS[...]`, `WRONG_COLORS[...]`) devolvia `string | undefined` bajo strict. Anadido fallback `?? '<emoji-default>'` en FeedGame, LoveGame, PlayGame, DressGame
- `el.textContent = emojis[...]` en `useHeartBurst.ts` esperaba `string | null`. Fix: `?? ''`
- `applyLazyDecay` en `mimeService.ts` tipado como `MimeFromDB → MimeFromDB` destruia la propiedad `cuidador_name` de `MimeWithNames` en `DashboardView.vue`. Fix: generico `<T extends MimeFromDB>(mime: T): Promise<T>`
- `activeGame` en `CareScreen.vue` usaba `ReturnType<typeof Object.values<typeof ACTION_GAMES>>` (tipo array absurdo). Fix: `shallowRef<Component | null>(null)` importando `Component` de vue

## Codigo muerto / Limpieza

Resuelto (2026-07-14):
- Eliminados `ActionButton.vue` (sin uso) y el CSS residual `.mood-selector`/`.mood-btn` de HomeView
- Botones de Reset y debug de crecimiento ahora solo visibles en desarrollo (`import.meta.env.DEV`) — en el build de produccion desaparecen solos

## Mejoras tecnicas pendientes

### ~~Manejo de errores en guardado a Supabase~~ RESUELTO (2026-07-14)
- `persistCareActionResult()` ahora devuelve `{ error: string | null }` recogiendo el primer error de las 3 escrituras
- CareScreen muestra un toast rojo ("No se pudo guardar. Revisa tu conexion.") si el guardado falla

### ~~Router guard tiene gap de auth~~ RESUELTO (2026-07-14)
- `userStore` expone `waitUntilReady()` — promesa que se resuelve cuando `init()` termina (con try/finally para no colgarse si Supabase falla)
- El guard hace `await waitUntilReady()` antes de decidir; ya no deja pasar a rutas protegidas durante la carga inicial
- De paso: la redireccion login→dashboard del guard era codigo muerto (el early-return de rutas publicas la saltaba); ahora funciona

### ~~Picker de dificultad usa Teleport innecesario~~ RESUELTO (2026-07-14)
- Quitado el `<Teleport to="body">`; el picker usa `position: fixed` con estilos scoped, igual que MiniGameShell

### ~~Escrituras de PM con valor absoluto (race condition)~~ RESUELTO (2026-07-14)
- Migracion v7: RPC `add_points(p_delta)` (delta atomico) y RPC `expire_cesion(p_mime_id)` (cierre de cesion con FOR UPDATE que paga una sola vez)
- `addPoints()` y `checkCesionExpiry()` usan los RPCs con fallback al metodo antiguo si la v7 no esta ejecutada
- `updateUserPoints()` (absoluto) queda solo para los resets de pruebas

### Auditoria de seguridad (2026-07-19) — resuelto y asumido
Corregido en migracion v9 (`202607192030_harden_rls.sql`):
- [x] ALTA: un cuidador podia robar un Mime (update de `dueno_id`) — trigger `protect_mime_identity` (dueno_id inmutable; cesion solo la toca el dueno o los RPCs)
- [x] MEDIA: `profiles` era legible sin login (rol anon) — policy SELECT restringida a `authenticated`
- [x] BAJA: un participante podia editar el texto de los mensajes — trigger `protect_message_update` (solo `read`)
- [x] BAJA: interpolacion de nombre de archivo en apply-migrations.sh — validacion de caracteres

Riesgos evaluados y ASUMIDOS (juego casual, solo afectan al propio tramposo):
- `add_points` sin limite de delta y columnas `puntos_mimes`/`owned_accessories` escribibles por el propio usuario (coherente con el truco MIMESTATS)
- Un cuidador puede inflar la `afinidad` de un Mime que cuida (max ~100 PM por cesion)
- `claim_mime` sin rate-limit de intentos de codigo (ventana corta, reversible)

### Tests automatizados (parcial)
- [x] `MimeModel` cubierto con Vitest — 20 tests (`npm run test`) (2026-07-14)
- [ ] Pendiente: tests de `helpers.ts` y de los RPCs (contra un Supabase local)

## Features pendientes (de GAME_DESIGN.md y ARCHITECTURE.md)

### Prioritarias
- [x] **Decay de stats por tiempo**: Implementado como lazy decay — se calcula al cargar el Mime en Dashboard y CareScreen. Usa `applyLazyDecay()` en mimeService que calcula horas desde `last_decay_at` y persiste el resultado (2026-04-06)
- [x] **Generacion de PM**: Implementado via sistema de cesion — al terminar 7 dias, cuidador recibe afinidad * 100 PM (2026-04-07)
- [x] **Abandono automatico**: `checkAbandon()` en mimeService — se ejecuta al cargar el Dashboard. Si afinidad < 10%, limpia `cuidador_id` y el Mime vuelve al dueno (2026-04-06)

### Plataforma
- [x] **PWA instalable** — manifest + icono SVG + service worker (red-primero para HTML, cache-primero para assets con hash). Instalable en movil con icono propio (2026-07-14)
- [ ] **Configurar Capacitor** (iOS + Android) — la PWA cubre gran parte; Capacitor solo si hacen falta APIs nativas
- [ ] **Push notifications** cuando un Mime necesita cuidado — requiere backend de push (Edge Function + VAPID); como paliativo, las tarjetas muestran badge ❗ cuando la media de stats < 30
- [ ] **Modo offline** con sincronizacion posterior — el SW ya da shell offline; falta cola de escrituras

### Social
- [ ] **Conexion QR** (presencial) — la tabla `connections` existe pero no se usa. El sistema de share_code es el fallback
- [x] **Mensajeria Mime** — el dueno escribe desde su MimeCard (boton 💬) y el Mime lo "dice" al cuidador en CareScreen con burbuja tocable. Cola de no-leidos + marca de leido (policy v7) (2026-07-14)
- [x] **Supabase Realtime** — "Mis Mimes" se actualiza en vivo (UPDATE de mimes via publicacion v7) y la burbuja de mensajes llega en vivo al cuidador (2026-07-14)

### Visual
- [x] **Objetos interactivos** en la habitacion — MimeRoom + RoomObject con objetos por personalidad (2026-04-07)
- [x] **Dia/noche** segun hora real — useDayNight composable con 4 fases (2026-04-07)
- [x] **Habitaciones tematicas** por personalidad — aventurero=verde, tranquilo=lila, picaro=naranja (2026-04-07)
- [x] **Crecimiento visual** del Mime segun dia de cesion — 40% dia 1 a 100% dia 6-7 (2026-04-07)
- [x] **Renombrar Mimes** — boton editar en MimeCard, modal en Dashboard (2026-04-07)
- [x] **Ola 1 de viralidad** — voz Animalese, historico de mensajes, compartir logros (canvas+Web Share), Mime Legendario dorado (3 cesiones), bonus de video 3x5 PM/dia (placeholder de ads), finde x2 afinidad y aura por hitos de afinidad. Migracion v10 (2026-07-19)
- [ ] **Decoracion personalizable**
- [x] **Accesorios/ropa** para vestir al Mime — 5 accesorios equipables sobre el pelo (MimeCharacter prop `accessory`), visibles en care screen y tarjetas (2026-07-14)
- [x] **Sonidos/efectos** al interactuar — useSfx con Web Audio sintetizado (tap/success/fail/coin) + vibracion, toggle 🔊/🔇 persistido (2026-07-14)

### Economia
- [x] **Tienda de accesorios** con PM — 5 items (30-150 PM) en modal del dashboard (boton 🛍️), compra atomica con devolucion si falla (2026-07-14)
- [x] **Recompensas diarias** por login — modal al entrar al dashboard con recompensa por racha (10/15/20/25/35/50/75 PM segun dia 1..7+). RPC `claim_daily_reward` atomica e idempotente. Migracion v5 (2026-04-10)
- [ ] **Acciones premium** que suben mas la afinidad (necesarias para llegar al 100%)

### Onboarding
- [x] **Mime inicial** — al registrarse el jugador recibe un Mime sin dueno para cuidar desde el primer momento; al acabar su semana cobra los PM y el Mime pasa a ser suyo. Desbloquea el loop principal en el minuto 0 y alimenta el social. Migracion v13 (2026-07-25)
- [x] **Tutorial interactivo** — overlay global con spotlight y tooltip flotante que guia al usuario por dashboard y care screen. 15 pasos cubriendo bienvenida, mis mimes, compartir, cesion, adoptar, acciones de cuidado, dificultad avanzada, accesorios, mensajes, stats, economia, tienda y sonido (ampliado 2026-07-17). Auto-arranque la primera vez (`profile.tutorial_completed = false`) o relanzable con el boton `?` del header. Persistencia via RPC `mark_tutorial_completed`. Migracion v6 (2026-04-11)

## Progreso del Roadmap (de ARCHITECTURE.md)

| Fase | Estado | Notas |
|------|--------|-------|
| Fase 0: Scaffolding | **Completada** | Vue 3 + TS + Vite, MimeCharacter portado, Supabase creado |
| Fase 1: Loop local | **Completada** | MimeModel, CareScreen, StatBar, mini-juegos, movimiento |
| Fase 2: Backend + Auth | **Completada** | Auth OK, schema OK, RLS OK, lazy decay OK, abandono auto OK, PM via cesion OK |
| Fase 3: Core Social | **Parcial** | Compartir OK, vista mimes a cargo OK, cesion 7 dias OK. Falta: QR, realtime |
| Fase 4: Mensajeria | No iniciada | |
| Fase 5: Lanzamiento | No iniciada | |
