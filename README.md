# PROTOCOLO: ECLIPSE — terminal de partida

Web para la partida presencial de Halloween: cuatro jugadores entran desde el móvil con un código personal,
el máster controla la partida (también desde el móvil) y todo cambia en tiempo real.

Todo corre en Netlify: la web, la API (una función) y la base de datos (Netlify DB).

- **Web**: React 19 · TypeScript · Vite 7 · Tailwind CSS 4 · PWA instalable
- **API**: TypeScript sobre Netlify Functions (`frontend/netlify/functions/api.mts` y `frontend/server/`) · PostgreSQL (Netlify DB)
- **Documentos de diseño**: los dos PDF de historia y requisitos técnicos (no están en el repositorio)

## Estado actual (Fase 1 + Fase 2 del plan)

| Hecho | Pendiente |
|---|---|
| Acceso por código (o enlace `?code=XXX`), token revocable, roles MÁSTER / JUGADOR | Eventos programables y motor de eventos (Fase 4) |
| Mensajes privados y globales en tiempo real, persistidos y recuperados al reconectar | Contenido de Misiones, Inventario, Archivos y Mapa (Fase 3) |
| Bloquear / ocultar módulos por jugador; el servidor rechaza acciones sobre módulos bloqueados | Cuenta atrás, apagones, pantallas de emergencia (Fase 5) |
| Salud e infección ocultas; el jugador solo ve una lectura biométrica derivada | Web Push (Fase 6) |
| Presencia (quién está conectado), acuses de lectura, acciones de jugador, auditoría | Despliegue con HTTPS y dominio |
| Alertas con vibración, pitido y pantalla roja en el móvil | |
| Todo pensado para móvil: PWA, pantalla siempre encendida, barra inferior, zonas seguras | |
| Contenido de la partida: misiones (tripulación, oficiales y secretas), inventario, archivos restringidos, plano de la estación y cuenta atrás | |

## Pantalla de mesa (TV)

Para la tele conectada al ordenador de la mesa, o para el monitor extra del portátil del máster.

**Desde el portátil del máster con un segundo monitor**: en **MESA → TV EN ESTE ORDENADOR**, pulsa **ELEGIR PANTALLA**
(Chrome y Edge piden permiso de «Gestión de ventanas» la primera vez) y **ABRIR AQUÍ** en el monitor extra. En otros navegadores,
**ABRIR EN UNA VENTANA** y arrástrala. La ventana de la TV tiene su propia sesión: tu panel de máster sigue abierto.
Doble clic o tecla **F** para pantalla completa.

**Desde otro ordenador**: El ordenador abre la web y entra con el código de la pantalla
(`PANTALLA-MESA` por defecto, cámbialo en **ESTACIÓN → CÓDIGOS DE ACCESO**); pulsa **PANTALLA COMPLETA** y ya no hace falta tocarlo.
Todo se controla desde el móvil del máster, pestaña **MESA**:

- **Escena**: reposo (logo de la partida), plano de la estación en vivo o un mapa propio subido desde el móvil o el portátil:
  imagen (JPG, PNG, WEBP; las grandes se reducen antes de subirlas, máx. 2560 px) o **vídeo** para mapas animados
  (MP4 o WEBM, máx. 30 MB; se reproduce en bucle y sin sonido). Se guardan en la base de datos.
- **Cada mapa nuevo empieza con la niebla activa y todo cubierto**; al volver a un mapa se conserva lo revelado.
  El plano de la estación no lleva niebla al empezar (ya oculta los sectores desconocidos).
- **Fichas**: una por jugador (aparecen solas) y las que añadas para PNJ, infectados u objetos. Arrastra o toca una ficha y
  luego el destino. El ojo la oculta en la tele. Cada escena recuerda sus posiciones.
- **Niebla de guerra** por casillas (8 a 24 de ancho): pincel REVELAR o CUBRIR pasando el dedo. En la tele es opaca con bordes
  suaves; en el móvil se ve translúcida. Los PNJ bajo la niebla no se ven; los jugadores, siempre.
- **Efectos**: apagón, alerta roja o mensaje a pantalla completa, interferencia y la cuenta atrás común en grande.

La tele solo puede leer (rol `DISPLAY`): no ve mensajes privados, misiones ni secretos, y el plano lo ve como los jugadores.

### Escenarios (salas del TX-41, Erebus y el planetoide)

En **MESA → ESCENARIOS** están las 25 salas de la partida, agrupadas por cubierta. Al elegir una:

