# 02 - Base de Datos (Supabase / PostgreSQL)

## Conexion

- **Proyecto Supabase**: `igcvucyhcfyupmzstoqg`
- **URL**: `https://igcvucyhcfyupmzstoqg.supabase.co`
- **Auth**: Email + password (Supabase Auth)
- **Confirmacion email**: Activa. Site URL configurado como `https://angelrodriguez-source.github.io/Mimes-Care-Corp/` (actualizar en Supabase Dashboard > Authentication > URL Configuration).

## Tablas

### `profiles`
Extiende `auth.users` con datos del juego. Se crea automaticamente via trigger al registrarse.

| Columna | Tipo | Default | Descripcion |
|---------|------|---------|-------------|
| `id` | UUID PK | (de auth.users) | FK a auth.users, ON DELETE CASCADE |
| `display_name` | TEXT | 'Jugador' | Nombre visible en el juego |
| `avatar_url` | TEXT | null | No usado aun |
| `puntos_mimes` | INTEGER | 100 | Moneda del juego |
| `last_daily_claim_date` | DATE | null | Fecha local del ultimo reclamo de recompensa diaria (v5) |
| `daily_streak` | INTEGER | 0 | Dias consecutivos de reclamo de recompensa diaria (v5) |
| `tutorial_completed` | BOOLEAN | false | Si el usuario ya completo el tutorial interactivo (v6) |
| `created_at` | TIMESTAMPTZ | now() | |

### `mimes`
Cada Mime con su dueno, cuidador, personalidad, color y 6 stats.

| Columna | Tipo | Default | Descripcion |
|---------|------|---------|-------------|
| `id` | UUID PK | gen_random_uuid() | |
| `dueno_id` | UUID FK | (obligatorio) | Quien lo creo (profiles.id), CASCADE |
| `cuidador_id` | UUID FK | null | Quien lo cuida ahora (profiles.id), SET NULL |
| `nombre` | TEXT | (obligatorio) | Nombre del Mime |
| `personalidad` | TEXT | (obligatorio) | CHECK: 'aventurero', 'tranquilo', 'picaro' |
| `color_theme` | TEXT | (obligatorio) | CHECK: 'celeste', 'lila', 'melocoton' |
| `hambre` | INTEGER | 70 | 0-100 |
| `higiene` | INTEGER | 70 | 0-100 |
| `diversion` | INTEGER | 70 | 0-100 |
| `carino` | INTEGER | 70 | 0-100 |
| `energia` | INTEGER | 70 | 0-100 |
| `apariencia` | INTEGER | 70 | 0-100 |
| `afinidad` | REAL | 0 | 0-100, vinculo dueno-cuidador |
| `share_code` | TEXT UNIQUE | null | Codigo de 6 chars para compartir (temporal) |
| `last_decay_at` | TIMESTAMPTZ | now() | Ultima vez que se aplico decay |
| `cesion_start` | TIMESTAMPTZ | null | Inicio de la cesion (cuando un cuidador adopta). null = sin cesion activa |
| `created_at` | TIMESTAMPTZ | now() | |

### `connections`
Conexiones entre usuarios (via QR presencial). No se usa actualmente en la app — el sistema de share_code lo reemplazo.

| Columna | Tipo | Descripcion |
|---------|------|-------------|
| `id` | UUID PK | |
| `user_a_id` | UUID FK | profiles.id |
| `user_b_id` | UUID FK | profiles.id |
| `connected_at` | TIMESTAMPTZ | |
| UNIQUE | | (user_a_id, user_b_id) |

### `care_actions`
Log de cada accion de cuidado. Historial y auditoria.

| Columna | Tipo | Descripcion |
|---------|------|-------------|
| `id` | UUID PK | |
| `mime_id` | UUID FK | mimes.id |
| `cuidador_id` | UUID FK | profiles.id |
| `action_type` | TEXT | CHECK: alimentar, limpiar, jugar, carino, descansar, vestir |
| `puntos_cost` | INTEGER | PM gastados |
| `created_at` | TIMESTAMPTZ | |

### `messages`
Mensajes dueno <-> cuidador via Mime. No implementado en la app aun.

| Columna | Tipo | Descripcion |
|---------|------|-------------|
| `id` | UUID PK | |
| `mime_id` | UUID FK | mimes.id |
| `sender_type` | TEXT | CHECK: 'dueno', 'mime' |
| `content` | TEXT | |
| `read` | BOOLEAN | default false |
| `created_at` | TIMESTAMPTZ | |

### `golf_jugadores` (v16)

