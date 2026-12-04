import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApp } from "../app.ts";
import { loadContent } from "../content.ts";
import { pgDb, type Db } from "../db.ts";
import { pgliteDb } from "../db-pglite.ts";
import { sanitize } from "../display.ts";
import { corrupt, normalizeCode } from "../security.ts";

/**
 * Criterios de aceptación de la API contra un PostgreSQL embebido en memoria: un privado solo llega a su
 * destinatario y un global a todos, un jugador no puede usar endpoints del máster, se rechazan las acciones
 * sobre módulos bloqueados, la infección nunca viaja al jugador y los eventos llegan solo a quien deben.
 */
let db: Db;
let app: (req: Request, ip?: string) => Promise<Response>;
const content = loadContent();
const tokens: Record<string, string> = {};
const ids: Record<string, string> = {};
let sessionId = "";

async function call(method: string, path: string, opts: { as?: string; json?: unknown; body?: Uint8Array; type?: string; ip?: string } = {}) {
  const headers: Record<string, string> = {};
  if (opts.as) headers.Authorization = `Bearer ${tokens[opts.as] ?? opts.as}`;
  let body: BodyInit | undefined;
  if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.json);
  } else if (opts.body) {
    headers["Content-Type"] = opts.type ?? "application/octet-stream";
    body = new Uint8Array(opts.body);
  }
  const res = await app(new Request(`http://test${path}`, { method, headers, body }), opts.ip ?? "test");
  const type = res.headers.get("Content-Type") ?? "";
  const data = type.includes("json") ? await res.json() : res.status === 204 ? null : new Uint8Array(await res.arrayBuffer());
  return { status: res.status, data: data as any, headers: res.headers };
}

async function join(name: string, code: string) {
  const res = await call("POST", "/api/session/join", { json: { code }, ip: `ip-${name}` });
  assert.equal(res.status, 200, `join ${name}`);
  tokens[name] = res.data.token;
  ids[name] = res.data.playerId;
  sessionId = res.data.sessionId;
  return res.data;
}

/** Cursor de eventos de un participante en este momento. */
async function cursorOf(name: string): Promise<number> {
  return (await call("GET", "/api/events", { as: name })).data.cursor;
}
async function eventsOf(name: string, after: number) {
  return (await call("GET", `/api/events?after=${after}`, { as: name })).data.events as { destination: string; type: string; payload: any }[];
}

before(async () => {
  // TEST_DATABASE_URL: los mismos tests contra un PostgreSQL de verdad (vacío) con el driver de producción
  db = process.env.TEST_DATABASE_URL ? await pgDb(process.env.TEST_DATABASE_URL) : await pgliteDb();
  app = createApp({ db, content, holdMs: 0, maxJoinsPerMinute: 10 });
  await join("master", "ECLIPSE-MASTER");
  await join("eng", "ing 7731"); // sin guion y en minúsculas: es el mismo código
  await join("med", "MED-2048");
  await join("tv", "PANTALLA-MESA");
});

after(async () => {
  await db.close();
});

test("la partida de ejemplo se crea con su contenido", async () => {
  const { status, data } = await call("GET", "/api/master/overview", { as: "master" });
  assert.equal(status, 200);
  assert.equal(data.players.length, 4);
  assert.equal(data.session.status, "LOBBY");
  assert.ok(data.missions.length >= content.game.sharedMissions.length);
  assert.equal(data.map.length, content.game.sectors.length);
  assert.deepEqual(data.accessCodes.map((c: any) => c.role), ["MASTER", "DISPLAY", "PLAYER", "PLAYER", "PLAYER", "PLAYER"]);
  assert.ok(data.accessCodes.every((c: any) => c.defaultCode));
});

test("un código que no existe no entra y sin token no hay API", async () => {
  const bad = await call("POST", "/api/session/join", { json: { code: "NO-EXISTE" }, ip: "otro" });
  assert.equal(bad.status, 401);
  assert.equal(bad.data.code, "INVALID_CODE");
  assert.equal((await call("GET", "/api/player/me")).status, 401);
  assert.equal((await call("GET", "/api/player/me", { as: "token-inventado" })).status, 401);
  assert.equal((await call("GET", "/api/health")).status, 200);
});