- La TV muestra la imagen de cámara de esa sala; el móvil del máster, la **vista de máster** (nombres, pistas y objetos
  marcados), que nunca llega a la TV. El botón «VER COMO LA TV» enseña lo que ve la mesa.
- Las salas con varias luces (apagón, huida, emergencia, después) tienen sus botones debajo.
- **OBJETOS EN …**: lo que se puede encontrar en esa sala. «ASIGNAR A…» lo mete directamente en el inventario del jugador
  elegido, y la lista indica quién lo tiene ya.
- **HORA DE LA CÁMARA**: el reloj de la sesión. La TV lo muestra debajo del REC de los escenarios; se para y se pone a cero
  desde ahí (lo cuenta el servidor, así que no se desajusta).

Las imágenes están en `frontend/server/data/escenarios/` (`<sala>_tv.webp`, `<sala>_<luz>_tv.webp`, `<sala>_master.webp`)
y el catálogo en `game.zones` de `game-content.yml`. Los escenarios empiezan sin niebla; se puede activar como en los mapas.

### Cargar el contenido nuevo en una partida que ya existe

El contenido solo se carga en una partida vacía. Para cambiarlo en una base de datos que ya tiene partida, usa
**REINICIAR PARTIDA** en la guía del máster: borra misiones, objetos, archivos y mensajes, los vuelve a crear desde
`game-content.yml`, pone a cada personaje el nombre de `seed.yml` y su infección a cero. Los participantes, sus códigos
de acceso y los mapas subidos se conservan.

### Mapas generados con IA

`tools/mapas-ia/generar.mjs` genera los mapas de cada zona con Stable Diffusion en local (ComfyUI y el modelo
D&D Battlemaps SDXL, gratis) y los sube a la partida. Instrucciones en [tools/mapas-ia/README.md](tools/mapas-ia/README.md).

## Contenido de la partida

Todo el contenido inicial está en `frontend/server/data/game-content.yml` y se carga una vez por partida
(cuando aún no tiene misiones). Después se gestiona desde el panel del máster. Reglas que aplica el servidor:

- **Misiones**: las de la tripulación las ven todos; las oficiales y secretas solo su jugador. Una misión `HIDDEN` no viaja
  al móvil. El jugador puede «informar al mando»; el máster decide si queda cumplida o fallida.
- **Objetos**: cada jugador ve solo su inventario. «Usar» queda registrado para el máster; si el objeto es consumible se
  descuenta una unidad y desaparece al llegar a cero. El máster da, quita, ajusta cantidades o transfiere entre jugadores.
- **Archivos**: públicos de la estación o privados de un personaje. `HIDDEN` no se envía; `CORRUPTED` se envía con parte
  del texto sustituida por bloques (la corrupción se hace en servidor, el texto íntegro nunca sale). Abrir un archivo avisa al máster.
- **Plano**: el estado de cada sector es común. Los sectores `UNKNOWN` llegan sin nombre ni nota. La posición de las
  casillas se sincroniza con el YAML en cada arranque; el estado y la nota se conservan.
- **Cuenta atrás**: común a toda la partida, sincronizada con el reloj del servidor; al llegar a cero el móvil avisa.

Personajes del YAML, por `character-code`: `ENGINEER` (Álex Arrieta), `MEDIC` (Noa Okafor), `SECURITY` (Sasha Calderón),
`SCIENTIST` (Dani Saavedra). Los documentos llevan los códigos del material de juego (DOC-01 a DOC-21): el guion dice cuándo
desbloquear cada uno. Los objetos que se encuentran explorando (OBJ-16 a OBJ-27) están en los escenarios.

## Arrancar en local

Requisitos: Node 22 o posterior. Nada más: ni Java ni Docker.

```bash
cd frontend
npm install

npm run api                     # 1) la API en el puerto 8090
npm run dev                     # 2) la web, en otra terminal: https://localhost:5173  y  https://<IP-del-PC>:5173 para los móviles
```

`npm run api` es la misma API que corre en Netlify. Sin configurar nada usa un PostgreSQL embebido que guarda los datos
en `frontend/.data/` (bórrala para empezar de cero). Con `DATABASE_URL=postgresql://...` usa esa base de datos.

Al arrancar, la API crea la partida de ejemplo y escribe en la consola los códigos de acceso:

