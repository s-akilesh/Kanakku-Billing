import { exec } from 'node:child_process';
import { buildApp } from './app';
import { autoBackup } from './backup';
import { DATA } from './paths';

const PORT = Number(process.env.PORT) || 4321;
const HOST = process.env.HOST || '127.0.0.1';

const app = await buildApp();
await app.listen({ port: PORT, host: HOST });

// One automatic backup per day (checked at start and every hour).
const runBackup = () => { try { autoBackup(); } catch (e) { console.error('Automatic backup failed:', e); } };
runBackup();
setInterval(runBackup, 60 * 60 * 1000).unref();

const url = `http://localhost:${PORT}`;
console.log(`\n  Kanakku Billing is running:  ${url}\n  Data folder: ${DATA}\n  Keep this window open. Close it to stop.\n`);
if (process.env.OPEN_BROWSER === '1') {
  exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);
}
