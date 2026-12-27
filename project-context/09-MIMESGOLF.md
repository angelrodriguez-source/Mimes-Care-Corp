# 09 - MimesGolf: plan y flujo de desarrollo

App privada para un grupo de amigos: apuntar las partidas de golf que juegan
juntos, montar ligas y guardar el detalle de los golpes. Sin uso comercial.
Es la portada del sitio. Mimes Care Corp sigue en su direccion (`#/login`), pero la
portada no lo anuncia por ahora (`ENSENAR_MIMES` en `PortadaView.vue`).

El plan paso una revision adversarial doble (seguridad y producto) el
2026-12-25. Lo que cambio por ella esta marcado con [R].

## Restricciones

- GitHub Pages + Supabase free tier, coste 0.
- **El repo es publico**: ni correos ni nombres reales en codigo, migraciones, pruebas o logs.
- Solo entran los correos que decida el administrador.
- Se usa en el campo: movil, sol, una mano, cobertura mala.
- El usuario trabaja desde el movil y no revisa codigo.

## Decisiones

1. **Una sola SPA**, con el golf aislado en `mimes-app/src/golf/`.
   Rutas: `/` portada, `/golf/*` privado, `/mimes/*` el juego. Las rutas viejas redirigen.
2. **Mismo proyecto de Supabase.** Tablas con prefijo `golf_` y GRANT explicito
   (obligatorio desde el 2026-10-30). Escribir siempre
   `REVOKE ... FROM PUBLIC, anon, authenticated`: revocar solo a PUBLIC no cierra nada. [R]
3. **Jugador y acceso son cosas distintas.** [R] `golf_jugadores` tiene id propio y
   correo opcional. Sin correo es un invitado al que otro le apunta. Las partidas
   apuntaran al id, asi que cambiar de correo no rompe el historial. Nadie se borra: se da de baja.
4. **Solo se entra con Google.** [R] Con contrasena, alguien podria registrarse con el
   correo de un amigo y esperar a que confirme el enlace. `golf_mi_id()` exige sesion
   OAuth y compara el correo que dio Google (`auth.identities`), nunca `auth.users.email`,
   que el usuario puede cambiar. Requiere que Google siga
   siendo el unico proveedor OAuth del proyecto.
5. **Los correos solo los ve el admin**; el resto ve apodos. El admin no puede darse de
   baja a si mismo ni nombrar otros admins desde la app: no se queda fuera por error.
6. **El registro de Mimes sigue abierto.** La lista solo cierra el golf. Cada golfista
   nuevo recibe tambien sus Mimes, porque la cuenta es la misma.
7. **La app abre sin cobertura.** [R] La ultima identidad confirmada se guarda en el
   movil y el service worker descarga MimesGolf entero. Sin esto, con la sesion caducada
   y sin red tardaba unos 51 s y acababa en el login.

## Fases

**F0 Esqueleto (hecho).** Portada, acceso por lista, gestion de jugadores, arranque
sin cobertura, CI con pruebas de permisos.

**F1 Primera version (hecha el 2026-12-26).** El usuario pidio decidir por el lo que
faltaba y crear sobre esa base despues. Incluye lo que iba a ser F1 a F4 en su forma sencilla:
- Campos copiados de la tarjeta (par, handicap de hoyo, barras con slope y valor), de 9 o 18.
- Partidas de 18, de 9 o dando dos vueltas a un campo de 9. Stableford o medal, handicap al 100 o al 95 %.
- Cualquier jugador puede anadir invitados (sin correo, asi que sin acceso).
- Hoyo a hoyo: golpes o raya y, si se quiere, putts, salida, penalidad y bunker.
- Apunta cualquiera de la partida, varios a la vez. Si dos moviles difieren, se pregunta.
- Clasificacion en directo, tarjeta, compartir resultado, cerrar y reabrir.
- Ligas: suma de puntos Stableford, de todas las partidas o de las N mejores.
- Numeros por jugador y copia de todo en un archivo.

**F2 Version completa (en marcha).** Sobre la definicion funcional
que paso el usuario; el mapa de funciones y las rondas estan en
[10-MIMESGOLF-ALCANCE.md](10-MIMESGOLF-ALCANCE.md). Lo que cambia de base:
- Una partida lleva varios juegos sobre la misma tarjeta (`logica/motor/`): cada
  formato calcula su resultado y explica cada hoyo. Lo que apuntas vale para todos.
- La pantalla de juego apunta a todo el grupo con el par puesto: se toca solo lo que
  se sale del par y se confirma el hoyo. Todo se puede deshacer.
- Cada jugador ajusta su perfil; el administrador solo lleva la lista de correos
  (`/golf/admin`, cerrado tambien en la base de datos).

**Ideas para despues** (elige el usuario): match play y parejas, apuestas del grupo,
barras distintas por sexo, foto de la tarjeta, premios de liga, evolucion del indice.

## Como funciona el guardado sin cobertura

- `partidasStore.ts` escribe cada cambio en localStorage y lo anota en una cola que se sube
  en orden. Los ids los pone el movil, asi que repetir una subida no duplica nada.
- Cada hoyo lleva `version`. `golf_apuntar` no pisa una version que el movil no ha visto:
  la devuelve como conflicto y la app pregunta cual vale.
- Cada edicion lleva ademas una `marca` creciente: una subida que llega tarde no deshace una
  correccion posterior. Una partida con hoyos en duda no se puede cerrar.
- La descarga (`golf_sincronizar`) trae solo lo cambiado y no toca lo pendiente de subir.
- Un rechazo del servidor (codigos GF, 22 y 23) para esa partida y no las demas; en pantalla
  se puede reintentar o descartar. Cualquier otro fallo se reintenta solo.
- Con una partida en juego se consulta cada 20 s. No usa Realtime.
- La partida guarda copia del campo y de los golpes que recibe cada uno. Los puntos no se
  guardan: se calculan siempre desde los golpes (`logica/puntuacion.ts`).
- Las tablas estan cerradas: solo se llega a ellas por las funciones `golf_*`. Las
  correcciones dejan rastro en `golf_historial`.

## Catalogo de campos por ubicacion