| Quién | Código |
|---|---|
| Máster | `ECLIPSE-MASTER` |
| David · Ingeniero | `ING-7731` |
| Laura · Médica | `MED-2048` |
| Carlos · Seguridad | `SEG-0917` |
| Ana · Científica | `CIE-6618` |
| Pantalla de mesa (TV) | `PANTALLA-MESA` |

Los códigos no distinguen mayúsculas, espacios ni guiones (`cie 6618` vale). Están en `frontend/server/data/seed.yml`
y se cargan solos en la base de datos la primera vez que arranca la API. Como son públicos en
GitHub, cámbialos desde el panel del máster: **ESTACIÓN → CÓDIGOS DE ACCESO** (generar aleatorios o escribir los tuyos).
El panel avisa mientras quede alguno de ejemplo. Solo se guardan hashes: un código se ve en claro únicamente al cambiarlo.

### Probar en los móviles

1. Móviles y PC en la misma Wi-Fi. Abre en el móvil `https://<IP-del-PC>:5173` (la IP la imprime Vite al arrancar).
2. El certificado de desarrollo es autofirmado: el navegador avisará una vez. En Android Chrome: «Configuración avanzada → Acceder»;
   en iPhone Safari: «Mostrar detalles → visitar este sitio web». Solo pasa en desarrollo; en la partida real se usará un dominio con HTTPS.
3. Para usarla a pantalla completa: menú del navegador → «Añadir a pantalla de inicio». En iPhone, hazlo solo cuando el servidor
   tenga certificado válido (en modo app no se puede aceptar un certificado autofirmado).
4. Si el certificado da guerra, `npm run dev:http` sirve en HTTP normal. Perderás la pantalla siempre encendida (Wake Lock exige HTTPS).

El servidor de Vite reenvía `/api` a la API local del puerto 8090, así que los móviles solo necesitan la IP del PC.

### Qué hace la web por ser móvil

- **PWA**: `manifest.webmanifest`, iconos (`npm run icons` los regenera), pantalla completa sin barra del navegador, color de barra de estado.
- **Pantalla encendida** mientras la pestaña está visible (Screen Wake Lock); se vuelve a pedir al desbloquear el móvil.
- **Reconexión inmediata** al volver del bloqueo o recuperar red: se vuelve a preguntar al servidor y se recarga el estado, sin duplicar mensajes.
- **Ergonomía táctil**: barra de navegación inferior, botones de 44 px, campos a 16 px (iOS no hace zoom), sin retardo de doble toque,
  márgenes para el notch y la barra de gestos, sin "tirar para recargar".
- **Avisos**: vibración (Android), pitido sintetizado y pantalla roja en las alertas. El audio se desbloquea con el primer toque.
- **Máster en móvil**: tres pestañas (Tripulación · Transmitir · Registro) con chips y botones ±5 en vez de desplegables y sliders.
  En pantalla ancha (portátil) se ven las tres columnas a la vez.

## Pruebas

```bash
cd frontend
npm test            # la API contra un PostgreSQL embebido en memoria
npm run typecheck   # tipos de la web y de la API
```

Los tests (`server/test/app.test.ts`) comprueban los criterios de aceptación: un privado solo llega a su destinatario y
un global a todos (por la API y por los eventos), un jugador no puede usar endpoints del máster, se rechazan las acciones
sobre módulos bloqueados, la infección nunca viaja al jugador y la mesa solo llega a la TV y al máster.
Con `TEST_DATABASE_URL=postgresql://...` (una base de datos vacía) corren contra un PostgreSQL de verdad.

## Cómo está organizado

```
netlify.toml                      build, función de la API (/api/*) y rutas de la web
frontend/
  netlify/functions/api.mts       entrada de la API en Netlify
  server/
    app.ts         todas las rutas de la API y sus reglas (acceso, mensajes, módulos, contenido, mesa, eventos)
    display.ts     estado de la pantalla de mesa: lo que llega se acota y corrige
    seed.ts        partida de ejemplo, carga del contenido y reinicio de la partida
    migrations.ts  esquema de la base de datos, por versiones
    db.ts          PostgreSQL (Netlify DB); db-pglite.ts, el embebido de desarrollo y tests
    dev.ts         la API en local (npm run api)
    data/          game-content.yml (misiones, objetos, archivos, plano, escenarios), seed.yml (partida y códigos
                   de ejemplo) y escenarios/ (imágenes)
    test/          tests de la API
  public/        manifest.webmanifest, sw.js, icons/, retratos/
  scripts/       make-icons.mjs (genera los iconos PNG sin dependencias)
  src/lib/       api.ts (REST), realtime.ts (eventos con reconexión), auth.ts, notify.ts, wakeLock.ts, pwa.ts, types.ts
  src/pages/     JoinPage, TvScreen (pantalla de mesa), PlayerTerminal (DIRECTO, COMMS, MISIÓN, OBJETOS, ARCHIVOS, MAPA, BIO),
                 MasterPanel (Tripulación con ficha por jugador, Transmitir, Estación, Registro)
  src/components/ BottomNav, Icon, MessageBubble, LockOverlay, AlertFlash, StatusDot,
                 StationMap (plano SVG), Countdown, ContentManagers (gestores de misiones, objetos y archivos),
                 SceneView (mapa, niebla y fichas), TableControl (MESA del máster), AccessCodes
```