Jugadores de MimesGolf. Ver [09-MIMESGOLF.md](09-MIMESGOLF.md).

| Columna | Tipo | Descripcion |
|---------|------|-------------|
| `id` | UUID PK | Al que apuntaran las partidas |
| `apodo` | TEXT | 1-30 caracteres |
| `email` | TEXT UNIQUE | En minusculas. null = invitado sin acceso. Solo lo lee el admin |
| `rol` | TEXT | 'admin' o 'jugador'. No se cambia desde la app |
| `activo` | BOOLEAN | false = de baja. No se borran filas |
| `indice` | NUMERIC(3,1) | Ultimo indice de handicap usado (v18) |

Funciones: `golf_yo()` (que soy: miembro, no_invitado o sin_google), `golf_mi_id()`,
`golf_es_miembro()`, `golf_es_admin()`, `golf_admin_jugadores()` (lista con correos).

### Partidas de golf (v18)

Tablas cerradas (sin GRANT ni policies); se usan solo por las funciones de abajo.

| Tabla | Que guarda |
|-------|------------|
| `golf_campos` | Nombre, `hoyos` JSONB `[{n, par, hcp}]`, `barras` JSONB `[{nombre, slope, valor}]` |
| `golf_ligas` | Nombre, `mejores` (cuantas partidas cuentan; null = todas), activa |
| `golf_partidas` | Copia del campo, fecha, modalidad, porcentaje, estado (`en_juego`, `cerrada`, `borrada`), liga |
| `golf_partida_jugadores` | Quien juega, indice, barra y golpes que recibe |
| `golf_golpes` | Un hoyo de un jugador: golpes o raya, putts, salida, penalidad, bunker, `version` |
| `golf_historial` | Que habia antes de cada correccion y quien la hizo |
| `golf_estreno` | Hash del codigo de un solo uso del primer admin |

| Funcion | Que hace |
|---------|----------|
| `golf_sincronizar(desde)` | Jugadores, campos y ligas, y las partidas cambiadas desde esa fecha |
| `golf_guardar_campo(p)`, `golf_guardar_liga(p)`, `golf_crear_invitado(id, apodo)` | Altas y correcciones de cualquier jugador |
| `golf_crear_partida(p)` | Alta; repetirla no cambia nada |
| `golf_editar_partida(id, cambios)` | Estado, liga y golpes recibidos. Solo quien juega, quien la creo o el admin |
| `golf_apuntar(partida, dispositivo, golpes)` | Lote de hoyos. Devuelve version o conflicto por cada uno |
| `golf_estrenar(codigo, apodo)` | Primer administrador |

Errores propios: `GF001` cerrada, `GF002` no existe, `GF003` sin permiso, `GF004` codigo no
valido, `GF005` numero de jugadores, `GF006` hoyo que no se juega, `GF007` apodo ya usado,
`GF008` imagen no valida o demasiado grande, `GF009` no caben mas fotos o retos.

### Varios juegos, perfil y ubicacion (v20)

Solo anade: los moviles con la version anterior abierta siguen funcionando.

| Donde | Que anade |
|-------|-----------|
| `golf_partidas` | `juegos` JSONB (lista de juegos: formato, bandos, quien juega, porcentaje, golpes a mano, valor, variantes) y `ajustes` JSONB (tipo, final a ciegas, unidad, concursos por hoyo). Sin `juegos` vale la modalidad de la v18 |
| `golf_golpes` | `extra` JSONB: lo que piden algunos juegos en un hoyo (eleccion del lobo, premios, concursos) |
| `golf_jugadores` | `perfil` JSONB (color, barras, nivel de detalle, lema, plantillas; maximo 6000 bytes) y `perfil_en` (cuando lo guardo por primera vez) |
| `golf_campos` | `lat`, `lon` (las dos o ninguna) y `greens` JSONB con el centro de cada green marcado por el grupo |

| Funcion | Que hace |
|---------|----------|
| `golf_guardar_perfil(cambios)` | Cada uno cambia su apodo, indice y perfil. Nunca correo ni rol |
| `golf_marcar_green(campo, hoyo, lat, lon)` | Guarda o borra el centro de un green |
| `golf_editar_partida` | Ademas: `juegos`, `ajustes` y `anadir` (jugadores a media partida; exige partida en juego y jugadores de alta) |
| `golf_juegos_ok`, `golf_hoyos_partida_ok` | Validan forma y tamano de lo que llega en JSON |

`golf_yo()` devuelve tambien `nuevo` (aun no ha guardado su perfil) y el perfil. Los
validadores usan jsonpath en modo `strict`: en modo laxo los filtros desenvuelven las listas.