`.github/workflows/campos.yml` ejecuta `scripts/campos-golf.sh` (a mano, el dia 3 de cada
mes y cuando cambia el guion): consulta Overpass, limpia duplicados y minigolf, y deja
`datos/campos.json`, `datos/greens-v1.json` y `datos/ATRIBUCION.txt` en `gh-pages`. El despliegue de la web usa
`keep_files`, asi que no los borra. La app lo lee con `services/catalogoCampos.ts`
(copia de una semana en el movil) y calcula cercanias en `logica/cercania.ts`.

- Los datos llevan licencia ODbL: la atribucion a OpenStreetMap se ve en «Nuevo campo».
- La ubicacion del jugador no sale del movil. Lo que se guarda es donde esta el campo.
- Sin catalogo (aun no generado, o sin red) todo sigue funcionando: se puede guardar como
  sitio del campo el punto donde esta el movil.

## Seccion Campos: uno para todos

Un campo se da de alta una vez y lo usa todo el grupo. Tiene su seccion en la barra
(`CamposView.vue`) y su ficha (`CampoView.vue`).

- **Quien lo ha tocado**: cada campo dice quien lo dio de alta y quien hizo el ultimo
  cambio (`autoriaDe`). La ficha tiene «Ver quien lo ha tocado»: lo que guarda
  `golf_campos_historial` (el alta, los ultimos 40 cambios de tarjeta con lo que habia
  antes, retiradas y recuperaciones, y los ultimos 20 apuntes de greens; los que marca el
  mismo jugador en unas horas se juntan en uno). Cualquier jugador corrige la tarjeta: por eso
  queda apuntado. Guardar sin cambiar la tarjeta no la sube ni cambia de quien es el
  ultimo cambio (`huellaDe`): si otro movil la corrigio con la ficha abierta, vale la suya.
- **Repetidos**: `logica/campos.ts` da por posible repetido el que se llama igual (sin
  «club», «golf», «campo de»...) o esta a menos de 300 m con los mismos pares (dos
  recorridos del mismo club no cuentan). La lista los señala y, al dar de alta uno, la
  ficha avisa de los que ya hay y enlaza a ellos.
- **Retirar**: el repetido no se borra, se retira (`golf_retirar_campo`): deja de
  ofrecerse al empezar una partida y pasa a «Retirados», de donde se puede recuperar. Lo
  hace quien lo dio de alta o un administrador. Las partidas jugadas en el no cambian
  (guardan su copia de los hoyos) ni se pasan al otro campo.
- **Greens**: la ficha tiene el centro del green de cada hoyo (`GreensCampo.vue`), como
  «latitud, longitud» que se pega de cualquier mapa. Salen de tres sitios: los que trae
  OpenStreetMap (`datos/greens-v1.json`, que genera `scripts/campos-golf.sh` con los
  hoyos numerados del mapa: el centro del contorno del green o, si no esta dibujado, el
  final del trazado del hoyo; si falta la consulta de algun pais no se publica y se queda
  el fichero anterior), los que se teclean y los que se marcan en el campo desde
  «Distancia al green». En un campo nuevo los del mapa llegan puestos; en uno guardado se
  ofrecen con un boton y solo rellenan los que faltan. Suben aparte de la tarjeta y solo
  los que cambian (`golf_poner_greens`), para no pisar los que marque otro a la vez.
  Muchos campos no tienen los hoyos numerados en el mapa: esos se rellenan a mano.
- **Greens aportados**: lo que el mapa no numera solo se puede sumar al catalogo.
  `datos/greens-campos-espana.md` trae greens y salidas hoyo a hoyo, con la calidad de
  cada fila; `python3 scripts/greens-aportados.py` deja en `datos/greens-aportados.json`
  solo lo que se da por bueno (filas «ok»; fuera las dudosas y deducidas, el campo entero
  si lo son un tercio de sus filas, los de varios recorridos o en dos bloques, los que
  tienen greens lejos del centro o saltos imposibles, y dos hoyos con el mismo green), y
  `campos-golf.sh` lo mezcla al generar `greens-v1.json`: rellena los hoyos que el mapa
  no trae y no cambia los que si. Solo un campo con la numeracion confirmada en el campo
  (`"f": true`) manda sobre el mapa. Un aporte que no casa con el mapa (mas de dos hoyos
  distintos, o uno de cada cuatro de los comparables), o que no se sabe de que campo es,
  no entra y sale como AVISO en el registro; un numero que el mapa trae dos veces solo se
  rellena si el aporte señala uno de esos dos greens. Si el mapa llega sin greens no se
  publica nada: los aportes solos no bastan. Cambiar el JSON en `main` regenera el
  catalogo. En la app no cambia
  nada: los nuevos llegan como «del mapa» y, en un campo guardado, se ofrecen con el
  boton y solo rellenan los que faltan. Las salidas de amarillas aun no se usan.

## Mensajes de la peña

En «Peña», arriba, estan los mensajes (`components/BuzonPena.vue`); cada conversacion se
abre en `views/MensajesView.vue` (`#/golf/mensajes` y `#/golf/mensajes/<jugador>`).

- **Dos clases de conversacion**. El **chat de la peña** lo ve todo el grupo; un mensaje
  puede ir «Para» un jugador y sigue a la vista de todos (al destinatario le sale marcado
  «Para ti»). Las **privadas** son entre dos: en la app solo las ven quien escribe y quien
  recibe, tampoco el administrador. Desde el chat se manda un privado marcando «Solo lo ve X», y
  desde un privado se deja algo a la vista con «Que lo vea toda la peña». Solo se
  escribe a quien tiene cuenta y sigue de alta: los invitados no reciben.
- **Quien ve que lo decide el servidor** (`golf_mensajes`): al movil de cada uno solo
  bajan los mensajes que puede ver. La logica de a que conversacion va cada uno, que
  queda por leer y como se junta lo que llega es `logica/mensajes.ts` (pura, con tests).
- **Sin leer**: se apunta en el servidor hasta donde ha leido cada uno en cada
  conversacion (`golf_mensajes_leidos`), asi que el aviso es el mismo en todos sus
  moviles. Sale en la barra (sobre «Peña») y en cada conversacion. Abrir la conversacion
  es leerla; la marca usa la hora del servidor, no la del movil.