test("demasiados intentos de entrada desde el mismo sitio se frenan", async () => {
  let last = 0;
  for (let i = 0; i < 11; i++) last = (await call("POST", "/api/session/join", { json: { code: "X" + i }, ip: "pesado" })).status;
  assert.equal(last, 429);
});

test("un jugador no puede usar endpoints del máster ni de la mesa", async () => {
  assert.equal((await call("GET", "/api/master/overview", { as: "eng" })).status, 403);
  assert.equal((await call("GET", "/api/display/bootstrap", { as: "eng" })).status, 403);
  assert.equal((await call("GET", "/api/master/overview", { as: "tv" })).status, 403);
  assert.equal((await call("GET", "/api/player/me", { as: "master" })).status, 403);
});

test("la infección nunca viaja al jugador", async () => {
  const cursor = await cursorOf("eng");
  const res = await call("PATCH", `/api/master/players/${ids.eng}/state`, { as: "master", json: { infection: 50 } });
  assert.equal(res.status, 200);
  assert.equal(res.data.infection, 50);
  const me = (await call("GET", "/api/player/me", { as: "eng" })).data;
  assert.ok(!JSON.stringify(me).includes("infection"));
  assert.deepEqual(me.biometrics, { health: 100, status: "ANOMALÍA GENÉTICA DETECTADA", anomaly: true });
  const events = await eventsOf("eng", cursor);
  assert.deepEqual(events.map((e) => e.type), ["BIOMETRICS"]);
  assert.ok(!JSON.stringify(events).includes("infection"));
  // biometría falsa: el jugador ve NOMINAL
  await call("PATCH", `/api/master/players/${ids.eng}/state`, { as: "master", json: { fakeBiometrics: true } });
  assert.equal((await call("GET", "/api/player/me", { as: "eng" })).data.biometrics.status, "NOMINAL");
  assert.equal((await call("PATCH", `/api/master/players/${ids.eng}/state`, { as: "master", json: { infection: 500 } })).data.code, "VALIDATION");
});

test("un privado solo llega a su destinatario y un global a todos", async () => {
  const cursors = { eng: await cursorOf("eng"), med: await cursorOf("med"), master: await cursorOf("master"), tv: await cursorOf("tv") };
  const priv = await call("POST", "/api/master/messages", { as: "master", json: { recipientId: ids.eng, text: " Solo para ti ", senderLabel: "MATRIZ" } });
  assert.equal(priv.status, 201);
  assert.equal(priv.data.scope, "PRIVATE");
  assert.equal(priv.data.text, "Solo para ti");
  const global = await call("POST", "/api/master/messages", { as: "master", json: { text: "A todos", type: "ALERT" } });
  assert.equal(global.data.scope, "GLOBAL");
  assert.equal(global.data.senderLabel, "SISTEMA");

  const texts = async (name: string) => (await call("GET", "/api/player/messages", { as: name })).data.map((m: any) => m.text);
  assert.deepEqual(await texts("eng"), ["Solo para ti", "A todos"]);
  assert.deepEqual(await texts("med"), ["A todos"]);

  const eng = await eventsOf("eng", cursors.eng);
  assert.deepEqual(eng.map((e) => [e.destination, e.payload.text]), [
    ["/user/queue/messages", "Solo para ti"],
    [`/topic/session/${sessionId}`, "A todos"],
  ]);
  assert.deepEqual((await eventsOf("med", cursors.med)).map((e) => e.payload.text), ["A todos"]);
  assert.deepEqual((await eventsOf("tv", cursors.tv)).map((e) => e.payload.text), ["A todos"]);
  // el máster ve los dos por su canal (y el global también por el de la partida)
  const master = (await eventsOf("master", cursors.master)).filter((e) => e.destination.endsWith("/master") && e.type === "MESSAGE");
  assert.deepEqual(master.map((e) => e.payload.text), ["Solo para ti", "A todos"]);

  // acuse de lectura: solo el destinatario
  assert.equal((await call("POST", `/api/player/messages/${priv.data.id}/read`, { as: "med" })).status, 404);
  const read = await call("POST", `/api/player/messages/${priv.data.id}/read`, { as: "eng" });
  assert.ok(read.data.readAt);
});

