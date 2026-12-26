# MimesGolf — El estilo «vivo»

El dueño de la app ha hecho los dibujos de la barra y del caddy (`design/golf/iconos/`) y
toda la app lleva ese aire: vivo y dinamico. Este documento dice de donde sale el estilo,
que piezas tiene y que hay que respetar al añadir algo. **Esta hecho y publicado**, con
modo claro y modo oscuro.

## De donde sale

Los dibujos comparten cuatro cosas, y esas son las reglas del estilo:

1. **Trazo**: contorno grueso azul marino en todo, nunca negro ni gris.
2. **Color plano y alegre**: cesped, cielo, sol y la bandera roja. Sin degradados finos.
3. **Formas redondas**: nada acaba en esquina.
4. **Personajes que sonrien**: la bola, la chincheta, el caddy. La app puede hablar asi.

## Los dos modos

La app se ve en **claro** o en **oscuro**. Se elige en «Yo» → «Aspecto»: Claro (de
serie), Oscuro o «Como el móvil» (sigue al sistema). Se guarda en el movil, no en la ficha:
es cosa de la pantalla de cada uno.

- `utils/tema.ts` decide el modo y lo marca en `<html data-tema>`; tambien pone el color
  de la barra del sistema. No sabe de colores.
- `golf.css` tiene todas las variables (`--g-*`) con su valor de dia en `body.es-golf` y
  su valor de noche en el bloque `html[data-tema='oscuro'] body.es-golf`.
- **Las vistas no escriben colores**: usan las variables. Lo vigila una prueba
  (`__tests__/tema.spec.ts`): un color a mano en el `<style>` de una vista la hace fallar.
  La unica excepcion es el visor de fotos, negro siempre.

Que cambia de noche y que no:

| | De dia | De noche |
|---|---|---|
| Papel, cajas, linea | claros | marino hondo, cajas algo mas claras que el fondo |
| Letra (`--g-tinta`, `--g-tinta-suave`) | marino | casi blanca |
| Contorno (`--g-trazo`) | marino | casi negro: sigue siendo mas oscuro que todo |
| Rellenos (sol, cesped, hierba, bandera) | igual | igual |
| Letra sobre un relleno (`--g-tinta-fija`) | marino | marino |
| Tintes (`--g-sol-claro`, `--g-rocio`, `--g-bandera-clara`) | pastel | el mismo tono, hondo |
| Verde de letra (`--g-bosque`, `--g-calle`) | hondo | claro |
| Dibujos | tal cual | sobre un redondel claro (`--g-foco`): su trazo es marino |

Al añadir algo, la pregunta es sobre que va la letra:
- sobre papel o caja → `--g-tinta` (cambia sola);
- sobre un relleno de color → `--g-tinta-fija`, o `--g-bandera-tinta` sobre la bandera;
- sobre marino o sobre el color de un jugador → `--g-blanco`.

## La paleta

Medida en los dibujos. Los valores, en `golf.css`.

| Nombre | Color de dia | Para que |
|---|---|---|
| trazo | `#17365a` | contornos |
| cesped / cesped hondo | `#6cc24a` / `#3f9a3c` | boton normal, pestaña elegida, lomas |
| hierba (`--g-green`) | `#b5dd7a` | hoyos ya hechos |
| cielo | `#dff3fb` | arriba de cada pantalla |
| sol / sol claro | `#ffcf4a` / `#fff0bd` | la accion del momento, lo elegido, chips |
| bandera | `#f86858` | marcas, avisos, contadores |

## Las piezas (todas en `golf.css`)

| Pieza | Como es |
|---|---|
| Fondo | cielo arriba que se funde con el papel |
| Titulares | Baloo 2 (`--g-titular`). Las cifras en poco hueco (tarjeta de golpes), Barlow Condensed (`--g-estrecha`) |
| `g-tarjeta` | contorno de 2,5 px y sombra dura hacia abajo, como una pegatina |
| `g-boton` | gordo, con canto debajo; al tocarlo se hunde. Normal en cesped, `.claro` en caja, `.fuerte` en sol (la accion del momento: una por pantalla) |
| `g-panel` | «lo que pasa ahora»: un trozo de campo, con cielo, prado y dos lomas abajo (en el relleno: nada escrito encima) |
| `g-rotulo` | letra redonda con una banderita roja |
| `g-opciones`, `g-pestanas` | lo elegido, en sol o en cesped, siempre con contorno |
| `g-chip`, `g-control` | con contorno; el control, sobre caja |
| Barra de abajo | el dibujo de la seccion activa sobre un circulo de sol, y da un saltito al entrar |
| Botones flotantes | el (+) en sol; el caddy, su cara sobre crema |

Dibujos (`utils/dibujos.ts`, `DibujoSeccion.vue`, `EstadoVacio.vue`, `DibujoCaddy.vue`):
- cada seccion lleva su dibujo junto al titulo;
- las pantallas vacias llevan el dibujo de su seccion y una frase (`EstadoVacio`);
- el caddy habla en un bocadillo: su recomendacion sale como si la dijera el;
- la portada y la guia son un paisaje (cielo, sol, lomas) con la bola y el caddy.

Movimiento (todo se apaga con «reducir movimiento» del movil):
- los botones se hunden; el dibujo de la barra salta al cambiar de seccion;
- las cajas entran de abajo, una tras otra, al aparecer;
- la cifra de golpes da un saltito al cambiar; el corazon del muro late al dar «me gusta»;
- el caddy saluda al pasar de hoyo, y su bocadillo brota.

## Como comprobar un cambio de aspecto

1. `design/golf/capturas.cjs` fotografia todas las pantallas en el modo de ejemplo:
   `SALIDA=... node design/golf/capturas.cjs` (claro) y con `TEMA=oscuro` (oscuro). Mirar
   las dos tandas.
2. `npx vitest run`: incluye la prueba de que ninguna vista escribe colores.
3. La bateria del recorrido en navegador: entre otras cosas, que nada se sale del ancho.
4. Contraste: letra blanca solo sobre marino; sobre cesped, sol y bandera, letra marino.

## Pendiente (no bloquea)

Dibujos que vendria bien pedir al dueño: uno para «sin conexion», uno para «partida
terminada» y las insignias de los retos (hoy son iconos de linea sobre un circulo de sol).
El caddy flota y, abajo a la izquierda, puede tapar la ficha de un jugador al apuntar: se
arrastra a otro sitio; si molesta, anclarlo junto a «Hoyo N».
