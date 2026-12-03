import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

/**
 * Contenido de la partida (server/data): game-content.yml, seed.yml y las imágenes de los escenarios.
 * Son ficheros que viajan con la función (netlify.toml, included_files), no código.
 */

export interface MissionContent { code: string | null; kind: string; title: string; description: string | null; status: string }
export interface ItemContent { name: string; description: string | null; quantity: number; usable: boolean; consumable: boolean }
export interface FileContent { code: string | null; title: string; classification: string; body: string | null; status: string }
export interface SectorContent { code: string; name: string; status: string; note: string | null; x: number; y: number; links: string | null }
export interface ZoneItemContent extends ItemContent { code: string | null }
export interface ZoneContent { id: string; name: string; group: string | null; variants: string[]; items: ZoneItemContent[] }
export interface CharacterContent { missions: MissionContent[]; items: ItemContent[]; files: FileContent[] }

export interface GameContent {
  sharedMissions: MissionContent[];
  sharedFiles: FileContent[];
  sectors: SectorContent[];
  characters: Record<string, CharacterContent>;
  zones: ZoneContent[];
}

export interface SeedPlayer { name: string; character: string; characterCode: string; code: string; infection: number; health: number }
export interface SeedConfig {
  sessionName: string;
  masterName: string;
  masterCode: string | null;
  displayName: string;
  displayCode: string | null;
  players: SeedPlayer[];
}

export interface Content {
  game: GameContent;
  seed: SeedConfig;
  /** Cambia cuando cambia game-content.yml: decide si hay que realinear el plano al arrancar. */
  hash: string;
  /** Escenarios válidos por id, con sus variantes de luz ("normal" siempre la primera). */
  zones: Map<string, ZoneContent>;
  zoneImage(file: string): Uint8Array | null;
}

export const NORMAL = "normal";

function findDataDir(): string {
  const candidates: string[] = [];
  if (process.env.ECLIPSE_DATA_DIR) candidates.push(process.env.ECLIPSE_DATA_DIR);
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    candidates.push(join(here, "data"), join(here, "..", "server", "data"), join(here, "..", "..", "server", "data"));
  } catch {
    // empaquetado sin import.meta.url: valen las rutas desde el directorio de trabajo
  }
  const cwd = process.cwd();
  candidates.push(join(cwd, "server", "data"), join(cwd, "frontend", "server", "data"));
  if (process.env.LAMBDA_TASK_ROOT) {
    const root = process.env.LAMBDA_TASK_ROOT;
    candidates.push(join(root, "server", "data"), join(root, "frontend", "server", "data"));
  }
  const found = candidates.find((dir) => existsSync(join(dir, "game-content.yml")));
  if (!found) throw new Error(`No se encuentra server/data/game-content.yml (buscado en: ${candidates.join(", ")})`);
  return found;
}

const str = (v: unknown): string | null => (v == null ? null : String(v));
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);

function mission(m: any): MissionContent {
  return { code: str(m.code), kind: m.kind ?? "OFFICIAL", title: String(m.title ?? ""), description: str(m.description), status: m.status ?? "ACTIVE" };
}
function item(i: any): ItemContent {
  return {
    name: String(i.name ?? ""),
    description: str(i.description),
    quantity: i.quantity == null ? 1 : Number(i.quantity),
    usable: i.usable == null ? true : !!i.usable,
    consumable: !!i.consumable,
  };
}
function file(f: any): FileContent {
  return { code: str(f.code), title: String(f.title ?? ""), classification: f.classification ?? "RESTRICTED", body: str(f.body), status: f.status ?? "HIDDEN" };
}

export function parseGame(yamlText: string): GameContent {
  const g = (parse(yamlText) ?? {}).game ?? {};
  const characters: Record<string, CharacterContent> = {};
  for (const [code, c] of Object.entries<any>(g.characters ?? {})) {
    characters[code] = { missions: list(c?.missions).map(mission), items: list(c?.items).map(item), files: list(c?.files).map(file) };
  }
  return {
    sharedMissions: list(g["shared-missions"]).map(mission),
    sharedFiles: list(g["shared-files"]).map(file),
    sectors: list(g.sectors).map((s) => ({
      code: String(s.code),
      name: String(s.name ?? s.code),
      status: s.status ?? "UNKNOWN",
      note: str(s.note),
      x: Number(s.x ?? 0),
      y: Number(s.y ?? 0),
      links: str(s.links),
    })),
    characters,
    zones: list(g.zones).map((z) => ({
      id: String(z.id ?? ""),
      name: String(z.name ?? z.id ?? ""),
      group: str(z.group),
      variants: list(z.variants).map(String),
      items: list(z.items).map((i) => ({ ...item(i), code: str(i.code) })),
    })),
  };
}

export function parseSeed(yamlText: string, env: Record<string, string | undefined> = process.env): SeedConfig {
  const s = parse(yamlText) ?? {};
  return {
    sessionName: s["session-name"] ?? "PROTOCOLO: ECLIPSE",
    masterName: s["master-name"] ?? "Máster",
    masterCode: env.APP_SEED_MASTER_CODE || str(s["master-code"]),
    displayName: s["display-name"] ?? "Pantalla de mesa",
    displayCode: env.APP_SEED_DISPLAY_CODE || str(s["display-code"]),
    players: list(s.players).map((p) => ({
      name: String(p.name),
      character: String(p.character),
      characterCode: String(p["character-code"]),
      code: String(p.code),
      infection: Number(p.infection ?? 0),
      health: Number(p.health ?? 100),
    })),
  };
}

/** Variantes de luz de un escenario, con "normal" siempre la primera. */
export function variantsOf(z: ZoneContent): string[] {
  const out = [NORMAL];
  for (const v of z.variants) if (/^[a-z0-9_]{1,20}$/.test(v) && !out.includes(v)) out.push(v);
  return out;
}

export function buildContent(game: GameContent, seed: SeedConfig, hash: string, zoneImage: Content["zoneImage"]): Content {
  const zones = new Map<string, ZoneContent>();
  for (const z of game.zones) if (/^[a-z0-9_]{1,40}$/.test(z.id)) zones.set(z.id, z);
  return { game, seed, hash, zones, zoneImage };
}

let cached: Content | undefined;

export function loadContent(): Content {
  if (cached) return cached;
  const dir = findDataDir();
  const gameText = readFileSync(join(dir, "game-content.yml"), "utf8");
  const seedText = readFileSync(join(dir, "seed.yml"), "utf8");
  const images = new Map<string, Uint8Array | null>();
  cached = buildContent(
    parseGame(gameText),
    parseSeed(seedText),
    createHash("sha256").update(gameText).digest("hex").slice(0, 32),
    (name) => {
      if (!/^[a-z0-9_]+\.webp$/.test(name)) return null;
      if (!images.has(name)) {
        const path = join(dir, "escenarios", name);
        images.set(name, existsSync(path) ? new Uint8Array(readFileSync(path)) : null);
      }
      return images.get(name) ?? null;
    },
  );
  return cached;
}
