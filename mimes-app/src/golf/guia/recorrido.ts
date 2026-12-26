/**
 * recorrido.ts — Los pasos del recorrido de ejemplo y lo que explica la
 * pantalla «Cómo se usa». Cada paso abre su pantalla, rodea lo que cuenta y,
 * si hay algo que merece probarse, lo propone.
 */
import type { RouteLocationRaw } from 'vue-router'
import type { NombreIcono } from '../components/IconoLinea.vue'
import { PARTIDA_EN_JUEGO } from './ejemplo'

export interface PasoGuia {
  titulo: string
  texto: string
  /** Pantalla en la que se cuenta: se abre sola al llegar al paso */
  ruta?: RouteLocationRaw
  /** Pestaña que se pulsa sola al llegar */
  pulsa?: string
  /** Lo que se rodea en la pantalla */
  foco?: string
  /** Con botones fijos al pie de la pantalla, la tarjeta va arriba */
  sitio?: 'arriba'
  /** Algo que probar antes de seguir */
  prueba?: string
}

const partida: RouteLocationRaw = { name: 'golf-partida', params: { id: PARTIDA_EN_JUEGO } }
const pestana = (nombre: string) => `[data-guia="pestana-${nombre}"]`

export const PASOS: PasoGuia[] = [
  {
    titulo: 'Esto es un ejemplo',
    texto: 'Es MimesGolf de verdad con una peña inventada: tú eres Ana y juegas con Luis, Eva y un invitado. Toca lo que quieras: aquí nada se guarda y nada sale de este móvil.',
    ruta: { name: 'golf-inicio' },
  },
  {
    titulo: 'El inicio',
    texto: 'La partida en marcha está siempre arriba: se vuelve a ella de un toque. Debajo, empezar otra y las últimas que habéis jugado.',
    ruta: { name: 'golf-inicio' },
    foco: 'a.en-juego',
  },
  {
    titulo: 'El botón (+)',
    texto: 'Está en cada pantalla: tócalo y elige lo que quieres añadir en ella (una partida, un campo, una liga, un mensaje, una foto). ¿Estorba donde está? Arrástralo: se queda donde lo sueltes.',
    ruta: { name: 'golf-inicio' },
    foco: 'button.flotante',
    prueba: 'arrástralo a otro sitio de la pantalla.',
  },
  {
    titulo: 'Empezar una partida',
    texto: 'Eliges campo, quién juega y a qué: hay 34 formatos y se pueden jugar varios a la vez. Los golpes de ventaja los calcula la app con el índice de cada uno.',
    ruta: { name: 'golf-nueva' },
    foco: '[data-guia="juegos"]',
    prueba: 'toca «Añadir otro juego» y mira la lista. No hace falta empezarla.',
  },
  {
    titulo: 'Apuntar el hoyo',
    texto: 'Un hoyo por pantalla. Con + y − pones los golpes; a quien no toques se le apunta el par. «Confirmar hoyo» pasa al siguiente. Sin cobertura funciona igual: sube cuando vuelve.',
    ruta: partida,
    pulsa: pestana('hoyo'),
    foco: '.filas .fila',
    sitio: 'arriba',
    prueba: 'apunta el hoyo 6 y confírmalo.',
  },
  {
    titulo: 'Golpe a golpe',
    texto: 'Para quien quiera más detalle: apunta cada golpe con su palo y dónde acaba. De ahí salen solos los golpes, los putts y las penalidades, los tuyos o los de cualquiera del grupo.',
    ruta: partida,
    pulsa: pestana('hoyo'),
    foco: '[data-guia="tiros"]',
    sitio: 'arriba',
    prueba: 'toca «Golpe a golpe» y lleva la bola hasta el hoyo.',
  },
  {
    titulo: 'El caddy',
    texto: 'Dentro de la partida, el botón flotante es tu caddy: dice lo que queda hasta el centro del green y qué palo coger, con las distancias que pongas en «Yo». Sin GPS, se le dan los metros a mano.',
    ruta: partida,
    pulsa: pestana('hoyo'),
    foco: 'button.flotante',
    sitio: 'arriba',
    prueba: 'tócalo y pon 120 metros a mano.',
  },
  {
    titulo: 'Una foto del hoyo',
    texto: 'La cámara une la foto al hoyo que estás jugando. Sin cobertura se queda en el móvil y sube sola después. Las ve toda la peña, y nadie más.',
    ruta: partida,
    pulsa: pestana('hoyo'),
    foco: '[data-guia="foto-hoyo"]',
    sitio: 'arriba',
  },
  {
    titulo: 'El marcador',
    texto: 'Quién va ganando cada juego, al momento. Si os jugáis algo, debajo salen las cuentas: quién paga a quién y cuánto.',
    ruta: partida,
    pulsa: pestana('resultado'),
    foco: pestana('resultado'),
  },
  {
    titulo: 'Terminar o dejarla para luego',
    texto: '«Terminar» está siempre arriba: cierra la partida con lo jugado o la deja en pausa para seguir otro día. Y al crearla puedes elegir «A distancia»: cada uno juega sus hoyos cuando puede y apunta solo lo suyo.',
    ruta: partida,
    foco: '[data-guia="terminar"]',
    prueba: 'toca «Terminar» y mira las opciones. Con «Seguir jugando» no cambia nada.',
  },
  {
    titulo: 'La tarjeta',
    texto: 'La de siempre: hoyo a hoyo y jugador a jugador, con sus totales.',
    ruta: partida,
    pulsa: pestana('tarjeta'),
    foco: pestana('tarjeta'),
  },
  {
    titulo: 'Las fotos de la partida',
    texto: 'El álbum, ordenado por hoyos. Toca una foto para verla entera o guardarla en el móvil.',
    ruta: partida,
    pulsa: pestana('fotos'),
    foco: pestana('fotos'),
  },
  {
    titulo: 'Cambiar sobre la marcha',
    texto: 'En «Más» se cambian los juegos y los hándicaps, entra quien llega tarde y se pide el enlace para que os sigan en directo quienes no juegan. Al acabar, se cierra la partida y cuenta para ligas y números.',
    ruta: partida,
    pulsa: pestana('ajustes'),
    foco: pestana('ajustes'),
  },
  {
    titulo: 'Ligas',
    texto: 'Una liga suma las partidas que le apuntéis. En esta cuentan las cuatro mejores de cada uno: faltar un día no te hunde.',
    ruta: { name: 'golf-ligas' },
    foco: 'section.tabla',
  },
  {
    titulo: 'Retos e insignias',
    texto: 'Un reto es una meta con fecha: para toda la peña, con su clasificación, o solo para ti. Las insignias de abajo se ganan solas, jugando.',
    ruta: { name: 'golf-retos' },
    foco: '.reto',
    prueba: 'crea uno con el (+).',
  },
  {
    titulo: 'Tus estadísticas',
    texto: 'Un hándicap amistoso calculado con vuestras vueltas, la racha, cómo acabas los hoyos y, si apuntas golpe a golpe, qué haces con cada palo.',
    ruta: { name: 'golf-numeros' },
    foco: 'section.g-panel',
  },
  {
    titulo: 'La peña',
    texto: 'Todos los del grupo y cómo vas contra cada uno. Arriba, los mensajes; debajo, el muro: lo que publica cada uno (una foto con su texto, cuando sea) y las fotos de las partidas. A todo se le puede dar «me gusta».',
    ruta: { name: 'golf-jugadores' },
    foco: '.socios li',
  },
  {
    titulo: 'Mensajes',
    texto: 'El chat de la peña lo ve todo el grupo, aunque el mensaje vaya para uno. Y a cada jugador se le puede escribir en privado: eso solo lo veis los dos.',
    ruta: { name: 'golf-jugadores' },
    foco: '.hilos',
    prueba: 'abre el chat y contesta a Luis.',
  },
  {
    titulo: 'Insultos y halagos',
    texto: 'Toca a un jugador en cualquier pantalla, o el 😈 😇 de su tarjeta: desde ahí le escribes, le sueltas un insulto de los de reírse o le halagas, con su frase y su emoticono. La lista de frases es de toda la peña y se amplía en «Yo», en «Insultos y halagos».',
    ruta: { name: 'golf-jugadores' },
    foco: '.socios li:nth-child(2) .acciones',
    prueba: 'suéltale un halago a Eva.',
  },
  {
    titulo: 'Tu ficha',
    texto: 'Foto, apodo, índice, color y cuánto quieres apuntar de cada hoyo. Quien lleva la lista del grupo tiene aquí también la administración: los correos que pueden entrar.',
    ruta: { name: 'golf-yo' },
    foco: '.disco',
    prueba: 'toca el círculo y ponte una foto.',
  },
  {
    titulo: 'Los campos',
    texto: 'Un campo se da de alta una vez y vale para todos: en «Campos» se ve quién lo tocó. El buscador conoce más de 600 campos de España y sabe cuál tienes más cerca.',
    ruta: { name: 'golf-campo' },
    foco: '[data-guia="buscar-campo"]',
  },
  {
    titulo: 'Ya está',
    texto: 'Puedes seguir trasteando cuanto quieras. Cuando acabes, sal del ejemplo y entra con tu cuenta de Google: solo entra quien está en la lista del grupo.',
    ruta: { name: 'golf-inicio' },
  },
]

