import { useEffect, useRef, useState } from "react";
import { loadSession } from "./auth";
import type { ServerEvent } from "./types";

export type ConnectionStatus = "connecting" | "connected" | "disconnected";

export interface RealtimeOptions {
  token: string | null;
  /** Canales de los que se quieren eventos (los nombres de siempre: /user/queue/..., /topic/session/...). */
  destinations: string[];
  onEvent: (destination: string, event: ServerEvent) => void;
  /** Se llama tras cada conexión (incluidas reconexiones): el momento de resincronizar por REST. */
  onConnected?: () => void;
  /** El servidor rechazó el token: hay que volver a entrar con el código. */
  onAuthError?: () => void;
}

interface EventsResponse {
  cursor: number;
  events: (ServerEvent & { destination: string })[];
  /** solo para el máster: quién tiene el terminal abierto ahora mismo */
  presence?: string[];
}

/** Si el servidor contesta enseguida sin novedades (no retiene la petición), se espera esto antes de volver a preguntar. */
const IDLE_WAIT_MS = 1_500;
const RETRY_MS = 2_500;
const REQUEST_TIMEOUT_MS = 35_000;
/** Tras tanto tiempo sin hablar con el servidor (móvil bloqueado, sin red) se empieza de cero y se recarga el estado. */
const STALE_AFTER_MS = 45_000;

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      window.clearTimeout(timer);
      resolve();
    });
  });

/**
 * Tiempo real sin WebSocket (Netlify no los admite): se pregunta a GET /api/events, que retiene la petición hasta
 * que hay algo nuevo, y al recibir respuesta se vuelve a preguntar. Los callbacks se guardan en refs para que
 * cambiarlos no reinicie el ciclo; solo el token o la lista de canales lo reinician.
 * Al volver del bloqueo del móvil (o recuperar la red) se reanuda al momento.
 */
export function useRealtime(options: RealtimeOptions): ConnectionStatus {
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const onEventRef = useRef(options.onEvent);
  const onConnectedRef = useRef(options.onConnected);
  const onAuthErrorRef = useRef(options.onAuthError);
  onEventRef.current = options.onEvent;
  onConnectedRef.current = options.onConnected;
  onAuthErrorRef.current = options.onAuthError;

  const destinationsKey = options.destinations.join("|");
  const { token } = options;

  useEffect(() => {
    if (!token) {
      setStatus("disconnected");
      return;
    }
    const destinations = destinationsKey.split("|").filter(Boolean);
    const masterTopic = destinations.find((d) => d.endsWith("/master"));
    const stop = new AbortController();
    /** interrumpe la espera o la petición en curso para volver a preguntar ya */
    let wake = new AbortController();
    let cursor: number | null = null;
    let lastContact = 0;
    let presence = "";

    const fetchEvents = async (): Promise<EventsResponse | "unauthorized"> => {
      const abort = new AbortController();
      const onAbort = () => abort.abort();
      stop.signal.addEventListener("abort", onAbort);
      wake.signal.addEventListener("abort", onAbort);
      const timer = window.setTimeout(onAbort, REQUEST_TIMEOUT_MS);
      try {
        // el token vigente: el máster puede haber entrado de nuevo en otra pestaña
        const current = loadSession()?.token ?? token;
        const res = await fetch(cursor == null ? "/api/events" : `/api/events?after=${cursor}`, {
          headers: { Authorization: `Bearer ${current}`, Accept: "application/json" },
          cache: "no-store",
          signal: abort.signal,
        });
        if (res.status === 401) return "unauthorized";
        if (!res.ok) throw new Error(`Error ${res.status}`);
        return (await res.json()) as EventsResponse;
      } finally {
        window.clearTimeout(timer);
        stop.signal.removeEventListener("abort", onAbort);
        wake.signal.removeEventListener("abort", onAbort);
      }
    };

    const dispatch = (destination: string, event: ServerEvent) => {
      try {
        onEventRef.current(destination, event);
      } catch (err) {
        console.error("Evento no válido", err);
      }
    };

    const loop = async () => {
      setStatus("connecting");
      while (!stop.signal.aborted) {
        if (cursor != null && Date.now() - lastContact > STALE_AFTER_MS) {
          cursor = null;
          setStatus("connecting");
        }
        const started = Date.now();
        try {
          const data = await fetchEvents();
          if (stop.signal.aborted) return;
          if (data === "unauthorized") {
            setStatus("disconnected");
            onAuthErrorRef.current?.();
            return;
          }
          lastContact = Date.now();
          const fresh = cursor == null;
          cursor = data.cursor;
          if (fresh) {
            setStatus("connected");
            onConnectedRef.current?.();
          }
          for (const event of data.events) {
            if (destinations.includes(event.destination)) dispatch(event.destination, event);
          }
          if (masterTopic && data.presence) {
            const key = [...data.presence].sort().join(",");
            if (key !== presence) {
              presence = key;
              dispatch(masterTopic, { type: "PRESENCE", payload: { connected: data.presence }, ts: new Date().toISOString() });
            }
          }
          if (!fresh && data.events.length === 0 && Date.now() - started < 1_000) await sleep(IDLE_WAIT_MS, wake.signal);
        } catch {
          if (stop.signal.aborted) return;
          if (!wake.signal.aborted) {
            setStatus((prev) => (prev === "connected" ? "disconnected" : prev));
            await sleep(RETRY_MS, wake.signal);
          }
        }
        if (wake.signal.aborted) wake = new AbortController();
      }
    };

    const nudge = () => {
      if (document.visibilityState === "visible") wake.abort();
    };
    document.addEventListener("visibilitychange", nudge);
    window.addEventListener("online", nudge);
    window.addEventListener("pageshow", nudge);

    void loop();
    return () => {
      document.removeEventListener("visibilitychange", nudge);
      window.removeEventListener("online", nudge);
      window.removeEventListener("pageshow", nudge);
      stop.abort();
    };
  }, [token, destinationsKey]);

  return status;
}
