import { clearSession, loadSession, UNAUTHORIZED_EVENT } from "./auth";
import { apiUrl } from "./config";
import type {
  ApiProblem,
  AuditEntry,
  CodeChanged,
  DisplayBootstrap,
  DisplayState,
  FileClassification,
  FileStatus,
  GameFile,
  GameModule,
  Item,
  JoinResponse,
  MapImage,
  Me,
  MasterNote,
  Message,
  MessageType,
  Mission,
  MissionKind,
  MissionStatus,
  ModuleState,
  Overview,
  PlayerAction,
  PlayerState,
  Sector,
  SectorStatus,
  SessionDto,
  SessionStatus,
} from "./types";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | undefined,
    message: string,
    public readonly problem?: ApiProblem,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  return send<T>(method, path, body === undefined ? undefined : JSON.stringify(body), body === undefined ? undefined : "application/json");
}

/** Petición con cuerpo ya preparado (JSON en texto o bytes de una imagen). */
async function send<T>(method: string, path: string, body?: BodyInit, contentType?: string): Promise<T> {
  const session = loadSession();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (contentType) headers["Content-Type"] = contentType;
  if (session) headers.Authorization = `Bearer ${session.token}`;

  const res = await fetch(apiUrl(path), { method, headers, body });

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const problem = (data ?? {}) as ApiProblem;
    if (res.status === 401 && session) {
      // Token revocado o caducado: olvidamos la sesión y la app vuelve a la pantalla de acceso
      clearSession();
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    throw new ApiError(res.status, problem.code, problem.detail ?? `Error ${res.status}`, problem);
  }
  return data as T;
}

/** Descarga autenticada de un binario (imágenes de mapas: un <img> no puede enviar el token). */
export async function fetchBlob(path: string): Promise<Blob> {
  const session = loadSession();
  const res = await fetch(apiUrl(path), { headers: session ? { Authorization: `Bearer ${session.token}` } : {} });
  if (!res.ok) throw new ApiError(res.status, undefined, `Error ${res.status}`);
  return res.blob();
}

/** Descarga de un mapa: llega en uno o varios trozos (la cabecera X-Map-Parts dice cuántos) y aquí se vuelve a unir. */
export async function fetchParts(path: string): Promise<Blob> {
  const session = loadSession();
  const headers: Record<string, string> = session ? { Authorization: `Bearer ${session.token}` } : {};
  const first = await fetch(apiUrl(path), { headers });
  if (!first.ok) throw new ApiError(first.status, undefined, `Error ${first.status}`);
  const type = first.headers.get("Content-Type") ?? "application/octet-stream";
  const total = Number(first.headers.get("X-Map-Parts") ?? "1") || 1;
  const parts: Blob[] = [await first.blob()];
  for (let part = 1; part < total; part++) {
    const res = await fetch(apiUrl(`${path}?part=${part}`), { headers });
    if (!res.ok) throw new ApiError(res.status, undefined, `Error ${res.status}`);
    parts.push(await res.blob());
  }
  return new Blob(parts, { type });
}

/** Una función de Netlify admite pocos MB por petición: los mapas se suben en trozos de este tamaño. */
const UPLOAD_PART_BYTES = 3 * 1024 * 1024;

async function uploadMap(image: Blob, name: string, width: number, height: number): Promise<MapImage> {
  const type = image.type || "image/jpeg";
  const query = `name=${encodeURIComponent(name)}&width=${width}&height=${height}&size=${image.size}`;
  let map = await send<MapImage>("POST", `/api/master/maps?${query}`, image.slice(0, UPLOAD_PART_BYTES), type);
  for (let part = 1; part * UPLOAD_PART_BYTES < image.size; part++) {
    const chunk = image.slice(part * UPLOAD_PART_BYTES, (part + 1) * UPLOAD_PART_BYTES);
    map = await send<MapImage>("PUT", `/api/master/maps/${map.id}/parts/${part}`, chunk, "application/octet-stream");
  }
  return map;
}

export interface MissionInput {
  playerId: string | null;
  code?: string | null;
  kind?: MissionKind;
  title: string;
  description?: string | null;
  status?: MissionStatus;
}

export interface ItemInput {
  playerId: string;
  name: string;
  description?: string | null;
  quantity?: number;
  usable?: boolean;
  consumable?: boolean;
}

export interface FileInput {
  playerId: string | null;
  code?: string | null;
  title: string;
  classification?: FileClassification;
  body?: string | null;
  status?: FileStatus;
}