test("se rechazan las acciones sobre módulos bloqueados", async () => {
  const items = (await call("GET", "/api/player/me", { as: "eng" })).data.items;
  await call("PATCH", `/api/master/players/${ids.eng}/modules/INVENTORY`, { as: "master", json: { locked: true } });
  const locked = await call("POST", "/api/player/actions", { as: "eng", json: { module: "INVENTORY", type: "PING" } });
  assert.equal(locked.status, 423);
  assert.equal(locked.data.module, "INVENTORY");
  if (items.length > 0) assert.equal((await call("POST", `/api/player/items/${items[0].id}/use`, { as: "eng" })).status, 423);
  const modules = (await call("PATCH", `/api/master/players/${ids.eng}/modules/INVENTORY`, { as: "master", json: { locked: false } })).data;
  assert.equal(modules.length, 6);
  assert.equal((await call("POST", "/api/player/actions", { as: "eng", json: { module: "INVENTORY", type: "PING" } })).status, 201);
  assert.equal((await call("GET", "/api/master/actions", { as: "master" })).data[0].type, "PING");
});

test("misiones, objetos y archivos: lo oculto y lo ajeno no salen", async () => {
  const secret = await call("POST", "/api/master/missions", { as: "master", json: { playerId: ids.eng, kind: "SECRET", title: "Sabotaje" } });
  assert.equal(secret.status, 201);
  const hidden = await call("POST", "/api/master/missions", { as: "master", json: { playerId: null, title: "Aún no", status: "HIDDEN" } });
  const titles = async (name: string) => (await call("GET", "/api/player/me", { as: name })).data.missions.map((m: any) => m.title);
  assert.ok((await titles("eng")).includes("Sabotaje"));
  assert.ok(!(await titles("med")).includes("Sabotaje"));
  assert.ok(!(await titles("eng")).includes("Aún no"));
  await call("PATCH", `/api/master/missions/${hidden.data.id}`, { as: "master", json: { status: "ACTIVE" } });
  assert.ok((await titles("med")).includes("Aún no"));
  assert.equal((await call("POST", `/api/player/missions/${secret.data.id}/report`, { as: "med" })).status, 404);
  assert.equal((await call("POST", `/api/player/missions/${secret.data.id}/report`, { as: "eng" })).status, 201);
  assert.equal((await call("DELETE", `/api/master/missions/${secret.data.id}`, { as: "master" })).status, 204);

  // consumible: se descuenta y desaparece al llegar a 0; se puede transferir
  const item = (await call("POST", "/api/master/items", { as: "master", json: { playerId: ids.eng, name: "Bengala", quantity: 1, consumable: true } })).data;
  const left = (await call("POST", `/api/player/items/${item.id}/use`, { as: "eng" })).data;
  assert.ok(!left.some((i: any) => i.id === item.id));
  const tool = (await call("POST", "/api/master/items", { as: "master", json: { playerId: ids.eng, name: "Llave" } })).data;
  assert.equal(tool.quantity, 1);
  assert.equal((await call("POST", `/api/player/items/${tool.id}/use`, { as: "med" })).status, 404);
  await call("PATCH", `/api/master/items/${tool.id}`, { as: "master", json: { playerId: ids.med } });
  assert.ok((await call("GET", "/api/player/me", { as: "med" })).data.items.some((i: any) => i.id === tool.id));

  // archivo corrupto: el jugador nunca recibe el texto completo
  const body = "El organismo sobrevive al vacío durante semanas enteras";
  const file = (await call("POST", "/api/master/files", { as: "master", json: { playerId: null, title: "Informe", body, status: "CORRUPTED" } })).data;
  assert.equal(file.body, body);
  const opened = (await call("POST", `/api/player/files/${file.id}/open`, { as: "med" })).data;
  assert.notEqual(opened.body, body);
  assert.equal(opened.body.length, body.length);
  assert.ok(opened.body.includes("█"));
  await call("PATCH", `/api/master/files/${file.id}`, { as: "master", json: { status: "HIDDEN" } });
  assert.equal((await call("POST", `/api/player/files/${file.id}/open`, { as: "med" })).status, 404);
});

