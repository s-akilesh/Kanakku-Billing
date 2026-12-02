import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SETTINGS, DOC_TYPES, defaultSimpleConfig, type Settings } from '@kanakku/shared';
import { DATA, UPLOADS, BACKUPS } from './paths';

fs.mkdirSync(UPLOADS, { recursive: true });
fs.mkdirSync(BACKUPS, { recursive: true });

export const DB_FILE = path.join(DATA, 'billing.db');
const NOW = `(datetime('now','localtime'))`;

/** The open database. `let` so a restore can close it and open the restored file. */
export let db: DatabaseSync;

/** Create missing tables / columns. Safe to run on every start and after a restore. */
function migrate() {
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
CREATE TABLE IF NOT EXISTS purchases(
  id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_no TEXT, date TEXT NOT NULL, party_id INTEGER NOT NULL,
  load_id INTEGER, due_date TEXT, items TEXT, deductions TEXT, gross REAL NOT NULL, total REAL NOT NULL,
  notes TEXT, created_at TEXT DEFAULT ${NOW});
CREATE INDEX IF NOT EXISTS ix_purchases_party ON purchases(party_id);
CREATE INDEX IF NOT EXISTS ix_purchases_load ON purchases(load_id);
CREATE TABLE IF NOT EXISTS loans(
  id INTEGER PRIMARY KEY AUTOINCREMENT, loan_no TEXT, party_id INTEGER NOT NULL, kind TEXT NOT NULL,
  principal REAL NOT NULL, interest_rate REAL DEFAULT 0, rate_period TEXT DEFAULT 'month', date TEXT NOT NULL,
  due_date TEXT, load_id INTEGER, notes TEXT, status TEXT DEFAULT 'open', created_at TEXT DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS cash_counts(
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, counted REAL NOT NULL, note TEXT, created_at TEXT DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS rates(
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, item TEXT NOT NULL, market TEXT, min_rate REAL, max_rate REAL,
  rate REAL NOT NULL, unit TEXT, notes TEXT, created_at TEXT DEFAULT ${NOW});
CREATE INDEX IF NOT EXISTS ix_rates_item ON rates(item, market, date);
CREATE TABLE IF NOT EXISTS loan_payments(
  id INTEGER PRIMARY KEY AUTOINCREMENT, loan_id INTEGER NOT NULL, date TEXT NOT NULL, amount REAL NOT NULL,
  mode TEXT, notes TEXT, created_at TEXT DEFAULT ${NOW});
-- One loan can pay for several loads; interest is shared by amount.
CREATE TABLE IF NOT EXISTS loan_loads(
  loan_id INTEGER NOT NULL, load_id INTEGER NOT NULL, amount REAL NOT NULL, PRIMARY KEY(loan_id, load_id));
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, pin_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'staff',
  active INTEGER DEFAULT 1, failed INTEGER DEFAULT 0, locked_until TEXT, created_at TEXT DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at TEXT DEFAULT ${NOW}, last_seen TEXT DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS activity(
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT DEFAULT ${NOW}, user_id INTEGER, user_name TEXT, action TEXT NOT NULL,
  entity TEXT, entity_id INTEGER, path TEXT, detail TEXT);
CREATE INDEX IF NOT EXISTS ix_activity_at ON activity(at);
CREATE TABLE IF NOT EXISTS print_templates(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, doc_type TEXT NOT NULL, mode TEXT NOT NULL DEFAULT 'simple',
  paper TEXT NOT NULL DEFAULT 'A4', config TEXT, html TEXT, css TEXT, is_default INTEGER DEFAULT 0,
  created_at TEXT DEFAULT ${NOW}, updated_at TEXT DEFAULT ${NOW});
`);
addColumn('bills', 'written_off', 'REAL DEFAULT 0');
addColumn('bills', 'write_off_note', 'TEXT');
addColumn('loads', 'settled_at', 'TEXT');
addColumn('loads', 'settlement', 'TEXT');
// Entries created automatically for another record (e.g. advance adjusted in purchase P-3 → 'purchase:3').
addColumn('entries', 'link', 'TEXT');
addColumn('loans', 'mode', 'TEXT'); // how the loan money came in (cash / bank)
// One vehicle can carry several goods; each goods line may be weighed package by package.
db.exec(`
CREATE TABLE IF NOT EXISTS load_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT, load_id INTEGER NOT NULL, name TEXT NOT NULL, unit TEXT DEFAULT 'kg',
  quality TEXT, quality_notes TEXT, quantity REAL, sort INTEGER DEFAULT 0, created_at TEXT DEFAULT ${NOW});
CREATE INDEX IF NOT EXISTS ix_load_items_load ON load_items(load_id);
CREATE TABLE IF NOT EXISTS load_packages(
  id INTEGER PRIMARY KEY AUTOINCREMENT, load_id INTEGER NOT NULL, item_id INTEGER NOT NULL, seq INTEGER NOT NULL,
  name TEXT, weight REAL NOT NULL, created_at TEXT DEFAULT ${NOW});
CREATE INDEX IF NOT EXISTS ix_load_packages_item ON load_packages(item_id, seq);
CREATE INDEX IF NOT EXISTS ix_load_packages_load ON load_packages(load_id);
`);
addColumn('loads', 'sent_date', 'TEXT');
addColumn('loads', 'loaded_time', 'TEXT');
addColumn('loads', 'sent_time', 'TEXT');
addColumn('loads', 'expected_date', 'TEXT');
addColumn('loads', 'received_date', 'TEXT');
addColumn('load_updates', 'amount', 'REAL');
// Older loads had one goods name on the load itself: give each a goods line once.
db.exec(`INSERT INTO load_items(load_id, name, unit, quality, quality_notes, quantity)
  SELECT id, goods, COALESCE(unit,'kg'), quality, quality_notes, quantity FROM loads
  WHERE goods IS NOT NULL AND id NOT IN (SELECT load_id FROM load_items)`);
// Older loans linked to a single load: copy that link into loan_loads once.
db.exec(`INSERT OR IGNORE INTO loan_loads(loan_id, load_id, amount)
  SELECT id, load_id, principal FROM loans WHERE load_id IS NOT NULL AND id NOT IN (SELECT loan_id FROM loan_loads)`);
for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)').run(k, v);
// Starter print designs: one standard A4 design per document, plus a thermal-roll bill.
if (!(db.prepare('SELECT COUNT(*) AS n FROM print_templates').get() as { n: number }).n) {
  const add = db.prepare(`INSERT INTO print_templates(name, doc_type, mode, paper, config, html, css, is_default) VALUES(?,?,'simple',?,?,'','',?)`);
  for (const d of DOC_TYPES) add.run('Standard A4', d, 'A4', JSON.stringify(defaultSimpleConfig(d, 'A4')), 1);
  add.run('Thermal 80 mm', 'sale_bill', 'thermal80', JSON.stringify(defaultSimpleConfig('sale_bill', 'thermal80')), 0);
}
}

// Add columns to tables created by older versions.
function addColumn(table: string, column: string, def: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some(c => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
}

export function openDb() {
  db = new DatabaseSync(DB_FILE);
  migrate();
}
openDb();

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
export const exists = (table: 'parties' | 'loads' | 'bills' | 'entries' | 'purchases' | 'loans' | 'users', id: number | null) =>
  id != null && !!get(`SELECT id FROM ${table} WHERE id=?`, id);