### API REST

| Método | Ruta | Quién | Para qué |
|---|---|---|---|
| POST | `/api/session/join` | público | Entrar con código → token |
| POST | `/api/session/leave` | autenticado | Revocar el token del dispositivo |
| GET | `/api/player/me` | jugador | Identidad, sesión, módulos permitidos, biometría |
| GET | `/api/player/messages` | jugador | Globales de su partida + privados propios |
| POST | `/api/player/messages/{id}/read` | jugador | Acuse de lectura de un privado |
| POST | `/api/player/actions` | jugador | Acción (`module`, `type`, `payload`); 423 si el módulo está bloqueado |
| POST | `/api/player/missions/{id}/report` | jugador | Informar sobre una misión visible |
| POST | `/api/player/items/{id}/use` | jugador | Usar un objeto propio (409 si no es usable); devuelve el inventario |
| POST | `/api/player/files/{id}/open` | jugador | Abrir un archivo visible (texto corrupto si procede) |
| POST / PATCH / DELETE | `/api/master/missions[/{id}]` | máster | Crear, cambiar estado o texto, borrar |
| POST / PATCH / DELETE | `/api/master/items[/{id}]` | máster | Dar, ajustar o transferir (`playerId`), quitar |
| POST / PATCH / DELETE | `/api/master/files[/{id}]` | máster | Crear, cambiar estado o texto, borrar |
| PATCH | `/api/master/map/{code}` | máster | `{status, note}` de un sector |
| POST / DELETE | `/api/master/countdown` | máster | Iniciar `{label, seconds}` o cancelar la cuenta atrás |
| POST | `/api/master/players/{id}/code` | máster | Cambiar `{code}` o generar el código de un participante |
| GET | `/api/display/bootstrap` | TV y máster | Estado de la mesa, mapas, plano y sesión |
| GET | `/api/display/maps/{id}/image` | TV y máster | Imagen de un mapa, por trozos (`?part=n`; `X-Map-Parts` dice cuántos) |
| GET | `/api/events` | autenticado | Eventos pendientes (`?after=cursor`); ver «Tiempo real» |
| GET | `/api/health` | público | `{"status":"UP"}` si la API y la base de datos responden |
| POST | `/api/master/display/link` | máster | Acceso de la pantalla para abrirla en otra ventana (desconecta la TV que hubiera) |
| PUT | `/api/master/display` | máster | Estado completo de la mesa (el servidor lo acota y corrige) |
| POST / DELETE | `/api/master/maps[/{id}]` | máster | Subir (`?name&width&height&size`, cuerpo = imagen o vídeo MP4/WEBM) o borrar un mapa |
| PUT | `/api/master/maps/{id}/parts/{n}` | máster | Siguiente trozo de un mapa que no cabe en una petición (máx. 4 MB cada una) |
| GET | `/api/master/overview` | máster | Jugadores, conexión, estado oculto y módulos |
| POST | `/api/master/messages` | máster | Mensaje privado (`recipientId`) o global (sin destinatario) |
| PATCH | `/api/master/players/{id}/modules/{module}` | máster | `{locked, visible}` |
| PATCH | `/api/master/players/{id}/state` | máster | `{health, infection, privateVars}` |
| POST | `/api/master/players/{id}/revoke` | máster | Expulsar dispositivo |
| PATCH | `/api/master/session` | máster | Estado de la partida |
| GET | `/api/master/messages` · `/actions` · `/audit` | máster | Historiales |

Los errores vuelven como `application/problem+json` con un campo `code` (`INVALID_CODE`, `MODULE_LOCKED`, `FORBIDDEN`, …).

### Tiempo real (`/api/events`)