- **Sin cobertura**: lo escrito queda en el movil («Esperando cobertura») y sube solo;
  el id lo pone el movil, asi que reenviarlo no lo duplica. Lo guarda
  `stores/mensajesStore.ts` aparte de las partidas (`mimesgolf-mensajes-<usuario>`): los
  200 ultimos de cada conversacion, para que un chat muy movido no eche del movil una
  privada antigua. Al abrir una conversacion con pocos mensajes se piden los de antes, y
  con «Ver anteriores», de 50 en 50. Al salir de la cuenta se borra lo descargado; lo
  escrito sin subir espera a que vuelva su dueño.
- **Lo que baja**: la primera vez, los 300 ultimos y lo ultimo de cada conversacion
  privada (ninguna se queda sin salir en el buzon). Despues, solo lo cambiado desde la
  vez anterior, por tandas de 300: tras una ausencia larga se piden seguidas hasta acabar.
- **Cuando llegan**: no hay tiempo real. Se mira al abrir la app, al volver a ella, cada
  minuto, y cada 12 segundos con una conversacion abierta.
- **Borrar**: quien lo escribio, siempre; el administrador, solo lo que ve todo el
  grupo. En el servidor queda la fila sin texto, para que desaparezca tambien de los
  demas moviles. No hay edicion.
- **Limites**: 500 caracteres por mensaje y 300 mensajes por jugador y dia.
- Con la app cerrada avisan las notificaciones (ver «Avisos de mensajes nuevos», mas abajo). Los
  mensajes no llevan fotos.
- **Privado no es cifrado**. El texto esta en la base de datos tal cual: lo lee quien
  tenga acceso a Supabase. Y quien administra la lista de correos podria, cambiando el
  correo de la ficha de un jugador por otro suyo, entrar como el y leer sus privados (lo
  mismo que podria apuntar partidas en su nombre). En un grupo de amigos con un solo
  administrador se asume; si un dia importa, hay que atar la ficha a la cuenta con la
  que se entro la primera vez o dejar rastro de los cambios de correo.

## Tocar a un jugador: mensajes, insultos y halagos

- **Un jugador se toca en cualquier pantalla**. El disco de un jugador
  (`components/FichaJugador.vue`) es un boton que abre su hoja
  (`components/HojaJugador.vue`, una sola para toda la app, montada en `GolfLayout`; se
  abre con `verJugador(id)` de `utils/hojaJugador.ts`): mensajes con el (con lo que hay
  sin leer), insultar, halagar y sus numeros. No es boton cuando ya va dentro de otro
  control (un enlace, un chip que se pulsa): ahi manda ese control; lo decide solo al
  montarse, o se fuerza con `fijo`. Quien sigue una partida desde fuera no tiene hoja.
  Es un `span` con papel de boton, no un `button`: asi no se repinta al saber donde ha caido.
- **Las tarjetas de «Peña»** llevan abajo «Mensajes» (con los privados sin leer), el
  😈 😇 que abre la hoja y «Estadisticas». El chat del grupo sigue arriba.
- **La conversacion vuelve a donde se estaba**: su flecha deshace el camino, y solo va a
  «Peña» si se entro directo por la direccion.
- **Un pique** es un mensaje para alguien con una frase y su emoticono, de clase
  `insulto` o `halago` (`logica/piques.ts`). Viaja por el mismo camino que los mensajes
  (cola sin cobertura incluida) con dos campos mas, y en la conversacion se pinta aparte:
  titular («Te insulta Luis», «Halagas a Eva»), emoticono grande y color propio. Desde
  la hoja va al chat de la peña, a la vista de todos, salvo que se marque «Solo lo ve X»;
  desde el chat de la peña lo ve la peña (se elige a quien en la misma hoja, sin tocar el
  «Para» de lo que se esta escribiendo); desde un privado, quien vea esa conversacion.
  El servidor no ata el texto a la lista (la frase pudo quitarse con el pique en la cola),
  pero no admite mas de lo que mide una frase, 140. Borrado, no baja ni clase ni emoticono.
- **La lista de frases es de toda la peña** (`golf_frases`): veinte de serie y las que se
  añadan en «Yo» → «Insultos y halagos» (`views/FrasesView.vue`). Quita una quien la
  puso; el administrador, cualquiera. Quitarla no toca lo ya mandado: el mensaje lleva
  su texto, no una referencia. La lista se guarda en el movil, para elegir sin cobertura.
- **El emoticono** es libre pero ha de ser un emoticono: hasta 16 caracteres, todos de
  una lista de simbolos y emoticonos con sus piezas de union (variante, tono de piel,
  banderas), y alguno que se vea. Es una lista de lo que vale y no de lo que no: asi no
  cuela nada invisible ni que de la vuelta al texto, y no depende del idioma de la base
  de datos. Lo comprueba el servidor (`golf_emoji_ok`) y, antes, el movil (`esEmoji`);
  las dos listas han de ir a la par. Igual con la frase (`golf_frase_limpia` y
  `limpiarFrase`): en una linea y sin caracteres que no se ven.

## El muro de la peña: publicaciones con foto y texto

- **Publicar no es solo jugando**. En «Peña», «Publicar» (`components/MuroPena.vue`) cuelga
  una foto con su texto (hasta 500 letras, con saltos de linea) cuando sea. La foto es
  obligatoria; lo que es solo texto va por el chat.
- **Una publicacion es un momento sin partida** (`golf_momentos` con `partida_id` a NULL).
  Reutiliza todo el camino de las fotos de partida (`momentosStore`): se encoge en el
  movil, se guarda en IndexedDB, sube sola y sin cobertura espera con su nube. Como no
  depende de ninguna partida, sube en cuanto hay red.
- **El muro junta las dos cosas**: publicaciones y fotos de las partidas (estas dicen su
  campo y su hoyo, y desde el visor llevan a la partida), de lo mas nuevo a lo mas viejo
  y de 24 en 24 (`golf_muro`). Lo que espera a subir sale lo primero.
- **«Me gusta»** en cualquier foto del muro (`golf_gustar`): se marca al momento y se
  deshace si el servidor no lo admite; sin cobertura no se encola (no se queda a medias),
  y con uno de camino otro toque no cuenta. Si la foto ya no esta, sale del muro. Lo que
  aun no ha subido no admite «me gusta». El numero se refresca al abrir «Peña».
