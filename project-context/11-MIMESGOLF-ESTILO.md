# MimesGolf — El estilo «vivo» (propuesta y plan)

El dueño de la app ha hecho los dibujos de la barra y del caddy (`design/golf/iconos/`) y
quiere que toda la app tenga ese aire: mas vivo y dinamico. Este documento deja preparado
el cambio: de donde sale el estilo, que piezas toca, el repaso pantalla por pantalla y el
orden de trabajo. **Esta propuesto, no hecho**: la app publicada solo lleva los dibujos en
la barra y en el caddy (ver 09, «Los dibujos»).

## De donde sale

Los siete dibujos comparten cuatro cosas, y esas son las reglas del estilo:

1. **Trazo**: contorno grueso azul marino en todo, nunca negro ni gris.
2. **Color plano y alegre**: cesped, cielo, sol y la bandera roja. Sin degradados finos.
3. **Formas redondas**: nada acaba en esquina.
4. **Personajes que sonrien**: la bola, la chincheta, el caddy. La app puede hablar asi.

Paleta medida en los dibujos (los valores exactos, en `design/golf/estilo-vivo.css`):

| Nombre | Color | Para que |
|---|---|---|
| trazo | `#17365a` | contornos, texto, lo que hoy es «tinta» |
| cesped / cesped hondo | `#6cc24a` / `#3f9a3c` | boton principal, paneles |
| hierba | `#b5dd7a` | fondos de panel |
| cielo | `#dff3fb` | arriba de cada pantalla |
| turquesa | `#28a8b8` | segundo acento (el polo) |
| sol / sol claro | `#ffcf4a` / `#fff0bd` | la accion del momento, lo elegido, chips |
| flor | `#f86858` | la bandera: marcas, avisos, contadores |

## El boceto

`design/golf/estilo-vivo.css` es una hoja que se pone **encima** de la app actual y la
viste con el estilo nuevo. No la carga la app: sirve para verlo y como punto de partida.
`design/golf/capturas.cjs` fotografia todas las pantallas en el modo de ejemplo, con o sin
el boceto, para comparar antes y despues (asi se hicieron las muestras de la propuesta).

El boceto demuestra que el cambio es sobre todo de `golf.css`: la app tiene los colores en
variables y unas quince piezas comunes (`g-boton`, `g-tarjeta`, `g-panel`, `g-chip`,
`g-rotulo`, `g-opciones`, `g-pestanas`, `g-control`...). Cambiando eso, todas las pantallas
cambian a la vez. Lo que queda es repasar cada una.

## Las piezas

| Pieza | Hoy | Propuesta |
|---|---|---|
| Fondo | papel verde grisaceo liso | cielo arriba que se funde con un verde muy claro |
| Titulares | Barlow Condensed (deportiva, estrecha) | Baloo 2 (redonda; ya viene con el proyecto, la usa Mimes) |
| Texto y cifras de tablas | Barlow | igual: se lee bien y las tarjetas de golpes necesitan letra estrecha |
| Tarjetas | borde fino gris, sombra difusa | contorno marino de 2,5 px y sombra dura hacia abajo, como una pegatina |
| Botones | planos, verde hondo | gordos, con canto marino debajo; al tocarlos se hunden |
| Accion del momento | naranja | amarillo sol con letra marino (se lee mejor y pega con la copa) |
| Panel de «lo que pasa ahora» | verde hondo con letra blanca | un trozo de campo: cielo, colinas y cesped, con letra marino |
| Rotulos de seccion | mayusculas pequeñas con una raya | letra redonda con una banderita roja |
| Elegido (opciones, pestañas) | verde hondo | sol o cesped, siempre con contorno |
| Barra de abajo | clara, raya naranja en la activa | el dibujo de la activa sobre un circulo de sol y con un saltito al entrar |
| Botones flotantes | (+) naranja | (+) amarillo con contorno; el caddy, con el mismo contorno |

Movimiento (todo se apaga con «reducir movimiento» del movil):
- Los botones se hunden; el dibujo de la barra salta al cambiar de seccion.
- Al confirmar un hoyo con birdie o mejor, destellos (los de los dibujos) sobre la cifra.
- Las tarjetas entran de abajo arriba, una tras otra, al abrir una pantalla.
- El caddy mueve la cabeza cuando tiene algo nuevo que decir (otro hoyo, otra distancia).

Dibujos en mas sitios (con los siete que hay, sin pedir mas):
- Cada seccion lleva su dibujo grande junto al titulo.
- Las pantallas vacias («aun no hay partidas», «aun no hay ligas») llevan el dibujo de su
  seccion y una frase, en vez de solo texto gris.
- El caddy habla en un bocadillo: su recomendacion sale como si la dijera el.

Dibujos que vendria bien pedir al dueño (no bloquean): el logo de entrada en este estilo
(hoy es una bola con una cerveza hecha a mano en SVG), un dibujo para «sin conexion», uno
para «partida terminada» y las insignias de los retos.