export const api = {
  join: (code: string) => request<JoinResponse>("POST", "/api/session/join", { code }),
  leave: () => request<void>("POST", "/api/session/leave"),

  me: () => request<Me>("GET", "/api/player/me"),
  myMessages: () => request<Message[]>("GET", "/api/player/messages"),
  markRead: (id: number) => request<Message>("POST", `/api/player/messages/${id}/read`),
  act: (module: GameModule | null, type: string, payload?: string) =>
    request<PlayerAction>("POST", "/api/player/actions", { module, type, payload }),
  reportMission: (id: number) => request<PlayerAction>("POST", `/api/player/missions/${id}/report`),
  useItem: (id: number) => request<Item[]>("POST", `/api/player/items/${id}/use`),
  openFile: (id: number) => request<GameFile>("POST", `/api/player/files/${id}/open`),

  display: {
    bootstrap: () => request<DisplayBootstrap>("GET", "/api/display/bootstrap"),
  },

  master: {
    overview: () => request<Overview>("GET", "/api/master/overview"),
    messages: () => request<Message[]>("GET", "/api/master/messages"),
    /** Canal de notas entre másteres. */
    notes: () => request<MasterNote[]>("GET", "/api/master/notes"),
    sendNote: (author: string, text: string) => request<MasterNote>("POST", "/api/master/notes", { author, text }),
    send: (body: { recipientId: string | null; senderLabel: string; text: string; type: MessageType; audio?: string | null }) =>
      request<Message>("POST", "/api/master/messages", body),
    setModule: (playerId: string, module: GameModule, patch: { locked?: boolean; visible?: boolean }) =>
      request<ModuleState[]>("PATCH", `/api/master/players/${playerId}/modules/${module}`, patch),
    setState: (
      playerId: string,
      patch: { health?: number; infection?: number; privateVars?: string; fakeBiometrics?: boolean },
    ) =>
      request<PlayerState>("PATCH", `/api/master/players/${playerId}/state`, patch),
    revoke: (playerId: string) => request<void>("POST", `/api/master/players/${playerId}/revoke`),
    /** Sin código: el servidor genera uno aleatorio. Devuelve el código en claro (única vez). */
    changeCode: (playerId: string, code?: string) =>
      request<CodeChanged>("POST", `/api/master/players/${playerId}/code`, code ? { code } : {}),
    /** Nombre del jugador que lleva el personaje (el personaje no cambia). */
    renamePlayer: (playerId: string, name: string) =>
      request<{ playerId: string; name: string }>("PATCH", `/api/master/players/${playerId}/name`, { name }),
    setSession: (status: SessionStatus) => request<SessionDto>("PATCH", "/api/master/session", { status }),
    startCountdown: (label: string, seconds: number) =>
      request<SessionDto>("POST", "/api/master/countdown", { label, seconds }),
    clearCountdown: () => request<SessionDto>("DELETE", "/api/master/countdown"),
    actions: () => request<PlayerAction[]>("GET", "/api/master/actions"),
    audit: () => request<AuditEntry[]>("GET", "/api/master/audit"),

    createMission: (body: MissionInput) => request<Mission>("POST", "/api/master/missions", body),
    updateMission: (id: number, patch: { title?: string; description?: string; status?: MissionStatus }) =>
      request<Mission>("PATCH", `/api/master/missions/${id}`, patch),
    deleteMission: (id: number) => request<void>("DELETE", `/api/master/missions/${id}`),

    createItem: (body: ItemInput) => request<Item>("POST", "/api/master/items", body),
    updateItem: (
      id: number,
      patch: { name?: string; description?: string; quantity?: number; usable?: boolean; consumable?: boolean; playerId?: string },
    ) => request<Item>("PATCH", `/api/master/items/${id}`, patch),
    deleteItem: (id: number) => request<void>("DELETE", `/api/master/items/${id}`),

    createFile: (body: FileInput) => request<GameFile>("POST", "/api/master/files", body),
    updateFile: (id: number, patch: { title?: string; classification?: FileClassification; body?: string; status?: FileStatus }) =>
      request<GameFile>("PATCH", `/api/master/files/${id}`, patch),
    deleteFile: (id: number) => request<void>("DELETE", `/api/master/files/${id}`),

    saveDisplay: (state: DisplayState) => request<DisplayState>("PUT", "/api/master/display", state),
    /** Reloj de la sesión (hora ficticia de la TV): lo arranca, lo para o lo pone a cero el servidor. */
    displayClock: (action: "START" | "PAUSE" | "RESET") =>
      request<DisplayState>("POST", "/api/master/display/clock", { action }),
    /** Deja la partida como nueva (contenido del YAML, sin mensajes ni estados); todas las pantallas recargan. */
    resetSession: () => request<void>("POST", "/api/master/session/reset"),
    /** Acceso de la pantalla de mesa para abrirla en otra ventana o monitor (desconecta la TV que hubiera). */
    displayLink: () => request<JoinResponse>("POST", "/api/master/display/link"),
    uploadMap,
    deleteMap: (id: number) => request<void>("DELETE", `/api/master/maps/${id}`),

    updateSector: (code: string, patch: { status?: SectorStatus; note?: string }) =>
      request<Sector[]>("PATCH", `/api/master/map/${code}`, patch),
  },
};
