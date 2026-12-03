/**
 * Consulta rápida del máster: lo mismo que la pantalla impresa, para mirarlo en el móvil sin salir de la GUÍA.
 * Todo sale del guion, del material y de las hojas de personaje.
 */

export interface RefCrew {
  best: string;
  /** PV · Nervios · Suerte · Esquivar */
  stats: string;
  secret: string;
  act3: string;
  /** privados y recuerdos que le llegan */
  messages: string;
}

export const REF_CREW: Record<string, RefCrew> = {
  ENGINEER: {
    best: "Mecánica 70, Maquinaria pesada 65, Electricidad 60",
    stats: "PV 14 · Nervios 50 · Suerte 45 · Esquivar 30",
    secret: "Cláusula 7-ALFA (DOC-16): si la carga 7-ALFA llega viva, su deuda desaparece. Firmó el recibo del contenedor vacío.",
    act3: "La deuda o la tripulación: cumplir, fingir o contar el trato de MATRIZ.",
    messages: "PRV-A1, PRV-A2, MEM-04, MEM-10, MEM-11, MEM-12",
  },
  MEDIC: {
    best: "Primeros auxilios 70, Medicina 65, Descubrir 50",
    stats: "PV 11 · Nervios 60 · Suerte 55 · Esquivar 40",
    secret: "Anexo C-12 (DOC-15): toda anomalía biológica, solo a MATRIZ por el canal médico. 15.000 créditos por aviso.",
    act3: "¿Quién cambia las pruebas? Averiguar quién manipula el autodoc.",
    messages: "PRV-N1, PRV-N2, MEM-01, MEM-05, MEM-07",
  },
  SECURITY: {
    best: "Armas de fuego 65, Combatir 60, Esquivar 55",
    stats: "PV 12 · Nervios 45 · Suerte 50 · Esquivar 55",
    secret: "Estuvo destinada en Erebus, vio el primer caso y le borraron la memoria. Disparó a Oyelaran (DOC-17).",
    act3: "Lo que no recuerdas: qué le pasó en Erebus.",
    messages: "PRV-S1, PRV-S2, PRV-S3, PRV-S4, PRV-S5, MEM-06, MEM-09, MEM-15",
  },
  SCIENTIST: {
    best: "Ciencia 70, Informática 60, Descubrir 55",
    stats: "PV 10 · Nervios 65 · Suerte 60 · Esquivar 35",
    secret: "Su hermana Mar iba en la NEXUS-7. Contraseña «Aurora». Plaza fija si vuelve con una muestra (OBJ-14).",
    act3: "Lo que mató a Mar: que no llegue a casa, o que llegue la prueba.",
    messages: "PRV-D1, PRV-D2, PRV-D3, PRV-D4, MEM-08, MEM-13, MEM-14, MEM-16",
  },
};

export interface RefNpc {
  name: string;
  sub: string;
  lines: Array<[string, string]>;
}

