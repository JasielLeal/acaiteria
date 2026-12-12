import "server-only";
import { Pool, types, type PoolClient } from "pg";

// numeric e bigint chegam como texto por padrão; aqui os valores cabem com folga em number.
types.setTypeParser(types.builtins.NUMERIC, Number);
types.setTypeParser(types.builtins.INT8, Number);

const globalForPool = globalThis as unknown as { pool?: Pool };

export function pool() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não configurada");
  return (globalForPool.pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 60_000 }));
}

export const query = async <T>(text: string, values?: unknown[]) => (await pool().query(text, values)).rows as T[];

/** Tudo dentro de `work` é salvo junto, ou nada é salvo. */
export async function transaction<T>(work: (db: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