### Seguir una partida en directo (v21)

Solo anade. `golf_partidas.enlace` (UUID al azar, unico; null mientras nadie lo pida).

| Funcion | Que hace |
|---------|----------|
| `golf_compartir_partida(id, si)` | Devuelve el enlace de la partida, creandolo si no lo tenia; con `si` a false lo anula (con null falla: no se toca nada). Solo quien juega, quien la creo o el admin. Apunta en `golf_historial` quien la abrio o la cerro, sin el enlace |
| `golf_ver_partida(enlace)` | **La unica funcion de golf abierta a `anon`.** Devuelve esa partida en solo lectura, dato a dato: campo, hoyos, juegos sin `valor`, de `ajustes` solo `tipo`, `ciegos` y `concursos`, apodo y color de sus jugadores (el color solo si es `#rrggbb`), sus golpes de ventaja en esa partida, y los golpes. Ni correos, ni indices, ni nadie mas del grupo. Con final a ciegas, los hoyos tapados no salen del servidor hasta cerrar (y si `ciegos` no es un numero, se tapa todo). Sin enlace valido devuelve null |
| `golf_sincronizar` | Ademas: `compartida` en cada partida (si tiene enlace vivo). El enlace no baja nunca por aqui |

Anular el enlace lo borra: el viejo deja de valer y, si se vuelve a compartir, es otro.
Al borrar una partida, un disparador (`golf_partidas_sin_enlace`) le quita el enlace. La
v21 tambien cierra el contador `golf_historial_id_seq` a `anon` y `authenticated`.

### Fotos de perfil, momentos y retos (v22)

Solo anade. Las imagenes se guardan en la base de datos (BYTEA), ya encogidas por el
movil: no hay bucket de Storage, asi que las reglas de quien ve que son las mismas de
siempre (tablas cerradas, todo por funciones). Solo se admite JPEG.

| Tabla | Que guarda |
|-------|------------|
| `golf_fotos_perfil` | Una foto por jugador (maximo 60 KB) y cuando cambio |
| `golf_momentos` | Fotos de una partida: hoyo (o ninguno), autor, pie de 140 letras, imagen (maximo 600 KB) y miniatura (maximo 40 KB) |
| `golf_retos` | Retos: nombre, tipo, meta, fechas (entre 2000 y 2100) y `de` (null = de la peña; si no, personal de ese jugador) |

| Funcion | Que hace |
|---------|----------|
| `golf_poner_foto(imagen, jugador)` | Pone o quita (con null) la foto propia. La de otro, solo si es un invitado (sin correo) o lo hace el admin |
| `golf_ver_fotos(ids)` | Fotos de perfil de hasta 40 jugadores, con su version |
| `golf_subir_momento(p)` | Sube una foto a una partida en la que se juega (o que se creo, o admin). Repetirla no cambia nada. Topes: 60 por partida y unos 300 MB en total (`GF009`). Antes de mirar el tope borra las fotos de partidas borradas hace mas de 30 dias |
| `golf_momentos(partida, antes, sin)` | Sin partida: el mural del grupo, de 24 en 24. Con partida: las suyas. Con miniatura, sin la imagen entera; los ids de `sin` vuelven sin miniatura (el movil ya la tiene) |
| `golf_momento(id)` | La imagen entera |
| `golf_borrar_momento(id)` | La quita quien la subio, quien creo la partida o el admin. Si la partida esta borrada no le cambia la fecha (cuenta el mes de la purga) |
| `golf_guardar_reto(p)` | Crea, corrige o borra un reto. Solo su creador o el admin; nadie convierte uno de la peña en personal ni al reves. Topes: 30 por jugador y 400 en total |
| `golf_sincronizar` | Ademas: `foto` (version) en cada jugador, `retos` (los de la peña y los personales propios) y `fotos` (cuantas) en cada partida |
| `golf_ver_partida` | La misma de la v21, pero quita `tiros` del `extra`: el golpe a golpe no sale por el enlace publico. Tampoco salen fotos |
| `golf_imagen`, `golf_en_base64` | Internas: validan y convierten. Cerradas a todos |

El golpe a golpe no tiene tabla: va en `golf_golpes.extra.tiros` como un texto corto
(«Dc.7g.P.Po» = driver a calle, hierro 7 a green, dos putts). El progreso de los retos
tampoco se guarda: se calcula en el movil con las partidas.

### Campos de todos: autoria, historial, retirada y greens (v23)

Solo anade. `golf_campos` gana `creado_en`, `actualizado_por`, `retirado_en` y
`retirado_por` (los campos anteriores quedan sin fecha de alta).

