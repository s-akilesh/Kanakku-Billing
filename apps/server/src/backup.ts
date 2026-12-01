import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { today } from '@kanakku/shared';
import { bad, db, DB_FILE, openDb } from './db';
import { BACKUPS } from './paths';

const KEEP_AUTO = 14;
export const BACKUP_NAME = /^(auto|manual|before-restore)-[\d-]+\.db$/;

const stamp = () => new Date().toLocaleString('sv-SE').replace(/[: ]/g, '-').slice(0, 16); // 2026-12-01-21-30

/** Copy the live database to a backup file (consistent even while in use). */
export function backupTo(name: string) {
  const file = path.join(BACKUPS, name);
  fs.rmSync(file, { force: true });
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  return file;
}
export const backupNow = (kind: 'manual' | 'before-restore' = 'manual') => backupTo(`${kind}-${stamp()}.db`);

/** One automatic backup per day; keep the newest 14. */
export function autoBackup() {
  const name = `auto-${today()}.db`;
  if (!fs.existsSync(path.join(BACKUPS, name))) backupTo(name);
  const autos = fs.readdirSync(BACKUPS).filter(f => /^auto-.*\.db$/.test(f)).sort().reverse();
  for (const old of autos.slice(KEEP_AUTO)) fs.rmSync(path.join(BACKUPS, old), { force: true });
}

export function listBackups() {
  return fs.readdirSync(BACKUPS).filter(f => BACKUP_NAME.test(f)).map(name => {
    const st = fs.statSync(path.join(BACKUPS, name));
    return { name, size: st.size, created: st.mtime.toISOString(), kind: name.split('-')[0] === 'before' ? 'before-restore' : name.split('-')[0] };
  }).sort((a, b) => b.created.localeCompare(a.created));
}

/** Check a file really is a Kanakku database before using it. */
function validate(file: string) {
  const head = Buffer.alloc(16);
  const fd = fs.openSync(file, 'r');
  fs.readSync(fd, head, 0, 16, 0);
  fs.closeSync(fd);
  if (head.toString('latin1') !== 'SQLite format 3\0') throw bad('This is not a Kanakku backup file');
  const test = new DatabaseSync(file, { readOnly: true });
  try {
    const tables = new Set((test.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all() as { name: string }[]).map(t => t.name));
    for (const need of ['parties', 'entries', 'bills', 'settings']) if (!tables.has(need)) throw bad('This backup is missing data (not a Kanakku backup)');
  } finally { test.close(); }
}

/** Replace the live database with a backup. A safety copy of the current data is taken first. */
export function restoreFrom(file: string) {
  validate(file);
  const safety = backupNow('before-restore');
  db.close();
  try {
    for (const ext of ['-wal', '-shm']) fs.rmSync(DB_FILE + ext, { force: true });
    fs.copyFileSync(file, DB_FILE);
    openDb();
  } catch (e) {
    // Put the safety copy back so the shop is never left without data.
    fs.copyFileSync(safety, DB_FILE);
    openDb();
    throw e;
  }
  return path.basename(safety);
}