Netlify no admite WebSockets, así que cada cambio se guarda como evento y los clientes los piden: `GET /api/events` sin
parámetros devuelve el cursor actual; con `?after=<cursor>`, los eventos posteriores. Si no hay ninguno, el servidor
retiene la petición unos segundos (6 por defecto; `EVENTS_HOLD_MS` lo cambia, y con `0` contesta al momento) y responde
en cuanto llega algo. Cada evento lleva su canal (`destination`) y solo se entrega a quien puede verlo. Preguntar por
eventos cuenta además como señal de vida: de ahí sale quién está conectado.

| Destino | Quién recibe | Eventos (`type`) |
|---|---|---|
| `/user/queue/messages` | el propio jugador | `MESSAGE` (privado) |
| `/user/queue/state` | el propio jugador | `MODULES`, `BIOMETRICS`, `MISSIONS`, `ITEMS`, `FILES` (listas completas ya filtradas) |
| `/topic/session/{sessionId}` | toda la partida | `MESSAGE` (global), `SESSION` (estado y cuenta atrás), `MAP` |
| `/topic/session/{sessionId}/display` | TV y máster | `DISPLAY` (estado de la mesa), `MAPS` |
| `/topic/session/{sessionId}/master` | solo el máster | `MESSAGE`, `MESSAGE_READ`, `MODULES`, `PLAYER_STATE`, `PRESENCE`, `PLAYER_ACTION`, `SESSION`, `MISSIONS`, `ITEMS`, `FILES`, `MAP` |

Cada evento llega como `{ "destination": "...", "type": "...", "payload": {...}, "ts": "..." }`. Al reconectar, el cliente vuelve a pedir
`/api/player/me` y `/api/player/messages` y descarta duplicados por id.

## Despliegue: todo en Netlify

`netlify.toml` lo deja preparado: compila la web (`frontend/`), publica la API como función (`/api/*`) y le adjunta el
contenido de la partida. La web y la API comparten dominio, así que no hay CORS ni direcciones que configurar.

1. **Sitio**. En Netlify: **Add new site → Import an existing project** y elige el repositorio. No hay que tocar nada:
   `base`, comando y carpeta salen de `netlify.toml`.
2. **Base de datos**. En el sitio, activa **Netlify DB** (extensión Neon; también con `npx netlify db init`). Netlify
   define sola la variable `NETLIFY_DATABASE_URL`, que es la que usa la API. Si la base de datos la creó Netlify sin
   cuenta de Neon, **reclámala** (*Claim database*) desde el panel: las que no se reclaman se borran a los pocos días.
3. **Deploy**. Vuelve a publicar después de activar la base de datos. La primera petición crea las tablas y la partida
   de ejemplo. Comprueba `https://<tu-sitio>.netlify.app/api/health` → `{"status":"UP"}`.
4. Entra como máster y cambia los códigos de acceso (**ESTACIÓN → CÓDIGOS DE ACCESO**): los de ejemplo son públicos.

La web queda en `https://nexus-7-terminal.netlify.app` con HTTPS real: los móviles pueden instalarla desde «Añadir a
pantalla de inicio» sin avisos, también en iPhone.

Variables de entorno (todas opcionales salvo la que pone Netlify DB):

| Variable | Para qué |
|---|---|
| `NETLIFY_DATABASE_URL` | La pone Netlify DB. Fuera de Netlify vale `DATABASE_URL`. |
| `APP_SEED_MASTER_CODE`, `APP_SEED_DISPLAY_CODE` | Códigos del máster y de la TV al crear la partida (en vez de los de `seed.yml`). |
| `EVENTS_HOLD_MS` | Cuánto retiene `/api/events` una petición sin novedades (por defecto 6000). |

Notas:
- Si en el sitio queda una variable `VITE_API_URL` de un despliegue anterior, bórrala: ya no se usa.
- Si la base de datos viene del backend anterior (tablas creadas por Flyway), se aprovecha tal cual: la API aplica solo
  los cambios que faltan.
- Una función admite pocos MB por petición, por eso los mapas se suben y se descargan en trozos de 3 MB. Los límites
  siguen siendo 8 MB por imagen y 30 MB por vídeo.
- Durante la partida, cada dispositivo mantiene una petición abierta con la API casi todo el tiempo. Vigila el consumo
  de funciones del plan de Netlify; `EVENTS_HOLD_MS=0` gasta menos tiempo de función a cambio de más peticiones y
  un segundo y medio de retraso.