- **El texto** se guarda sin huecos de varias lineas en blanco (lo quitan el movil,
  `textoDePublicacion`, y el servidor): una publicacion no ocupa pantallas con nada. En
  el visor un texto largo se desplaza en su hueco, sin pisar la foto.
- **Lo que espera a subir se reintenta solo** con la app abierta, haya o no partida en
  juego (`GolfLayout`, cada vuelta del reloj; el almacen espera su tiempo tras un corte).
- **Las listas se guardan en el movil como copia plana** (`guardarLista`): lo que sale
  del almacen es reactivo y IndexedDB no sabe copiarlo; hay una prueba que lo vigila.
- **Quitar**: quien la colgo o el administrador, desde el visor. Con ella se van sus
  «me gusta».
- **Limites**: veinte publicaciones por jugador y dia (de una en una por jugador, para
  que dos subidas a la vez no se lo salten), ademas del tope total de fotos, que
  comparten con las de partida: las publicaciones no caducan.
- **Las versiones anteriores de la app** piden `golf_momentos`, que sigue dando solo
  fotos de partidas: no reciben nunca una foto sin campo ni fecha.
- No hay comentarios ni avisos de publicaciones nuevas (ver pendientes).

## El boton flotante: el (+) de cada seccion

- **Que es**. En cada pantalla con barra hay un (+) redondo que flota (`components/BotonMas.vue`)
  y añade lo que toca en ella. Siempre abre una hoja para elegir, aunque de momento solo haya
  una cosa: se usa igual en todas las pantallas y la lista ira creciendo. Si hace falta, hay
  una segunda eleccion (a quien).

  | Pantalla | Lo que añade |
  |---|---|
  | Inicio y Estadisticas | una partida |
  | Campos | un campo |
  | Ligas / Retos | una liga / un reto (abre su ficha y la trae a la vista) |
  | Peña | una foto en el muro, un mensaje en el chat, algo para un jugador (su hoja: mensaje, insulto o halago) y, quien lleva la lista, un jugador |
  | Yo | una frase (insulto o halago) para la lista |
  | Administracion | un jugador |

- **Cada pantalla dice lo suyo**: pasa a `BotonMas` su lista de `AccionMas` (`utils/botonMas.ts`):
  un texto, un icono y a donde lleva (`a`), lo que hace (`hacer`) o entre que se elige (`entre`).
  No hay estado global ni registro: una pantalla nueva solo tiene que poner su `<BotonMas>`.
  Con la lista vacia no sale (asi se quita mientras la ficha que abre esta a la vista).
- **Se arrastra** a donde menos estorbe y ahi se queda (`components/BotonFlotante.vue`, que es
  la pieza comun con el caddy). El sitio se guarda en el movil como proporcion del hueco libre
  de la pantalla, no en puntos: vale igual al girar el movil. Menos de 8 px de arrastre es un
  toque; soltarlo tras arrastrarlo no lo dispara. Con teclado, las flechas lo mueven.
- **No se mete** bajo la barra ni en los bordes del movil, ni bajo la tarjeta del recorrido de
  ejemplo: `RecorridoGuiado.vue` publica lo que ocupa en `--g-guia-arriba` y `--g-guia-abajo`.
- Los botones de añadir que habia en las cabeceras de Campos, Ligas, Retos y Administracion
  se han quitado: los sustituye el (+). «Nueva partida» en Inicio y «Publicar» en el muro siguen.
- En las pantallas a toda pantalla (nueva partida, ficha de campo, mensajes, frases) no hay (+).

## El caddy virtual

- **Donde**. Dentro de una partida en juego, en «Apuntar», el boton flotante es el caddy
  (`components/CaddyVirtual.vue`). Recuerda su sitio aparte del (+) y de serie sale abajo a la
  izquierda: a la derecha estan los + y − de los golpes.
- **Lo que dice**, para el hoyo que se esta mirando:
  - lo que queda hasta el centro del green. Sale del GPS y del green marcado por el grupo (lo
    mismo que la linea «Distancia al green»: comparten `utils/alGreen.ts`, asi el movil se sigue
    una sola vez). Sin eso, antes de salir vale lo que mide el hoyo segun la tarjeta. Y siempre
    se puede poner a mano, que manda sobre lo demas hasta cambiar de hoyo (simulador, green sin
    marcar, sin permiso). A mas de 900 m del green no se usa la cifra: no se esta en el hoyo;
  - el palo, con lo que hace con el, y el de mas y el de menos por si el golpe lo pide;
  - si de uno no llega, con cual sale, lo que quedaria y con que;
  - los golpes de ventaja del hoyo, los golpes que lleva (si apunta golpe a golpe) y lo que hizo
    otras veces en ese hoyo de ese campo.
- **Para quien**. De entrada, para quien lleva el movil; se puede pedir para otro de la partida
  y entonces usa las distancias de ese jugador (viajan en su perfil, que el grupo ya recibe).
- **La bolsa y las distancias de cada uno** se ponen en «Yo», «Mi bolsa». De entrada salen los
  palos corrientes (`DE_SERIE`) y con «Añadir o quitar palos» se elige entre todos; cada palo
  de la bolsa tiene su casilla de metros. Las distancias van en `perfil.distancias`, por id de
  palo, y la bolsa en `perfil.palos` (solo si no es la que saldria sola). No ha hecho falta
  tocar la base de datos: el perfil es un JSON libre con tope de tamaño. El consejo va entre
  los palos de la bolsa que tienen distancia; si ninguno la tiene, entre todos los de la bolsa
  con distancias tipicas de aficionado (`DISTANCIAS_TIPICAS`), y el caddy lo avisa.