| Tabla | Que guarda |
|-------|------------|
| `golf_campos_historial` | Los cambios de cada campo: quien, que (`creado`, `tarjeta`, `greens`, `retirado`, `recuperado`), cuando y un `detalle` (la tarjeta anterior, o los hoyos tocados). Guarda el alta, los ultimos 40 de tarjeta y retirada, y los ultimos 20 de greens. Cerrada: se lee por funcion |

| Funcion | Que hace |
|---------|----------|
| `golf_guardar_campo(p)` | La misma, pero apunta quien lo crea y quien lo cambia. Si no cambia nada (nombre, hoyos, barras, sitio) no deja rastro |
| `golf_poner_greens(campo, greens)` | Pone o borra (con null) varios greens de una vez; los que no se nombran se quedan. Si no cambia nada no deja rastro; los del mismo jugador en 6 horas van en un solo apunte. `golf_marcar_green` pasa por ella |
| `golf_retirar_campo(campo, retirar)` | Retira o recupera un campo. Solo quien lo creo o el admin (`GF003`). No borra nada |
| `golf_historial_campo(campo)` | Los cambios de un campo, del mas reciente al primero |
| `golf_sincronizar` | Ademas, en cada campo: `creadoPor`, `creadoEn`, `editadoPor`, `editadoEn` y `retirado` |
| `golf_greens_ok`, `golf_campo_apuntar` | Internas: validan los greens y escriben el historial. Cerradas a todos |

### Mensajes de la peña (v24)

Solo anade. Detalle en [09-MIMESGOLF.md](09-MIMESGOLF.md), seccion «Mensajes de la peña».

| Tabla | Que guarda |
|-------|------------|
| `golf_mensajes` | Un mensaje: `de`, `para` (NULL = toda la peña), `privado` (solo lo ven los dos; exige `para`), `texto` (hasta 500), `creado_en`, `cambiado_en` y `borrado_en` (borrado = fila sin texto). El id lo pone el movil. Cerrada |
| `golf_mensajes_leidos` | Hasta que momento ha leido cada jugador cada conversacion (`'pena'` o el id del otro). Cerrada |

| Funcion | Que hace |
|---------|----------|
| `golf_enviar_mensaje(p)` | Guarda un mensaje de quien llama. Repetir el mismo id no hace nada (y el id de un mensaje ajeno ni se pisa ni se delata). El destinatario ha de tener cuenta y estar de alta (`GF002`); 300 al dia (`GF009`) |
| `golf_mensajes(desde)` | Lo que puede ver quien llama: lo no privado y los privados en los que esta. Sin `desde`, los 300 ultimos y lo ultimo de cada conversacion privada suya; con el, lo cambiado desde entonces (tambien los borrados, para quitarlos), de 300 en 300: `mas` dice si la tanda venia llena y `hasta`, desde cuando pedir la siguiente. Devuelve ademas sus marcas de leido |
| `golf_mensajes_antes(hilo, antes)` | Los 50 anteriores de una conversacion |
| `golf_leer_mensajes(hilo, hasta)` | Apunta hasta donde ha leido quien llama; nunca retrocede ni pasa de ahora |
| `golf_borrar_mensaje(id)` | Quien lo escribio; el admin, solo los no privados (`GF003`). Un privado ajeno «no existe» (`GF002`) |
| `golf_mensaje_json`, `golf_hilo_ok` | Internas. Cerradas a todos |

### Piques: insultos y halagos (v25)

Solo anade. Detalle en [09-MIMESGOLF.md](09-MIMESGOLF.md), seccion «Tocar a un jugador: mensajes, insultos y halagos».

| Tabla | Que guarda |
|-------|------------|
| `golf_mensajes` | Dos columnas mas: `clase` (`'insulto'` o `'halago'`) y `emoji`. O van las dos y el mensaje es para alguien, o ninguna |
| `golf_frases` | La lista de la peña: `clase`, `emoji`, `texto` (3 a 140), `creada_por` (NULL = de serie) y `retirada_en` (quitar no borra). Veinte de serie. Cerrada |

| Funcion | Que hace |
|---------|----------|
| `golf_enviar_mensaje(p)` | Ademas admite `clase` y `emoji`: un pique va para alguien y lleva un emoticono valido (`22023` si no) |
| `golf_frases()` | La lista sin las quitadas |
| `golf_guardar_frase(p)` | Anade una frase de quien llama; si ya estaba, devuelve la que habia. 40 nuevas por jugador y dia y 400 en total (`GF009`) |
| `golf_retirar_frase(id)` | Quien la puso o un admin (`GF003`); las de serie, solo el admin |
| `golf_emoji_ok`, `golf_frase_limpia` | Internas: que es un emoticono (por lista de lo que vale) y la frase sin lo que no se ve. Cerradas a todos |
| `golf_mensaje_json` | Un mensaje borrado baja sin `clase` ni `emoji` |

