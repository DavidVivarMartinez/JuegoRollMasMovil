import { NORMAL, variantsOf, type Content } from "./content.ts";
import type { Db, Queryable, Row } from "./db.ts";
import { AUDIO_CLIP, cleanClock, defaultState, sanitize, STOPPED, type DisplayState, type SessionClock } from "./display.ts";
import { Fields, forbidden, HttpError, idParam, json, notFound, problem, readJson, rejected, uuidParam, badRequest } from "./http.ts";
import { migrate } from "./migrations.ts";
import { codeHash, corrupt, newAccessCode, newToken, normalizeCode, sha256Hex } from "./security.ts";
import { ensureSeed, MODULES, resetGame } from "./seed.ts";

/**
 * API de PROTOCOLO: ECLIPSE como una sola función: recibe una Request y devuelve una Response.
 * En Netlify la envuelve netlify/functions/api.mts; en local, server/dev.ts.
 *
 * No hay WebSocket: cada cambio se guarda como evento (tabla event_log) y los clientes los piden a
 * GET /api/events, que retiene la petición unos segundos hasta que hay algo nuevo.
 */

type Role = "MASTER" | "PLAYER" | "DISPLAY";
type Module = (typeof MODULES)[number];
type Channel = "SESSION" | "MASTER" | "DISPLAY" | "USER_MESSAGES" | "USER_STATE";

interface Principal {
  playerId: string;
  sessionId: string;
  role: Role;
  name: string;
  characterName: string | null;
  lastSeenAt: Date | null;
  /** hash del token con el que ha entrado este dispositivo */
  tokenHash?: string;
  /** máster en un dispositivo más (su token está en master_token, no en player) */
  extraDevice?: boolean;
}

/** Dispositivos a la vez con el código del máster; al pasar de aquí sale el más antiguo de los extra. */
const MAX_MASTER_DEVICES = 6;

interface Ctx {
  q: Queryable;
  me: Principal;
  /** ya se ha tomado el turno de publicación de la partida en esta transacción */
  locked: boolean;
}

export interface AppOptions {
  db: Db;
  content: Content;
  /** Cuánto retiene /api/events una petición sin novedades (ms). 0 = responde al momento. */
  holdMs?: number;
  /** Intentos de entrada con código por minuto y cliente. */
  maxJoinsPerMinute?: number;
}

const SESSION_STATUSES = ["LOBBY", "RUNNING", "PAUSED", "FINISHED"] as const;
const MESSAGE_TYPES = ["TEXT", "ALERT", "SYSTEM"] as const;
const MISSION_KINDS = ["SHARED", "OFFICIAL", "SECRET"] as const;
const MISSION_STATUSES = ["HIDDEN", "ACTIVE", "DONE", "FAILED"] as const;
const FILE_CLASSIFICATIONS = ["PUBLIC", "RESTRICTED", "CLASSIFIED"] as const;
const FILE_STATUSES = ["HIDDEN", "UNLOCKED", "CORRUPTED"] as const;
const SECTOR_STATUSES = ["UNKNOWN", "OPEN", "LOCKED", "QUARANTINE", "DANGER", "DESTROYED"] as const;

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm"]);
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 30 * 1024 * 1024;
/** Una función de Netlify admite unos 6 MB por petición (4,5 MB reales en binario): los mapas viajan en trozos. */
export const MAX_PART_BYTES = 4 * 1024 * 1024;

const POLL_STEP_MS = 400;
const PRESENCE_GRACE_MS = 15_000;
const EVENT_TTL_MINUTES = 10;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function truncate(value: string | null | undefined, max: number): string | null {
  if (value == null) return null;
  return value.length <= max ? value : value.slice(0, max - 3) + "...";
}

// ------------------------------------------------------------------ vistas (lo que sale por la API)
// Lo que recibe un jugador pasa por aquí: nunca se devuelven filas tal cual.

const sessionDto = (s: Row) => ({
  id: s.id, name: s.name, status: s.status, startedAt: s.started_at, countdownLabel: s.countdown_label, countdownEndsAt: s.countdown_ends_at,
});
const playerSummary = (p: Row) => ({ id: p.id, name: p.name, characterName: p.character_name, characterCode: p.character_code, role: p.role });
const missionDto = (m: Row) => ({
  id: m.id, playerId: m.player_id, code: m.code, kind: m.kind, title: m.title, description: m.description, status: m.status, updatedAt: m.updated_at,
});
const itemDto = (i: Row) => ({
  id: i.id, playerId: i.player_id, name: i.name, description: i.description, quantity: i.quantity, usable: i.usable, consumable: i.consumable,
});
/** Vista del máster: texto íntegro. */
const fileForMaster = (f: Row) => ({
  id: f.id, playerId: f.player_id, code: f.code, title: f.title, classification: f.classification, status: f.status, body: f.body, updatedAt: f.updated_at,
});
/** Vista del jugador: los archivos corruptos llegan ya ilegibles en parte, nunca el texto completo. */
const fileForPlayer = (f: Row) => ({
  ...fileForMaster(f),
  body: f.status === "HIDDEN" ? null : f.status === "CORRUPTED" ? corrupt(f.body, f.id ?? 0) : f.body,
});
const parseLinks = (raw: string | null): string[] => (raw ?? "").split(",").map((v) => v.trim()).filter(Boolean);
const sectorForMaster = (s: Row) => ({
  id: s.id, code: s.code, name: s.name, status: s.status, note: s.note, x: s.x, y: s.y, links: parseLinks(s.links),
});
/** Los sectores desconocidos llegan sin nombre ni nota. */
const sectorForPlayer = (s: Row) => (s.status === "UNKNOWN" ? { ...sectorForMaster(s), name: null, note: null } : sectorForMaster(s));
const messageDto = (m: Row) => ({
  id: m.id, scope: m.recipient_id == null ? "GLOBAL" : "PRIVATE", recipientId: m.recipient_id, senderLabel: m.sender_label, text: m.text,
  type: m.type, createdAt: m.created_at, readAt: m.read_at, audio: m.audio ?? null,
});
/** Estado completo (con infección). Solo para el máster. */
const stateDto = (s: Row) => ({
  playerId: s.player_id, health: s.health, infection: s.infection, privateVars: s.private_vars, updatedAt: s.updated_at, fakeBiometrics: s.fake_biometrics,
});
const actionDto = (a: Row) => ({ id: a.id, playerId: a.player_id, module: a.module, type: a.type, payload: a.payload, createdAt: a.created_at });
const auditDto = (a: Row) => ({
  id: a.id, actorId: a.actor_id, actorLabel: a.actor_label, action: a.action, target: a.target, details: a.details, createdAt: a.created_at,
});
const mapInfo = (m: Row) => ({
  id: m.id, name: m.name, contentType: m.content_type, width: m.width, height: m.height, sizeBytes: m.size_bytes, createdAt: m.created_at,
});

/** Lectura biométrica que ve el jugador: derivada de la infección, sin revelar el porcentaje. */
function biometricsDto(s: Row) {
  if (s.fake_biometrics) return { health: s.health, status: "NOMINAL", anomaly: false };
  const infection: number = s.infection;
  const status =
    infection < 20 ? "NOMINAL" : infection < 45 ? "ANOMALÍAS LEVES" : infection < 75 ? "ANOMALÍA GENÉTICA DETECTADA" : "ERROR DE LECTURA // REINTENTAR";
  return { health: s.health, status, anomaly: infection >= 20 };
}

/** Lista completa de módulos: los que no tienen fila se consideran visibles y desbloqueados. */
function mergeModules(rows: Row[]) {
  return MODULES.map((module) => {
    const row = rows.find((r) => r.module === module);
    return row ? { module, locked: row.locked, visible: row.visible } : { module, locked: false, visible: true };
  });
}

function destinationOf(channel: string, sessionId: string): string {
  switch (channel) {
    case "USER_MESSAGES": return "/user/queue/messages";
    case "USER_STATE": return "/user/queue/state";
    case "MASTER": return `/topic/session/${sessionId}/master`;
    case "DISPLAY": return `/topic/session/${sessionId}/display`;
    default: return `/topic/session/${sessionId}`;
  }
}

// ------------------------------------------------------------------ aplicación