- **Los palos** (`PALOS`, en `logica/tiros.ts`): driver; maderas 3, 5 y 7; hibridos 3, 4 y 5;
  hierros del 3 al 9; pitching wedge; wedges por grados (50, 52, 54, 56, 58 y 60) y putt. Son
  mas de los que caben en una bolsa: cada uno elige los que lleva (`palosQueLleva`, en
  `logica/caddy.ts`) y esos son los suyos, para el consejo y para apuntar golpe a golpe (con
  «Otro palo» salen todos). Quien no ha elegido lleva los que tiene medidos, y quien tampoco
  ha medido ninguno, un juego corriente (`DE_SERIE`). El id de
  un palo viaja en los golpes apuntados y en el perfil: no se cambia ni se reutiliza. Los de
  antes, sin numero («Madera», «Hibrido», «Wedge», «Sand»), ya no se ofrecen; lo apuntado con
  ellos conserva su nombre y su distancia pasa al que hace de cada uno (`ANTES_ES`: madera 3,
  hibrido 4, pitching y 56°) la proxima vez que se lee el perfil.
- **Como elige** (`logica/caddy.ts`, puro y con sus pruebas en `__tests__/caddy.spec.ts`):
  el palo que deja mas cerca, contando doble lo que se queda corto (antes palo de sobra que no
  llegar). Si aun asi quedan mas de 15 m, es «de uno no llegas» y da el plan. Por debajo de tres
  cuartos de su palo mas corto es un golpe a medias; a 15 m o menos, a patear. El driver solo
  sale en la salida: sin golpes apuntados en el hoyo y sin haberle comido un buen trozo (por lo
  que mide el hoyo o, sin saberlo, por su par).
- **El dibujo** del caddy (`components/DibujoCaddy.vue`): en el boton sale solo la cara (de
  cuerpo entero no se le veria) y en la hoja, entero, con su recomendacion en un bocadillo.
  Al pasar de hoyo, el del boton saluda. Ver «Los dibujos».
- No sabe de viento, desnivel ni obstaculos, y no aprende las distancias de lo que se juega
  (ver pendientes).

## El plano del hoyo

En la hoja del caddy, arriba, sale el hoyo que se juega visto desde arriba
(`components/MapaHoyo.vue`): la calle, los bunkers, el agua, las salidas y el green, con el
green arriba, las marcas de 100, 150 y 200 m y, si el movil sabe donde esta, el jugador y lo
que le queda. Solo en los campos que tienen plano. Tambien se ve en la ficha del campo
(`components/PlanoCampo.vue`): se elige el hoyo y sale dibujado, sin jugador.

- **Uno a uno**. No se sacan los planos de todos los campos: solo los de
  `datos/mapas/pedidos.json` (nombre y centro del catalogo), que se va ampliando segun
  interese. Añadir uno a `main` lanza `.github/workflows/mapas.yml`.
- **De donde sale**. `scripts/mapas-campos.sh` pregunta a OpenStreetMap (Overpass) lo que hay
  dibujado alrededor de cada campo pedido y `scripts/mapa-campo.py` lo deja como plano en
  `gh-pages`: `datos/mapas-v1/indice.json` (los campos con plano) y un `LAT_LON.json` por
  campo, con la linea de juego de cada hoyo y las figuras (calle, green, bunker, salida,
  agua y recinto), en millonesimas de grado desde el centro. Es ODbL, como el catalogo.
- **El numero de cada hoyo** sale de su `ref` en el mapa si no se repite; lo que falte se
  casa con `datos/greens-aportados.json` (el trazado que acaba en el green 7 es el 7). En un
  campo confirmado mandan esos greens.
- **Lo que el mapa no tiene**. Hay campos de los que el mapa solo trae el contorno. Si se
  saben sus greens (aportados), el plano es el recinto y un circulo por green, y la app lo
  avisa: «solo se sabe donde esta el green». Sin greens tampoco, no hay plano (sale como
  AVISO en el registro). Para tener el dibujo de verdad hay que trazarlo a mano.
- **Trazado a mano** (`datos/mapas/a-mano/LAT_LON.json`, la misma clave que el plano). El
  mismo formato con los puntos en grados, `[lat, lon]`, y `"o"` con la fuente. Si un campo
  tiene capa a mano, manda entera: del mapa solo se queda el recinto (si un dia alguien lo
  dibuja en OpenStreetMap, se borra la capa y vuelve a salir de alli). Una capa mal escrita
  para la publicacion: no sale nada a medias. Castropol esta trazado asi sobre la ortofoto
  del PNOA (CC BY 4.0, scne.es): calles, greens, bunkers y charcas se ven en la foto; **las
  salidas estan deducidas** de la foto y de los metros de la tarjeta, sin confirmar en el
  campo. Tres charcas tienen vegetacion encima y se han pintado como agua.
- **De quien es el dibujo**. El plano lo dice en `"o"` (`osm`, `pnoa`) y la app lo cita al
  pie (`creditosDe`); `ATRIBUCION.txt` acompaña a los ficheros con las dos licencias.
- **En la app**. `utils/mapaDelCampo.ts` pide el plano al abrir la partida o la ficha
  (`services/mapasCampos.ts`), no al mirarlo, y se queda en el movil (los seis ultimos
  campos): en el campo puede no haber cobertura. Con copia se responde sin esperar a la
  red. El campo se casa por su sitio (50 m) o, si se dio de alta sin situar, por uno de sus
  greens (hasta 1,5 km del centro). `logica/mapaHoyo.ts` (puro, con pruebas) gira el plano
  para que se juegue hacia arriba, decide lo que cabe y coloca al jugador; el green marcado
  por el grupo manda sobre el final de la linea. Sin linea de juego se dibujan los
  alrededores del green con el norte arriba. «Acercar a lo que queda» enseña solo del
  jugador al green. Quien esta en otro hoyo no se pinta.
- **Para probarlo sin red**: `SIN_RED=1 PEDIDOS=... bash scripts/mapas-campos.sh DIR`, con
  las respuestas de Overpass en `DIR/crudo/LAT_LON.json`.

## Los dibujos y el aspecto

El aspecto de toda la app (el estilo «vivo», con modo claro y modo oscuro a elegir en «Yo»)
esta en [11-MIMESGOLF-ESTILO.md](11-MIMESGOLF-ESTILO.md). Aqui, lo de los dibujos.

- Los ha hecho el dueño de la app: uno por seccion de la barra (Inicio, Campos, Ligas,
  Estadisticas, Peña, Yo) y el caddy. Los maestros (PNG de 512 px con fondo transparente)
  estan en `design/golf/iconos/`; la copa se llama `partidas.png` y es la de «Ligas».