test("el mapa: los sectores desconocidos llegan sin nombre", async () => {
  const sector = content.game.sectors.find((s) => s.status === "UNKNOWN") ?? content.game.sectors[0];
  await call("PATCH", `/api/master/map/${sector.code}`, { as: "master", json: { status: "UNKNOWN" } });
  const seen = (await call("GET", "/api/player/me", { as: "eng" })).data.map.find((s: any) => s.code === sector.code);
  assert.equal(seen.name, null);
  const cursor = await cursorOf("eng");
  const all = (await call("PATCH", `/api/master/map/${sector.code}`, { as: "master", json: { status: "DANGER", note: "Fuego" } })).data;
  assert.equal(all.find((s: any) => s.code === sector.code).status, "DANGER");
  const [event] = await eventsOf("eng", cursor);
  assert.equal(event.type, "MAP");
  assert.equal(event.payload.find((s: any) => s.code === sector.code).name, sector.name);
});

test("cuenta atrás y estado de la partida llegan a todos", async () => {
  const cursor = await cursorOf("tv");
  const started = (await call("POST", "/api/master/countdown", { as: "master", json: { label: "", seconds: 120 } })).data;
  assert.equal(started.countdownLabel, "CUENTA ATRÁS");
  assert.ok(Date.parse(started.countdownEndsAt) > Date.now() + 100_000);
  assert.equal((await call("PATCH", "/api/master/session", { as: "master", json: { status: "RUNNING" } })).data.status, "RUNNING");
  assert.equal((await call("DELETE", "/api/master/countdown", { as: "master" })).data.countdownEndsAt, null);
  assert.deepEqual((await eventsOf("tv", cursor)).map((e) => e.type), ["SESSION", "SESSION", "SESSION"]);
  assert.equal((await call("PATCH", "/api/master/session", { as: "master", json: { status: "NOPE" } })).status, 400);
});