export function createApp(opts: AppOptions): (req: Request, clientIp?: string) => Promise<Response> {
  const { db, content } = opts;
  const holdMs = Math.max(0, Math.min(25_000, opts.holdMs ?? 6_000));
  const maxJoins = Math.max(1, opts.maxJoinsPerMinute ?? 10);
  const zoneVariants = new Map<string, string[]>();
  for (const z of content.zones.values()) zoneVariants.set(z.id, variantsOf(z));

  let ready: Promise<void> | undefined;
  /** Esquema y partida inicial: una vez por instancia (si falla, se reintenta en la siguiente petición). */
  const ensureReady = () =>
    (ready ??= (async () => {
      await migrate(db);
      await ensureSeed(db, content);
    })().catch((e) => {
      ready = undefined;
      throw e;
    }));

  // ---------------------------------------------------------------- eventos y auditoría

  /** Guarda un evento para quien escuche ese canal. Se entrega al confirmar la transacción, nunca antes. */
  async function publish(ctx: Ctx, channel: Channel, playerId: string | null, type: string, payload: unknown): Promise<void> {
    if (!ctx.locked) {
      // un escritor por partida a la vez: así el orden de los ids es el orden en que se confirman
      await ctx.q.query("SELECT pg_advisory_xact_lock(hashtext($1))", [ctx.me.sessionId]);
      ctx.locked = true;
    }
    await ctx.q.query("INSERT INTO event_log (session_id, channel, player_id, type, payload, created_at) VALUES ($1,$2,$3,$4,$5,now())", [
      ctx.me.sessionId, channel, playerId, type, payload === undefined ? null : JSON.stringify(payload),
    ]);
    if (Math.random() < 0.05) {
      await ctx.q.query(`DELETE FROM event_log WHERE created_at < now() - interval '${EVENT_TTL_MINUTES} minutes'`);
    }
  }
  const toSession = (ctx: Ctx, type: string, payload: unknown) => publish(ctx, "SESSION", null, type, payload);
  const toMaster = (ctx: Ctx, type: string, payload: unknown) => publish(ctx, "MASTER", null, type, payload);
  const toDisplay = (ctx: Ctx, type: string, payload: unknown) => publish(ctx, "DISPLAY", null, type, payload);
  const toPlayerState = (ctx: Ctx, playerId: string, type: string, payload: unknown) => publish(ctx, "USER_STATE", playerId, type, payload);
  const toPlayerMessages = (ctx: Ctx, playerId: string, type: string, payload: unknown) => publish(ctx, "USER_MESSAGES", playerId, type, payload);

  async function audit(ctx: Ctx, action: string, target: string | null, details: string | null): Promise<void> {
    await ctx.q.query(
      "INSERT INTO audit_log (session_id, actor_id, actor_label, action, target, details, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)",
      [ctx.me.sessionId, ctx.me.playerId, ctx.me.name, action, truncate(target, 200), truncate(details, 2000), new Date()],
    );
  }

  // ---------------------------------------------------------------- consultas compartidas

  async function requireSession(ctx: Ctx): Promise<Row> {
    const [session] = await ctx.q.query("SELECT * FROM game_session WHERE id = $1", [ctx.me.sessionId]);
    if (!session) throw notFound("Sesión no encontrada");
    return session;
  }

  /** Un jugador (no el máster ni la TV) de la partida de quien pregunta. */
  async function requireCrewMember(ctx: Ctx, playerId: string, message = "Jugador no encontrado"): Promise<Row> {
    const [player] = await ctx.q.query("SELECT * FROM player WHERE id = $1 AND session_id = $2 AND role = 'PLAYER'", [playerId, ctx.me.sessionId]);
    if (!player) throw notFound(message);
    return player;
  }

  const crewOf = (q: Queryable, sessionId: string) =>
    q.query("SELECT * FROM player WHERE session_id = $1 AND role = 'PLAYER' ORDER BY created_at, id", [sessionId]);

  const connectedIds = async (q: Queryable, sessionId: string): Promise<string[]> =>
    (
      await q.query<{ id: string }>("SELECT id FROM player WHERE session_id = $1 AND last_seen_at > $2 AND token_hash IS NOT NULL ORDER BY created_at, id", [
        sessionId, new Date(Date.now() - holdMs - PRESENCE_GRACE_MS),
      ])
    ).map((r) => r.id);

  async function modulesOf(q: Queryable, playerId: string) {
    return mergeModules(await q.query("SELECT * FROM module_state WHERE player_id = $1", [playerId]));
  }

  async function stateOf(q: Queryable, playerId: string): Promise<Row> {
    const [state] = await q.query("SELECT * FROM player_state WHERE player_id = $1", [playerId]);
    if (state) return state;
    const [created] = await q.query(
      "INSERT INTO player_state (player_id, health, infection, private_vars, updated_at) VALUES ($1,100,0,'{}',$2) ON CONFLICT (player_id) DO UPDATE SET player_id = EXCLUDED.player_id RETURNING *",
      [playerId, new Date()],
    );
    return created;
  }

  const missionsFor = async (q: Queryable, sessionId: string, playerId: string) =>
    (
      await q.query(
        "SELECT * FROM mission WHERE session_id = $1 AND (player_id IS NULL OR player_id = $2) AND status <> 'HIDDEN' ORDER BY sort_order, id",
        [sessionId, playerId],
      )
    ).map(missionDto);
  const missionsOfSession = async (q: Queryable, sessionId: string) =>
    (await q.query("SELECT * FROM mission WHERE session_id = $1 ORDER BY sort_order, id", [sessionId])).map(missionDto);
  const itemsFor = async (q: Queryable, playerId: string) =>
    (await q.query("SELECT * FROM inventory_item WHERE player_id = $1 ORDER BY id", [playerId])).map(itemDto);
  const itemsOfSession = async (q: Queryable, sessionId: string) =>
    (await q.query("SELECT * FROM inventory_item WHERE session_id = $1 ORDER BY id", [sessionId])).map(itemDto);
  const visibleFiles = (q: Queryable, sessionId: string, playerId: string) =>
    q.query(
      "SELECT * FROM game_file WHERE session_id = $1 AND (player_id IS NULL OR player_id = $2) AND status <> 'HIDDEN' ORDER BY sort_order, id",
      [sessionId, playerId],
    );
  const filesFor = async (q: Queryable, sessionId: string, playerId: string) => (await visibleFiles(q, sessionId, playerId)).map(fileForPlayer);
  const filesOfSession = async (q: Queryable, sessionId: string) =>
    (await q.query("SELECT * FROM game_file WHERE session_id = $1 ORDER BY sort_order, id", [sessionId])).map(fileForMaster);
  const sectorsOf = (q: Queryable, sessionId: string) => q.query("SELECT * FROM map_sector WHERE session_id = $1 ORDER BY sort_order, id", [sessionId]);

  /** Reenvía una lista a los afectados (todos los jugadores si el contenido es compartido). */
  async function eachAffected(ctx: Ctx, playerId: string | null, send: (id: string) => Promise<void>): Promise<void> {
    if (playerId == null) {
      for (const p of await crewOf(ctx.q, ctx.me.sessionId)) await send(p.id);
    } else {
      await send(playerId);
    }
  }
  async function publishMissions(ctx: Ctx, playerId: string | null) {
    await eachAffected(ctx, playerId, async (id) => toPlayerState(ctx, id, "MISSIONS", await missionsFor(ctx.q, ctx.me.sessionId, id)));
    await toMaster(ctx, "MISSIONS", await missionsOfSession(ctx.q, ctx.me.sessionId));
  }
  async function publishFiles(ctx: Ctx, playerId: string | null) {
    await eachAffected(ctx, playerId, async (id) => toPlayerState(ctx, id, "FILES", await filesFor(ctx.q, ctx.me.sessionId, id)));
    await toMaster(ctx, "FILES", await filesOfSession(ctx.q, ctx.me.sessionId));
  }
  async function publishItems(ctx: Ctx, playerId: string) {
    await toPlayerState(ctx, playerId, "ITEMS", await itemsFor(ctx.q, playerId));
    await toMaster(ctx, "ITEMS", await itemsOfSession(ctx.q, ctx.me.sessionId));
  }

  /** Comprueba el módulo, guarda la acción y avisa al máster. Lo usan también misiones, inventario y archivos. */
  async function recordAction(ctx: Ctx, module: Module | null, type: string, payload: string | null) {
    if (module != null) {
      const [state] = await ctx.q.query("SELECT locked, visible FROM module_state WHERE player_id = $1 AND module = $2", [ctx.me.playerId, module]);
      if (state && (state.locked || !state.visible)) {
        throw new HttpError(423, "MODULE_LOCKED", `Módulo bloqueado: ${module}`, { module });
      }
    }
    const [saved] = await ctx.q.query(
      "INSERT INTO player_action (session_id, player_id, module, type, payload, created_at) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
      [ctx.me.sessionId, ctx.me.playerId, module, type, payload, new Date()],
    );
    const dto = actionDto(saved);
    await toMaster(ctx, "PLAYER_ACTION", dto);
    return dto;
  }

  // ---------------------------------------------------------------- pantalla de mesa

  const mapsOf = async (q: Queryable, sessionId: string) =>
    (await q.query("SELECT * FROM map_image WHERE session_id = $1 AND complete ORDER BY created_at, id", [sessionId])).map(mapInfo);

  async function currentDisplay(q: Queryable, sessionId: string): Promise<DisplayState> {
    const [row] = await q.query<{ state_json: string }>("SELECT state_json FROM display_state WHERE session_id = $1", [sessionId]);
    if (!row) return defaultState((await crewOf(q, sessionId)) as any);
    const mapIds = new Set((await mapsOf(q, sessionId)).map((m) => m.id as number));
    let stored: any = null;
    try {
      stored = JSON.parse(row.state_json);
    } catch {
      stored = null;
    }
    return { ...sanitize(stored, mapIds, zoneVariants), clock: cleanClock(stored?.clock) };
  }

  async function storeDisplay(ctx: Ctx, clean: DisplayState): Promise<DisplayState> {
    await ctx.q.query(
      "INSERT INTO display_state (session_id, state_json, updated_at) VALUES ($1,$2,$3) ON CONFLICT (session_id) DO UPDATE SET state_json = EXCLUDED.state_json, updated_at = EXCLUDED.updated_at",
      [ctx.me.sessionId, JSON.stringify(clean), new Date()],
    );
    await toDisplay(ctx, "DISPLAY", clean);
    return clean;
  }

  async function saveDisplay(ctx: Ctx, incoming: unknown): Promise<DisplayState> {
    // el reloj de la sesión no lo toca el cliente: se conserva el guardado
    const clock = (await currentDisplay(ctx.q, ctx.me.sessionId)).clock;
    const mapIds = new Set((await mapsOf(ctx.q, ctx.me.sessionId)).map((m) => m.id as number));
    return storeDisplay(ctx, { ...sanitize(incoming, mapIds, zoneVariants), clock });
  }

  function zoneCatalog(master: boolean) {
    return [...content.zones.values()].map((z) => ({
      id: z.id,
      name: z.name,
      group: z.group,
      variants: zoneVariants.get(z.id)!,
      // el máster recibe los objetos de cada escenario; la TV, no
      items: master
        ? z.items.map((i) => ({ code: i.code, name: i.name, description: i.description, quantity: i.quantity, usable: i.usable, consumable: i.consumable }))
        : [],
    }));
  }

  function webp(file: string): Response {
    const data = content.zoneImage(file);
    if (!data) throw notFound("Imagen no encontrada");
    return new Response(new Uint8Array(data), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=86400" } });
  }

  // ---------------------------------------------------------------- acceso

  function codePrefix(player: Row): string {
    if (player.role === "MASTER") return "MST";
    if (player.role === "DISPLAY") return "TV";
    return ({ ENGINEER: "ING", MEDIC: "MED", SECURITY: "SEG", SCIENTIST: "CIE" } as Record<string, string>)[player.character_code ?? ""] ?? "TRP";
  }

  const joinResponse = (token: string, p: Row) => ({
    token, role: p.role, playerId: p.id, sessionId: p.session_id, name: p.name, characterName: p.character_name, characterCode: p.character_code,
  });

  async function authenticate(req: Request): Promise<Principal | null> {
    const header = req.headers.get("authorization");
    if (!header || !header.startsWith("Bearer ")) return null;
    const token = header.slice(7).trim();
    if (!token) return null;
    const hash = sha256Hex(token);
    let [p] = await db.query("SELECT id, session_id, role, name, character_name, last_seen_at FROM player WHERE token_hash = $1", [hash]);
    let extraDevice = false;
    if (!p) {
      [p] = await db.query(
        `SELECT p.id, p.session_id, p.role, p.name, p.character_name, p.last_seen_at
         FROM master_token t JOIN player p ON p.id = t.player_id WHERE t.token_hash = $1 AND p.role = 'MASTER'`,
        [hash],
      );
      extraDevice = !!p;
    }
    if (!p) return null;
    return {
      playerId: p.id, sessionId: p.session_id, role: p.role, name: p.name, characterName: p.character_name, lastSeenAt: p.last_seen_at,
      tokenHash: hash, extraDevice,
    };
  }

  /** Limitador de intentos de entrada con código (por cliente, ventana de 1 minuto). */
  async function checkJoinRate(client: string): Promise<void> {
    const since = new Date(Date.now() - 60_000);
    const key = client.slice(0, 80);
    const [{ n }] = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM join_attempt WHERE client = $1 AND at > $2", [key, since]);
    if (n >= maxJoins) throw new HttpError(429, "TOO_MANY_REQUESTS", "Demasiados intentos. Espera un minuto.");
    await db.query("INSERT INTO join_attempt (client, at) VALUES ($1, $2)", [key, new Date()]);
    if (Math.random() < 0.1) await db.query("DELETE FROM join_attempt WHERE at < $1", [since]);
  }

  // ---------------------------------------------------------------- rutas

  type Handler = (ctx: Ctx, params: Record<string, string>, req: Request, url: URL) => Promise<unknown>;
  interface Route { method: string; pattern: RegExp; keys: string[]; roles: Role[] | "ANY"; status: number; handler: Handler }
  const routes: Route[] = [];
  function route(method: string, path: string, roles: Role[] | "ANY", handler: Handler, status = 200) {
    const keys: string[] = [];
    const pattern = new RegExp(
      "^" +
        path.replace(/:([a-zA-Z]+)/g, (_, key) => {
          keys.push(key);
          return "([^/]+)";
        }) +
        "$",
    );
    routes.push({ method, pattern, keys, roles, status, handler });
  }
  const MASTER: Role[] = ["MASTER"];
  const PLAYER: Role[] = ["PLAYER"];
  const SCREEN: Role[] = ["MASTER", "DISPLAY"];

  // ---- sesión

  /** Cierra la sesión del dispositivo actual (revoca el token). */
  route("POST", "/api/session/leave", "ANY", async (ctx) => {
    if (ctx.me.extraDevice) {
      // un máster de más que sale: los otros dispositivos del máster siguen dentro
      await ctx.q.query("DELETE FROM master_token WHERE token_hash = $1", [ctx.me.tokenHash]);
      return;
    }
    await ctx.q.query("UPDATE player SET token_hash = NULL, token_issued_at = NULL, last_seen_at = NULL WHERE id = $1", [ctx.me.playerId]);
  }, 204);

  // ---- terminal del jugador (todo se filtra por la identidad autenticada, nunca por ids del cliente)

  /** Identidad, sesión, módulos permitidos, biometría y todo el contenido visible. Se llama al entrar y al reconectar. */
  route("GET", "/api/player/me", PLAYER, async (ctx) => {
    const { q, me } = ctx;
    const [player] = await q.query("SELECT * FROM player WHERE id = $1", [me.playerId]);
    if (!player) throw notFound("Jugador no encontrado");
    const session = await requireSession(ctx);
    return {
      player: playerSummary(player),
      session: sessionDto(session),
      modules: await modulesOf(q, me.playerId),
      biometrics: biometricsDto(await stateOf(q, me.playerId)),
      missions: await missionsFor(q, me.sessionId, me.playerId),
      items: await itemsFor(q, me.playerId),
      files: await filesFor(q, me.sessionId, me.playerId),
      map: (await sectorsOf(q, me.sessionId)).map(sectorForPlayer),
      serverTime: new Date(),
    };
  });

  /** Historial del jugador: globales de su partida + privados dirigidos a él. Nunca los privados de otros. */
  route("GET", "/api/player/messages", PLAYER, async ({ q, me }) =>
    (
      await q.query("SELECT * FROM message WHERE session_id = $1 AND (recipient_id IS NULL OR recipient_id = $2) ORDER BY created_at, id", [
        me.sessionId, me.playerId,
      ])
    ).map(messageDto),
  );

  /** Acuse de lectura de un mensaje privado propio. El máster lo ve en su panel. */
  route("POST", "/api/player/messages/:id/read", PLAYER, async (ctx, p) => {
    const [message] = await ctx.q.query("UPDATE message SET read_at = coalesce(read_at, $3) WHERE id = $1 AND recipient_id = $2 RETURNING *", [
      idParam(p.id), ctx.me.playerId, new Date(),
    ]);
    if (!message) throw notFound("Mensaje no encontrado");
    const dto = messageDto(message);
    await toMaster(ctx, "MESSAGE_READ", dto);
    return dto;
  });

  route("POST", "/api/player/actions", PLAYER, async (ctx, _p, req) => {
    const f = new Fields(await readJson(req));
    const module = f.oneOf("module", MODULES);
    const type = f.str("type", { max: 40, required: true });
    const payload = f.str("payload", { max: 4000 });
    f.check();
    return recordAction(ctx, module, type!.trim(), payload);
  }, 201);

  /** Informar sobre una misión visible (el máster decide si la da por cumplida). */
  route("POST", "/api/player/missions/:id/report", PLAYER, async (ctx, p) => {
    const [mission] = await ctx.q.query(
      "SELECT title FROM mission WHERE id = $1 AND session_id = $2 AND (player_id IS NULL OR player_id = $3) AND status <> 'HIDDEN'",
      [idParam(p.id), ctx.me.sessionId, ctx.me.playerId],
    );
    if (!mission) throw notFound("Misión no encontrada");
    return recordAction(ctx, "MISSIONS", "MISSION_REPORT", mission.title);
  }, 201);

  /** Usar un objeto propio: queda registrado, y si es consumible se descuenta (y desaparece al llegar a 0). */
  route("POST", "/api/player/items/:id/use", PLAYER, async (ctx, p) => {
    const { q, me } = ctx;
    const [item] = await q.query("SELECT * FROM inventory_item WHERE id = $1 AND player_id = $2 FOR UPDATE", [idParam(p.id), me.playerId]);
    if (!item) throw notFound("Objeto no encontrado");
    if (!item.usable) throw rejected("Este objeto no se puede usar");
    if (item.consumable && item.quantity <= 0) throw rejected("No te quedan unidades");
    // comprueba que el módulo INVENTARIO no esté bloqueado y avisa al máster
    await recordAction(ctx, "INVENTORY", "USE_ITEM", item.name);
    if (item.consumable) {
      if (item.quantity - 1 <= 0) await q.query("DELETE FROM inventory_item WHERE id = $1", [item.id]);
      else await q.query("UPDATE inventory_item SET quantity = quantity - 1, updated_at = $2 WHERE id = $1", [item.id, new Date()]);
    }
    const mine = await itemsFor(q, me.playerId);
    await toPlayerState(ctx, me.playerId, "ITEMS", mine);
    await toMaster(ctx, "ITEMS", await itemsOfSession(q, me.sessionId));
    return mine;
  });

  /** Abrir un archivo: devuelve el contenido (corrupto si procede) y avisa al máster. */
  route("POST", "/api/player/files/:id/open", PLAYER, async (ctx, p) => {
    const id = idParam(p.id);
    const file = (await visibleFiles(ctx.q, ctx.me.sessionId, ctx.me.playerId)).find((f) => f.id === id);
    if (!file) throw notFound("Archivo no encontrado");
    await recordAction(ctx, "FILES", "FILE_OPEN", file.title);
    return fileForPlayer(file);
  });

  // ---- panel del máster: partida

  /** Vista completa: jugadores (con variables ocultas) más todo el contenido de la partida. */
  route("GET", "/api/master/overview", MASTER, async (ctx) => {
    const { q, me } = ctx;
    const session = await requireSession(ctx);
    const crew = await crewOf(q, me.sessionId);
    const states = await q.query("SELECT s.* FROM player_state s JOIN player p ON p.id = s.player_id WHERE p.session_id = $1", [me.sessionId]);
    const modules = await q.query("SELECT * FROM module_state WHERE session_id = $1", [me.sessionId]);
    const connected = await connectedIds(q, me.sessionId);
    // quién sigue con el código de por defecto (público en el repositorio)
    const seed = content.seed;
    const defaults = new Set(
      [seed.masterCode, seed.displayCode, ...seed.players.map((sp) => sp.code)].filter((c): c is string => !!c).map((c) => codeHash(c)),
    );
    const others = await q.query(
      "SELECT * FROM player WHERE session_id = $1 AND role IN ('MASTER','DISPLAY') ORDER BY CASE role WHEN 'MASTER' THEN 0 ELSE 1 END, created_at, id",
      [me.sessionId],
    );
    return {
      session: sessionDto(session),
      players: crew.map((p) => {
        const state = states.find((s) => s.player_id === p.id);
        return {
          player: playerSummary(p),
          connected: connected.includes(p.id),
          state: state ? stateDto(state) : { playerId: p.id, health: 100, infection: 0, privateVars: "{}", updatedAt: null, fakeBiometrics: false },
          modules: mergeModules(modules.filter((m) => m.player_id === p.id)),
          tokenIssuedAt: p.token_issued_at,
        };
      }),
      missions: await missionsOfSession(q, me.sessionId),
      items: await itemsOfSession(q, me.sessionId),
      files: await filesOfSession(q, me.sessionId),
      map: (await sectorsOf(q, me.sessionId)).map(sectorForMaster),
      accessCodes: [...others, ...crew].map((p) => ({
        playerId: p.id, name: p.name, role: p.role, characterName: p.character_name, defaultCode: defaults.has(p.access_code_hash),
      })),
      connected,
      serverTime: new Date(),
    };
  });

  async function broadcastSession(ctx: Ctx, session: Row) {
    const dto = sessionDto(session);
    await toSession(ctx, "SESSION", dto);
    await toMaster(ctx, "SESSION", dto);
    return dto;
  }

  route("PATCH", "/api/master/session", MASTER, async (ctx, _p, req) => {
    const f = new Fields(await readJson(req));
    const status = f.oneOf("status", SESSION_STATUSES, true);
    f.check();
    await requireSession(ctx);
    const [session] = await ctx.q.query(
      "UPDATE game_session SET status = $2::varchar, started_at = CASE WHEN $2::varchar = 'RUNNING' AND started_at IS NULL THEN $3 ELSE started_at END WHERE id = $1 RETURNING *",
      [ctx.me.sessionId, status, new Date()],
    );
    const dto = await broadcastSession(ctx, session);
    await audit(ctx, "SESSION_STATUS", session.name, status);
    return dto;
  });

  /** Cuenta atrás común: todos los terminales la muestran en cabecera. */
  route("POST", "/api/master/countdown", MASTER, async (ctx, _p, req) => {
    const f = new Fields(await readJson(req));
    const label = f.str("label", { max: 120 });
    const seconds = f.int("seconds", { min: 1, max: 86_400, required: true });
    f.check();
    await requireSession(ctx);
    const text = label?.trim() ? label.trim() : "CUENTA ATRÁS";
    const [session] = await ctx.q.query("UPDATE game_session SET countdown_label = $2, countdown_ends_at = $3 WHERE id = $1 RETURNING *", [
      ctx.me.sessionId, text, new Date(Date.now() + seconds! * 1000),
    ]);
    const dto = await broadcastSession(ctx, session);
    await audit(ctx, "COUNTDOWN_START", text, `${seconds}s`);
    return dto;
  });

  route("DELETE", "/api/master/countdown", MASTER, async (ctx) => {
    await requireSession(ctx);
    const [session] = await ctx.q.query("UPDATE game_session SET countdown_label = NULL, countdown_ends_at = NULL WHERE id = $1 RETURNING *", [
      ctx.me.sessionId,
    ]);
    const dto = await broadcastSession(ctx, session);
    await audit(ctx, "COUNTDOWN_CLEAR", session.name, null);
    return dto;
  });

  /** Reinicio de la partida desde el panel: todas las pantallas recargan para empezar limpias. */
  route("POST", "/api/master/session/reset", MASTER, async (ctx) => {
    await resetGame(ctx.q, content, ctx.me.sessionId);
    await audit(ctx, "SESSION_RESET", null, "Partida reiniciada desde el panel");
    await toSession(ctx, "RESET", null);
    await toMaster(ctx, "RESET", null);
    await toDisplay(ctx, "RESET", null);
  }, 204);

  // ---- mensajes (privados a la cola del destinatario, globales al canal de la partida; siempre se guardan)

  route("GET", "/api/master/messages", MASTER, async ({ q, me }) =>
    (await q.query("SELECT * FROM message WHERE session_id = $1 ORDER BY created_at, id", [me.sessionId])).map(messageDto),
  );

  route("POST", "/api/master/messages", MASTER, async (ctx, _p, req) => {
    const f = new Fields(await readJson(req));
    const recipientId = f.uuid("recipientId");
    const senderLabel = f.str("senderLabel", { max: 80 });
    const text = f.str("text", { max: 2000, required: true });
    const type = f.oneOf("type", MESSAGE_TYPES) ?? "TEXT";
    const audio = f.str("audio", { max: 48 });
    f.check();
    if (audio && !AUDIO_CLIP.test(audio)) throw badRequest("Audio no válido");
    const recipient = recipientId ? await requireCrewMember(ctx, recipientId, "Destinatario no encontrado") : null;
    const [saved] = await ctx.q.query(
      "INSERT INTO message (session_id, recipient_id, sender_label, text, type, created_at, audio) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *",
      [ctx.me.sessionId, recipient?.id ?? null, senderLabel?.trim() ? senderLabel.trim() : "SISTEMA", text!.trim(), type, new Date(), audio || null],
    );
    const dto = messageDto(saved);
    if (recipient) await toPlayerMessages(ctx, recipient.id, "MESSAGE", dto);
    else await toSession(ctx, "MESSAGE", dto);
    await toMaster(ctx, "MESSAGE", dto);
    await audit(ctx, "SEND_MESSAGE", recipient ? recipient.name : "ALL", dto.text);
    return dto;
  }, 201);

  // ---- jugadores

  /** Bloqueo y visibilidad de un módulo para un jugador. */
  route("PATCH", "/api/master/players/:playerId/modules/:module", MASTER, async (ctx, p, req) => {
    const playerId = uuidParam(p.playerId);
    if (!MODULES.includes(p.module as Module)) throw badRequest("Módulo no válido");
    const f = new Fields(await readJson(req));
    const locked = f.bool("locked");
    const visible = f.bool("visible");
    const target = await requireCrewMember(ctx, playerId);
    const [state] = await ctx.q.query(
      `INSERT INTO module_state (session_id, player_id, module, locked, visible, updated_at) VALUES ($1,$2,$3,coalesce($4,FALSE),coalesce($5,TRUE),$6)
       ON CONFLICT (player_id, module) DO UPDATE SET locked = coalesce($4, module_state.locked), visible = coalesce($5, module_state.visible), updated_at = $6
       RETURNING *`,
      [ctx.me.sessionId, playerId, p.module, locked, visible, new Date()],
    );
    const all = await modulesOf(ctx.q, playerId);
    await toPlayerState(ctx, playerId, "MODULES", all);
    await toMaster(ctx, "MODULES", { playerId, modules: all });
    await audit(ctx, "MODULE_UPDATE", `${target.name}/${p.module}`, `locked=${state.locked} visible=${state.visible}`);
    return all;
  });

  /** Variables ocultas (salud, infección, privadas). El jugador solo recibe la lectura biométrica derivada. */
  route("PATCH", "/api/master/players/:playerId/state", MASTER, async (ctx, p, req) => {
    const playerId = uuidParam(p.playerId);
    const f = new Fields(await readJson(req));
    const health = f.int("health", { min: 0, max: 100 });
    const infection = f.int("infection", { min: 0, max: 100 });
    const privateVars = f.str("privateVars", { max: 4000 });
    const fake = f.bool("fakeBiometrics");
    f.check();
    const target = await requireCrewMember(ctx, playerId);
    await stateOf(ctx.q, playerId);
    const [state] = await ctx.q.query(
      `UPDATE player_state SET health = coalesce($2, health), infection = coalesce($3, infection), private_vars = coalesce($4, private_vars),
              fake_biometrics = coalesce($5, fake_biometrics), updated_at = $6 WHERE player_id = $1 RETURNING *`,
      [playerId, health, infection, privateVars, fake, new Date()],
    );
    const dto = stateDto(state);
    await toPlayerState(ctx, playerId, "BIOMETRICS", biometricsDto(state));
    await toMaster(ctx, "PLAYER_STATE", dto);
    await audit(ctx, "STATE_UPDATE", target.name, `health=${state.health} infection=${state.infection}${state.fake_biometrics ? " biometría falsa" : ""}`);
    return dto;
  });

  // ---- canal de notas entre másteres (los jugadores y la pantalla no lo ven)

  const noteDto = (n: Row) => ({ id: String(n.id), author: n.author, text: n.text, createdAt: n.created_at });

  route("GET", "/api/master/notes", MASTER, async (ctx) => {
    const rows = await ctx.q.query(
      `SELECT * FROM (SELECT * FROM master_note WHERE session_id = $1 ORDER BY created_at DESC, id DESC LIMIT 200) t
       ORDER BY created_at, id`,
      [ctx.me.sessionId],
    );
    return rows.map(noteDto);
  });

  route("POST", "/api/master/notes", MASTER, async (ctx, _p, req) => {
    const f = new Fields(await readJson(req));
    const author = f.str("author", { max: 30 });
    const text = f.str("text", { max: 500, required: true });
    f.check();
    if (!text!.trim()) throw badRequest("La nota está vacía");
    const [n] = await ctx.q.query("INSERT INTO master_note (session_id, author, text, created_at) VALUES ($1, $2, $3, $4) RETURNING *", [
      ctx.me.sessionId, author?.trim() ? author.trim().toUpperCase() : "MÁSTER", text!.trim(), new Date(),
    ]);
    const dto = noteDto(n);
    await toMaster(ctx, "MASTER_NOTE", dto);
    return dto;
  }, 201);

  /** Expulsa el dispositivo del jugador: deberá volver a introducir su código. */
  route("POST", "/api/master/players/:playerId/revoke", MASTER, async (ctx, p) => {
    const [player] = await ctx.q.query(
      "UPDATE player SET token_hash = NULL, token_issued_at = NULL, last_seen_at = NULL WHERE id = $1 AND session_id = $2 RETURNING name",
      [uuidParam(p.playerId), ctx.me.sessionId],
    );
    if (!player) throw notFound("Jugador no encontrado");
    await ctx.q.query("DELETE FROM master_token WHERE player_id = $1", [uuidParam(p.playerId)]);
    await audit(ctx, "REVOKE_TOKEN", player.name, null);
  }, 204);

  /**
   * Cambia el código de acceso de un participante (también el del propio máster). Sin código, genera uno.
   * Devuelve el código en claro una única vez; nunca se guarda, tampoco en la auditoría.
   */
  route("POST", "/api/master/players/:playerId/code", MASTER, async (ctx, p, req) => {
    const f = new Fields(await readJson(req, true));
    const requested = f.str("code", { max: 40 });
    f.check();
    const [player] = await ctx.q.query("SELECT * FROM player WHERE id = $1 AND session_id = $2", [uuidParam(p.playerId), ctx.me.sessionId]);
    if (!player) throw notFound("Participante no encontrado");
    const taken = async (code: string) =>
      (await ctx.q.query("SELECT id FROM player WHERE access_code_hash = $1 AND id <> $2", [codeHash(code), player.id])).length > 0;
    let display: string | undefined;
    if (!requested?.trim()) {
      for (let attempt = 0; attempt < 20 && !display; attempt++) {
        const candidate = newAccessCode(codePrefix(player), player.role === "PLAYER" ? 1 : 2);
        if (!(await taken(candidate))) display = candidate;
      }
      if (!display) throw new Error("No se pudo generar un código único");
    } else {
      display = requested.trim().toUpperCase();
      const normalized = normalizeCode(display);
      if (normalized.length < 4 || normalized.length > 30) throw rejected("El código debe tener entre 4 y 30 letras o números");
      if (await taken(display)) throw rejected("Ese código ya lo usa otro participante");
    }
    // los dispositivos ya conectados siguen dentro
    await ctx.q.query("UPDATE player SET access_code_hash = $2 WHERE id = $1", [player.id, codeHash(display)]);
    await audit(ctx, "ACCESS_CODE_CHANGE", player.name, null);
    return { playerId: player.id, name: player.name, code: display };
  });

  /** Cambia el nombre del jugador que lleva un personaje; el personaje se queda como está. */
  route("PATCH", "/api/master/players/:playerId/name", MASTER, async (ctx, p, req) => {
    const f = new Fields(await readJson(req));
    const requested = f.str("name", { max: 40, required: true });
    f.check();
    const [player] = await ctx.q.query("SELECT * FROM player WHERE id = $1 AND session_id = $2", [uuidParam(p.playerId), ctx.me.sessionId]);
    if (!player) throw notFound("Participante no encontrado");
    if (player.role !== "PLAYER") throw rejected("Solo se puede cambiar el nombre de los jugadores");
    const name = requested!.trim().replace(/\s+/g, " ");
    if (!name || name.length > 40) throw rejected("El nombre debe tener entre 1 y 40 caracteres");
    await ctx.q.query("UPDATE player SET name = $2 WHERE id = $1", [player.id, name]);
    await audit(ctx, "PLAYER_RENAME", player.name, name);
    return { playerId: player.id, name };
  });

  // ---- misiones (compartidas, oficiales y secretas; las secretas y las ocultas nunca salen hacia otro jugador)

  route("POST", "/api/master/missions", MASTER, async (ctx, _p, req) => {
    const f = new Fields(await readJson(req));
    const playerId = f.uuid("playerId");
    const code = f.str("code", { max: 40 });
    const kind = f.oneOf("kind", MISSION_KINDS) ?? (playerId == null ? "SHARED" : "OFFICIAL");
    const title = f.str("title", { max: 120, required: true });
    const description = f.str("description", { max: 2000 });
    const status = f.oneOf("status", MISSION_STATUSES) ?? "ACTIVE";
    f.check();
    if (playerId) await requireCrewMember(ctx, playerId);
    const [saved] = await ctx.q.query(
      `INSERT INTO mission (session_id, player_id, code, kind, title, description, status, sort_order, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,(SELECT count(*) FROM mission WHERE session_id = $1) + 1,$8) RETURNING *`,
      [ctx.me.sessionId, playerId, code, kind, title!.trim(), description, status, new Date()],
    );
    await publishMissions(ctx, playerId);
    await audit(ctx, "MISSION_CREATE", saved.title, status);
    return missionDto(saved);
  }, 201);

  route("PATCH", "/api/master/missions/:id", MASTER, async (ctx, p, req) => {
    const f = new Fields(await readJson(req));
    const title = f.str("title", { max: 120 });
    const description = f.str("description", { max: 2000 });
    const status = f.oneOf("status", MISSION_STATUSES);
    f.check();
    const [mission] = await ctx.q.query(
      "UPDATE mission SET title = coalesce($3, title), description = coalesce($4, description), status = coalesce($5, status), updated_at = $6 WHERE id = $1 AND session_id = $2 RETURNING *",
      [idParam(p.id), ctx.me.sessionId, title?.trim() ? title.trim() : null, description, status, new Date()],
    );
    if (!mission) throw notFound("Misión no encontrada");
    await publishMissions(ctx, mission.player_id);
    await audit(ctx, "MISSION_UPDATE", mission.title, `status=${mission.status}`);
    return missionDto(mission);
  });

  route("DELETE", "/api/master/missions/:id", MASTER, async (ctx, p) => {
    const [mission] = await ctx.q.query("DELETE FROM mission WHERE id = $1 AND session_id = $2 RETURNING *", [idParam(p.id), ctx.me.sessionId]);
    if (!mission) throw notFound("Misión no encontrada");
    await publishMissions(ctx, mission.player_id);
    await audit(ctx, "MISSION_DELETE", mission.title, null);
  }, 204);

  // ---- inventario

  route("POST", "/api/master/items", MASTER, async (ctx, _p, req) => {
    const f = new Fields(await readJson(req));
    const playerId = f.uuid("playerId", true);
    const name = f.str("name", { max: 80, required: true });
    const description = f.str("description", { max: 500 });
    const quantity = f.int("quantity", { min: 0, max: 999 });
    const usable = f.bool("usable");
    const consumable = f.bool("consumable");
    f.check();
    await requireCrewMember(ctx, playerId!);
    const [saved] = await ctx.q.query(
      "INSERT INTO inventory_item (session_id, player_id, name, description, quantity, usable, consumable, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *",
      [ctx.me.sessionId, playerId, name!.trim(), description, quantity ?? 1, usable ?? true, consumable ?? false, new Date()],
    );
    await publishItems(ctx, playerId!);
    await audit(ctx, "ITEM_GIVE", saved.name, `x${saved.quantity}`);
    return itemDto(saved);
  }, 201);

  /** playerId permite transferir el objeto a otro jugador. */
  route("PATCH", "/api/master/items/:id", MASTER, async (ctx, p, req) => {
    const f = new Fields(await readJson(req));
    const name = f.str("name", { max: 80 });
    const description = f.str("description", { max: 500 });
    const quantity = f.int("quantity", { min: 0, max: 999 });
    const usable = f.bool("usable");
    const consumable = f.bool("consumable");
    const playerId = f.uuid("playerId");
    f.check();
    const [before] = await ctx.q.query("SELECT player_id FROM inventory_item WHERE id = $1 AND session_id = $2 FOR UPDATE", [idParam(p.id), ctx.me.sessionId]);
    if (!before) throw notFound("Objeto no encontrado");
    if (playerId) await requireCrewMember(ctx, playerId);
    const [item] = await ctx.q.query(
      `UPDATE inventory_item SET name = coalesce($2, name), description = coalesce($3, description), quantity = coalesce($4, quantity),
              usable = coalesce($5, usable), consumable = coalesce($6, consumable), player_id = coalesce($7, player_id), updated_at = $8
       WHERE id = $1 RETURNING *`,
      [idParam(p.id), name?.trim() ? name.trim() : null, description, quantity, usable, consumable, playerId, new Date()],
    );
    const moved = before.player_id !== item.player_id;
    await publishItems(ctx, before.player_id);
    if (moved) await publishItems(ctx, item.player_id);
    await audit(ctx, "ITEM_UPDATE", item.name, `x${item.quantity}${moved ? " transferido" : ""}`);
    return itemDto(item);
  });

  route("DELETE", "/api/master/items/:id", MASTER, async (ctx, p) => {
    const [item] = await ctx.q.query("DELETE FROM inventory_item WHERE id = $1 AND session_id = $2 RETURNING *", [idParam(p.id), ctx.me.sessionId]);
    if (!item) throw notFound("Objeto no encontrado");
    await publishItems(ctx, item.player_id);
    await audit(ctx, "ITEM_REMOVE", item.name, null);
  }, 204);

  // ---- archivos (los ocultos no se envían; los corruptos se envían ya ilegibles en parte)

  route("POST", "/api/master/files", MASTER, async (ctx, _p, req) => {
    const f = new Fields(await readJson(req));
    const playerId = f.uuid("playerId");
    const code = f.str("code", { max: 40 });
    const title = f.str("title", { max: 120, required: true });
    const classification = f.oneOf("classification", FILE_CLASSIFICATIONS) ?? "RESTRICTED";
    const body = f.str("body", { max: 8000 });
    const status = f.oneOf("status", FILE_STATUSES) ?? "HIDDEN";
    f.check();
    if (playerId) await requireCrewMember(ctx, playerId);
    const [saved] = await ctx.q.query(
      `INSERT INTO game_file (session_id, player_id, code, title, classification, body, status, sort_order, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,(SELECT count(*) FROM game_file WHERE session_id = $1) + 1,$8) RETURNING *`,
      [ctx.me.sessionId, playerId, code, title!.trim(), classification, body, status, new Date()],
    );
    await publishFiles(ctx, saved.player_id);
    await audit(ctx, "FILE_CREATE", saved.title, status);
    return fileForMaster(saved);
  }, 201);

  route("PATCH", "/api/master/files/:id", MASTER, async (ctx, p, req) => {
    const f = new Fields(await readJson(req));
    const title = f.str("title", { max: 120 });
    const classification = f.oneOf("classification", FILE_CLASSIFICATIONS);
    const body = f.str("body", { max: 8000 });
    const status = f.oneOf("status", FILE_STATUSES);
    f.check();
    const [file] = await ctx.q.query(
      `UPDATE game_file SET title = coalesce($3, title), classification = coalesce($4, classification), body = coalesce($5, body),
              status = coalesce($6, status), updated_at = $7 WHERE id = $1 AND session_id = $2 RETURNING *`,
      [idParam(p.id), ctx.me.sessionId, title?.trim() ? title.trim() : null, classification, body, status, new Date()],
    );
    if (!file) throw notFound("Archivo no encontrado");
    await publishFiles(ctx, file.player_id);
    await audit(ctx, "FILE_UPDATE", file.title, `status=${file.status}`);
    return fileForMaster(file);
  });

  route("DELETE", "/api/master/files/:id", MASTER, async (ctx, p) => {
    const [file] = await ctx.q.query("DELETE FROM game_file WHERE id = $1 AND session_id = $2 RETURNING *", [idParam(p.id), ctx.me.sessionId]);
    if (!file) throw notFound("Archivo no encontrado");
    await publishFiles(ctx, file.player_id);
    await audit(ctx, "FILE_DELETE", file.title, null);
  }, 204);

  // ---- mapa de la estación (estado de cada sector, común a toda la partida)

  route("PATCH", "/api/master/map/:code", MASTER, async (ctx, p, req) => {
    const f = new Fields(await readJson(req));
    const status = f.oneOf("status", SECTOR_STATUSES);
    const note = f.str("note", { max: 500 });
    f.check();
    const [sector] = await ctx.q.query(
      "UPDATE map_sector SET status = coalesce($3, status), note = coalesce($4, note), updated_at = $5 WHERE session_id = $1 AND code = $2 RETURNING *",
      [ctx.me.sessionId, decodeURIComponent(p.code), status, note, new Date()],
    );
    if (!sector) throw notFound("Sector no encontrado");
    const sectors = await sectorsOf(ctx.q, ctx.me.sessionId);
    const all = sectors.map(sectorForMaster);
    await toSession(ctx, "MAP", sectors.map(sectorForPlayer));
    await toMaster(ctx, "MAP", all);
    await audit(ctx, "MAP_UPDATE", sector.name, `status=${sector.status}`);
    return all;
  });

  // ---- historiales

  route("GET", "/api/master/actions", MASTER, async ({ q, me }) =>
    (await q.query("SELECT * FROM player_action WHERE session_id = $1 ORDER BY created_at DESC, id DESC LIMIT 100", [me.sessionId])).map(actionDto),
  );
  route("GET", "/api/master/audit", MASTER, async ({ q, me }) =>
    (await q.query("SELECT * FROM audit_log WHERE session_id = $1 ORDER BY created_at DESC, id DESC LIMIT 100", [me.sessionId])).map(auditDto),
  );

  // ---- pantalla de mesa (TV). Lectura: TV y máster. Escritura: solo máster.

  /** Todo lo que necesita la TV (o el control de mesa del máster) para pintarse al entrar o al reconectar. */
  route("GET", "/api/display/bootstrap", SCREEN, async (ctx) => {
    const { q, me } = ctx;
    const master = me.role === "MASTER";
    return {
      session: sessionDto(await requireSession(ctx)),
      state: await currentDisplay(q, me.sessionId),
      maps: await mapsOf(q, me.sessionId),
      sectors: (await sectorsOf(q, me.sessionId)).map(master ? sectorForMaster : sectorForPlayer),
      zones: zoneCatalog(master),
      serverTime: new Date(),
    };
  });

  /**
   * Un trozo del mapa (?part=n; por defecto, el primero). La cabecera X-Map-Parts dice cuántos hay.
   * No cambian nunca (un mapa nuevo tiene otro id), así que se pueden cachear.
   */
  route("GET", "/api/display/maps/:id/image", SCREEN, async ({ q, me }, p, _req, url) => {
    const [map] = await q.query("SELECT id, content_type FROM map_image WHERE id = $1 AND session_id = $2 AND complete", [idParam(p.id), me.sessionId]);
    if (!map) throw notFound("Mapa no encontrado");
    const part = /^\d{1,4}$/.test(url.searchParams.get("part") ?? "") ? Number(url.searchParams.get("part")) : 0;
    const [{ n }] = await q.query<{ n: number }>("SELECT count(*)::int AS n FROM map_image_chunk WHERE map_id = $1", [map.id]);
    const [chunk] = await q.query<{ data: Uint8Array }>("SELECT data FROM map_image_chunk WHERE map_id = $1 AND idx = $2", [map.id, part]);
    if (!chunk) throw notFound("Mapa no encontrado");
    return new Response(new Uint8Array(chunk.data), {
      headers: { "Content-Type": map.content_type, "Cache-Control": "private, max-age=604800", "X-Map-Parts": String(n) },
    });
  });

  /** Escenario para la TV (la variante de luz por parámetro). */
  route("GET", "/api/display/zones/:id/image", SCREEN, async (_ctx, p, _req, url) => {
    const id = decodeURIComponent(p.id);
    if (!content.zones.has(id)) throw notFound("Escenario no encontrado");
    const variant = url.searchParams.get("variant")?.trim() || NORMAL;
    if (!zoneVariants.get(id)!.includes(variant)) throw notFound("Variante no encontrada");
    return webp(variant === NORMAL ? `${id}_tv.webp` : `${id}_${variant}_tv.webp`);
  });

  /** Vista de máster del escenario: nombres, pistas y objetos marcados. Nunca llega a la TV. */
  route("GET", "/api/master/zones/:id/image", MASTER, async (_ctx, p) => {
    const id = decodeURIComponent(p.id);
    if (!content.zones.has(id)) throw notFound("Escenario no encontrado");
    return webp(`${id}_master.webp`);
  });

  route("PUT", "/api/master/display", MASTER, async (ctx, _p, req) => saveDisplay(ctx, await readJson(req)));

  /** Reloj de la sesión: {"action": "START" | "PAUSE" | "RESET"}. La hora la pone el servidor. */
  route("POST", "/api/master/display/clock", MASTER, async (ctx, _p, req) => {
    const body = await readJson(req, true);
    const action = typeof body.action === "string" ? body.action.toUpperCase() : "";
    const current = await currentDisplay(ctx.q, ctx.me.sessionId);
    const c = current.clock;
    const now = new Date();
    let next: SessionClock;
    if (action === "START") next = c.runningSince ? c : { elapsedMs: c.elapsedMs, runningSince: now.toISOString() };
    else if (action === "PAUSE") {
      next = c.runningSince ? { elapsedMs: c.elapsedMs + Math.max(0, now.getTime() - Date.parse(c.runningSince)), runningSince: null } : c;
    } else if (action === "RESET") next = STOPPED;
    else throw rejected("Acción de reloj no válida: START, PAUSE o RESET");
    await audit(ctx, "CLOCK", action, null);
    return storeDisplay(ctx, { ...current, clock: next });
  });

  /**
   * Sube un mapa. Cuerpo = bytes (la imagen ya redimensionada en el móvil); ancho y alto los calcula el cliente.
   * Si pesa más de lo que admite una petición, `size` dice el total y el resto llega a PUT .../parts/{n}.
   */
  route("POST", "/api/master/maps", MASTER, async (ctx, _p, req, url) => {
    const type = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const video = VIDEO_TYPES.has(type);
    if (!video && !IMAGE_TYPES.has(type)) throw rejected("Formato no admitido: imágenes JPG, PNG o WEBP; vídeos MP4 o WEBM");
    const data = new Uint8Array(await req.arrayBuffer());
    if (data.length === 0) throw rejected("El archivo está vacío");
    if (data.length > MAX_PART_BYTES) throw rejected("Cada trozo puede pesar 4 MB como máximo");
    const number = (name: string) => (/^\d{1,9}$/.test(url.searchParams.get(name) ?? "") ? Number(url.searchParams.get(name)) : Number.NaN);
    const size = url.searchParams.has("size") ? number("size") : data.length;
    if (Number.isNaN(size) || size < data.length) throw badRequest("size no válido");
    if (size > (video ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) throw rejected(video ? "El vídeo supera 30 MB" : "La imagen supera 8 MB");
    const width = number("width");
    const height = number("height");
    if (Number.isNaN(width) || Number.isNaN(height)) throw badRequest("width y height son obligatorios");
    if (width < 16 || height < 16 || width > 10_000 || height > 10_000) throw rejected("Dimensiones de imagen no válidas");
    // las subidas a medias de hace más de una hora ya no van a terminar
    await ctx.q.query("DELETE FROM map_image WHERE session_id = $1 AND NOT complete AND created_at < $2", [ctx.me.sessionId, new Date(Date.now() - 3_600_000)]);
    const [{ n }] = await ctx.q.query<{ n: number }>("SELECT count(*)::int AS n FROM map_image WHERE session_id = $1", [ctx.me.sessionId]);
    if (n >= 40) throw rejected("Máximo 40 mapas por partida: borra alguno");
    const rawName = url.searchParams.get("name")?.trim();
    const label = rawName ? rawName.slice(0, 80) : "Mapa";
    const complete = size === data.length;
    const [saved] = await ctx.q.query(
      "INSERT INTO map_image (session_id, name, content_type, width, height, size_bytes, complete, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *",
      [ctx.me.sessionId, label, type, width, height, size, complete, new Date()],
    );
    await ctx.q.query("INSERT INTO map_image_chunk (map_id, idx, data) VALUES ($1, 0, $2)", [saved.id, data]);
    if (complete) await mapUploaded(ctx, saved);
    return { ...mapInfo(saved), complete };
  }, 201);

  async function mapUploaded(ctx: Ctx, map: Row) {
    await toDisplay(ctx, "MAPS", await mapsOf(ctx.q, ctx.me.sessionId));
    await audit(ctx, "MAP_UPLOAD", map.name, `${Math.trunc(map.size_bytes / 1024)} KB`);
  }

  /** Siguiente trozo de un mapa a medio subir. Al llegar el último, el mapa aparece en MESA. */
  route("PUT", "/api/master/maps/:id/parts/:idx", MASTER, async (ctx, p, req) => {
    const [map] = await ctx.q.query("SELECT * FROM map_image WHERE id = $1 AND session_id = $2 FOR UPDATE", [idParam(p.id), ctx.me.sessionId]);
    if (!map) throw notFound("Mapa no encontrado");
    if (map.complete) throw rejected("Ese mapa ya está subido");
    const idx = idParam(p.idx);
    const data = new Uint8Array(await req.arrayBuffer());
    if (data.length === 0 || data.length > MAX_PART_BYTES) throw rejected("Cada trozo puede pesar 4 MB como máximo");
    const [{ parts, bytes }] = await ctx.q.query<{ parts: number; bytes: number }>(
      "SELECT count(*)::int AS parts, coalesce(sum(length(data)), 0)::int AS bytes FROM map_image_chunk WHERE map_id = $1",
      [map.id],
    );
    if (idx !== parts) throw rejected(`Se esperaba el trozo ${parts}`);
    if (bytes + data.length > map.size_bytes) throw rejected("El archivo pesa más de lo anunciado");
    await ctx.q.query("INSERT INTO map_image_chunk (map_id, idx, data) VALUES ($1,$2,$3)", [map.id, idx, data]);
    const complete = bytes + data.length === map.size_bytes;
    if (complete) {
      await ctx.q.query("UPDATE map_image SET complete = TRUE WHERE id = $1", [map.id]);
      await mapUploaded(ctx, map);
    }
    return { ...mapInfo(map), complete };
  });

  route("DELETE", "/api/master/maps/:id", MASTER, async (ctx, p) => {
    const id = idParam(p.id);
    // la escena de ese mapa desaparece; si estaba en pantalla, se vuelve al plano de la estación
    const current = await currentDisplay(ctx.q, ctx.me.sessionId);
    const [map] = await ctx.q.query("DELETE FROM map_image WHERE id = $1 AND session_id = $2 RETURNING *", [id, ctx.me.sessionId]);
    if (!map) throw notFound("Mapa no encontrado");
    const key = `MAP:${id}`;
    const scenes = { ...current.scenes };
    delete scenes[key];
    await saveDisplay(ctx, { ...current, scenes, scene: current.scene === key ? "STATION" : current.scene });
    await toDisplay(ctx, "MAPS", await mapsOf(ctx.q, ctx.me.sessionId));
    await audit(ctx, "MAP_DELETE", map.name, null);
  }, 204);

  /**
   * Acceso de la pantalla para abrirla en otra ventana o monitor del ordenador del máster sin teclear el código:
   * se emite un token nuevo para la "pantalla" (la TV que estuviera conectada en otro sitio sale).
   */
  route("POST", "/api/master/display/link", MASTER, async (ctx) => {
    const token = newToken();
    const [display] = await ctx.q.query(
      `UPDATE player SET token_hash = $2, token_issued_at = $3
       WHERE id = (SELECT id FROM player WHERE session_id = $1 AND role = 'DISPLAY' ORDER BY created_at, id LIMIT 1) RETURNING *`,
      [ctx.me.sessionId, sha256Hex(token), new Date()],
    );
    if (!display) throw notFound("La partida no tiene pantalla de mesa");
    await audit(ctx, "DISPLAY_LINK", display.name, null);
    return joinResponse(token, display);
  });

  // ---------------------------------------------------------------- lo que no va en transacción

  /** Entrar con el código personal. Entrar de nuevo con el mismo código rota el token (revoca el anterior). */
  async function join(req: Request, clientIp: string): Promise<Response> {
    const f = new Fields(await readJson(req));
    const raw = f.str("code", { max: 40, required: true });
    f.check();
    await checkJoinRate(clientIp);
    const code = normalizeCode(raw);
    const invalid = new HttpError(401, "INVALID_CODE", "Código de acceso no válido");
    if (!code) throw invalid;
    const token = newToken();
    return db.tx(async (q) => {
      const [found] = await q.query("SELECT * FROM player WHERE access_code_hash = $1", [sha256Hex(code)]);
      if (!found) throw invalid;
      let player = found;
      if (found.role === "MASTER" && found.token_hash) {
        // el máster puede estar en varios dispositivos a la vez (técnico y narrador): el que ya estaba sigue dentro.
        // Los jugadores y la pantalla no: entrar en otro sitio echa al anterior.
        await q.query("INSERT INTO master_token (token_hash, player_id, issued_at) VALUES ($1, $2, $3)", [sha256Hex(token), found.id, new Date()]);
        await q.query(
          `DELETE FROM master_token WHERE player_id = $1 AND token_hash NOT IN (
             SELECT token_hash FROM master_token WHERE player_id = $1 ORDER BY issued_at DESC LIMIT ${MAX_MASTER_DEVICES - 1})`,
          [found.id],
        );
      } else {
        [player] = await q.query("UPDATE player SET token_hash = $2, token_issued_at = $3 WHERE id = $1 RETURNING *", [
          found.id, sha256Hex(token), new Date(),
        ]);
      }
      await q.query("INSERT INTO audit_log (session_id, actor_id, actor_label, action, target, created_at) VALUES ($1,$2,$3,'JOIN',$4,$5)", [
        player.session_id, player.id, player.name, player.role, new Date(),
      ]);
      return json(joinResponse(token, player));
    });
  }

  /**
   * Eventos pendientes para quien pregunta. Sin `after`, devuelve solo el cursor actual (es la "conexión": el cliente
   * recarga su estado por REST y sigue desde ahí). Con `after`, espera hasta que haya algo nuevo o pase el tiempo.
   * Cada consulta cuenta además como señal de vida: de ahí sale quién está conectado.
   */
  async function events(me: Principal, url: URL): Promise<Response> {
    const master = me.role === "MASTER";
    const screen = master || me.role === "DISPLAY";
    const stale = !me.lastSeenAt || Date.now() - me.lastSeenAt.getTime() > holdMs + PRESENCE_GRACE_MS;
    if (stale || Date.now() - me.lastSeenAt!.getTime() > 4_000) {
      await db.query("UPDATE player SET last_seen_at = $2 WHERE id = $1", [me.playerId, new Date()]);
    }
    if (stale) {
      // acaba de aparecer: el máster lo ve en el acto (la desconexión la deduce de `presence`)
      await db.tx(async (q) => {
        const ctx: Ctx = { q, me, locked: false };
        await toMaster(ctx, "PRESENCE", { connected: await connectedIds(q, me.sessionId) });
      });
    }
    const presence = async () => (master ? { presence: await connectedIds(db, me.sessionId) } : {});

    const afterParam = url.searchParams.get("after");
    if (afterParam == null || !/^\d{1,15}$/.test(afterParam)) {
      const [{ cursor }] = await db.query<{ cursor: number }>("SELECT coalesce(max(id), 0) AS cursor FROM event_log WHERE session_id = $1", [me.sessionId]);
      return json({ cursor: Number(cursor), events: [], ...(await presence()) });
    }
    const after = Number(afterParam);
    const deadline = Date.now() + holdMs;
    for (;;) {
      const rows = await db.query(
        `SELECT id, channel, type, payload, created_at FROM event_log
         WHERE session_id = $1 AND id > $2
           AND (channel = 'SESSION' OR (channel = 'MASTER' AND $3) OR (channel = 'DISPLAY' AND $4)
                OR (channel IN ('USER_MESSAGES', 'USER_STATE') AND player_id = $5))
         ORDER BY id LIMIT 200`,
        [me.sessionId, after, master, screen, me.playerId],
      );
      if (rows.length > 0 || Date.now() + POLL_STEP_MS > deadline) {
        // de varios estados seguidos de la mesa (un arrastre) solo interesa el último
        const lastDisplay = rows.findLast((r) => r.channel === "DISPLAY" && r.type === "DISPLAY")?.id;
        return json({
          cursor: rows.length > 0 ? rows[rows.length - 1].id : after,
          events: rows
            .filter((r) => !(r.channel === "DISPLAY" && r.type === "DISPLAY" && r.id !== lastDisplay))
            .map((r) => ({
              destination: destinationOf(r.channel, me.sessionId),
              type: r.type,
              payload: r.payload == null ? null : JSON.parse(r.payload),
              ts: r.created_at,
            })),
          ...(await presence()),
        });
      }
      await sleep(POLL_STEP_MS);
    }
  }

  function requiredRoles(path: string): Role[] | "ANY" {
    if (path.startsWith("/api/master/")) return MASTER;
    if (path.startsWith("/api/display/")) return SCREEN;
    if (path.startsWith("/api/player/")) return PLAYER;
    return "ANY";
  }

  async function handle(req: Request, clientIp: string): Promise<Response> {
    const url = new URL(req.url);
    let path = url.pathname.replace(/^\/\.netlify\/functions\/api(?=\/|$)/, "/api").replace(/\/+$/, "");
    if (path === "/api/api" || path.startsWith("/api/api/")) path = path.slice(4);
    const method = req.method.toUpperCase();
    if (method === "OPTIONS") return new Response(null, { status: 204 });

    await ensureReady();

    if (path === "/api/health" && method === "GET") {
      await db.query("SELECT 1");
      return json({ status: "UP" });
    }
    if (path === "/api/session/join" && method === "POST") return join(req, clientIp);

    const me = await authenticate(req);
    if (!me) return new Response(null, { status: 401, headers: { "Cache-Control": "no-store" } });
    const roles = requiredRoles(path);
    if (roles !== "ANY" && !roles.includes(me.role)) throw forbidden();

    if (path === "/api/events" && method === "GET") return events(me, url);

    for (const r of routes) {
      if (r.method !== method) continue;
      const match = r.pattern.exec(path);
      if (!match) continue;
      if (r.roles !== "ANY" && !r.roles.includes(me.role)) throw forbidden();
      const params: Record<string, string> = {};
      r.keys.forEach((key, i) => (params[key] = match[i + 1]));
      const result = await db.tx((q) => r.handler({ q, me, locked: false }, params, req, url));
      if (result instanceof Response) return result;
      if (r.status === 204 || result === undefined) return new Response(null, { status: 204 });
      return json(result, r.status);
    }
    throw notFound("Ruta no encontrada");
  }

  return async (req, clientIp = "local") => {
    try {
      return await handle(req, clientIp);
    } catch (e) {
      if (e instanceof HttpError) return problem(e);
      console.error("Error interno", e);
      return problem(new HttpError(500, "INTERNAL", "Error interno del servidor"));
    }
  };
}