- La app usa copias ligeras en WebP (`src/golf/assets/dibujos/`): 114 px para la barra (se
  pintan a 36), el caddy entero a 300, su cara recortada a 216 para el boton y la bola a 320
  para la portada. Si cambia un maestro, se rehacen esas copias con el mismo tamaño y nombre.
  Los de las secciones se piden por nombre (`utils/dibujos.ts`): salen en la barra, junto al
  titulo de cada seccion (`DibujoSeccion.vue`) y en sus pantallas vacias (`EstadoVacio.vue`).
- Entran en la copia sin conexion: `vite.config.ts` añade al precache los `.webp` que importan
  las pantallas de golf.
- Los dibujos llevan el trazo oscuro y sobre un fondo oscuro se pierden: de dia la barra es
  clara y, en modo oscuro, cada dibujo va sobre un redondel claro. La seccion en la que se
  esta sale a todo color sobre un circulo de sol; las demas, un poco apagadas.
- **El icono de la app instalada** es el dibujo de «Inicio» (la bola) sobre cielo y cesped. Lo
  genera `design/golf/icono-app.py` en `mimes-app/public/`: `icon-180` (iPhone), `icon-192` e
  `icon-512`, `icon-maskable-512` (Android lo recorta en circulo: el dibujo va mas pequeño) y
  `favicon.ico`. La portada es un paisaje con la bola y el caddy: el logo de antes (la bola
  con la cerveza, `icon.svg`) ya no se usa y se ha quitado.
  En un iPhone el icono no cambia solo: hay que quitar la app de la pantalla de inicio y
  volver a añadirla; en Android se actualiza al cabo de un tiempo.
- La seccion «Numeros» se llama ahora **«Estadisticas»** en todo lo que se lee. Por dentro
  (ruta `golf-numeros`, `NumerosView.vue`, `cuentaParaNumeros`) conserva el nombre.

## Avisos de mensajes nuevos (notificaciones push)

Sin servidor propio: los manda la base de datos. Las piezas, en orden:

1. **Activarlos** (`utils/avisos.ts`, `components/AvisosMovil.vue`: tarjeta en «Yo» y
   recordatorio en «Peña», que se puede despachar). El navegador se suscribe a su servicio
   de avisos (el de Google, el de Apple, el de Mozilla) con la clave publica de la peña y
   la app apunta la direccion que le dan en `golf_avisos_suscripciones`. A la vez inventa
   un **secreto** de ese navegador: al servidor le manda el secreto (se guarda su huella
   sha256) y al service worker se lo deja en IndexedDB (`mimesgolf-avisos`), junto con la
   direccion de la RPC.
2. **Al guardarse un mensaje**, un disparador (`golf_avisar_mensaje`) llama con `pg_net`
   a la direccion de cada destinatario: los demas de la peña, o solo quien lo recibe si es
   privado; con «Solo lo que va para mi», solo privados, piques y lo que lleva su «Para».
   La llamada va **vacia** (sin autor ni texto: el servicio de avisos no ve nada) y
   firmada (VAPID). Si algo falla ahi, el mensaje se guarda igual.
3. **El navegador despierta al service worker** (`sw/sw.js`, evento `push`), que no tiene
   sesion: con el secreto pregunta a `golf_aviso_ver`, la unica RPC de avisos abierta sin
   sesion, cuantos hay sin leer y cual es el ultimo, y enseña la notificacion («Luis ·
   Chat de la peña», «Luis te insulta»…). Hay **una sola**, que se va renovando (misma
   etiqueta). Si no puede preguntar, avisa igual sin detalle: un aviso que no enseña nada
   hace que el navegador retire el permiso. Con la app delante suena en silencio y la app
   se pone al dia al momento.
4. **Tocar el aviso** abre esa conversacion: en la app ya abierta, este en la pantalla
   que este (golf, la portada o Mimes Care Corp: lo escucha el router, porque el service
   worker no sabe en cual esta), o en una nueva. Al leer, la app recoge el aviso y el
   numero del icono (`recoger`).

Lo que conviene saber:

- **Las firmas**. Cada llamada va firmada para su servicio con un JWT que caduca. La base
  no sabe firmar (ES256), asi que `scripts/avisos-firmar.mjs` (workflow `avisos.yml`: cada
  4 h, tras cada publicacion y a mano) le deja firmas hechas para 20 h en
  `golf_avisos_firmas`. La primera vez crea el par de claves (`golf_avisos_claves`); la
  privada no sale de la base ni se imprime. Si el trabajo deja de pasar un dia entero,
  dejan de salir avisos (los mensajes, no) hasta la siguiente pasada. El mismo trabajo
  quita las suscripciones que el servicio da por muertas (404/410) y escribe un resumen
  sin datos de nadie: version de pg_net, cuantas suscripciones y que han contestado los
  servicios en las ultimas horas. Es donde mirar si «no llegan».
- **Solo a servicios conocidos**. `golf_aviso_origen` es la lista de a donde puede llamar
  la base (https y el dominio exacto de cada servicio): una direccion a cualquier otro
  sitio no se admite. Un servicio nuevo hay que añadirlo ahi y en `golf_avisos_origenes`.
- **Cambiar de cuenta en el mismo movil**: al entrar (`repasar`) la suscripcion de otra
  cuenta se quita; al cerrar sesion, tambien, se cierre desde «Yo» o desde Mimes Care
  Corp (`apagar`), y si la sesion se va sola el navegador se da de baja por su lado
  (`soltarAqui`). Como mucho diez navegadores por jugador.
- **La suscripcion es de quien entra con el correo de la ficha**. Si el administrador
  cambia ese correo o da de baja al jugador, sus navegadores se sueltan
  (`golf_avisos_soltar`): quien entraba antes deja de recibir y su secreto de abrir nada.
  Quien entre despues se apunta de nuevo.
- **iPhone**: solo hay avisos con la app puesta en la pantalla de inicio (y iOS 16.4 o
  mas). La tarjeta lo explica cuando toca.
