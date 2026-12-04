import { randomUUID } from "node:crypto";
import type { Content } from "./content.ts";
import type { Db, Queryable } from "./db.ts";
import { codeHash } from "./security.ts";

export const MODULES = ["COMMS", "MISSIONS", "INVENTORY", "FILES", "MAP", "BIOMETRICS"] as const;

const clamp = (v: number) => Math.max(0, Math.min(100, Math.trunc(v)));

async function crewOf(q: Queryable, sessionId: string) {
  return q.query<{ id: string; name: string; character_code: string | null }>(
    "SELECT id, name, character_code FROM player WHERE session_id = $1 AND role = 'PLAYER' ORDER BY created_at, id",
    [sessionId],
  );
}

/** Carga misiones, archivos, sectores y el contenido de cada personaje desde game-content.yml. */
async function seedContent(q: Queryable, content: Content, sessionId: string): Promise<void> {
  const now = new Date();
  const game = content.game;
  let missionOrder = 0;
  let fileOrder = 0;
  let sectorOrder = 0;
  const addMission = (playerId: string | null, m: (typeof game.sharedMissions)[number], kind: string) =>
    q.query(
      "INSERT INTO mission (session_id, player_id, code, kind, title, description, status, sort_order, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [sessionId, playerId, m.code, kind, m.title, m.description, m.status, ++missionOrder, now],
    );
  const addFile = (playerId: string | null, f: (typeof game.sharedFiles)[number]) =>
    q.query(
      "INSERT INTO game_file (session_id, player_id, code, title, classification, body, status, sort_order, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [sessionId, playerId, f.code, f.title, f.classification, f.body, f.status, ++fileOrder, now],
    );

  for (const m of game.sharedMissions) await addMission(null, m, "SHARED");
  for (const f of game.sharedFiles) await addFile(null, f);
  for (const s of game.sectors) {
    await q.query(
      "INSERT INTO map_sector (session_id, code, name, status, note, x, y, links, sort_order, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
      [sessionId, s.code, s.name, s.status, s.note, s.x, s.y, s.links, ++sectorOrder, now],
    );
  }
  for (const p of await crewOf(q, sessionId)) {
    const c = p.character_code == null ? undefined : game.characters[p.character_code];
    if (!c) {
      console.warn(`Sin contenido para el personaje '${p.character_code}' de ${p.name}`);
      continue;
    }
    for (const m of c.missions) await addMission(p.id, m, m.kind);
    for (const i of c.items) {
      await q.query(
        "INSERT INTO inventory_item (session_id, player_id, name, description, quantity, usable, consumable, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
        [sessionId, p.id, i.name, i.description, Math.max(0, i.quantity), i.usable, i.consumable, now],
      );
    }
    for (const f of c.files) await addFile(p.id, f);
  }
}

/** Alinea posición, nombre y enlaces de los sectores existentes con el YAML; crea los que falten y quita los que sobran. */
async function syncLayout(q: Queryable, content: Content, sessionId: string): Promise<void> {
  const sectors = content.game.sectors;
  const existing = await q.query<{ id: number; code: string }>("SELECT id, code FROM map_sector WHERE session_id = $1", [sessionId]);
  const wanted = new Set(sectors.map((s) => s.code));
  for (const row of existing) {
    if (!wanted.has(row.code)) await q.query("DELETE FROM map_sector WHERE id = $1", [row.id]);
  }
  const have = new Set(existing.filter((r) => wanted.has(r.code)).map((r) => r.code));
  let order = have.size;
  for (const s of sectors) {
    if (have.has(s.code)) {
      await q.query("UPDATE map_sector SET name = $3, x = $4, y = $5, links = $6 WHERE session_id = $1 AND code = $2", [
        sessionId, s.code, s.name, s.x, s.y, s.links,
      ]);
    } else {
      await q.query(
        "INSERT INTO map_sector (session_id, code, name, status, note, x, y, links, sort_order, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [sessionId, s.code, s.name, s.status, s.note, s.x, s.y, s.links, ++order, new Date()],
      );
    }
  }
}

async function seedIfEmpty(q: Queryable, content: Content, sessionId: string): Promise<void> {
  const [{ n }] = await q.query<{ n: number }>(
    `SELECT (SELECT count(*) FROM mission WHERE session_id = $1)::int + (SELECT count(*) FROM game_file WHERE session_id = $1)::int
          + (SELECT count(*) FROM map_sector WHERE session_id = $1)::int AS n`,
    [sessionId],
  );
  if (n > 0) await syncLayout(q, content, sessionId);
  else await seedContent(q, content, sessionId);
}

/**
 * Deja la partida como nueva: personajes y estados de seed.yml, contenido de game-content.yml y nada de lo jugado
 * (mensajes, registro de acciones, pantalla de la TV, módulos bloqueados, cuenta atrás). Conserva los participantes,
 * sus códigos de acceso y los mapas subidos.
 */
