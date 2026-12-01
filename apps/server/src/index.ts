import fs from 'node:fs';
import { exec } from 'node:child_process';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { ZodError } from 'zod';
import { HttpError } from './db';
import { DATA, WEB_DIST } from './paths';
import parties from './routes/parties';
import entries from './routes/entries';
import loads from './routes/loads';
import bills from './routes/bills';
import misc from './routes/misc';
import purchases from './routes/purchases';
import loans from './routes/loans';
import reports from './routes/reports';

const PORT = Number(process.env.PORT) || 4321;
const HOST = process.env.HOST || '127.0.0.1';

const app = Fastify({ logger: false, bodyLimit: 2 * 1024 * 1024 });

// Accept an empty JSON body (e.g. DELETE sent with a JSON content type).
app.removeContentTypeParser('application/json');
app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
  if (!body) return done(null, {});
  try { done(null, JSON.parse(body as string)); } catch { done(Object.assign(new Error('Bad JSON'), { statusCode: 400 }), undefined); }
});

app.setErrorHandler((err, _req, reply) => {
  if (err instanceof ZodError) return reply.status(400).send({ error: err.issues[0]?.message || 'Invalid input' });
  const status = err instanceof HttpError ? err.status : (err as { statusCode?: number }).statusCode || 500;
  if (status >= 500) console.error(err);
  return reply.status(status).send({ error: status === 413 ? 'File too big (max 20 MB)' : (err as Error).message });
});

await app.register(parties);
await app.register(entries);
await app.register(loads);
await app.register(bills);
await app.register(misc);
await app.register(purchases);
await app.register(loans);
await app.register(reports);

// Built web app (production). In development Vite serves the UI and proxies /api here.
const hasWeb = fs.existsSync(WEB_DIST);
// wildcard routing looks files up per request, so a web rebuild needs no server restart.
if (hasWeb) await app.register(fastifyStatic, { root: WEB_DIST });
app.setNotFoundHandler((req, reply) => {
  if (req.url.startsWith('/api/') || !hasWeb) return reply.status(404).send({ error: 'Not found' });
  return reply.sendFile('index.html');
});

await app.listen({ port: PORT, host: HOST });
const url = `http://localhost:${PORT}`;
console.log(`\n  Kanakku Billing is running:  ${url}\n  Data folder: ${DATA}\n  Keep this window open. Close it to stop.\n`);
if (process.env.OPEN_BROWSER === '1') {
  exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);
}