### Avisos de mensajes nuevos (v26)

Solo anade. Necesita la extension `pg_net` (si no se puede crear, todo sigue igual y no salen avisos).
Detalle en [09-MIMESGOLF.md](09-MIMESGOLF.md), seccion «Avisos de mensajes nuevos».

| Tabla | Que guarda |
|-------|------------|
| `golf_avisos_claves` | Una fila: el par de claves con el que se firman los avisos. La privada no sale de aqui |
| `golf_avisos_firmas` | Por servicio de avisos (`origen`), una firma ya hecha y cuando caduca. Las renueva `scripts/avisos-firmar.mjs` |
| `golf_avisos_suscripciones` | Por navegador: `endpoint`, `jugador`, la huella de su `secreto`, `solo_mios` y hasta cuando vale la prueba pedida |
| `golf_avisos_envios` | Que peticion de pg_net fue a que direccion, para quitar las que el servicio da por muertas |
| `golf_avisos_pruebas` | Los avisos de prueba pedidos por cada jugador, para limitarlos (uno cada 10 s, veinte al dia) |

Las cuatro, cerradas (RLS y sin permisos).

| Funcion | Que hace |
|---------|----------|
| `golf_avisos(endpoint)` | La clave publica y como esta este navegador: `{clave, activo, soloMios}` |
| `golf_avisos_suscribir(p)` | Apunta o actualiza el navegador de quien llama. Solo direcciones de servicios conocidos (`22023`); diez por jugador |
| `golf_avisos_quitar(endpoint)` | Da de baja uno de los suyos |
| `golf_avisos_probar(endpoint)` | Manda un aviso de prueba a uno de los suyos. Limitado por jugador; `false` si no ha salido |
| `golf_aviso_ver(secreto)` | **Abierta sin sesion**: con el secreto de un navegador dice cuantos mensajes tiene sin leer su jugador y cual es el ultimo. Sin secreto bueno, `NULL` |
| `golf_avisar_mensaje()` | Disparador de `golf_mensajes`: llama a los navegadores de los destinatarios. Nunca impide guardar el mensaje |
| `golf_aviso_origen`, `golf_aviso_huella`, `golf_aviso_sin_leer`, `golf_aviso_llamar`, `golf_avisos_soltar` (disparador: suelta los navegadores de una ficha que cambia de correo o se da de baja), `golf_avisos_origenes`, `golf_avisos_limpiar` | Internas, cerradas a todos. Las dos ultimas las usa el trabajo de firmas |

La v15 (`_heartbeat`, `keepalive_ping()`) es el latido del keepalive. La v17 cierra
`log_pm` y `create_starter_mime` y guarda solo el nombre de pila de Google.


### Publicaciones en el muro y «me gusta» (v27)

Solo anade (`202701030900_golf_publicaciones.sql`). Una publicacion es un momento **sin partida**:
`golf_momentos.partida_id` pasa a admitir NULL. Detalle en [09-MIMESGOLF.md](09-MIMESGOLF.md), «El muro de la peña».

| Tabla | Que guarda |
|-------|------------|
| `golf_momentos` | Ademas de las fotos de partida, las publicaciones: sin partida ni hoyo, y con texto de hasta 500 letras (el pie de una foto de partida sigue en 140). Lo vigila `golf_momentos_forma` |
| `golf_momentos_gustan` | A quien le gusta que foto (`momento`, `jugador`). Cerrada; se va con la foto o con el jugador |

| RPC | Que hace |
|-----|----------|
| `golf_subir_momento(p)` | Redefinida: `partida` es opcional. Sin ella es una publicacion (con `hoyo` → `22023`); veinte por jugador y dia (`GF009`), ademas del tope total |
| `golf_muro(antes, sin)` | El muro: publicaciones y fotos de partidas vivas, de 24 en 24, con miniatura, `gustan` y `meGusta`. `partida`, `campo` y `fecha` van a null en una publicacion |
| `golf_gustar(id, si)` | Pone o quita el «me gusta» de quien llama. Devuelve `{gustan, meGusta}`. `GF002` si la foto no esta (o su partida esta borrada) |
| `golf_momento(id)`, `golf_borrar_momento(id)` | Redefinidas para admitir publicaciones: la quita quien la subio o el admin |
| `golf_momentos(partida, antes, sin)` | **No cambia**: sigue dando solo fotos de partidas. La usan el album de una partida y las versiones de la app anteriores al muro, que no saben de fotos sin partida |