- **«Enviarme un aviso de prueba»** hace el camino entero (base → servicio → movil). Por
  jugador, una cada diez segundos y veinte al dia (`golf_avisos_pruebas`): la base no se
  pone a llamar sin freno, que el servicio podria vetar la clave de toda la peña.
- **Un servicio que aun no tiene firma** (un navegador de un servicio que nadie usaba,
  como cada region de Windows) no recibe hasta la siguiente pasada del trabajo, 4 h como
  mucho. La prueba dice que no ha salido.
- **pg_net renumera sus peticiones tras una caida del servidor**. Por eso el apunte de
  cada llamada se pisa con la de ahora y la limpieza solo cree una respuesta posterior a
  su llamada: una direccion sana no se borra por la respuesta de otra.
- **No se puede probar de punta a punta en CI**: el servicio de avisos de verdad queda
  fuera. Lo que se prueba: los permisos y a quien se avisa con un pg_net de mentira
  (`supabase/tests/golf_avisos.sql`) y, a mano, con pg_net de verdad contra un servidor
  local y despertando al service worker desde las herramientas del navegador.

## Tarjetas de los campos

Ademas del sitio, de casi todos los campos de España se tiene la tarjeta: par y handicap
de cada hoyo, barras con valor y slope, y metros por hoyo.

- **De donde sale**: de buscar campo a campo lo que hay publicado (federacion, web del
  club, otras webs). Esta en `datos/tarjetas-campos-espana.md` (indice), `datos/tarjetas/`
  (una hoja por comunidad, con fuentes y notas) y `datos/tarjetas/tarjetas.json`. **No es
  la tarjeta del campo**: los numeros se leyeron de resumenes de busqueda y puede haber
  errores.
- **Como llega a la app**: `python3 scripts/tarjetas-app.py` lo convierte en
  `mimes-app/public/datos/tarjetas-v1.json`, que se publica con la web (junto al
  `campos.json` del catalogo, que sigue viniendo de su workflow). Solo pasan recorridos
  de 9 o 18 hoyos con todos los pares. El handicap de los hoyos va en blanco si falta
  alguno o hay repetidos. Casi ninguna fuente dice si un valor de campo es de caballeros
  o de damas: se deduce de la longitud de la barra, la de damas lleva «(damas)» en el
  nombre, y ante la duda el valor y el slope van en blanco. El nombre del archivo lleva
  la version del formato (`-v1`): si cambia, se sube el numero.
- **En «Nuevo campo»**: al elegir un campo del buscador, si su tarjeta esta en el mismo
  punto del mapa y nadie ha tecleado nada, la pantalla sale rellena. Si ya hay algo
  escrito, se corrige un campo guardado, o la tarjeta es de un punto cercano (puede ser
  el campo de al lado), se ofrece con un boton. Con varios recorridos se elige cual.
  Siempre con el aviso de repasarla, y **no se guarda nada hasta pulsar «Guardar campo»**:
  los campos ya guardados no se tocan solos. Al cambiar de sitio, lo que dejo la tarjeta
  anterior se borra.
- **En el hoyo**: `MetrosHoyo.vue` dice lo que mide desde la barra del jugador, solo si
  el campo guardado tiene los mismos pares que la tarjeta. No se guarda en la base.
- La logica (casar por sitio, por pares y por barra) esta en `logica/tarjetas.ts`. Las
  tarjetas no se copian al movil: sin red no hay, y se teclea como siempre.
- Para rehacerlo tras corregir datos: editar `datos/tarjetas/tarjetas.json`, pasar el
  conversor y publicar.

## Fotos, golpe a golpe y retos

- **Golpe a golpe**: cada golpe con su palo y donde acabo, para cualquier jugador de la
  partida (`GolpeAGolpe.vue`, `logica/tiros.ts`). Viaja en el `extra` del hoyo, asi que se
  versiona y se resuelve entre moviles como los golpes. Al meterla, golpes, putts, bunker y
  penalidad salen solos. Un golpe a golpe a medias no es un resultado: «Confirmar hoyo»
  avisa y, si se insiste, deja a ese jugador sin apuntar.
- **Fotos de las partidas y publicaciones del muro** (`momentosStore`): la foto se encoge en el movil, se guarda en
  IndexedDB y sube sola; sin cobertura espera. No sube antes que su partida; se suelta
  solo si la partida no esta tras una descarga entera y sin fallo (si aun no ha bajado,
  espera); y tras un corte no se reintenta hasta pasados unos minutos, el doble cada vez
  (salvo que vuelva la red o se haga otra foto). Las listas bajan con miniatura; la imagen
  entera solo al abrirla, y se guardan las 30 ultimas vistas.
- **Foto de perfil** (`fotosStore`): la descarga dice que version tiene cada jugador y solo
  se piden las que faltan. La cola guarda de quien es el cambio, no la imagen.
- **Retos** (`logica/retos.ts`): el servidor guarda la definicion; el progreso y las
  insignias se calculan en el movil con las partidas cerradas.
- Las fotos solo las ve el grupo: no salen por el enlace en directo.

## Terminar, pausa y partidas a distancia

Nada de esto toca la base de datos: va en `ajustes` de la partida (JSONB libre), y el
estado sigue siendo `en_juego` o `cerrada`. Una version vieja de la app ignora las claves
que no conoce. Toda la logica esta en `logica/partida.ts` (`enPausa`, `esADistancia`,
`enMarcha`, `avanceDe`, `casillasQueFaltan`, `ajustesHeredados`).

- **Terminar** (`TerminarPartida.vue`): boton fijo en la cabecera de la partida abierta.
  Abre una hoja que dice cuanto falta y ofrece terminar con lo jugado, dejarla en pausa
  o seguir. Con todos los hoyos apuntados sale ademas un aviso con el boton directo.
- **Pausa** (`ajustes.pausa`, la fecha en que se paro): la partida sigue abierta pero no
  cuenta como «en juego»: no se apunta, no sale arriba en el inicio y no acelera la
  sincronizacion. La reanuda cualquiera de la partida. Al terminarla se quita la marca.
