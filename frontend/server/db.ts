import pg from "pg";

/**
 * Acceso a PostgreSQL. En Netlify es Netlify DB (Neon) por NETLIFY_DATABASE_URL; en local y en los tests,
 * PGlite (un PostgreSQL embebido, sin Docker; ver db-pglite.ts). El resto del servidor solo ve {@link Db}.
 */
export type Row = Record<string, any>;

export interface Queryable {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface Db extends Queryable {
  /** Ejecuta fn dentro de una transacción: confirma si termina bien y deshace si lanza. */
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Los BIGINT llegan como texto o BigInt según el driver: aquí siempre son number (los ids caben de sobra). */
export function normalize<T extends Row>(rows: Row[]): T[] {
  for (const row of rows) {
    for (const key in row) {
      if (typeof row[key] === "bigint") row[key] = Number(row[key]);
    }
  }
  return rows as T[];
}

/** URL de la base de datos: la de Netlify DB o, fuera de Netlify, DATABASE_URL. */
export function databaseUrl(env: Record<string, string | undefined> = process.env): string | undefined {
  return env.NETLIFY_DATABASE_URL || env.DATABASE_URL || env.NETLIFY_DATABASE_URL_UNPOOLED || undefined;
}

export async function pgDb(connectionString: string): Promise<Db> {
  pg.types.setTypeParser(20, (v: string) => Number(v)); // BIGINT
  // Cada instancia de la función atiende una petición a la vez: con dos conexiones sobra
  const pool = new pg.Pool({ connectionString, max: 2, idleTimeoutMillis: 20_000, connectionTimeoutMillis: 10_000 });
  pool.on("error", (err: Error) => console.error("Conexión de base de datos perdida", err.message));
  return {
    async query<T extends Row>(sql: string, params: unknown[] = []) {
      return normalize<T>((await pool.query(sql, params)).rows);
    },
    async tx<T>(fn: (q: Queryable) => Promise<T>) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const out = await fn({
          async query<R extends Row>(sql: string, params: unknown[] = []) {
            return normalize<R>((await client.query(sql, params)).rows);
          },
        });
        await client.query("COMMIT");
        return out;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}