## Row Level Security (RLS)

Todas las tablas tienen RLS activado. Sin politicas, nadie puede leer ni escribir.

### profiles
| Politica | Operacion | Condicion |
|----------|-----------|-----------|
| `users_read_any_profile` | SELECT | `true` (todos pueden ver nombres) |
| `users_update_own_profile` | UPDATE | `id = auth.uid()` |
| `users_insert_own_profile` | INSERT | `id = auth.uid()` |

> Nota: `users_read_own_profile` (SELECT solo propio) fue reemplazada por `users_read_any_profile` en migration_v2 para poder mostrar nombres de cuidadores/duenos.

### mimes
| Politica | Operacion | Condicion |
|----------|-----------|-----------|
| `mime_visible_to_participants` | SELECT | `dueno_id = auth.uid() OR cuidador_id = auth.uid()` |
| `cuidador_updates_stats` | UPDATE | `cuidador_id = auth.uid()` |
| `dueno_manages_mime` | UPDATE | `dueno_id = auth.uid()` |
| `dueno_inserts_mime` | INSERT | `dueno_id = auth.uid()` |

### care_actions
| Politica | Operacion | Condicion |
|----------|-----------|-----------|
| `cuidador_logs_actions` | INSERT | `cuidador_id = auth.uid()` |
| `participants_view_actions` | SELECT | cuidador o dueno del mime |

### messages
| Politica | Operacion | Condicion |
|----------|-----------|-----------|
| `participants_view_messages` | SELECT | participante del mime |
| `dueno_sends_messages` | INSERT | `sender_type = 'dueno'` + dueno del mime |

## Funciones RPC (SECURITY DEFINER)

Estas funciones se ejecutan con permisos elevados para operaciones cross-user que RLS no permite directamente.

### `claim_mime(p_code TEXT) -> JSON`
Adoptar un Mime usando un codigo de compartir.

**Archivo**: `supabase/migration_v2_share.sql` (actualizado en v3 y v4)

**Logica**:
1. Busca mime por `share_code = p_code`
2. Valida: no es tuyo, no tiene cuidador, no cuidas ya otro mime del mismo dueno
3. Asigna `cuidador_id = auth.uid()`, `cesion_start = NOW()`, limpia `share_code`
4. Retorna `{ success: true, mime_name }` o `{ error: "mensaje" }`

**Restriccion clave**: Solo puedes cuidar 1 Mime de cada dueno. Esto fuerza una red social: necesitas 3 personas distintas para que cuiden tus 3 Mimes.

### `generate_share_code(p_mime_id UUID) -> JSON`
Genera un codigo aleatorio de 6 caracteres para compartir un Mime.

**Logica**:
1. Verifica que el mime es tuyo (`dueno_id = auth.uid()`)
2. Verifica que no tiene cuidador
3. Genera codigo: `upper(substr(md5(random()::text), 1, 6))`
4. Guarda en `mimes.share_code`
5. Retorna `{ success: true, code }` o `{ error }`

### `release_mime(p_mime_id UUID) -> JSON`
El cuidador suelta un Mime (deja de cuidarlo).

**Logica**:
1. Actualiza `cuidador_id = NULL`, `cesion_start = NULL` donde `id = p_mime_id AND cuidador_id = auth.uid()`
2. Retorna `{ success: true }` o `{ error }`

### `claim_daily_reward(p_client_date DATE) -> JSON`
Reclama la recompensa diaria por login. Atomico e idempotente (doble click no paga dos veces).

**Archivo**: `supabase/migration_v5_daily_reward.sql`

**Logica**:
1. `FOR UPDATE` lockea la fila del profile para evitar races
2. Si `last_daily_claim_date = p_client_date` -> devuelve `{ already_claimed: true, reward: 0 }` sin modificar puntos
3. Si el ultimo reclamo fue ayer (`p_client_date - INTERVAL '1 day'`) -> `daily_streak += 1` (cap a 7)
4. Si hubo un hueco (> 1 dia) o nunca reclamo -> `daily_streak = 1`
5. Si la fecha del cliente es anterior al ultimo reclamo -> devuelve `{ error: 'Fecha invalida' }` (reloj del cliente hacia atras)
6. Calcula `reward` segun racha (array `[10, 15, 20, 25, 35, 50, 75]`, dia 7+ = 75 PM cap)
7. Suma `puntos_mimes += reward` en SQL (no reutiliza `updateUserPoints` porque ese escribe valor absoluto y tendria race con otras operaciones)
8. Retorna `{ already_claimed: false, streak, reward, puntos_mimes }`

