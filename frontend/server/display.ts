import { NORMAL } from "./content.ts";

/**
 * Pantalla de mesa (TV). El máster envía el estado completo y el servidor lo acota, lo guarda y lo reenvía.
 * Coordenadas de fichas en [0,1] relativas a la escena; la niebla es una rejilla cols×rows de '0' (oculto) y '1' (visible).
 */
export interface Token { id: string; label: string; color: string; x: number; y: number; visible: boolean; playerId: string | null }
export interface Fog { enabled: boolean; cols: number; rows: number; revealed: string }
/** tokenScale: tamaño de las fichas en esta escena respecto al de serie del mapa (1 = el de serie); null, el de serie */
export interface SceneState { tokens: Token[]; fog: Fog; tokenScale: number | null }
export interface Overlay { type: string; title: string | null; text: string | null }
/** Tiempo de juego: elapsedMs acumulado más lo que lleva corriendo desde runningSince, si corre. */
export interface SessionClock { elapsedMs: number; runningSince: string | null }
export interface DisplayState {
  rev: string | null;
  /** "NONE", "STATION", "MAP:<id>" o "ZONE:<id>" */
  scene: string;
  scenes: Record<string, SceneState>;
  overlay: Overlay;
  glitch: boolean;
  showCountdown: boolean;
  variant: string;
  /** solo lo cambia el servidor */
  clock: SessionClock;
  /** última voz que el máster ha mandado a la TV; suena cuando cambia el nonce */
  audio: AudioCue | null;
}

/** clip: nombre del audio (frontend/public/audio/<clip>.mp3); nonce: cambia en cada orden de reproducir. */
export interface AudioCue { clip: string; nonce: number }
/** Nombre de un audio: letras, números, punto, guion y guion bajo (MTZ-2.02_okafor, DOC-12...). */
export const AUDIO_CLIP = /^[A-Za-z0-9._-]{1,48}$/;

function sanitizeAudio(a: any): AudioCue | null {
  if (!a || typeof a !== "object" || typeof a.clip !== "string" || !AUDIO_CLIP.test(a.clip)) return null;
  const nonce = typeof a.nonce === "number" && Number.isFinite(a.nonce) ? Math.trunc(a.nonce) : 0;
  return nonce > 0 ? { clip: a.clip, nonce } : null;
}

export const STOPPED: SessionClock = { elapsedMs: 0, runningSince: null };
const OVERLAYS = new Set(["NONE", "BLACKOUT", "ALERT", "MESSAGE"]);
const COLOR = /^#[0-9a-fA-F]{6}$/;
const MAX_SCENES = 60;
const MAX_TOKENS = 40;
/** Tamaño de las fichas de una escena respecto al de serie: de la mitad a dos veces y media. */
const MIN_TOKEN_SCALE = 0.5;
const MAX_TOKEN_SCALE = 2.5;

function truncate(v: unknown, max: number): string | null {
  if (v == null) return null;
  const s = String(v);
  return s.length <= max ? s : s.slice(0, max);
}

function clamp01(v: unknown): number {
  const n = typeof v === "number" ? v : Number.NaN;
  if (Number.isNaN(n)) return 0.5;
  return Math.max(0, Math.min(1, n));
}

function int(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : fallback;
}

function validScene(key: unknown, mapIds: Set<number>, zoneVariants: Map<string, string[]>): key is string {
  if (typeof key !== "string") return false;
  if (key === "NONE" || key === "STATION") return true;
  if (key.startsWith("ZONE:")) return zoneVariants.has(key.slice(5));
  if (key.startsWith("MAP:")) return /^\d{1,15}$/.test(key.slice(4)) && mapIds.has(Number(key.slice(4)));
  return false;
}

function sanitizeScene(scene: any): SceneState {
  const tokens: Token[] = [];
  if (scene && Array.isArray(scene.tokens)) {
    for (const t of scene.tokens) {
      if (!t || typeof t.id !== "string" || !t.id.trim() || tokens.length >= MAX_TOKENS) continue;
      tokens.push({
        id: truncate(t.id, 40)!,
        label: truncate(t.label == null ? "?" : t.label, 24)!,
        color: typeof t.color === "string" && COLOR.test(t.color) ? t.color : "#ff4d4d",
        x: clamp01(t.x),
        y: clamp01(t.y),
        visible: !!t.visible,
        playerId: truncate(t.playerId, 40),
      });
    }
  }
  const f = scene?.fog ?? null;
  const cols = f == null ? 12 : Math.max(2, Math.min(40, int(f.cols, 0)));
  const rows = f == null ? 12 : Math.max(1, Math.min(40, int(f.rows, 0)));
  const raw = typeof f?.revealed === "string" ? f.revealed : "";
  let revealed = "";
  for (let i = 0; i < cols * rows; i++) revealed += raw[i] === "1" ? "1" : "0";
  const rawScale = scene?.tokenScale;
  const tokenScale =
    typeof rawScale === "number" && Number.isFinite(rawScale) ? Math.max(MIN_TOKEN_SCALE, Math.min(MAX_TOKEN_SCALE, rawScale)) : null;
  return { tokens, fog: { enabled: !!f?.enabled, cols, rows, revealed }, tokenScale };
}