## Repaso pantalla por pantalla

Lo que cambia solo con las piezas comunes se da por hecho; aqui va lo propio de cada una.

| Pantalla | Que hay que hacer |
|---|---|
| Portada (entrar) | Logo y fondo en el estilo nuevo; el boton de Google, con canto. |
| Inicio | Dibujo de la bola junto al saludo. Panel «En juego» como trozo de campo. «Seguir» en sol. Vacia: dibujo y frase. |
| Partida · Apuntar | Los + y − de cada jugador, gordos y con canto (es lo que mas se toca). La cifra del hoyo, en redonda. Los circulos de los hoyos, con contorno. «Confirmar hoyo» en sol. Destellos en birdie. |
| Partida · Marcador | Los paneles de cada juego pasan a letra marino: hoy dan por hecho fondo oscuro (el segundo renglon en verde claro no se lee sobre el cesped). El primero, con corona o copa. |
| Partida · Tarjeta | Tabla densa: se queda con la letra estrecha. Solo contorno, cabecera en cesped y los resultados (circulos y cuadrados) como estan. |
| Partida · Fotos y Más | Solo piezas comunes. Los juegos, como tarjetas con contorno. |
| Caddy | Su recomendacion en un bocadillo que sale del dibujo. El palo, en grande y redonda. Decidir si deja de flotar y se ancla junto a «Hoyo N»: flotando tapa la ficha de un jugador. |
| Nueva partida | Pasos con numero en circulo de sol. Los jugadores elegidos, con contorno. «Empezar» en sol y pegado abajo. |
| Campos y ficha de campo | Dibujo del campo junto al titulo. Cada campo, tarjeta con chincheta. La tabla de hoyos, como la tarjeta. |
| Ligas | Dibujo de la copa. La clasificacion sobre el panel de campo, el primero destacado. |
| Retos | La barra de avance, gorda y con contorno. Las insignias conseguidas en sol, las pendientes en gris con contorno de puntos. |
| Estadisticas | Dibujo de la grafica. El handicap amistoso, cifra enorme en redonda. Las barras de «como acaba los hoyos», con los colores de la paleta. |
| Peña | Dibujo del brindis. Las fichas de jugador, con contorno; el cara a cara, en cesped contra flor. El muro, fotos con contorno y esquinas muy redondas. |
| Chat y mensajes | Bocadillos con contorno: los mios en cesped claro, los de otros en blanco. Insultos y halagos, como pegatinas. |
| Yo | Dibujo del jugador. El circulo de la foto, con contorno. Los colores a elegir, mas grandes. |
| Administracion, frases, guia | Solo piezas comunes. La guia de ejemplo: su tarjeta, con el caddy hablando. |
| Marcador en directo (publico) | Mismo estilo, sin barra: es lo que ven los de fuera. |
| Hojas de abajo (jugador, añadir, terminar) | Contorno arriba y tirador; las opciones, como botones con canto. |

## Orden de trabajo

1. **Base** (`golf.css`): variables nuevas, fuente Baloo 2 (añadirla tambien al precache de
   `vite.config.ts`, que hoy solo guarda las Barlow), fondo, y las piezas comunes una a una
   partiendo del boceto. Con esto ya cambia toda la app.
2. **Lo que se rompe al cambiar la base**, que el boceto ya enseña:
   - todo lo que va sobre `g-panel` da por hecho letra clara (Inicio, Marcador, Ligas,
     Estadisticas, «Que me juego», el caddy): repasar uno por uno;
   - Baloo es mas ancha que Barlow Condensed: titulos largos (nombres de campo), la cifra de
     golpes y cualquier sitio que use `--g-titular` en poco hueco;
   - contraste: letra blanca solo sobre marino; sobre cesped, sol y flor, letra marino.
3. **Pantalla por pantalla**, en este orden (de la mas usada a la menos): Apuntar, Inicio,
   Marcador, Caddy, Nueva partida, Peña y chat, Estadisticas, Ligas y retos, Campos, Yo,
   Tarjeta, el resto.
4. **Movimiento y dibujos** en titulos y pantallas vacias.
5. **Comprobar**: `capturas.cjs` antes y despues de cada tanda; la bateria del recorrido en
   navegador entera (comprueba, entre otras cosas, que nada se sale del ancho); contraste de
   cada pareja de colores; probar en un movil estrecho (320 px) y con letra grande.

Sin tocar: la base de datos, la logica y lo que hace cada pantalla. Es solo aspecto.

## Decisiones que son del dueño

- Amarillo sol para la accion del momento (hoy naranja).
- Baloo 2 para titulares (hoy Barlow Condensed).
- El panel de «lo que pasa ahora» como trozo de campo (hoy verde hondo).
- El caddy: flotante como ahora o anclado junto al hoyo.
- Publicarlo de golpe o pantalla a pantalla.
