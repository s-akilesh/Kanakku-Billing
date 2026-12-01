import path from 'node:path';
import { fileURLToPath } from 'node:url';

// This file runs from apps/server/src (dev) or apps/server/dist (built): the repo root is three levels up.
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../../..');
export const DATA = process.env.BILLING_DATA ? path.resolve(process.env.BILLING_DATA) : path.join(ROOT, 'data');
export const UPLOADS = path.join(DATA, 'uploads');
export const BACKUPS = path.join(DATA, 'backups');
export const WEB_DIST = path.join(ROOT, 'apps', 'web', 'dist');
