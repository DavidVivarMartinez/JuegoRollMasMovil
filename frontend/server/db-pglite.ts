import { PGlite } from "@electric-sql/pglite";
import { normalize, type Db, type Queryable, type Row } from "./db.ts";

/** PostgreSQL embebido. Sin carpeta, en memoria (tests); con carpeta, los datos se conservan entre arranques. */
export async function pgliteDb(dataDir?: string): Promise<Db> {
  const lite = dataDir ? new PGlite(dataDir) : new PGlite();
  await lite.waitReady;
  return {
    async query<T extends Row>(sql: string, params: unknown[] = []) {
      return normalize<T>((await lite.query<Row>(sql, params as any[])).rows);
    },
    tx<T>(fn: (q: Queryable) => Promise<T>) {
      return lite.transaction(async (t) =>
        fn({
          async query<R extends Row>(sql: string, params: unknown[] = []) {
            return normalize<R>((await t.query<Row>(sql, params as any[])).rows);
          },
        }),
      ) as Promise<T>;
    },
    close: () => lite.close(),
  };
}
