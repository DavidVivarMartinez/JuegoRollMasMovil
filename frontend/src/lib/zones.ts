import { useEffect, useState } from "react";
import { fetchBlob } from "./api";
import type { SessionClock } from "./types";

/** Nombre de cada variante de luz en los botones del máster. */
export const VARIANT_LABEL: Record<string, string> = {
  normal: "NORMAL",
  apagon: "APAGÓN",
  huida: "HUIDA",
  emergencia: "EMERGENCIA",
  despues: "DESPUÉS",
};

export function zoneIdOf(sceneKey: string): string | null {
  return sceneKey.startsWith("ZONE:") ? sceneKey.slice(5) || null : null;
}

/** Todas las imágenes de escenario son de 1920×1080. */
export const ZONE_ASPECT = 16 / 9;

/**
 * Imágenes de escenario: la de TV (con su variante de luz) y la vista de máster, que solo puede pedir el máster.
 * Se descargan con el token y se guardan como URL de objeto, una vez por pestaña.
 */
const cache = new Map<string, Promise<string>>();

function zonePath(id: string, variant: string, master: boolean): string {
  const zone = encodeURIComponent(id);
  return master
    ? `/api/master/zones/${zone}/image`
    : `/api/display/zones/${zone}/image?variant=${encodeURIComponent(variant || "normal")}`;
}

export function zoneImageUrl(id: string, variant: string, master = false): Promise<string> {
  const path = zonePath(id, variant, master);
  let url = cache.get(path);
  if (!url) {
    url = fetchBlob(path).then((blob) => URL.createObjectURL(blob));
    url.catch(() => cache.delete(path));
    cache.set(path, url);
  }
  return url;
}

export function useZoneImage(id: string | null, variant: string, master = false): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (id == null) return;
    let cancelled = false;
    zoneImageUrl(id, variant, master)
      .then((u) => {
        if (!cancelled) setUrl(u);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [id, variant, master]);
  return url;
}

// ---------------------------------------------------------------- reloj de la sesión

/** Milisegundos de juego: lo acumulado más lo que lleva corriendo (con la hora del servidor). */
export function clockElapsedMs(clock: SessionClock | null | undefined, nowServerMs: number): number {
  if (!clock) return 0;
  const running = clock.runningSince ? Math.max(0, nowServerMs - Date.parse(clock.runningSince)) : 0;
  return Math.max(0, clock.elapsedMs + running);
}

export function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Hora actual que se refresca cada {@code everyMs}. */
export function useNow(everyMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(t);
  }, [everyMs]);
  return now;
}