- **A distancia** (`ajustes.aDistancia`, y `ajustes.hasta` como plazo que solo informa):
  cada uno juega sus hoyos cuando puede. `PanelHoyo` solo enseña y confirma las filas de
  quien se esta apuntando (uno mismo de entrada; se puede elegir a otros), de modo que
  confirmar no rellena el par de nadie mas; quien se une tarde no recibe rayas. Se ve por
  donde va cada uno en la partida y en el inicio. No se pausa: ya va al ritmo de cada uno.
- Una partida nueva hereda de la anterior si era a distancia, pero no su pausa ni su plazo.
- Con solo partidas a distancia o en pausa abiertas, la app mira el servidor cada dos
  minutos en vez de cada veinte segundos (`GolfLayout`).
- El enlace en directo no dice nada de pausa ni de distancia (el servidor solo saca
  `tipo`, `ciegos` y `concursos` de los ajustes).

## Licencia federativa

El perfil guarda, si se quiere, el numero de licencia (`perfil.licencia`, letras y cifras).
No se consulta a la federacion: su buscador de handicap no tiene acceso publico documentado
y rechaza las peticiones que no salen de su propia web, asi que traer los datos exigiria
saltarse ese bloqueo. El indice se sigue metiendo a mano. Si algun dia hay un acceso
oficial, el sitio para engancharlo es `golfService.ts` mas una funcion en el servidor.

## Guia de uso

`#/guia` (`GuiaView`) es publica y esta enlazada desde la portada, el inicio vacio y
«Yo». Ya no son capturas: lanza un **recorrido de ejemplo dentro de la app de verdad**,
con datos de mentira, que se puede tocar y no guarda nada.

- **Modo ejemplo** (`guia/modo.ts`): `entrarEnEjemplo()` siembra los datos, pone la marca
  `mimesgolf-ejemplo` en `sessionStorage` y recarga. Con la marca puesta, `EN_EJEMPLO` vale
  true desde el arranque y: los stores leen y escriben en `sessionStorage` (el `almacen`),
  `golfStore` no mira la sesion de Supabase, y `golfService.llamar()` contesta desde
  `guia/servidorFalso.ts`. Nada sale del movil ni toca lo guardado de la cuenta real;
  cerrar la pestaña o «Salir del ejemplo» lo borra todo.
- **Datos** (`guia/ejemplo.ts`): Ana (quien mira, admin), Luis, Eva y un invitado; un campo,
  una liga, cinco partidas cerradas y una a medias con golpe a golpe, dos retos y cuatro
  fotos pintadas con canvas. Salen de una semilla fija: siempre son los mismos.
- **Pasos** (`guia/recorrido.ts`): cada uno dice a que ruta ir, que pestaña pulsar y que
  elemento rodear (`foco`, un selector; los que hacen falta llevan `data-guia="..."` en la
  pantalla). `RecorridoGuiado.vue` pinta la tarjeta, el anillo y recuerda el paso.
- Al cambiar una pantalla no hay capturas que regenerar, pero si se quita un elemento con
  `data-guia` el paso se queda sin anillo: `ejemplo.spec.ts` y `servidorFalso.spec.ts`
  cubren los datos y el servidor de mentira; el recorrido entero se prueba a mano o con
  un navegador automatico.
- Los trozos del modo ejemplo se precargan con el resto de golf: funciona sin cobertura.

## Seguir una partida en directo

Desde «Marcador», quien juega pide un enlace («Que la sigan en directo») y lo manda por
donde quiera. Quien lo abre (`#/ver/<enlace>`, `EnDirectoView`) ve el marcador de cada
juego y la tarjeta, sin cuenta y sin poder tocar nada; se refresca solo cada 20 s
mientras la partida esta en juego y la pantalla a la vista.

- El enlace es un UUID al azar que da el servidor (hace falta cobertura para pedirlo).
  Se puede anular: el viejo deja de valer. No se guarda en el movil: la app solo sabe,
  por la sincronizacion, que la partida esta compartida (`compartida`), y lo ensena a
  todos los de la partida para que cualquiera pueda anularlo.
- La pantalla publica no usa el almacen de la app ni guarda nada en el movil. Los
  nombres y colores le llegan con la partida y se reparten con `provide`
  (`utils/jugadores.ts`); dentro de la app, `useJugadores()` los saca del grupo.
- `MarcadorJuego` y `PanelTarjeta` son los mismos componentes en la app y en el enlace.
- No se ensenan las cuentas (quien paga a quien) ni lo que vale el punto: el servidor
  no lo manda.

## Trampas de Supabase

- La API carga `safeupdate`: un DELETE o UPDATE sin WHERE falla, tambien dentro de una funcion.
  Un Postgres normal lo acepta, asi que lo vigila `supabase/tests/golf_safeupdate.sql`.

## Copias de seguridad

El free tier no tiene. Cada movil lleva una copia completa y en Inicio se puede guardar en
un archivo. Un volcado automatico necesita un sitio privado: este repo es publico.

## Flujo de desarrollo

1. El usuario cuenta lo que quiere y se escribe aqui como criterios comprobables.
2. Se trabaja en una rama. CI pasa los tests en cada push y no publica nada.
3. Tests obligatorios donde equivocarse sale caro: calculo de resultados (Vitest) y
   permisos (`scripts/test-db.sh`, contra un Postgres que imita los privilegios de Supabase).
4. Revision adversarial, por un agente que no ha escrito el codigo, solo si el cambio
   toca permisos, migraciones o sincronizacion. [R] Para el resto es ceremonia.
5. Antes de ensenarlo: recorrido en un navegador movil, incluido el modo avion.
6. Capturas al usuario. Cuando dice "publica", va a `main`.
7. En `main`: tests → migraciones → frontend. Si algo falla, no se publica.
   Las migraciones solo anaden, porque hay moviles con la version anterior abierta. [R]
8. No se publica en dia de partida. [R]

## Puesta en marcha: primer administrador

Con un enlace de un solo uso (`#/estreno/CODIGO`) que solo tiene el usuario. En la base de
datos esta el hash del codigo (`golf_estreno`) y se borra al usarlo. Si se pierde, en
Supabase > SQL Editor:

```sql
INSERT INTO public.golf_jugadores (apodo, email, rol)
VALUES ('TU APODO', lower('TU-CORREO-DE-GOOGLE'), 'admin');
```

A partir de ahi, el resto se anade desde Jugadores.
