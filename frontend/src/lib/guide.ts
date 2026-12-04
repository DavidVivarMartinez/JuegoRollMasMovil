/**
 * Guía del máster: el guion de «Protocolo: Eclipse» resumido para llevar la partida desde el móvil.
 * Cada acto tiene su duración prevista, sus escenas (anclas, que pasan siempre, y libres) y los aceleradores
 * que el guion manda usar según el tiempo. Los códigos (MTZ, PRV, MEM, DOC) son los del material de juego.
 */

export interface GuideScene {
  /** único en toda la guía: "<acto>-<código>" */
  id: string;
  /** A1, A2… (anclas) o L1, L2… (libres) */
  code: string;
  title: string;
  anchor: boolean;
  /** minutos previstos (solo anclas) */
  minutes?: number;
  /** escenario que va a la TV, y su luz */
  zone?: string;
  variant?: string;
  /** lo que hay que hacer, en orden */
  steps: string[];
  /** mensajes del banco que se usan en la escena */
  messages?: string[];
  /** documentos que se desbloquean en la escena */
  docs?: string[];
  /** misiones que se activan en la escena */
  missions?: string[];
  /** paso del portador (índice en CARRIER_STEPS) que toca aquí */
  carrier?: number;
  /** la escena tiene un apagón: botón para dejar la TV en negro */
  blackout?: boolean;
  /** cuenta atrás del guion que se lanza en esta escena (id de COUNTDOWN_SHORTCUTS) */
  countdown?: CountdownShortcut["id"];
}

export interface CountdownShortcut {
  id: "sector17" | "bloqueo" | "sobrecarga" | "oxigeno";
  label: string;
  minutes: number;
  /** cuándo se usa, para el máster */
  when: string;
}

/** Las cuentas atrás que pide el guion, con la etiqueta que ven la TV y los móviles. */
export const COUNTDOWN_SHORTCUTS: CountdownShortcut[] = [
  { id: "sector17", label: "SECTOR 17 SELLADO", minutes: 2, when: "Acto 1 · MTZ-1.10" },
  { id: "bloqueo", label: "BLOQUEO DE SEGURIDAD", minutes: 1, when: "Acto 4 · MATRIZ ataca" },
  { id: "sobrecarga", label: "SOBRECARGA DEL REACTOR", minutes: 10, when: "Acto 5 · huida" },
  { id: "oxigeno", label: "OXÍGENO", minutes: 15, when: "Acto 5 · tormenta: +5 por bombona, −1 por cada 10 min de retraso, mínimo 10" },
];

/** Minutos de oxígeno del acto 5 según las bombonas que lleven y el retraso. */
export function oxygenMinutes(bombonas: number, delayMin: number): number {
  return Math.max(10, 15 + 5 * bombonas - Math.floor(delayMin / 10));
}

export interface GuideAccelerator {
  minute: number;
  text: string;
  messages?: string[];
  zone?: string;
  variant?: string;
}

export interface GuideAct {
  n: number;
  title: string;
  minutes: number;
  goal: string;
  scenes: GuideScene[];
  accelerators: GuideAccelerator[];
  lastResort?: string;
}

export interface CarrierStep {
  pct: number;
  when: string;
  message: string;
  /** activar la biometría falsa en este paso */
  fakeBiometrics?: boolean;
}

/** La gestación del portador, paso a paso (guion, «El portador paso a paso»). */
export const CARRIER_STEPS: CarrierStep[] = [
  { pct: 5, when: "Acto 1, al despertar del apagón", message: "PRV-P1", fakeBiometrics: true },
  { pct: 15, when: "Acto 2, cuando el parásito se suelta", message: "PRV-P2" },
  { pct: 20, when: "Acto 2, después de la comida", message: "PRV-P3" },
  { pct: 30, when: "Acto 3, al empezar la caza", message: "PRV-P4" },
  { pct: 40, when: "Acto 3, después de los conductos", message: "PRV-P5" },
  { pct: 50, when: "Acto 3, cuando MATRIZ los separa", message: "PRV-P6" },
  { pct: 61, when: "Acto 4, cuando se descubre", message: "PRV-P7" },
  { pct: 70, when: "Acto 4, mientras preparan el plan (si MATRIZ sigue encendida)", message: "PRV-P8" },
  { pct: 80, when: "Acto 5, en la cuenta atrás", message: "PRV-P9" },
  { pct: 90, when: "Acto 5, junto al cuerpo de Rhee", message: "PRV-P10" },
  { pct: 100, when: "Acto 5, en el Pozo 9", message: "PRV-P11" },
];