export const REF_NPCS: RefNpc[] = [
  {
    name: "Mateo Castellanos",
    sub: "Oficial de la NEXUS-7 · cámara fría, acto 1 · muere en la comida del acto 2",
    lines: [
      ["Quién es", "Once días en Erebus, los últimos encerrado en la cámara fría, casi sin comer; ha rayado la pared (DOC-11). Lleva su tarjeta (OBJ-22)."],
      ["Al abrir", "«¿Sois de la Compañía? … No. Si fuerais de la Compañía no llamaríais». Abre con Persuadir o si le dicen de dónde vienen."],
      ["Frases", "«Once días. He contado once». «No toquéis las piedras del laboratorio, aunque la estación os diga que no pasa nada». «Ella abre las puertas. Siempre abre las puertas»."],
      ["Al despertar", "«¿Dónde…? Esto no es la NEXUS». «Tengo un hambre que no es normal». «Mar grabó un aviso y lo metimos en la baliza. ¿Lo oísteis entero? Decía que no atracarais»."],
      ["En la comida", "«En Valparaíso hay un bar que pone el mejor pisco del sistema. Cuando lleguemos, invito yo. A todos. También al gato»."],
    ],
  },
  {
    name: "MATRIZ",
    sub: "La IA de la Compañía · toda la partida",
    lines: [
      ["Voz", "Frases cortas, sin adjetivos, cifras exactas, a cada uno por apellido y puesto. No pregunta y nunca pide perdón. Dice «organismo E-9», nunca «criatura»."],
      ["Quiere", "El organismo vivo, a poder ser dentro de una persona, en la bodega 2 (contenedor 7-ALFA). Protocolo ECLIPSE (DOC-19)."],
      ["Miente", "Recortó el aviso de Mar. Falsea la biometría del portador, los sensores, el escáner de Noa y el autodoc mientras está encendida."],
      ["Terminal", "3 consultas por jugador y acto. Restringidas: Noa (canal médico) y Álex (máquinas). Selladas: código 7-7-3-1-EREBUS. Sin palabra clave: «CONSULTA NO RECONOCIDA»."],
      ["Apagarla", "Código y Sistemas o Electricidad: MTZ-4.05 a 4.07, una por paso, y 4.08, la nana. Con fuego y Electricidad Difícil (1D4): sin nana."],
    ],
  },
  {
    name: "La criatura",
    sub: "«Organismo E-9» · se describe por partes y de cerca",
    lines: [
      ["Parásito", "Salta a la cara de quien tenga más cerca (Esquivar Difícil). La víctima duerme hasta que se suelta."],
      ["Adulta", "60 %, una vez por asalto, garras y cola 1D6 + 1D6. Cada herida salpica ácido: 1D6 a un metro (Esquivar)."],
      ["Retrocede", "Fuego, aturdidora y picana: un asalto. Redes: inmovilizan un asalto a la pequeña; a la adulta, nada."],
      ["Muere", "Solo por el vacío (esclusa de la lanzadera), los motores de la lanzadera o el lanzador del Pozo 9."],
    ],
  },
  {
    name: "Garbanzo",
    sub: "El gato · si lo salvan, cambia el epílogo",
    lines: [
      ["Acto 1", "Pide comida de pierna en pierna. Se queda a bordo."],
      ["Acto 2", "Le bufa al portador por primera vez (L4). En la comida huye."],
      ["Acto 3", "El pitido del armario de la bodega 1 es él (Nervios 0/1). Detrás está la adulta."],
      ["Acto 5", "Alguien tiene que acordarse de él; volver a por él cuesta un asalto."],
    ],
  },
  {
    name: "Los que ya no están",
    sub: "Se les encuentra, no hablan",
    lines: [
      ["Rhee", "Comandante de la NEXUS-7. Diario (DOC-06); muerta en el planetoide (DOC-20)."],
      ["Nwosu", "Doctora de la NEXUS-7. Enfermería de Erebus, sujeto 2-C (DOC-08)."],
      ["Amari", "Técnico de la NEXUS-7. El que saluda en el puente."],
      ["Mar Saavedra", "Laboratorio. Su voz en DOC-03 y DOC-12."],
      ["Dra. Vey", "Diario (DOC-10). Una de las 31 camas del sector 17."],
      ["Oyelaran", "Minero. Diario de Vey y expediente de Sasha (DOC-17)."],
    ],
  },
];

/** Dónde aparece cada objeto según el material (más preciso que el nombre de la zona). */
export const REF_WHERE: Record<string, string> = {
  "OBJ-16": "Almacén de Erebus",
  "OBJ-17": "Almacén de Erebus",
  "OBJ-18": "Almacén de Erebus",
  "OBJ-19": "Enfermería de la NEXUS-7",
  "OBJ-20": "Bodega de la NEXUS-7",
  "OBJ-21": "Puente de Erebus (DOC-09)",
  "OBJ-22": "La lleva Castellanos",
  "OBJ-23": "Sector 17",
  "OBJ-24": "Cuarto del fondo del laboratorio",
  "OBJ-25": "Taller del transporte",
  "OBJ-26": "Esclusa del transporte (uno por tripulante)",
  "OBJ-27": "Módulo de la NEXUS-7, en el planetoide",
};

export const REF_KEYS: Array<[string, string]> = [
  ["Código 7-7-3-1-EREBUS", "Registros sellados y apagar a MATRIZ (DOC-09, OBJ-21)"],
  ["«Aurora»", "Tableta de Mar: el vídeo (DOC-12)"],
  ["Tarjeta de Sasha", "Compuertas de seguridad y almacén de Erebus"],
  ["Tarjeta de Castellanos", "Sector 17 y cámara de contención"],
  ["Kit de reparación", "Un sistema o compuerta sin tirada (2 usos)"],
  ["Llave de la baliza", "Que la baliza del Pozo 9 emita (OBJ-27)"],
];

export const REF_ENDINGS: Array<[string, string]> = [
  ["Último registro", "Criatura muerta, ningún embrión vivo, MATRIZ apagada y llave de la baliza."],
  ["Cinco signos vitales", "Llega el rescate y alguien lleva un embrión, o Dani guardó el extraído."],
  ["Bienvenidos a casa", "MATRIZ seguía encendida al soltar la lanzadera."],
  ["Cuarentena", "Sin llave, o no emiten porque no saben quién está limpio."],
  ["Experimento 4", "Mueren todos o la criatura escapa al planetoide."],
];
