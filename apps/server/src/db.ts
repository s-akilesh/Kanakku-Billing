import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SETTINGS, type Settings } from '@kanakku/shared';
import { DATA, UPLOADS, BACKUPS } from './paths';

fs.mkdirSync(UPLOADS, { recursive: true });
fs.mkdirSync(BACKUPS, { recursive: true });

export const db = new DatabaseSync(path.join(DATA, 'billing.db'));
const NOW = `(datetime('now','localtime'))`;
db.exec(`
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS parties(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT, place TEXT,
  role TEXT DEFAULT 'other', notes TEXT, created_at TEXT DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS loads(
  id INTEGER PRIMARY KEY AUTOINCREMENT, load_no TEXT, date TEXT, goods TEXT, quantity REAL, unit TEXT,
  quality TEXT, quality_notes TEXT, from_place TEXT, to_place TEXT, vehicle_no TEXT,
  driver_name TEXT, driver_phone TEXT, status TEXT DEFAULT 'bought', notes TEXT,
  created_at TEXT DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS load_updates(
  id INTEGER PRIMARY KEY AUTOINCREMENT, load_id INTEGER NOT NULL, date TEXT, status TEXT, note TEXT,
  driver_name TEXT, driver_phone TEXT, created_at TEXT DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS entries(
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, type TEXT NOT NULL,
  party_id INTEGER, load_id INTEGER, amount REAL NOT NULL, purpose TEXT, category TEXT,
  returnable INTEGER DEFAULT 0, due_date TEXT, against_type TEXT, against_id INTEGER,
  mode TEXT, notes TEXT, created_at TEXT DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS bills(
  id INTEGER PRIMARY KEY AUTOINCREMENT, bill_no TEXT, date TEXT NOT NULL, party_id INTEGER NOT NULL,
  load_id INTEGER, due_date TEXT, items TEXT, charges TEXT, discount REAL DEFAULT 0,
  total REAL NOT NULL, notes TEXT, created_at TEXT DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS attachments(
  id INTEGER PRIMARY KEY AUTOINCREMENT, owner_type TEXT NOT NULL, owner_id INTEGER NOT NULL,
  file_name TEXT, stored_name TEXT NOT NULL, mime TEXT, size INTEGER, created_at TEXT DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE INDEX IF NOT EXISTS ix_entries_party ON entries(party_id);
CREATE INDEX IF NOT EXISTS ix_entries_load ON entries(load_id);
CREATE INDEX IF NOT EXISTS ix_bills_party ON bills(party_id);
CREATE INDEX IF NOT EXISTS ix_att_owner ON attachments(owner_type, owner_id);
`);
for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)').run(k, v);

type Param = string | number | null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;
export const all = <T = Row>(sql: string, ...p: Param[]) => db.prepare(sql).all(...p) as T[];
export const get = <T = Row>(sql: string, ...p: Param[]) => db.prepare(sql).get(...p) as T | undefined;
export const run = (sql: string, ...p: Param[]) => db.prepare(sql).run(...p);

export function insert(table: string, o: Record<string, Param>) {
  const k = Object.keys(o);
  return Number(run(`INSERT INTO ${table}(${k.join(',')}) VALUES(${k.map(() => '?').join(',')})`, ...k.map(x => o[x])).lastInsertRowid);
}
export function update(table: string, id: number, o: Record<string, Param>) {
  const k = Object.keys(o);
  run(`UPDATE ${table} SET ${k.map(x => x + '=?').join(',')} WHERE id=?`, ...k.map(x => o[x]), id);
}
export function tx<T>(fn: () => T): T {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export const getSetting = (k: keyof Settings) => get<{ value: string }>('SELECT value FROM settings WHERE key=?', k)?.value ?? DEFAULT_SETTINGS[k] ?? '';
export const setSetting = (k: string, v: unknown) =>
  run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v ?? ''));

export class HttpError extends Error {
  constructor(public status: number, msg: string) { super(msg); }
}
export const bad = (msg: string) => new HttpError(400, msg);
export const notFound = () => new HttpError(404, 'Not found');
export const exists = (table: 'parties' | 'loads' | 'bills' | 'entries', id: number | null) =>
  id != null && !!get(`SELECT id FROM ${table} WHERE id=?`, id);
