/**
 * Voces grabadas de la partida (frontend/public/audio/<clip>.mp3), sacadas del índice de audios.
 * Un mensaje del banco puede tener una grabación o varias variantes: por apellido (MTZ-2.02_okafor) o por minutos
 * (MTZ-5.02_07). Las de NAVE, ESTACIÓN, RADIO y TABLETA suenan en la TV; las PRIVADAS, en el móvil del destinatario.
 */

export type AudioChannel = "NAVE" | "ESTACION" | "PRIVADO" | "RADIO" | "TABLETA";

export interface ClipInfo {
  seconds: number;
  channel: AudioChannel;
  voice: string;
}

export const CLIPS: Record<string, ClipInfo> = {
  "MTZ-1.01": { seconds: 15.3, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-1.02": { seconds: 12.9, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-1.03": { seconds: 6.9, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-1.04": { seconds: 6.5, channel: "PRIVADO", voice: "MATRIZ" },
  "MTZ-1.05": { seconds: 6.6, channel: "ESTACION", voice: "MATRIZ" },
  "MTZ-1.06": { seconds: 9.9, channel: "ESTACION", voice: "MATRIZ" },
  "MTZ-1.07": { seconds: 7.0, channel: "ESTACION", voice: "MATRIZ" },
  "MTZ-1.08": { seconds: 6.3, channel: "ESTACION", voice: "MATRIZ" },
  "MTZ-1.09": { seconds: 4.2, channel: "PRIVADO", voice: "MATRIZ" },
  "MTZ-1.10": { seconds: 6.1, channel: "ESTACION", voice: "MATRIZ" },
  "MTZ-2.01": { seconds: 7.1, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-2.02_arrieta": { seconds: 5.6, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-2.02_okafor": { seconds: 5.8, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-2.02_calderon": { seconds: 5.6, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-2.02_saavedra": { seconds: 5.8, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-2.03": { seconds: 4.6, channel: "PRIVADO", voice: "MATRIZ" },
  "MTZ-2.04": { seconds: 7.4, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-2.05": { seconds: 7.8, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-2.06": { seconds: 4.7, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-3.01": { seconds: 9.9, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-3.02": { seconds: 5.1, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-3.03": { seconds: 6.7, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-3.04": { seconds: 13.7, channel: "PRIVADO", voice: "MATRIZ" },
  "MTZ-3.05": { seconds: 7.4, channel: "PRIVADO", voice: "MATRIZ" },
  "MTZ-3.06": { seconds: 6.6, channel: "PRIVADO", voice: "MATRIZ" },
  "MTZ-3.07": { seconds: 5.7, channel: "PRIVADO", voice: "MATRIZ" },
  "MTZ-3.08": { seconds: 4.0, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.01": { seconds: 4.9, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.02": { seconds: 6.7, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.03_arrieta": { seconds: 8.3, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.03_okafor": { seconds: 8.2, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.03_calderon": { seconds: 8.1, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.03_saavedra": { seconds: 8.2, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.04_arrieta": { seconds: 8.9, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.04_okafor": { seconds: 8.7, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.04_calderon": { seconds: 8.9, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.04_saavedra": { seconds: 9.1, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.05": { seconds: 3.7, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.05_okafor": { seconds: 3.1, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.05_calderon": { seconds: 3.3, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.05_saavedra": { seconds: 3.5, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.06": { seconds: 6.1, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.07": { seconds: 5.6, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-4.08": { seconds: 5.5, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-5.01": { seconds: 8.2, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-5.02_09": { seconds: 5.2, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-5.02_08": { seconds: 5.1, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-5.02_07": { seconds: 5.1, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-5.02_06": { seconds: 5.0, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-5.02_05": { seconds: 5.2, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-5.02_04": { seconds: 5.1, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-5.02_03": { seconds: 5.0, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-5.02_02": { seconds: 5.1, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-5.02_01": { seconds: 4.9, channel: "NAVE", voice: "MATRIZ" },
  "MTZ-5.03": { seconds: 7.0, channel: "PRIVADO", voice: "MATRIZ" },
  "EPI-04": { seconds: 6.4, channel: "NAVE", voice: "MATRIZ" },
  "DOC-02": { seconds: 21.6, channel: "RADIO", voice: "Mar Saavedra" },
  "DOC-03": { seconds: 30.8, channel: "RADIO", voice: "Mar Saavedra" },
  "DOC-04": { seconds: 20.7, channel: "RADIO", voice: "Érebus" },
  "DOC-12": { seconds: 62.3, channel: "TABLETA", voice: "Mar Saavedra" },
};

/** Apellido sin tildes y en minúsculas, como en el nombre del archivo: «Calderón» → «calderon». */
export function surnameKey(surname: string | null | undefined): string {
  return (surname ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Variantes de un código: las que empiezan por «CÓDIGO_». */
export function variantsOf(code: string): string[] {
  return Object.keys(CLIPS).filter((c) => c.startsWith(`${code}_`));
}

/** ¿Tiene este código alguna grabación (directa o en variantes)? */
export function hasAudio(code: string): boolean {
  return code in CLIPS || variantsOf(code).length > 0;
}

/** ¿Va por apellido? (MTZ-2.02, 4.03, 4.04 y 4.05) */
export function bySurname(code: string): boolean {
  return variantsOf(code).some((c) => /_[a-z]+$/.test(c));
}

/** ¿Va por minutos? (MTZ-5.02) */
export function byMinutes(code: string): boolean {
  return variantsOf(code).some((c) => /_\d+$/.test(c));
}

/**
 * Grabación que toca para un mensaje. En MTZ-4.05 la de Álex es la base («Jefe Arrieta»); las demás llevan apellido.
 * Devuelve null si hace falta elegir apellido o minutos y no se ha elegido, o si no hay grabación.
 */
export function clipFor(code: string, opts: { surname?: string | null; minutes?: number | null } = {}): string | null {
  if (byMinutes(code)) {
    if (!opts.minutes) return null;
    const c = `${code}_${String(opts.minutes).padStart(2, "0")}`;
    return c in CLIPS ? c : null;
  }
  if (bySurname(code)) {
    const key = surnameKey(opts.surname);
    if (!key) return null;
    const c = `${code}_${key}`;
    if (c in CLIPS) return c;
    return code in CLIPS && key === "arrieta" ? code : null;
  }
  return code in CLIPS ? code : null;
}

export function clipUrl(clip: string): string {
  return `/audio/${encodeURIComponent(clip)}.mp3`;
}

/** Minutos que tiene grabados MTZ-5.02, de mayor a menor. */
export function minutesOf(code: string): number[] {
  return variantsOf(code)
    .map((c) => Number(c.split("_")[1]))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => b - a);
}

const MINUTES_WORDS = ["", "un minuto", "dos minutos", "tres minutos", "cuatro minutos", "cinco minutos", "seis minutos", "siete minutos", "ocho minutos", "nueve minutos"];

/** Sustituye [minutos] por los minutos en letra, como en la grabación. */
export function fillMinutes(text: string, minutes: number | null | undefined): string {
  return minutes && MINUTES_WORDS[minutes] ? text.replace(/\[minutos\]/gi, MINUTES_WORDS[minutes]) : text;
}

// ---- reproducir en este dispositivo

// Un solo reproductor para toda la página: en el móvil (Safari sobre todo) un reproductor que ya sonó tras un toque
// puede volver a sonar después sin que haga falta otro toque; uno nuevo, no.
let shared: HTMLAudioElement | null = null;
let unlocked = false;
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

function player(): HTMLAudioElement {
  if (!shared) {
    shared = new Audio();
    shared.preload = "auto";
  }
  return shared;
}

/** Desbloquea el sonido con el primer toque o tecla de la página (llámalo una vez al montar la pantalla). */
export function installAudioUnlock(): () => void {
  const unlock = () => {
    if (unlocked) return;
    const a = player();
    if (a.src && !a.paused) {
      unlocked = true;
      return;
    }
    a.src = SILENCE;
    a.play().then(
      () => {
        unlocked = true;
      },
      () => undefined,
    );
  };
  window.addEventListener("pointerdown", unlock, { capture: true });
  window.addEventListener("keydown", unlock, { capture: true });
  return () => {
    window.removeEventListener("pointerdown", unlock, { capture: true });
    window.removeEventListener("keydown", unlock, { capture: true });
  };
}

/** Para la grabación que esté sonando en este dispositivo. */
export function stopLocal(): void {
  if (shared) shared.pause();
}

/**
 * Reproduce una grabación aquí. Devuelve false si el navegador no deja sonar sin un toque previo
 * (pasa en la TV tras recargar y en algunos móviles): entonces hay que pedir un toque y volver a llamar.
 */
export async function playLocal(clip: string, onEnd?: () => void): Promise<boolean> {
  const a = player();
  a.pause();
  a.src = clipUrl(clip);
  a.onended = () => onEnd?.();
  try {
    await a.play();
    unlocked = true;
    return true;
  } catch {
    return false;
  }
}