export async function resetGame(q: Queryable, content: Content, sessionId: string): Promise<void> {
  const now = new Date();
  for (const p of await crewOf(q, sessionId)) {
    const sp = content.seed.players.find((x) => x.characterCode === p.character_code);
    if (!sp) continue;
    await q.query("UPDATE player SET character_name = $2 WHERE id = $1", [p.id, sp.character]);
    await q.query("UPDATE player_state SET health = $2, infection = $3, fake_biometrics = FALSE, updated_at = $4 WHERE player_id = $1", [
      p.id, clamp(sp.health), clamp(sp.infection), now,
    ]);
  }
  await q.query("DELETE FROM message WHERE session_id = $1", [sessionId]);
  await q.query("DELETE FROM master_note WHERE session_id = $1", [sessionId]);
  await q.query("DELETE FROM player_action WHERE session_id = $1", [sessionId]);
  await q.query("DELETE FROM display_state WHERE session_id = $1", [sessionId]);
  await q.query("UPDATE module_state SET locked = FALSE, visible = TRUE, updated_at = $2 WHERE session_id = $1", [sessionId, now]);
  await q.query("UPDATE game_session SET countdown_label = NULL, countdown_ends_at = NULL, status = 'LOBBY' WHERE id = $1", [sessionId]);
  for (const table of ["mission", "inventory_item", "game_file", "map_sector"]) {
    await q.query(`DELETE FROM ${table} WHERE session_id = $1`, [sessionId]);
  }
  await seedContent(q, content, sessionId);
}

/** Crea el participante "pantalla de mesa" si la partida no tiene ninguno (también en partidas ya existentes). */
async function ensureDisplay(q: Queryable, content: Content, sessionId: string): Promise<void> {
  const seed = content.seed;
  if (!seed.displayCode?.trim()) return;
  const [existing] = await q.query("SELECT id FROM player WHERE session_id = $1 AND role = 'DISPLAY' LIMIT 1", [sessionId]);
  if (existing) return;
  const hash = codeHash(seed.displayCode);
  const [taken] = await q.query("SELECT id FROM player WHERE access_code_hash = $1", [hash]);
  if (taken) {
    console.warn("No se crea la pantalla de mesa: su código ya lo usa otro participante");
    return;
  }
  await q.query("INSERT INTO player (id, session_id, role, name, access_code_hash, created_at) VALUES ($1,$2,'DISPLAY',$3,$4,$5)", [
    randomUUID(), sessionId, seed.displayName, hash, new Date(),
  ]);
}

/**
 * Crea la partida de seed.yml si la base de datos está vacía y carga el contenido de game-content.yml si todavía
 * no lo tiene. En una base de datos ya preparada con este mismo contenido cuesta una sola consulta.
 */
export async function ensureSeed(db: Db, content: Content): Promise<void> {
  const [meta] = await db.query<{ value: string }>("SELECT value FROM app_meta WHERE key = 'content_hash'");
  if (meta?.value === content.hash) return;
  await db.tx(async (q) => {
    await q.query("SELECT pg_advisory_xact_lock(7741002)");
    const seed = content.seed;
    let [session] = await q.query<{ id: string }>("SELECT id FROM game_session ORDER BY created_at LIMIT 1");
    if (!session) {
      if (!seed.masterCode?.trim() || seed.players.length === 0) {
        console.warn("seed.yml sin master-code o sin jugadores: no se crea ninguna partida");
        return;
      }
      const now = new Date();
      session = { id: randomUUID() };
      await q.query("INSERT INTO game_session (id, name, status, created_at) VALUES ($1,$2,'LOBBY',$3)", [session.id, seed.sessionName, now]);
      await q.query("INSERT INTO player (id, session_id, role, name, access_code_hash, created_at) VALUES ($1,$2,'MASTER',$3,$4,$5)", [
        randomUUID(), session.id, seed.masterName, codeHash(seed.masterCode), now,
      ]);
      let order = 0;
      for (const sp of seed.players) {
        const id = randomUUID();
        // created_at marca el orden de la tripulación: un milisegundo más por jugador
        const createdAt = new Date(now.getTime() + ++order);
        await q.query(
          "INSERT INTO player (id, session_id, role, name, character_name, character_code, access_code_hash, created_at) VALUES ($1,$2,'PLAYER',$3,$4,$5,$6,$7)",
          [id, session.id, sp.name, sp.character, sp.characterCode, codeHash(sp.code), createdAt],
        );
        await q.query("INSERT INTO player_state (player_id, health, infection, private_vars, updated_at) VALUES ($1,$2,$3,'{}',$4)", [
          id, clamp(sp.health), clamp(sp.infection), now,
        ]);
        for (const module of MODULES) {
          await q.query("INSERT INTO module_state (session_id, player_id, module, locked, visible, updated_at) VALUES ($1,$2,$3,FALSE,TRUE,$4)", [
            session.id, id, module, now,
          ]);
        }
      }
      console.info(`Partida '${seed.sessionName}' creada con ${seed.players.length} jugadores`);
    }
    await seedIfEmpty(q, content, session.id);
    await ensureDisplay(q, content, session.id);
    await q.query(
      "INSERT INTO app_meta (key, value) VALUES ('content_hash', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
      [content.hash],
    );
  });
}