/** Acota y corrige el estado: nunca rechaza, para que un fallo menor del cliente no deje la TV sin actualizar. */
export function sanitize(s: any, mapIds: Set<number>, zoneVariants: Map<string, string[]>): DisplayState {
  if (s == null || typeof s !== "object") {
    return { rev: "server", scene: "STATION", scenes: {}, overlay: { type: "NONE", title: null, text: null }, glitch: false, showCountdown: true, variant: NORMAL, clock: STOPPED, audio: null };
  }
  const scenes: Record<string, SceneState> = {};
  let count = 0;
  if (s.scenes && typeof s.scenes === "object") {
    for (const [key, value] of Object.entries(s.scenes)) {
      if (count >= MAX_SCENES) break;
      if (validScene(key, mapIds, zoneVariants) && key !== "NONE") {
        scenes[key] = sanitizeScene(value);
        count++;
      }
    }
  }
  const scene = validScene(s.scene, mapIds, zoneVariants) ? s.scene : "STATION";
  // la variante solo vale si el escenario en pantalla la tiene; si no, la luz normal
  const variants = scene.startsWith("ZONE:") ? zoneVariants.get(scene.slice(5)) : undefined;
  const variant = variants && typeof s.variant === "string" && variants.includes(s.variant) ? s.variant : NORMAL;
  const o = s.overlay;
  const overlay: Overlay =
    !o || typeof o.type !== "string" || !OVERLAYS.has(o.type)
      ? { type: "NONE", title: null, text: null }
      : { type: o.type, title: truncate(o.title, 120), text: truncate(o.text, 1000) };
  return { rev: truncate(s.rev, 60), scene, scenes, overlay, glitch: !!s.glitch, showCountdown: !!s.showCountdown, variant, clock: STOPPED, audio: sanitizeAudio(s.audio) };
}

/** El reloj guardado; admite también el formato numérico (segundos) con el que lo escribía el backend anterior. */
export function cleanClock(c: any): SessionClock {
  if (!c || typeof c !== "object") return STOPPED;
  const elapsedMs = Math.max(0, typeof c.elapsedMs === "number" && Number.isFinite(c.elapsedMs) ? Math.trunc(c.elapsedMs) : 0);
  let runningSince: string | null = null;
  if (typeof c.runningSince === "string" && !Number.isNaN(Date.parse(c.runningSince))) runningSince = new Date(c.runningSince).toISOString();
  else if (typeof c.runningSince === "number" && Number.isFinite(c.runningSince)) runningSince = new Date(c.runningSince * 1000).toISOString();
  return { elapsedMs, runningSince };
}

export function colorFor(characterCode: string | null): string {
  switch (characterCode) {
    case "ENGINEER": return "#ffb347";
    case "MEDIC": return "#39ff8a";
    case "SECURITY": return "#4d8bff";
    case "SCIENTIST": return "#c77dff";
    default: return "#e0e0e0";
  }
}

/** Plano de la estación con las fichas de los jugadores fuera de escena (el máster las mete), sin niebla ni efectos. */
export function defaultState(crew: { id: string; name: string; character_code: string | null }[]): DisplayState {
  const tokens: Token[] = crew.map((p, index) => ({
    id: `p-${p.id}`,
    label: p.name,
    color: colorFor(p.character_code),
    x: 0.05 + index * 0.065,
    y: 0.64,
    visible: false,
    playerId: p.id,
  }));
  return {
    rev: "server",
    scene: "STATION",
    scenes: { STATION: { tokens, fog: { enabled: false, cols: 12, rows: 12, revealed: "0".repeat(144) }, tokenScale: null } },
    overlay: { type: "NONE", title: null, text: null },
    glitch: false,
    showCountdown: true,
    variant: NORMAL,
    clock: STOPPED,
    audio: null,
  };
}
