import { promises as fs } from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { getCurrentMonthKey } from './date-utils';
import { generateMonthlyRoster } from './scheduler';
import { createSeedData } from './seed-data';
import type { WorkspaceData } from './types';

let pool: Pool | null = null;
let memoryFallback: WorkspaceData | null = null;

function getPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.DATABASE_URL.includes('localhost') ||
        process.env.DATABASE_URL.includes('127.0.0.1')
          ? undefined
          : { rejectUnauthorized: false },
    });
  }
  return pool;
}

function createInitialWorkspace(): WorkspaceData {
  const monthKey = getCurrentMonthKey();
  const seed = createSeedData(monthKey);
  const initialRoster = generateMonthlyRoster(seed, monthKey);
  seed.rosters[monthKey] = initialRoster;
  return seed;
}

function getLocalStorePath(): string {
  return path.join(process.cwd(), 'data', 'roster-store.json');
}

function getTmpStorePath(): string {
  return path.join('/tmp', 'smart-roster-store.json');
}

async function readLocalStore(): Promise<WorkspaceData> {
  const candidates = [getLocalStorePath(), getTmpStorePath()];
  for (const filePath of candidates) {
    try {
      const raw = await fs.readFile(/*turbopackIgnore: true*/ filePath, 'utf-8');
      return JSON.parse(raw) as WorkspaceData;
    } catch {
      // try next path
    }
  }
  if (memoryFallback) return memoryFallback;

  const initial = createInitialWorkspace();
  await writeLocalStore(initial);
  return initial;
}

async function writeLocalStore(data: WorkspaceData): Promise<void> {
  memoryFallback = data;
  const serialized = JSON.stringify(data, null, 2);
  for (const filePath of [getLocalStorePath(), getTmpStorePath()]) {
    try {
      await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(filePath), { recursive: true });
      await fs.writeFile(/*turbopackIgnore: true*/ filePath, serialized, 'utf-8');
      return;
    } catch {
      // fallback to /tmp if workspace dir is read-only
    }
  }
}

export async function getWorkspaceData(): Promise<WorkspaceData> {
  const pgPool = getPool();
  if (pgPool) {
    try {
      await pgPool.query(`
        CREATE TABLE IF NOT EXISTS roster_workspace (
          id TEXT PRIMARY KEY,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      const res = await pgPool.query<{ payload: WorkspaceData }>(
        `SELECT payload FROM roster_workspace WHERE id = 'default' LIMIT 1`
      );
      if (res.rows.length > 0) {
        return res.rows[0].payload;
      }
      const initial = createInitialWorkspace();
      await pgPool.query(
        `INSERT INTO roster_workspace (id, payload) VALUES ('default', $1::jsonb)
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [JSON.stringify(initial)]
      );
      return initial;
    } catch (err) {
      console.error('Postgres store error, falling back to local store:', err);
    }
  }
  return readLocalStore();
}

export async function saveWorkspaceData(data: WorkspaceData): Promise<WorkspaceData> {
  const pgPool = getPool();
  if (pgPool) {
    try {
      await pgPool.query(`
        CREATE TABLE IF NOT EXISTS roster_workspace (
          id TEXT PRIMARY KEY,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await pgPool.query(
        `INSERT INTO roster_workspace (id, payload) VALUES ('default', $1::jsonb)
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [JSON.stringify(data)]
      );
      return data;
    } catch (err) {
      console.error('Postgres save error, falling back to local store:', err);
    }
  }
  await writeLocalStore(data);
  return data;
}

export async function resetWorkspaceData(): Promise<WorkspaceData> {
  const fresh = createInitialWorkspace();
  return saveWorkspaceData(fresh);
}