/** Lo que se cuenta antes de empezar, en «Cómo se usa» */
export const QUE_SE_VE: { icono: NombreIcono; titulo: string; texto: string }[] = [
  { icono: 'lapiz', titulo: 'Apuntar', texto: 'El total del hoyo o golpe a golpe, para ti y para los demás.' },
  { icono: 'copa', titulo: 'Jugar a algo', texto: '34 formatos, varios a la vez, con sus cuentas.' },
  { icono: 'camara', titulo: 'Momentos', texto: 'Fotos unidas a cada hoyo, para toda la peña.' },
  { icono: 'diana', titulo: 'Ligas y retos', texto: 'Clasificaciones, metas con fecha e insignias.' },
  { icono: 'barras', titulo: 'Estadísticas', texto: 'Hándicap amistoso, rachas y qué haces con cada palo.' },
  { icono: 'nube', titulo: 'Sin cobertura', texto: 'Todo se guarda en el móvil y sube cuando vuelve.' },
]

export const PREGUNTAS: { titulo: string; texto: string }[] = [
  { titulo: '¿Quién puede entrar?', texto: 'Solo quien está en la lista del grupo, con su cuenta de Google y sin contraseñas nuevas. Si tu correo no está, la app te dice con cuál has probado: pásaselo a quien lleva la lista.' },
  { titulo: '¿Cómo la pongo en el móvil?', texto: 'Es una web: no se instala desde ninguna tienda. iPhone: Compartir → «Añadir a pantalla de inicio». Android: menú ⋮ → «Instalar aplicación». Después se abre como una app.' },
  { titulo: '¿Y si no hay cobertura en el campo?', texto: 'Todo se guarda primero en el móvil y sube solo cuando vuelve. En el inicio ves si está «Todo subido» o si hay cambios esperando.' },
  { titulo: '¿Y si dos apuntan cosas distintas?', texto: 'Cualquiera de la partida puede apuntar desde su móvil. Si dos apuntes no chocan, se juntan solos; si chocan, la app no pisa a nadie: pregunta cuál vale.' },
  { titulo: '¿Qué no hace?', texto: 'No tiene reloj propio ni avisos en la pantalla de bloqueo, el hándicap es amistoso (no sustituye al de la federación), no mueve dinero y no trae mapas de los campos: el centro de cada green lo marcáis vosotros una vez.' },
]
