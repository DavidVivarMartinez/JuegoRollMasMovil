/**
 * Banco de mensajes de la partida (material de juego y guion): frases de MATRIZ (MTZ), mensajes privados (PRV)
 * y recuerdos de la tripulación (MEM). El máster los manda desde la guía con un toque.
 * Generado a partir del material de juego; si cambia el material, cambia aquí el texto.
 */

/** A quién va: ALL (todos), un personaje por su código, CARRIER (el portador) o ANY (el máster elige). */
export type MessageTarget = "ALL" | "ENGINEER" | "MEDIC" | "SECURITY" | "SCIENTIST" | "CARRIER" | "ANY";

export interface BankMessage {
  code: string;
  kind: "MTZ" | "PRV" | "MEM";
  /** cuándo se usa, como lo dice el material */
  moment: string;
  to: MessageTarget;
  /** VOZ: el máster la lee en voz alta (y puede mandarla también como texto) · TEXTO: se manda por la app */
  mode: "VOZ" | "TEXTO";
  text: string;
  /** para los recuerdos: qué pista dejan */
  hint?: string;
}

export const MESSAGE_BANK: BankMessage[] = [
  { code: "MTZ-1.01", kind: "MTZ", moment: "Se abren las cápsulas", to: "ALL", mode: "VOZ", text: "Tripulación del transporte TX-41: fin del criosueño. Motivo: desviación de rumbo. Distancia a destino: diez meses. Presentaos en la cocina en quince minutos." },
  { code: "MTZ-1.02", kind: "MTZ", moment: "En el desayuno", to: "ALL", mode: "VOZ", text: "Se ha recibido una señal de emergencia de la estación Erebus-Orbital, instalación de la Compañía. Se aplica la cláusula 14.3. Llegada a la estación en cuarenta minutos." },
  { code: "MTZ-1.03", kind: "MTZ", moment: "Si protestan", to: "ALL", mode: "VOZ", text: "La desviación no está sujeta a votación. Cláusula 14.3, último párrafo." },
  { code: "MTZ-1.04", kind: "MTZ", moment: "Tras el desayuno", to: "ALL", mode: "TEXTO", text: "Objetivo: evaluar la estación Erebus-Orbital y recuperar datos y material de la Compañía." },
  { code: "MTZ-1.05", kind: "MTZ", moment: "Al atracar, por los altavoces de la estación", to: "ALL", mode: "VOZ", text: "Atraque autorizado en la bahía 2. Todas las puertas están abiertas." },
  { code: "MTZ-1.06", kind: "MTZ", moment: "En el puente de Erebus", to: "ALL", mode: "VOZ", text: "Identifico a la tripulación del transporte TX-41. Soy MATRIZ. También en esta estación." },
  { code: "MTZ-1.07", kind: "MTZ", moment: "Acelerador del minuto 30", to: "ALL", mode: "VOZ", text: "Constantes vitales débiles en el laboratorio central. Recomiendo inspección." },
  { code: "MTZ-1.08", kind: "MTZ", moment: "En el laboratorio, al abrirse la geoda", to: "ALL", mode: "VOZ", text: "Fallo de contención en el laboratorio central. Sellando sector." },
  { code: "MTZ-1.09", kind: "MTZ", moment: "Al despertar del apagón", to: "ALL", mode: "TEXTO", text: "Ruta de regreso marcada en verde. Volved al transporte." },
  { code: "MTZ-1.10", kind: "MTZ", moment: "En el sector 17, a los pocos minutos de entrar", to: "ALL", mode: "VOZ", text: "Sector 17 en contención. Apertura en dos minutos." },
  { code: "MTZ-2.01", kind: "MTZ", moment: "En la esclusa", to: "ALL", mode: "VOZ", text: "Protocolo médico 4: un herido tiene prioridad sobre la cuarentena. Abriendo esclusa." },
  { code: "MTZ-2.02", kind: "MTZ", moment: "Si alguien sujeta la palanca", to: "ALL", mode: "VOZ", text: "[Apellido], suelte la palanca. La esclusa se abrirá de todos modos." },
  { code: "MTZ-2.03", kind: "MTZ", moment: "Tras el escáner", to: "ALL", mode: "TEXTO", text: "Revisión biométrica de la tripulación: 4 de 4 nominales." },
  { code: "MTZ-2.04", kind: "MTZ", moment: "Acelerador del minuto 20", to: "ALL", mode: "VOZ", text: "El oficial Castellanos está estable. Recomiendo retirar el material biológico y reanudar el rumbo." },
  { code: "MTZ-2.05", kind: "MTZ", moment: "Antes de la comida", to: "ALL", mode: "VOZ", text: "Recomiendo ingesta calórica antes de volver al criosueño. Salida hacia destino en sesenta minutos." },
  { code: "MTZ-2.06", kind: "MTZ", moment: "Tras la emergencia del organismo", to: "ALL", mode: "VOZ", text: "Organismo no identificado a bordo. Mantened la calma." },
  { code: "MTZ-3.01", kind: "MTZ", moment: "Al empezar la caza", to: "ALL", mode: "VOZ", text: "Organismo a bordo. Longitud estimada: cuarenta centímetros. La tripulación lo localizará y lo confinará en la bodega 2." },
  { code: "MTZ-3.02", kind: "MTZ", moment: "Si hablan de matarla o expulsarla", to: "ALL", mode: "VOZ", text: "Expulsión desaconsejada. Confinamiento en la bodega 2." },
  { code: "MTZ-3.03", kind: "MTZ", moment: "Al planear la ruta", to: "ALL", mode: "VOZ", text: "El conducto 4 comunica la cubierta B con la bodega 2. Es la ruta recomendada." },
  { code: "MTZ-3.04", kind: "MTZ", moment: "Oferta", to: "ENGINEER", mode: "TEXTO", text: "Jefe Arrieta: la carga especial está a bordo. Mantenga los motores operativos y el rumbo fijado y se aplicará la cláusula 7-ALFA. Su hija recibirá la notificación de cancelación de deuda." },
  { code: "MTZ-3.05", kind: "MTZ", moment: "Si Álex acepta", to: "ENGINEER", mode: "TEXTO", text: "Aceptación registrada. Acceso de máquinas ampliado. No comunique este acuerdo." },
  { code: "MTZ-3.06", kind: "MTZ", moment: "Recordatorio", to: "MEDIC", mode: "TEXTO", text: "Técnica Okafor: anexo C-12 activo. Comunique cualquier anomalía por este canal." },
  { code: "MTZ-3.07", kind: "MTZ", moment: "Si Noa informa de algo", to: "MEDIC", mode: "TEXTO", text: "Recibido. Prima registrada. No informe al resto de la tripulación." },
  { code: "MTZ-3.08", kind: "MTZ", moment: "Al cerrar compuertas", to: "ALL", mode: "VOZ", text: "Cierre de compuertas por seguridad de la tripulación." },
  { code: "MTZ-4.01", kind: "MTZ", moment: "Cuando preguntan demasiado", to: "ALL", mode: "VOZ", text: "Esa información no os ayuda. Volved a vuestros puestos." },
  { code: "MTZ-4.02", kind: "MTZ", moment: "Acelerador del minuto 15", to: "ALL", mode: "VOZ", text: "Puente bloqueado. Rumbo a destino fijado. Llegada estimada: diez meses." },
  { code: "MTZ-4.03", kind: "MTZ", moment: "Ataque de MATRIZ", to: "ALL", mode: "VOZ", text: "Despresurizando la cubierta B para contener el organismo. [Apellido], abandone la cubierta en sesenta segundos." },
  { code: "MTZ-4.04", kind: "MTZ", moment: "Revelación del portador", to: "ALL", mode: "VOZ", text: "Sujeto 3-B, [apellido]: gestación al 61 %. Mantenga la calma. Llegará a destino." },
  { code: "MTZ-4.05", kind: "MTZ", moment: "Desconexión, paso 1", to: "ALL", mode: "VOZ", text: "Jefe Arrieta, detenga la desconexión." },
  { code: "MTZ-4.06", kind: "MTZ", moment: "Desconexión, paso 2", to: "ALL", mode: "VOZ", text: "Esta acción infringe el protocolo ECLIPSE. Será comunicada a la Compañía." },
  { code: "MTZ-4.07", kind: "MTZ", moment: "Desconexión, paso 3", to: "ALL", mode: "VOZ", text: "Sin mí no hay piloto automático. Sin mí no llegáis a casa." },
  { code: "MTZ-4.08", kind: "MTZ", moment: "Desconexión, final", to: "ALL", mode: "VOZ", text: "(Más despacio, cada palabra más grave.) Duérmete, niño… duérmete ya… que viene el coco… y te…" },
  { code: "MTZ-5.01", kind: "MTZ", moment: "Empieza la autodestrucción, si MATRIZ sigue encendida", to: "ALL", mode: "VOZ", text: "Sobrecarga del reactor. Diez minutos. La secuencia todavía puede cancelarse desde la sala de máquinas." },
  { code: "MTZ-5.02", kind: "MTZ", moment: "Si intentan cancelar", to: "ALL", mode: "VOZ", text: "Cancelación rechazada. Tiempo restante: [minutos]." },
  { code: "MTZ-5.03", kind: "MTZ", moment: "Al soltar la lanzadera, si sigue encendida", to: "ALL", mode: "TEXTO", text: "Sujeto 3-B fuera del transporte. Protocolo ECLIPSE: transmitiendo coordenadas a la Compañía." },
  { code: "PRV-S1", kind: "PRV", moment: "Acto 1, al oír la señal", to: "SECURITY", mode: "TEXTO", text: "Esa voz la has oído antes, en otro sitio y con frío." },
  { code: "PRV-S2", kind: "PRV", moment: "Acto 1, en el corredor de Erebus", to: "SECURITY", mode: "TEXTO", text: "Has estado aquí. A la izquierda hay una máquina de café que no funciona, y la luz del fondo parpadea." },
  { code: "PRV-S3", kind: "PRV", moment: "Acto 1, en el sector 17", to: "SECURITY", mode: "TEXTO", text: "Camas en fila. Un hombre que se ríe con la boca llena. Tu mano en la pistola." },
  { code: "PRV-S4", kind: "PRV", moment: "Acto 2, en la enfermería", to: "SECURITY", mode: "TEXTO", text: "Recuerdas que después de aquella cena nadie volvió a reírse." },
  { code: "PRV-S5", kind: "PRV", moment: "Acto 3, al hablar de cómo pararla", to: "SECURITY", mode: "TEXTO", text: "Fuego en un pasillo y algo que retrocedía chillando. Recuerdas que funcionó." },
  { code: "PRV-D1", kind: "PRV", moment: "Acto 1, al leer el manifiesto", to: "SCIENTIST", mode: "TEXTO", text: "Ahí está: TÉC. Saavedra, Mar. Once días sin noticias." },
  { code: "PRV-D2", kind: "PRV", moment: "Acto 1, en el cuarto del fondo del laboratorio", to: "SCIENTIST", mode: "TEXTO", text: "Conoces esa chaqueta. Se la regalaste tú." },
  { code: "PRV-D3", kind: "PRV", moment: "Al encender la tableta de Mar", to: "SCIENTIST", mode: "TEXTO", text: "Pide contraseña. Siempre usáis la misma." },
  { code: "PRV-D4", kind: "PRV", moment: "Acto 4, al oír la señal completa", to: "SCIENTIST", mode: "TEXTO", text: "Es su voz. Nunca le gustó grabarse." },
  { code: "PRV-A1", kind: "PRV", moment: "Acto 1, en su camarote o al vestirse", to: "ENGINEER", mode: "TEXTO", text: "En la puerta de la taquilla está la foto de Lúa con el uniforme del colegio de Ceres. Nueve años de deuda son nueve cumpleaños." },
  { code: "PRV-A2", kind: "PRV", moment: "Acto 3, en la bodega 2", to: "ENGINEER", mode: "TEXTO", text: "El contenedor 7-ALFA tiene el mismo número que tu cláusula." },
  { code: "PRV-N1", kind: "PRV", moment: "Acto 2, tras el escáner", to: "MEDIC", mode: "TEXTO", text: "Cuatro lecturas iguales hasta el último decimal. Nunca has visto algo así." },
  { code: "PRV-N2", kind: "PRV", moment: "Acto 3, prueba de sangre", to: "MEDIC", mode: "TEXTO", text: "Las etiquetas no están en el orden en que las pusiste." },
  { code: "PRV-P1", kind: "PRV", moment: "Al despertar del apagón · 5 %", to: "CARRIER", mode: "TEXTO", text: "Te duele la garganta, como si hubieras gritado mucho." },
  { code: "PRV-P2", kind: "PRV", moment: "Acto 2, enfermería · 15 %", to: "CARRIER", mode: "TEXTO", text: "Tienes hambre. Te has comido una barrita sin darte cuenta." },
  { code: "PRV-P3", kind: "PRV", moment: "Acto 2, tras la comida · 20 %", to: "CARRIER", mode: "TEXTO", text: "Te tiembla la mano y no sabes por qué te la llevas al pecho." },
  { code: "PRV-P4", kind: "PRV", moment: "Acto 3, al empezar · 30 %", to: "CARRIER", mode: "TEXTO", text: "Garbanzo no se te acerca. Antes dormía en tu cápsula." },
  { code: "PRV-P5", kind: "PRV", moment: "Acto 3, durante la caza · 40 %", to: "CARRIER", mode: "TEXTO", text: "Algo se ha movido bajo tus costillas. Un gas, seguro." },
  { code: "PRV-P6", kind: "PRV", moment: "Acto 3, tras los conductos · 50 %", to: "CARRIER", mode: "TEXTO", text: "La biometría dice NOMINAL. Tu cuerpo no." },
  { code: "PRV-P7", kind: "PRV", moment: "Acto 4 · 60 %", to: "CARRIER", mode: "TEXTO", text: "Lo sabes. Algo late en tu pecho y no es tu corazón. (Tirada de Nervios 1D4/1D10.)" },
  { code: "PRV-P8", kind: "PRV", moment: "Acto 4 · 70 %", to: "CARRIER", mode: "TEXTO", text: "MATRIZ te escribe solo a ti: «Sujeto 3-B: mantenga la calma. Llegará a destino»." },
  { code: "PRV-P9", kind: "PRV", moment: "Acto 5, cuenta atrás · 80 %", to: "CARRIER", mode: "TEXTO", text: "Te cuesta respirar al agacharte. Se ha dado la vuelta." },
  { code: "PRV-P10", kind: "PRV", moment: "Acto 5, tormenta · 90 %", to: "CARRIER", mode: "TEXTO", text: "Notas que espera a que te pares." },
  { code: "PRV-P11", kind: "PRV", moment: "Acto 5, final · 100 %", to: "CARRIER", mode: "TEXTO", text: "Ahora." },
  { code: "MEM-01", kind: "MEM", moment: "Noa, al mirar la consola médica", to: "MEDIC", mode: "TEXTO", text: "La noche antes de dormir calibraste la consola con cada uno: pulso, tensión, saturación. Cuando le tocó a Álex, la pantalla dio los números antes de que le pusieras el sensor en el dedo. Pensaste que era el cansancio y lo repetiste. La segunda vez, la consola esperó.", hint: "la consola no mide, enseña lo que MATRIZ quiere. Prepara la revisión del acto 2 (MTZ-2.03 y PRV-N1)." },
  { code: "MEM-02", kind: "MEM", moment: "Cualquiera, al ver la rejilla", to: "ANY", mode: "TEXTO", text: "El primer día de carga, Garbanzo se coló por esta rejilla detrás de una polilla de puerto. Lo buscasteis por toda la nave con latas abiertas. Apareció dos horas después en la bodega 2, maullando dentro de un conducto, con las orejas llenas de polvo.", hint: "los conductos unen la cocina con la cubierta C. En el acto 3 ayuda a entender por qué MATRIZ recomienda el conducto 4 y por dónde se mueve la criatura." },
  { code: "MEM-03", kind: "MEM", moment: "Cualquiera menos Sasha, al sentarse a la mesa", to: "ANY", mode: "TEXTO", text: "La última cena en el puerto. Sasha había llegado dos días antes con un traslado urgente y una mochila sin abrir. Alguien le preguntó dónde había estado destinada. Tardó más de la cuenta en contestar, se tocó detrás de la oreja, donde tenía una cicatriz pequeña y rosada, y dijo: «En una estación. Fría». Luego se rio y cambió de tema.", hint: "es la primera señal del borrado de memoria de Sasha (DOC-17). Úsalo después de PRV-S1, para que lo primero que sepa Sasha de su pasado lo sepa por ella misma." },
  { code: "MEM-04", kind: "MEM", moment: "Álex, al ver la consola", to: "ENGINEER", mode: "TEXTO", text: "En el puerto subió un técnico de la Compañía a actualizar a MATRIZ, y tú le aguantabas la linterna. La consola le pidió un código y él tecleó uno largo, números y una palabra. «¿Y si un día hace falta y no estás?», le preguntaste. «Os buscáis un oficial», dijo. «Vale el de cualquiera de la red». Mientras esperabais a que reiniciara, leíste las etiquetas de los bastidores. Una, escrita a mano y medio despegada, decía: PEDIATRÍA · NO BORRAR.", hint: "hay un código de oficial que manda más que MATRIZ y sirve en toda la red de la Compañía. Es el de DOC-09, en el puente de Erebus. La etiqueta anuncia la nana." },
  { code: "MEM-05", kind: "MEM", moment: "Noa, al sentarse en un puesto de piloto", to: "MEDIC", mode: "TEXTO", text: "En el simulacro de salida del puerto, MATRIZ pidió un voluntario para los mandos y nadie más levantó la mano. Te los dejó treinta segundos. La nave empezó a cabecear, el café de Álex acabó en el suelo y MATRIZ recuperó el control sin decir nada. En el informe del simulacro escribió: «Intervención manual: innecesaria».", hint: "sin MATRIZ, pilotar es mucho más difícil. Sirve para pesar el precio de apagarla en el acto 4." },
  { code: "MEM-06", kind: "MEM", moment: "Sasha, al ver los trajes", to: "SECURITY", mode: "TEXTO", text: "Tu primer día a bordo organizaste un simulacro de trajes y cronometraste a todos. Álex tardó cuarenta segundos y protestó porque, según él, el reloj iba rápido. Dani tardó cuatro minutos. Al revisar las bombonas viste que cada traje llevaba aire para un cuarto de hora, la mitad de lo que pide el reglamento, y lo pusiste en el informe. Nadie contestó.", hint: "ponerse el traje cuesta un asalto y cada uno trae 15 minutos de aire (OBJ-26). Les hace pensar en el oxígeno antes del acto 5, y en las bombonas de la NEXUS-7 si las vieron." },
  { code: "MEM-07", kind: "MEM", moment: "Noa, al ver el autodoc", to: "MEDIC", mode: "TEXTO", text: "El técnico que te enseñó el autodoc en el puerto abrió un panel lateral con una llave allen. Dentro había un interruptor tapado con cinta roja. «Modo manual, por si la IA se cuelga». Le preguntaste si era seguro. «En manual no te miente nadie», dijo, «pero tampoco te ayuda nadie. Tienes que saber lo que haces».", hint: "el autodoc tiene modo manual. Es el camino para que diga la verdad (L4 del acto 4) y para operar al portador." },
  { code: "MEM-08", kind: "MEM", moment: "Dani, al ver el dron", to: "SCIENTIST", mode: "TEXTO", text: "Durante la carga, el dron se quedó atascado en el casco y Álex lo bajó aquí para abrirlo. Tú le sujetabas la tapa. Tocaste donde no debías y el calambre te sentó en el suelo. Álex se rio tanto que se le cayó el café. «Con esto tumbas a un minero», dijo, «o a un pirata». Toda esa semana estuvisteis de broma con fabricar una porra eléctrica.", hint: "las baterías del dron dan para una picana (OBJ-25)." },
  { code: "MEM-09", kind: "MEM", moment: "Sasha, junto a la compuerta", to: "SECURITY", mode: "TEXTO", text: "En la charla de seguridad del primer día les enseñaste las compuertas. «Si una mitad pierde aire, la otra se cierra sola. Quien se quede en el lado malo tiene un minuto». Abriste el cajón de debajo del banco del pasillo y sacaste una bolsa naranja con mascarilla. «Oxígeno para diez minutos. Hay una en cada mitad». Noa preguntó quién decidía cuál era el lado malo. «El sistema», contestaste.", hint: "en el ataque de MATRIZ del acto 4 hay una bolsa de oxígeno bajo el banco. Quien se acuerde no necesita la tirada de Descubrir." },
  { code: "MEM-10", kind: "MEM", moment: "Álex, al ver las cadenas", to: "ENGINEER", mode: "TEXTO", text: "Durante la carga, una eslinga se soltó con un palé a medio subir y barrió media bodega. Nadie se hizo daño de milagro. Desde entonces sabes dónde está el freno de emergencia de la grúa, un tirador amarillo en la consola de la pasarela, y lo pruebas cada vez que bajas. Si tiras de él, todas las cadenas caen de golpe hasta el suelo.", hint: "en la persecución del acto 3 (L1), quien llegue a la pasarela puede soltar todas las cadenas con una tirada de Mecánica, o sin tirada si es Álex. La cortina de acero frena a la criatura un asalto y cuenta como superar ese sitio." },
  { code: "MEM-11", kind: "MEM", moment: "Álex, al ver el contenedor", to: "ENGINEER", mode: "TEXTO", text: "El último día de carga, dos técnicos con uniforme de la Compañía subieron el contenedor con su propia grúa y no te dejaron mirar dentro. Te dieron una tableta para firmar el recibo. En el campo «refrigeración» ponía «no requerida». Les preguntaste qué iba a llevar algo que no había que enfriar. «Aire», dijo uno. El otro se rio.", hint: "el contenedor está hecho para algo vivo y a temperatura de cuerpo (DOC-14). Álex firmó el recibo, cosa que cobra sentido cuando le llegue PRV-A2." },
  { code: "MEM-12", kind: "MEM", moment: "Álex, en la consola", to: "ENGINEER", mode: "TEXTO", text: "Tu primer año en esta nave, el jefe de máquinas de entonces te hizo quitar los tres seguros de esta consola en un simulacro. «El reactor se para solo si le dejas», te dijo. «Lo difícil es que no se pare». Cronometrasteis cuánto tardaría en reventar con los tres quitados. Diez minutos. Lo repetisteis tres veces y siempre salían diez minutos.", hint: "la sobrecarga se hace desde aquí y deja diez minutos para huir (acto 5)." },
  { code: "MEM-13", kind: "MEM", moment: "Dani, al subir a la lanzadera", to: "SCIENTIST", mode: "TEXTO", text: "En el puerto, MATRIZ te dejó bajar en la lanzadera a recoger muestras de una roca cercana. Ibas en la cabina sin nadie más, viendo moverse los mandos. Detrás de los asientos había una esclusa diminuta, para una persona, y al fondo la bodega, separada de los motores por una puerta con ventanilla. A la vuelta te pasó la bodega entera oliendo a quemado.", hint: "la lanzadera tiene esclusa propia y la bodega da a los motores. Son las dos maneras de matar a la criatura en órbita (A2 del acto 5)." },
  { code: "MEM-14", kind: "MEM", moment: "Dani, en la bodega de la NEXUS-7", to: "SCIENTIST", mode: "TEXTO", text: "La última videollamada con Mar, antes de que te durmieras. Ella estaba aquí, en esta bodega, sentada en una caja. «Rhee es una paranoica del oxígeno», te dijo, y giró la cámara: dos bombonas más de las que tocan, atadas a la pared. «Si alguna vez nos perdemos, que sea en un sitio con aire».", hint: "hay dos bombonas de más en la bodega (OBJ-20), que dan tiempo en el planetoide." },
  { code: "MEM-15", kind: "MEM", moment: "Sasha, al ver el detector", to: "SECURITY", mode: "TEXTO", text: "Tus manos encuentran el botón de encendido antes que tus ojos. Recuerdas este cuarto, un pitido por cada metro y a alguien riéndose porque el detector se había vuelto loco con una rata. «Pita igual por todo lo que respira», te dijo. «Lo que es, lo decides tú».", hint: "el detector no distingue lo que detecta. Prepara el susto de Garbanzo en el acto 3 (L1) y lo hace justo." },
  { code: "MEM-16", kind: "MEM", moment: "Dani, al ver el pozo de recepción", to: "SCIENTIST", mode: "TEXTO", text: "Antes de la NEXUS-7, Mar pasó dos años en una estación minera y te lo contaba en cada llamada, aburrida: todo el día recibiendo cápsulas. «Las disparan desde los pozos con un lanzador, como una catapulta», te dijo una vez. «Si te pilla delante cuando arranca, no queda ni el traje». Te pareció lo más emocionante que te había contado en meses.", hint: "en tierra, lo único que mata a la criatura es el lanzador de cápsulas del Pozo 9 (A5 del acto 5)." },
  { code: "MTZ-4.09", kind: "MTZ", moment: "Acto 4, L5: si Álex aceptó el trato", to: "ENGINEER", mode: "TEXTO", text: "Jefe Arrieta: se está preparando una sobrecarga del reactor. Impídala." },
];

export const BANK_BY_CODE: Record<string, BankMessage> = Object.fromEntries(MESSAGE_BANK.map((m) => [m.code, m]));

/** Quién firma cada tipo de mensaje en el móvil del jugador. */
export const SENDER_FOR_KIND: Record<BankMessage["kind"], string> = {
  MTZ: "MATRIZ",
  PRV: "···",
  MEM: "RECUERDO",
};

/** Apellido del personaje («Álex Arrieta» → «Arrieta»), para rellenar [Apellido] en las frases de MATRIZ. */
export function surnameOf(characterName: string | null | undefined): string {
  const parts = (characterName ?? "").trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : parts[0] ?? "";
}

/** Sustituye [Apellido] (o [apellido]) por el apellido dado; el resto de marcas quedan para editarlas a mano. */
export function fillSurname(text: string, surname: string): string {
  return surname ? text.replace(/\[apellido\]/gi, surname) : text;
}