**Por que el cliente envia la fecha**: Postgres en Supabase esta en UTC. Para que "hoy" se calcule en la zona horaria del usuario, el frontend envia `new Date().toLocaleDateString('sv-SE')` (YYYY-MM-DD en TZ local).

### `mark_tutorial_completed() -> VOID`
Marca el tutorial interactivo como completado para el usuario autenticado.

**Archivo**: `supabase/migration_v6_tutorial.sql`

**Logica**:
1. Lee `auth.uid()` (error si no hay sesion)
2. `UPDATE profiles SET tutorial_completed = TRUE WHERE id = auth.uid()`

Es idempotente (llamarlo N veces deja el campo en `true`) y se ejecuta con `SECURITY DEFINER` por consistencia con el resto de RPCs.

### `add_points(p_delta INTEGER) -> JSON`
Suma (o resta) PM del usuario autenticado de forma atomica. Con `GREATEST(0, ...)` los puntos nunca bajan de 0.

**Archivo**: `supabase/migration_v7_social.sql`

Sustituye las escrituras de valor absoluto en el flujo de mini-juegos y compras (evita que dos operaciones simultaneas se pisen). El frontend (`addPoints()` en mimeService) tiene fallback al metodo antiguo si el RPC no existe.

### `expire_cesion(p_mime_id UUID) -> JSON`
Cierra una cesion caducada de forma atomica: valida que el caller es participante, que la cesion tiene mas de 7 dias, paga `ROUND(afinidad)` PM al cuidador y resetea el Mime (cuidador, share_code, afinidad, cesion_start).

**Archivo**: `supabase/migration_v7_social.sql`

El `SELECT ... FOR UPDATE` garantiza que aunque dueno y cuidador detecten la expiracion a la vez, solo se paga una vez. Devuelve `{ expired, reward, cuidador_id }` o `{ expired: false }`.

## Cambios v7 (migration_v7_social.sql)

Ademas de los dos RPCs anteriores:

| Cambio | Detalle |
|--------|---------|
| `profiles.owned_accessories TEXT[]` | Ids de accesorios comprados en la tienda (default `{}`) |
| `mimes.accessory TEXT` | Id del accesorio equipado (null = ninguno) |
| Policy `participants_update_messages` | UPDATE en `messages` para dueno/cuidador (marcar `read = true`) |
| Publicacion realtime | `mimes` y `messages` anadidas a `supabase_realtime` (con guard de duplicado) |

## Trigger: Registro automatico

Al registrarse un usuario, el trigger `on_auth_user_created` ejecuta `handle_new_user()`:

1. Crea un registro en `profiles` con el `display_name` del metadata
2. Crea 3 Mimes: Aventurero (celeste), Tranquilo (lila), Picaro (melocoton)

**Archivo**: `supabase/schema.sql` lineas 173-194

**Nota importante**: La funcion usa `SECURITY DEFINER` y necesita `SET search_path = public` para encontrar las tablas. Sin esto, da error "Database Error saving user".

## Orden de Ejecucion de Migraciones

1. `supabase/schema.sql` — Schema base completo
2. `supabase/migration_v2_share.sql` — Anade share_code + RPCs
3. `supabase/migration_v3_one_per_owner.sql` — Actualiza claim_mime con restriccion 1-por-dueno
4. `supabase/migration_v4_cesion.sql` — Anade cesion_start + actualiza claim_mime (pone cesion_start) y release_mime (limpia cesion_start)
5. `supabase/migration_v5_daily_reward.sql` — Anade `last_daily_claim_date` + `daily_streak` a profiles y el RPC `claim_daily_reward`
6. `supabase/migration_v6_tutorial.sql` — Anade `tutorial_completed` a profiles y el RPC `mark_tutorial_completed`
7. `supabase/migration_v7_social.sql` — RPCs `add_points`/`expire_cesion`, columnas de accesorios, policy UPDATE de messages y publicacion realtime
8. `supabase/migrations/202607172100_google_display_name.sql` — (pipeline automatico) `handle_new_user` toma el nombre de Google (`full_name`/`name`) para logins OAuth

## Cambios v10 (202607192200_ola1_viralidad.sql — pipeline automatico)

