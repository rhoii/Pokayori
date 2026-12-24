import { Pool } from 'pg';
import type { ProgressDocument, ProgressSnapshot } from './progressSnapshot';

const globalDb = globalThis as typeof globalThis & { pokayoriProgressPool?: Pool; pokayoriProgressReady?: Promise<void> };

export function progressDatabaseUrl() {
  return process.env.POKAYORI_DATABASE_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL;
}

async function database() {
  const connectionString = progressDatabaseUrl();
  if (!connectionString) throw new Error('Progress storage is not configured');
  const pool = globalDb.pokayoriProgressPool ??= new Pool({ connectionString, max: 2, idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 5000, allowExitOnIdle: true });
  globalDb.pokayoriProgressReady ??= pool.query(`CREATE TABLE IF NOT EXISTS pokayori_progress (
    device_hash text PRIMARY KEY, version bigint NOT NULL DEFAULT 0,
    data jsonb NOT NULL DEFAULT '{}'::jsonb, updated_at timestamptz NOT NULL DEFAULT now()
  )`).then(() => undefined).catch(error => { globalDb.pokayoriProgressReady = undefined; throw error; });
  await globalDb.pokayoriProgressReady;
  return pool;
}

export async function readDeviceProgress(hash: string): Promise<ProgressDocument> {
  const pool = await database();
  const result = await pool.query('SELECT version, data FROM pokayori_progress WHERE device_hash = $1', [hash]);
  return result.rows[0] ? { version: Number(result.rows[0].version), data: result.rows[0].data } : { version: 0, data: {} };
}

export async function writeDeviceProgress(hash: string, expected: number, data: ProgressSnapshot) {
  const pool = await database();
  await pool.query('INSERT INTO pokayori_progress (device_hash) VALUES ($1) ON CONFLICT DO NOTHING', [hash]);
  const result = await pool.query(`UPDATE pokayori_progress SET data = $1::jsonb, version = version + 1,
    updated_at = now() WHERE device_hash = $2 AND version = $3 RETURNING version, data`, [JSON.stringify(data), hash, expected]);
  return result.rows[0] ? { version: Number(result.rows[0].version), data: result.rows[0].data } as ProgressDocument : null;
}