test("pantalla de mesa: estado, reloj, escenarios y mapas por trozos", async () => {
  const boot = (await call("GET", "/api/display/bootstrap", { as: "tv" })).data;
  assert.equal(boot.state.scene, "STATION");
  assert.equal(boot.state.scenes.STATION.tokens.length, 4);
  assert.ok(boot.state.scenes.STATION.tokens.every((t: any) => !t.visible), "las fichas empiezan fuera de escena");
  assert.ok(boot.zones.length > 0);
  assert.ok(boot.zones.every((z: any) => z.items.length === 0), "la TV no recibe los objetos de los escenarios");
  const zone = content.game.zones[0].id;

  const cursor = await cursorOf("tv");
  const playerCursor = await cursorOf("eng");
  const state = { ...boot.state, rev: "t1", scene: `ZONE:${zone}`, scenes: { ...boot.state.scenes, [`ZONE:${zone}`]: { tokens: [{ id: "x", label: "Cosa", color: "rojo", x: 7, y: -1, visible: true }], fog: null, tokenScale: 9 }, "MAP:999": {} }, clock: { elapsedMs: 99999, runningSince: null } };
  const saved = (await call("PUT", "/api/master/display", { as: "master", json: state })).data;
  assert.equal(saved.scene, `ZONE:${zone}`);
  assert.deepEqual(saved.scenes[`ZONE:${zone}`].tokens[0], { id: "x", label: "Cosa", color: "#ff4d4d", x: 1, y: 0, visible: true, playerId: null });
  assert.ok(!("MAP:999" in saved.scenes));
  assert.equal(saved.scenes[`ZONE:${zone}`].tokenScale, 2.5, "el tamaño de las fichas se acota");
  assert.equal(saved.scenes.STATION.tokenScale, null);
  assert.equal(saved.clock.elapsedMs, 0, "el reloj no lo toca el cliente");
  await call("PUT", "/api/master/display", { as: "master", json: { ...saved, rev: "t2" } });
  const tvEvents = await eventsOf("tv", cursor);
  assert.deepEqual(tvEvents.map((e) => [e.type, e.payload.rev]), [["DISPLAY", "t2"]], "de varios estados seguidos llega el último");
  assert.deepEqual(await eventsOf("eng", playerCursor), [], "los jugadores no reciben la mesa");

  const running = (await call("POST", "/api/master/display/clock", { as: "master", json: { action: "start" } })).data;
  assert.ok(running.clock.runningSince);
  assert.equal((await call("POST", "/api/master/display/clock", { as: "master", json: { action: "PAUSE" } })).data.clock.runningSince, null);
  assert.equal((await call("POST", "/api/master/display/clock", { as: "master", json: { action: "?" } })).status, 409);

  // escenarios: la TV pide su imagen; la vista de máster, solo el máster
  const image = await call("GET", `/api/display/zones/${zone}/image`, { as: "tv" });
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("Content-Type"), "image/webp");
  assert.ok(image.data.length > 1000);
  assert.equal((await call("GET", `/api/master/zones/${zone}/image`, { as: "tv" })).status, 403);
  assert.equal((await call("GET", `/api/master/zones/${zone}/image`, { as: "master" })).status, 200);
  assert.equal((await call("GET", `/api/display/zones/${zone}/image?variant=inventada`, { as: "tv" })).status, 404);

  // mapa en dos trozos: no aparece hasta que llega el último
  const data = new Uint8Array(5000).map((_, i) => i % 251);
  const first = await call("POST", "/api/master/maps?name=Pasillo&width=100&height=50&size=5000", { as: "master", body: data.slice(0, 3000), type: "image/png" });
  assert.equal(first.status, 201);
  assert.equal(first.data.complete, false);
  assert.equal((await call("GET", "/api/display/bootstrap", { as: "tv" })).data.maps.length, 0);
  assert.equal((await call("PUT", `/api/master/maps/${first.data.id}/parts/2`, { as: "master", body: data.slice(3000) })).status, 409);
  const done = await call("PUT", `/api/master/maps/${first.data.id}/parts/1`, { as: "master", body: data.slice(3000) });
  assert.equal(done.data.complete, true);
  assert.deepEqual((await call("GET", "/api/display/bootstrap", { as: "tv" })).data.maps.map((m: any) => [m.name, m.sizeBytes]), [["Pasillo", 5000]]);
  const part0 = await call("GET", `/api/display/maps/${first.data.id}/image`, { as: "tv" });
  assert.equal(part0.headers.get("X-Map-Parts"), "2");
  assert.equal(part0.headers.get("Content-Type"), "image/png");
  const part1 = await call("GET", `/api/display/maps/${first.data.id}/image?part=1`, { as: "tv" });
  assert.deepEqual([...part0.data, ...part1.data], [...data]);
  assert.equal((await call("POST", "/api/master/maps?width=10&height=10", { as: "master", body: data, type: "text/plain" })).status, 409);

  // al borrar el mapa que está en pantalla se vuelve al plano de la estación
  await call("PUT", "/api/master/display", { as: "master", json: { ...saved, scene: `MAP:${first.data.id}` } });
  assert.equal((await call("DELETE", `/api/master/maps/${first.data.id}`, { as: "master" })).status, 204);
  const afterDelete = (await call("GET", "/api/display/bootstrap", { as: "tv" })).data;
  assert.equal(afterDelete.state.scene, "STATION");
  assert.equal(afterDelete.maps.length, 0);
});

test("presencia: quien pregunta por eventos está conectado", async () => {
  await call("GET", "/api/events", { as: "eng" });
  const res = (await call("GET", "/api/events", { as: "master" })).data;
  assert.ok(res.presence.includes(ids.eng));
  assert.equal((await call("GET", "/api/events", { as: "eng" })).data.presence, undefined);
  const overview = (await call("GET", "/api/master/overview", { as: "master" })).data;
  assert.equal(overview.players.find((p: any) => p.player.id === ids.eng).connected, true);
});