| Cambio | Detalle |
|--------|---------|
| `color_theme` CHECK | Anade 'dorado' (Mime legendario) |
| `profiles.cesiones_completadas` | Contador; lo incrementa `expire_cesion` para el cuidador |
| `profiles.video_bonus_date/count` | Estado del bonus de video diario |
| RPC `unlock_legendary()` | Crea el Mime dorado si cesiones >= 3 y no lo tiene (idempotente) |
| RPC `claim_video_bonus(p_client_date)` | +5 PM, max 3/dia, FOR UPDATE atomico |

### `pm_ledger` (v12)
Libro mayor de Puntos Mimes: un registro por movimiento. Alimenta el
historial que ve el jugador al tocar el badge de PM.

| Columna | Tipo | Descripcion |
|---------|------|-------------|
| `id` | BIGSERIAL PK | |
| `user_id` | UUID FK | profiles.id, CASCADE |
| `delta` | INTEGER | Positivo = ingreso, negativo = gasto |
| `reason` | TEXT | 'diaria' \| 'cesion' \| 'video' \| 'accion' \| 'tienda' \| 'truco' \| 'ajuste' |
| `detail` | TEXT | Texto libre (accion, accesorio, nombre del Mime...) |
| `balance_after` | INTEGER | Saldo resultante tras el movimiento |
| `created_at` | TIMESTAMPTZ | |

**RLS**: solo `SELECT` de lo propio (`user_id = auth.uid()`, rol authenticated).
Sin policies de INSERT/UPDATE/DELETE — el historial es inmutable desde el
cliente. Lo escriben unicamente los RPCs a traves del helper
`log_pm(...)`, cuyo EXECUTE esta revocado a PUBLIC para que nadie pueda
forjar movimientos desde la API.

## Cambios v12 (202607212100_pm_ledger.sql)

| Cambio | Detalle |
|--------|---------|
| Tabla `pm_ledger` + helper `log_pm` | Ver arriba |
| `add_points(p_delta, p_reason, p_detail)` | Se elimino la version de 1 argumento (ambiguedad de sobrecarga); los DEFAULT mantienen compatibles las llamadas antiguas. Ahora registra en el libro mayor |
| `claim_daily_reward`, `claim_video_bonus`, `expire_cesion` | Mismos cuerpos + `PERFORM log_pm(...)`. En `expire_cesion` el registro es del CUIDADOR (quien cobra), no de quien dispara el RPC |

## Cambios v13 (202607252200_starter_mime.sql) — Mime inicial

| Cambio | Detalle |
|--------|---------|
| `mimes.dueno_id` pasa a NULLABLE | Un Mime inicial no tiene dueno. Efecto en RLS revisado: `mime_visible_to_participants` y `dueno_manages_mime` comparan con `auth.uid()` y NULL nunca iguala, asi que un Mime sin dueno solo lo ve y gestiona su cuidador |
| `mimes.is_starter` BOOLEAN | Marca el Mime inicial. Pasa a FALSE al graduarse |
| `create_starter_mime(p_uid)` | Crea el Mime inicial ('Pipo', personalidad/color aleatorios emparejados, `cesion_start = NOW()`). EXECUTE revocado a PUBLIC |
| `handle_new_user()` | Ademas de perfil + 3 Mimes propios, llama a `create_starter_mime` |
| `expire_cesion()` | Si el Mime es inicial, en vez de devolverlo a un dueno lo **gradua**: `dueno_id = cuidador_id`, `is_starter = FALSE` y sale de cesion. Devuelve `graduated` y `mime_name`. El pago de PM y el incremento de `cesiones_completadas` son identicos a una cesion normal |
| `release_mime()` | Rechaza soltar un Mime inicial (se quedaria sin dueno ni cuidador, invisible para todos) |
| Backfill | Da su Mime inicial a los jugadores ya registrados que no tengan uno en curso |

## Cambios v14 (202607252330_cesion_paga_al_dueno.sql)

`expire_cesion` cambia de beneficiario: los PM de la cesion pasan a ser del
**DUENO** (`v_beneficiario := COALESCE(dueno_id, cuidador_id)`), no del
cuidador. El Mime inicial no tiene dueno, asi que sigue pagando a su
cuidador. `cesiones_completadas` sigue incrementandose para el CUIDADOR
(mide el trabajo hecho y desbloquea el Mime Legendario).

El apunte del libro mayor incluye el nombre del cuidador
("Trufa cuidado por Laura") y el RPC devuelve `paid_owner` y
`cuidador_name` para que la UI redacte el mensaje correcto.

> Nota: el fallback cliente de `checkCesionExpiry` (pre-v7, no atomico) se
> elimino: ya no podia saber a quien pagar y el RPC existe desde la v7. Si
> el RPC falla, no se toca nada y se reintenta en la siguiente carga.