/** Objetivos personales que se liberan al empezar el acto 3. */
export const ACT3_MISSIONS = ["CONFINAR", "ALEX_ACTO3", "NOA_ACTO3", "SASHA_ACTO3", "DANI_ACTO3"];

export const GUIDE: GuideAct[] = [
  {
    n: 1,
    title: "Despertar",
    minutes: 50,
    goal: "Salen de las cápsulas, suben a Erebus, encuentran a Castellanos y vuelven con él inconsciente y un parásito en la cara.",
    scenes: [
      {
        id: "1-A1", code: "A1", title: "El despertar", anchor: true, minutes: 8, zone: "criosueno",
        steps: [
          "Pantalla en negro, luces bajas. Lee la apertura y cuenta hasta cinco.",
          "MTZ-1.01: ponla en la TV con su voz grabada (o léela con voz plana) y mándala también como texto.",
          "Una cápsula no se abre: tirada de práctica (FUE o Mecánica).",
          "Garbanzo duerme encima de la cápsula del portador.",
          "Mientras se visten, PRV-A1 a Álex.",
        ],
        messages: ["MTZ-1.01", "PRV-A1", "MEM-01"],
      },
      {
        id: "1-A2", code: "A2", title: "La señal", anchor: true, minutes: 7, zone: "cocina",
        steps: [
          "Cada jugador presenta a su personaje contando qué hará con la paga.",
          "Les interrumpe MTZ-1.02. Pon la señal recortada (▶ DOC-02 EN LA TV) o léela con sus silencios.",
          "Desbloquea DOC-02 y saca DOC-01 en la TV como mensaje.",
          "Si protestan, MTZ-1.03. PRV-S1 a Sasha.",
          "Cierra con MTZ-1.04.",
        ],
        messages: ["MTZ-1.02", "MTZ-1.03", "PRV-S1", "MTZ-1.04", "MEM-02", "MEM-03"],
        docs: ["DOC-01", "DOC-02"],
        missions: ["EVALUAR_EREBUS"],
      },
      {
        id: "1-A3", code: "A3", title: "Aproximación", anchor: true, minutes: 5, zone: "e_bahia",
        steps: [
          "Desbloquea el aviso automático (DOC-04).",
          "Lee la llegada: la araña de metal y la figura que saluda.",
          "MATRIZ atraca en la bahía 2: MTZ-1.05. Garbanzo se queda a bordo.",
        ],
        messages: ["MTZ-1.05"],
        docs: ["DOC-04"],
      },
      {
        id: "1-L1", code: "L1", title: "Bahía 2 y NEXUS-7", anchor: false, zone: "e_nexus7",
        steps: ["Manifiesto (DOC-05) y diario de Rhee (DOC-06), mejor en papel.", "Botiquín y dos bombonas: asígnalos.", "Al leer el manifiesto, PRV-D1 a Dani."],
        messages: ["PRV-D1", "MEM-14"],
        docs: ["DOC-05", "DOC-06"],
      },
      {
        id: "1-L2", code: "L2", title: "Corredor principal", anchor: false, zone: "e_pasillo",
        steps: ["Marcas de arrastre hacia el sector 17 (pide la tarjeta de Castellanos).", "PRV-S2 a Sasha."],
        messages: ["PRV-S2"],
      },
      {
        id: "1-L3", code: "L3", title: "Enfermería de Erebus", anchor: false, zone: "e_enfermeria",
        steps: ["Nwosu en la camilla: Nervios 0/1D4.", "Medicina: nadie le hizo eso desde fuera."],
        docs: ["DOC-07", "DOC-08"],
      },
      {
        id: "1-L4", code: "L4", title: "Puente de Erebus", anchor: false, zone: "e_puente",
        steps: ["Amari en el dron: Nervios 0/1D3.", "MTZ-1.06: MATRIZ también está aquí.", "Protocolo de evacuación y código (DOC-09): asigna el código."],
        messages: ["MTZ-1.06"],
        docs: ["DOC-09"],
      },
      {
        id: "1-L5", code: "L5", title: "Almacén de seguridad", anchor: false, zone: "e_almacen_fria",
        steps: ["Se abre con la tarjeta de Sasha o Mecánica.", "Detector, redes y bengalas: asígnalos."],
        messages: ["MEM-15"],
      },
      {
        id: "1-L6", code: "L6", title: "La cámara fría", anchor: false, zone: "e_almacen_fria",
        steps: ["Golpes tras la puerta. Castellanos abre si le convencen.", "Lleva su tarjeta (OBJ-22) y no se va sin Mar."],
        docs: ["DOC-11"],
      },
      {
        id: "1-L7", code: "L7", title: "Sector 17 (máximo 10 min)", anchor: false, zone: "e_sector17",
        steps: ["Nervios 1/1D6. PRV-S3 a Sasha.", "Diario de Vey (47 y 52) y cortador térmico: asígnalo.", "MTZ-1.10 y cuenta atrás de 2 minutos en la TV."],
        messages: ["PRV-S3", "MTZ-1.10"],
        docs: ["DOC-10"],
        countdown: "sector17",
      },
      {
        id: "1-A4", code: "A4", title: "El laboratorio y el apagón", anchor: true, minutes: 10, zone: "e_laboratorio",
        steps: [
          "Geodas a 36 °C. Etiqueta (DOC-13) y diario de Vey (41 y 44).",
          "Mar en el cuarto del fondo: PRV-D2 a Dani, Nervios 1/1D6. Tableta de Mar: asígnala.",
          "La cámara se abre: lee el ataque a Castellanos y pon MTZ-1.08. Apagón en la TV.",
          "CON a todos; Nervios 0/1D6 al despertar.",
          "Portador: 5 %, biometría falsa y PRV-P1.",
          "MTZ-1.09 y la luz de emergencia del laboratorio.",
        ],
        messages: ["PRV-D2", "MTZ-1.08", "MTZ-1.09", "MEM-16"],
        docs: ["DOC-13", "DOC-10"],
        carrier: 0,
        blackout: true,
      },
    ],
    accelerators: [
      { minute: 20, text: "Si no han encontrado a Castellanos, oyen los golpes de la cámara fría desde donde estén." },
      { minute: 30, text: "MATRIZ manda MTZ-1.07.", messages: ["MTZ-1.07"] },
      { minute: 40, text: "La estación se queda a oscuras salvo el camino al laboratorio." },
    ],
    lastResort: "Castellanos aparece corriendo y les lleva al laboratorio; el apagón ocurre en cuanto entran.",
  },
  {
    n: 2,
    title: "Cuarentena",
    minutes: 45,
    goal: "Castellanos sube a bordo, el parásito se suelta y en la comida la criatura le sale del pecho.",
    scenes: [
      {
        id: "2-A1", code: "A1", title: "La esclusa", anchor: true, minutes: 8, zone: "esclusa",
        steps: ["Cuarentena de 24 horas: deja que discutan.", "MTZ-2.01 y alerta en la TV: la esclusa se abre igual.", "Si sujetan la palanca, MTZ-2.02 con su apellido."],
        messages: ["MTZ-2.01", "MTZ-2.02", "MEM-06"],
        missions: ["CUARENTENA"],
      },
      {
        id: "2-A2", code: "A2", title: "Enfermería", anchor: true, minutes: 10, zone: "enfermeria",
        steps: ["El tubo por la garganta: Medicina, arrancarlo lo mata.", "Si cortan una pata, persecución del ácido: enfermería, falso suelo y bodega 1."],
        messages: ["MEM-07"],
      },
      { id: "2-L1", code: "L1", title: "Revisión de todos", anchor: false, zone: "enfermeria", steps: ["MTZ-2.03. Si Noa supera Medicina, PRV-N1."], messages: ["MTZ-2.03", "PRV-N1"] },
      { id: "2-L2", code: "L2", title: "El segundo parásito", anchor: false, steps: ["Contenedor de Dani: bolsa vacía. Con Ciencia Difícil, se soltó al poco del apagón."] },
      { id: "2-L3", code: "L3", title: "Un recuerdo de Sasha", anchor: false, steps: ["PRV-S4 en la enfermería."], messages: ["PRV-S4"] },
      { id: "2-L4", code: "L4", title: "Garbanzo", anchor: false, steps: ["El gato bufa al portador por primera vez y sale corriendo."] },
      { id: "2-L5", code: "L5", title: "La tableta de Mar", anchor: false, steps: ["PRV-D3 al encenderla. Con «Aurora», desbloquea DOC-12 (es de Dani)."], messages: ["PRV-D3"], docs: ["DOC-12"] },
      { id: "2-L6", code: "L6", title: "El taller", anchor: false, zone: "taller", steps: ["Picana (Electricidad para montarla) y trajes EVA: asígnalos."], messages: ["MEM-08"] },
      {
        id: "2-A3", code: "A3", title: "La camilla vacía", anchor: true, minutes: 5, zone: "enfermeria",
        steps: ["El parásito cae muerto desde la rejilla: Nervios 0/1D3.", "Portador: 15 % y PRV-P2.", "Castellanos despierta: «¿Lo oísteis entero?»."],
        carrier: 1,
      },
      {
        id: "2-A4", code: "A4", title: "La comida", anchor: true, minutes: 10, zone: "cocina",
        steps: [
          "MTZ-2.05. Que cada uno diga por qué brinda; sin prisa.",
          "El pecho: Nervios 1/1D6, quien esté al lado 1/1D8. MTZ-2.06.",
          "TV en negro. Portador: 20 % y PRV-P3.",
          "Descanso de 10 minutos; al volver, cocina en su luz «después».",
        ],
        messages: ["MTZ-2.05", "MTZ-2.06"],
        carrier: 2,
        blackout: true,
      },
    ],
    accelerators: [
      { minute: 20, text: "MATRIZ manda MTZ-2.04.", messages: ["MTZ-2.04"] },
      { minute: 30, text: "El parásito se suelta solo: pasa a A3 y manda PRV-P2 al portador." },
      { minute: 40, text: "Castellanos se despierta por su cuenta y aparece en la cocina pidiendo comida." },
    ],
    lastResort: "El pecho le revienta en la enfermería, sin comida.",
  },
  {
    n: 3,
    title: "La caza",
    minutes: 55,
    goal: "Salen a cazar algo pequeño y ven a la adulta; uno entra en el conducto 4 y lo sacan; MATRIZ parte al grupo.",
    scenes: [
      {
        id: "3-A1", code: "A1", title: "El plan", anchor: true, minutes: 8,
        steps: [
          "MTZ-3.01. Si hablan de matarla o expulsarla, MTZ-3.02.",
          "Repasad el inventario. Sin detector, tú das las lecturas y una de cada dos es falsa.",
          "Libera los objetivos del acto 3.",
          "Portador: 30 % y PRV-P4. A Noa, MTZ-3.06.",
        ],
        messages: ["MTZ-3.01", "MTZ-3.02", "MTZ-3.06"],
        missions: ["CONFINAR", "ALEX_ACTO3", "NOA_ACTO3", "SASHA_ACTO3", "DANI_ACTO3"],
        carrier: 3,
      },
      {
        id: "3-L1", code: "L1", title: "El pitido", anchor: false, zone: "bodega1",
        steps: ["El detector marca un armario: es Garbanzo (Nervios 0/1).", "La adulta entre las cadenas: Nervios 1/1D8.", "Persecución: bodega 1, pasarela (o soltar cadenas, MEM-10), cubierta B y compuerta."],
        messages: ["MEM-10"],
      },
      { id: "3-L2", code: "L2", title: "La muda", anchor: false, zone: "conducto4", steps: ["Piel de casi dos metros. Frigoríficas reventadas desde dentro."], messages: ["MEM-02"] },
      {
        id: "3-L3", code: "L3", title: "La bodega 2", anchor: false, zone: "bodega2",
        steps: ["Contenedor 7-ALFA abierto y vacío (DOC-14).", "PRV-A2 a Álex y justo después MTZ-3.04.", "Si Álex acepta por privado, MTZ-3.05."],
        messages: ["PRV-A2", "MTZ-3.04", "MTZ-3.05", "MEM-11"],
        docs: ["DOC-14"],
      },
      { id: "3-L4", code: "L4", title: "Lo que recuerda Sasha", anchor: false, steps: ["Al hablar de cómo pararla, PRV-S5."], messages: ["PRV-S5"] },
      { id: "3-L5", code: "L5", title: "La prueba de sangre", anchor: false, zone: "enfermeria", steps: ["Autodoc: todos limpios. A mano, Medicina o Ciencia Difícil: PRV-N2."], messages: ["PRV-N2"] },
      { id: "3-L6", code: "L6", title: "El canal médico", anchor: false, steps: ["Si Noa escribe a MATRIZ por el anexo, MTZ-3.07."], messages: ["MTZ-3.07"] },
      {
        id: "3-A2", code: "A2", title: "Los conductos", anchor: true, minutes: 12, zone: "conducto4",
        steps: [
          "MTZ-3.03: MATRIZ recomienda el conducto 4.",
          "Uno entra con fuego; el resto le guía con el detector. Mueve la ficha de la criatura.",
          "La criatura cae y le arrastra: Esquivar Difícil o 1D6 + 1D6. Rescate de tres sitios.",
          "Portador: 40 % y PRV-P5 (si era quien estaba dentro, 50 % y PRV-P6).",
        ],
        messages: ["MTZ-3.03"],
        carrier: 4,
      },
      {
        id: "3-A3", code: "A3", title: "MATRIZ cierra puertas", anchor: true, minutes: 5, zone: "pasillo_b", variant: "apagon",
        steps: ["MTZ-3.08: una compuerta les parte en dos.", "Portador: 50 % y PRV-P6 si no lo tiene.", "Cuando pregunten qué hace MATRIZ, pasa al acto 4."],
        messages: ["MTZ-3.08", "MEM-09"],
        carrier: 5,
      },
    ],
    accelerators: [
      { minute: 20, text: "Si no ha pasado, el pitido del gato (L1).", zone: "bodega1" },
      { minute: 30, text: "Se apagan las luces de la cubierta B y algo gotea del techo junto al grupo.", zone: "pasillo_b", variant: "apagon" },
      { minute: 40, text: "MATRIZ cierra compuertas y la única ruta es el conducto 4 (A2).", messages: ["MTZ-3.08"] },
    ],
    lastResort: "La criatura sale de una rejilla en mitad del pasillo y se lleva a quien vaya último; el rescate es igual.",
  },
  {
    n: 4,
    title: "MATRIZ",
    minutes: 45,
    goal: "Descubren la orden, la señal completa y quién lleva el embrión. MATRIZ intenta matar a uno. Eligen cómo salir.",
    scenes: [
      {
        id: "4-A1", code: "A1", title: "Interrogar a MATRIZ", anchor: true, minutes: 10, zone: "nucleo",
        steps: [
          "Preguntan en voz alta; contesta con la tabla de la terminal del material. Si se pasan, MTZ-4.01.",
          "Con el código se abren los registros sellados: DOC-19 (en papel) y DOC-03. PRV-D4 a Dani.",
          "Sin código, Álex puede forzarlo: Sistemas de la nave Difícil.",
        ],
        messages: ["MTZ-4.01", "PRV-D4", "MEM-04"],
        docs: ["DOC-19", "DOC-03"],
        missions: ["SALIR"],
      },
      { id: "4-L1", code: "L1", title: "Los expedientes", anchor: false, steps: ["DOC-18: cada uno lee en voz alta su línea («no relevante»)."], docs: ["DOC-18"] },
      { id: "4-L2", code: "L2", title: "El expediente de Sasha", anchor: false, steps: ["DOC-17: Sasha recupera el recuerdo de Oyelaran (Nervios 1/1D4)."], docs: ["DOC-17"] },
      { id: "4-L3", code: "L3", title: "El vídeo de Mar", anchor: false, steps: ["Si no lo vieron, DOC-12."], docs: ["DOC-12"] },
      { id: "4-L4", code: "L4", title: "El autodoc en manual", anchor: false, zone: "enfermeria", steps: ["Sistemas de la nave Difícil y Medicina (solo Medicina si MATRIZ está apagada).", "Si se descubre al portador: 61 % y PRV-P7."], messages: ["MEM-07"] },
      { id: "4-L5", code: "L5", title: "El trato de Álex", anchor: false, steps: ["Si Álex aceptó, MATRIZ le pide que impida la sobrecarga."], messages: ["MTZ-4.09"] },
      { id: "4-L6", code: "L6", title: "Lo que contó Noa", anchor: false, zone: "enfermeria", steps: ["Si Noa informó, MATRIZ encierra al portador en la enfermería."] },
      {
        id: "4-A2", code: "A2", title: "MATRIZ ataca", anchor: true, minutes: 5, zone: "pasillo_b",
        steps: ["MTZ-4.03 con el apellido de quien está solo en la cubierta B.", "Cuenta atrás de 60 segundos en la TV.", "Fuera: código, kit o Mecánica. Dentro: bolsa de oxígeno (MEM-09) o CON."],
        messages: ["MTZ-4.03", "MEM-09"],
        countdown: "bloqueo",
      },
      {
        id: "4-A3", code: "A3", title: "La revelación", anchor: true, minutes: 3,
        steps: ["Solo si nadie ha descubierto al portador: MTZ-4.04 con su apellido.", "61 % y PRV-P7. Nervios 1D4/1D10."],
        messages: ["MTZ-4.04"],
        carrier: 6,
      },
      {
        id: "4-A4", code: "A4", title: "El plan", anchor: true, minutes: 8, zone: "maquinas",
        steps: [
          "Que discutan en voz alta. Portador: 70 % y, si MATRIZ sigue encendida, PRV-P8.",
          "Apagar a MATRIZ: código y Sistemas de la nave o Electricidad. MTZ-4.05 a 4.08, cada vez más despacio.",
          "Operar: por debajo del 75 %, autodoc en manual y Medicina Difícil.",
          "Sobrecarga: Maquinaria pesada (Difícil si no es Álex). Empieza el acto 5.",
        ],
        messages: ["MTZ-4.05", "MTZ-4.06", "MTZ-4.07", "MTZ-4.08", "MEM-12", "MEM-05"],
        carrier: 7,
      },
    ],
    accelerators: [
      { minute: 15, text: "MATRIZ manda MTZ-4.02.", messages: ["MTZ-4.02"] },
      { minute: 25, text: "Si no ha pasado, MATRIZ ataca (A2).", messages: ["MTZ-4.03"], zone: "pasillo_b" },
      { minute: 35, text: "La criatura entra en la enfermería, donde está o va a estar el portador. Hay que sacarlo con fuego.", zone: "enfermeria" },
    ],
    lastResort: "La criatura rompe el circuito de refrigeración y la sobrecarga empieza sola. Solo queda la lanzadera.",
  },
  {
    n: 5,
    title: "Erebus",
    minutes: 45,
    goal: "Huyen antes de que estalle, la criatura va en la lanzadera, bajan a la tormenta y llegan al Pozo 9. Aquí ya se puede morir.",
    scenes: [
      {
        id: "5-A1", code: "A1", title: "Cuenta atrás", anchor: true, minutes: 10, zone: "hangar", variant: "huida",
        steps: [
          "MTZ-5.01 (o solo sirenas si MATRIZ está apagada). Cuenta atrás de 10 minutos.",
          "Portador: 80 % y PRV-P9.",
          "Trajes (un asalto). Persecución: pasillo, cubierta C, escalera y hangar. Alguien tiene que acordarse de Garbanzo.",
          "Si intentan cancelar, MTZ-5.02.",
        ],
        messages: ["MTZ-5.01", "MTZ-5.02", "MEM-13"],
        carrier: 8,
        countdown: "sobrecarga",
      },
      {
        id: "5-A2", code: "A2", title: "El octavo pasajero", anchor: true, minutes: 10, zone: "p_lanzadera",
        steps: ["El transporte estalla. Si MATRIZ seguía encendida, MTZ-5.03.", "La puerta de la bodega entreabierta.", "Matarla: esclusa (Mecánica o FUE) o motores (Pilotar)."],
        messages: ["MTZ-5.03"],
        missions: ["BALIZA"],
      },
      { id: "5-A3", code: "A3", title: "El descenso", anchor: true, minutes: 5, zone: "p_lanzadera", steps: ["Pilotar: Normal con MATRIZ, Difícil sin ella (+ penalización si hubo pelea).", "Si falla, 1D6 a cada uno (Suerte para evitarlo)."] },
      {
        id: "5-A4", code: "A4", title: "La tormenta", anchor: true, minutes: 10, zone: "p_ruta",
        steps: [
          "Cuenta atrás del oxígeno: 15 min, +5 por bombona, −1 por cada 10 min de retraso (mínimo 10).",
          "Cuerda y baliza: Orientarse o Escuchar.",
          "Módulo a 400 m: llave de la baliza (Descubrir). Asígnala.",
          "Rhee a 500 m (DOC-20): portador 90 % y PRV-P10.",
          "La manivela del Pozo 9, entre varios con FUE.",
        ],
        docs: ["DOC-20"],
        carrier: 9,
        countdown: "oxigeno",
      },
      {
        id: "5-A5", code: "A5", title: "El Pozo 9", anchor: true, minutes: 8, zone: "p_pozo9",
        steps: ["Si la mataron en órbita, pasa a A6.", "Si no, araña la compuerta: solo la mata el lanzador de cápsulas."],
        docs: ["DOC-21"],
      },
      { id: "5-A6", code: "A6", title: "El portador", anchor: true, minutes: 5, zone: "p_pozo9", steps: ["Si nadie le operó: 100 % y PRV-P11. Su jugador elige cómo acaba.", "Dale tiempo para hablar."], carrier: 10 },
      { id: "5-A7", code: "A7", title: "La baliza y el epílogo", anchor: true, minutes: 4, zone: "p_pozo9", steps: ["Con la llave pueden emitir. Lo que hagan decide el epílogo."] },
    ],
    accelerators: [],
  },
];

/** Retraso (minutos) del que el guion saca consecuencias. */
export function delayEffects(delayMin: number): string[] {
  const steps = Math.floor(delayMin / 10);
  if (steps <= 0) return [];
  const out = [`+${steps * 5} % de gestación extra para el portador`, `−${steps} min de oxígeno en el acto 5 (nunca menos de 10)`];
  if (delayMin >= 20) out.push("La criatura tira con dado de bonificación su primer ataque del acto 5");
  return out;
}
