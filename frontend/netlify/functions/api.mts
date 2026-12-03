import { createApp } from "../../server/app.ts";
import { loadContent } from "../../server/content.ts";
import { databaseUrl, pgDb } from "../../server/db.ts";

/**
 * Toda la API (/api/*) en una función de Netlify. netlify.toml le reenvía /api/* y le adjunta server/data.
 * La base de datos es Netlify DB: la variable NETLIFY_DATABASE_URL la pone Netlify al activarla.
 */
let app: Promise<(req: Request, clientIp?: string) => Promise<Response>> | undefined;

function start() {
  const url = databaseUrl();
  if (!url) throw new Error("Falta NETLIFY_DATABASE_URL: activa Netlify DB en el sitio (o define DATABASE_URL)");
  return pgDb(url).then((db) => createApp({ db, content: loadContent(), holdMs: holdMs() }));
}

/** EVENTS_HOLD_MS: cuánto espera /api/events sin novedades. 0 = respuesta inmediata (más peticiones, menos tiempo de función). */
function holdMs(): number | undefined {
  const raw = process.env.EVENTS_HOLD_MS;
  return raw != null && /^\d+$/.test(raw) ? Number(raw) : undefined;
}

export default async (req: Request, context?: { ip?: string }): Promise<Response> => {
  try {
    app ??= start();
    const handler = await app;
    return await handler(req, context?.ip ?? req.headers.get("x-nf-client-connection-ip") ?? "desconocido");
  } catch (e) {
    app = undefined;
    console.error("La API no ha podido arrancar", e);
    // el motivo, sin datos sensibles, para poder diagnosticarlo desde /api/health
    const message = e instanceof Error ? e.message : String(e);
    const code = !databaseUrl() ? "NO_DATABASE" : message.includes("server/data") ? "NO_DATA_FILES" : "UNAVAILABLE";
    const detail =
      code === "NO_DATABASE"
        ? "Falta NETLIFY_DATABASE_URL: activa Netlify DB en el sitio y vuelve a publicar"
        : code === "NO_DATA_FILES"
          ? "La función no encuentra server/data (included_files en netlify.toml)"
          : "El servidor no está disponible";
    return new Response(JSON.stringify({ type: "about:blank", title: "Service Unavailable", status: 503, code, detail }), {
      status: 503,
      headers: { "Content-Type": "application/problem+json" },
    });
  }
};