test("códigos, nombres y expulsiones", async () => {
  const dup = await call("POST", `/api/master/players/${ids.med}/code`, { as: "master", json: { code: "ing-7731" } });
  assert.equal(dup.status, 409);
  const changed = (await call("POST", `/api/master/players/${ids.med}/code`, { as: "master", json: {} })).data;
  assert.match(changed.code, /^MED-[A-Z2-9]{4}$/);
  assert.equal((await call("GET", "/api/player/me", { as: "med" })).status, 200, "el dispositivo ya conectado sigue dentro");
  assert.equal((await call("POST", "/api/session/join", { json: { code: "MED-2048" }, ip: "viejo" })).status, 401);
  await join("med", changed.code);

  assert.equal((await call("PATCH", `/api/master/players/${ids.med}/name`, { as: "master", json: { name: "  Lau   Ra " } })).data.name, "Lau Ra");
  assert.equal((await call("PATCH", `/api/master/players/${ids.master}/name`, { as: "master", json: { name: "Yo" } })).status, 409);

  assert.equal((await call("POST", `/api/master/players/${ids.med}/revoke`, { as: "master" })).status, 204);
  assert.equal((await call("GET", "/api/player/me", { as: "med" })).status, 401);
  await join("med", changed.code);

  // el máster abre la TV en otra ventana: la que estaba conectada sale
  const link = (await call("POST", "/api/master/display/link", { as: "master" })).data;
  assert.equal(link.role, "DISPLAY");
  assert.equal((await call("GET", "/api/display/bootstrap", { as: "tv" })).status, 401);
  tokens.tv = link.token;
  assert.ok((await call("GET", "/api/master/audit", { as: "master" })).data.some((a: any) => a.action === "DISPLAY_LINK"));
});

test("lo que leen los jugadores no da pistas de la criatura", async () => {
  const banned = /criatura|ácido|geoda|parásit|embri|gestaci|acto \d|a un humano|apagar a MATRIZ/i;
  const overview = (await call("GET", "/api/master/overview", { as: "master" })).data;
  const items = overview.items.filter((i: any) => banned.test(i.description ?? ""));
  assert.deepEqual(items.map((i: any) => i.name), [], "inventarios con pistas");
  const boot = (await call("GET", "/api/display/bootstrap", { as: "master" })).data;
  const zoneItems = boot.zones.flatMap((z: any) => z.items).filter((i: any) => banned.test(i.description ?? ""));
  assert.deepEqual(zoneItems.map((i: any) => i.code), [], "objetos de escenario con pistas");
  const me = (await call("GET", "/api/player/me", { as: "med" })).data;
  assert.ok(!banned.test(JSON.stringify(me.items ?? [])), "el inventario de Noa da pistas");
});

test("las voces: el privado lleva su audio y la TV recibe la orden de sonar", async () => {
  const sent = await call("POST", "/api/master/messages", {
    as: "master",
    json: { recipientId: ids.eng, text: "La carga especial está a bordo.", senderLabel: "MATRIZ", type: "SYSTEM", audio: "MTZ-3.04" },
  });
  assert.equal(sent.status, 201);
  assert.equal(sent.data.audio, "MTZ-3.04");
  const mine = (await call("GET", "/api/player/messages", { as: "eng" })).data;
  assert.equal(mine.find((m: any) => m.id === sent.data.id).audio, "MTZ-3.04");
  const plain = await call("POST", "/api/master/messages", { as: "master", json: { text: "Sin voz" } });
  assert.equal(plain.data.audio, null);
  const bad = await call("POST", "/api/master/messages", { as: "master", json: { text: "x", audio: "../../etc/passwd" } });
  assert.equal(bad.status, 400);

  const boot = (await call("GET", "/api/display/bootstrap", { as: "master" })).data;
  const cue = { clip: "MTZ-2.02_okafor", nonce: 1733300000000 };
  const saved = (await call("PUT", "/api/master/display", { as: "master", json: { ...boot.state, rev: "voz", audio: cue } })).data;
  assert.deepEqual(saved.audio, cue);
  assert.deepEqual((await call("GET", "/api/display/bootstrap", { as: "tv" })).data.state.audio, cue);
  const wrong = (await call("PUT", "/api/master/display", { as: "master", json: { ...saved, audio: { clip: "a b/c", nonce: 5 } } })).data;
  assert.equal(wrong.audio, null, "un nombre de audio raro no llega a la TV");
});

