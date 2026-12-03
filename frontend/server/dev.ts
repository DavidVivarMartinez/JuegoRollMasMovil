import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { loadContent } from "./content.ts";
import { databaseUrl, pgDb } from "./db.ts";
import { pgliteDb } from "./db-pglite.ts";

/**
 * API en local (npm run api): la misma aplicación que corre en Netlify, en el puerto 8090, al que Vite reenvía /api.
 * Sin DATABASE_URL usa un PostgreSQL embebido que guarda los datos en frontend/.data (no hace falta Docker).
 */
const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 8090);
const url = databaseUrl();
const dataDir = join(here, "..", ".data", "pg");
if (!url) mkdirSync(dataDir, { recursive: true });
const db = url ? await pgDb(url) : await pgliteDb(dataDir);
const content = loadContent();
const app = createApp({ db, content, holdMs: process.env.EVENTS_HOLD_MS ? Number(process.env.EVENTS_HOLD_MS) : undefined });

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(key, value);
  }
  const method = req.method ?? "GET";
  const request = new Request(`http://${req.headers.host ?? "localhost"}${req.url}`, {
    method,
    headers,
    body: method === "GET" || method === "HEAD" ? undefined : Buffer.concat(chunks),
  });
  const response = await app(request, req.socket.remoteAddress ?? "local");
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, () => {
  const seed = content.seed;
  console.log(`API en http://localhost:${port} · base de datos: ${url ? "PostgreSQL (DATABASE_URL)" : `embebida en ${dataDir}`}`);
  console.log("Códigos de acceso de ejemplo (los de server/data/seed.yml, si no se han cambiado desde el panel):");
  console.log(`  ${"MÁSTER".padEnd(28)} ${seed.masterCode}`);
  for (const p of seed.players) console.log(`  ${`${p.name} (${p.character})`.padEnd(28)} ${p.code}`);
  if (seed.displayCode) console.log(`  ${"PANTALLA (TV)".padEnd(28)} ${seed.displayCode}`);
});