test("dos másteres con el mismo código a la vez y su canal de notas", async () => {
  // el segundo dispositivo del máster entra sin echar al primero
  await join("master2", "ECLIPSE-MASTER");
  assert.equal((await call("GET", "/api/master/overview", { as: "master" })).status, 200, "el primer máster sigue dentro");
  assert.equal((await call("GET", "/api/master/overview", { as: "master2" })).status, 200);
  // un jugador sigue igual: entrar en otro sitio echa al anterior
  const before = tokens.eng;
  await join("eng2", "ING-7731");
  assert.equal((await call("GET", "/api/player/me", { as: before })).status, 401, "el móvil anterior del jugador sale");
  tokens.eng = tokens.eng2;

  const after = await cursorOf("master");
  const sent = await call("POST", "/api/master/notes", { as: "master2", json: { author: "narrador", text: "Necesito dos minutos" } });
  assert.equal(sent.status, 201);
  assert.equal(sent.data.author, "NARRADOR");
  const evs = await eventsOf("master", after);
  assert.ok(evs.some((e) => e.type === "MASTER_NOTE" && e.payload.text === "Necesito dos minutos"), "el otro máster recibe la nota");
  const notes = (await call("GET", "/api/master/notes", { as: "master" })).data;
  assert.deepEqual(notes.map((n: any) => n.text), ["Necesito dos minutos"]);
  assert.equal((await call("GET", "/api/master/notes", { as: "eng" })).status, 403, "los jugadores no ven las notas");
  assert.equal((await call("POST", "/api/master/notes", { as: "master", json: { text: "   " } })).status, 400);

  // si sale el segundo, el primero sigue
  assert.equal((await call("POST", "/api/session/leave", { as: "master2" })).status, 204);
  assert.equal((await call("GET", "/api/master/overview", { as: "master2" })).status, 401);
  assert.equal((await call("GET", "/api/master/overview", { as: "master" })).status, 200);
});

test("reiniciar la partida la deja como nueva y avisa a todas las pantallas", async () => {
  const cursors = { eng: await cursorOf("eng"), tv: await cursorOf("tv") };
  assert.equal((await call("POST", "/api/master/session/reset", { as: "master" })).status, 204);
  const overview = (await call("GET", "/api/master/overview", { as: "master" })).data;
  assert.equal(overview.session.status, "LOBBY");
  assert.ok(overview.players.every((p: any) => p.state.infection === 0 && !p.state.fakeBiometrics));
  assert.ok(!overview.missions.some((m: any) => m.title === "Aún no"));
  assert.deepEqual((await call("GET", "/api/master/messages", { as: "master" })).data, []);
  assert.deepEqual((await call("GET", "/api/master/notes", { as: "master" })).data, [], "las notas de los másteres también se borran");
  assert.equal((await call("GET", "/api/display/bootstrap", { as: "tv" })).data.state.scene, "STATION");
  assert.deepEqual((await eventsOf("eng", cursors.eng)).map((e) => e.type), ["RESET"]);
  assert.ok((await eventsOf("tv", cursors.tv)).some((e) => e.type === "RESET"));
  assert.equal((await call("POST", "/api/session/leave", { as: "eng" })).status, 204);
  assert.equal((await call("GET", "/api/player/me", { as: "eng" })).status, 401);
});

test("utilidades: códigos, texto corrupto y saneado de la mesa", () => {
  assert.equal(normalizeCode(" cie 66-18 "), "CIE6618");
  const text = "uno dos tres cuatro cinco seis siete ocho nueve diez";
  assert.equal(corrupt(text, 7), corrupt(text, 7));
  assert.equal(corrupt(text, 7)!.length, text.length);
  assert.equal(corrupt(null, 1), null);
  const clean = sanitize({ scene: "MAP:5", scenes: { "MAP:5": {}, "ZONE:nada": {} }, variant: "huida", overlay: { type: "RARO" } }, new Set([5]), new Map());
  assert.equal(clean.scene, "MAP:5");
  assert.deepEqual(Object.keys(clean.scenes), ["MAP:5"]);
  assert.equal(clean.variant, "normal");
  assert.equal(clean.overlay.type, "NONE");
  assert.equal(clean.scenes["MAP:5"].fog.revealed.length, 144);
});
