// The trial uses the second, test-only Cloudflare account and never the live site's.
import fs from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { root } from './school.mjs';
const file = path.join(root, '.env'), keys = fs.existsSync(file) ? parseEnv(fs.readFileSync(file, 'utf8')) : {};
delete process.env.CLOUDFLARE_API_KEY; delete process.env.CLOUDFLARE_ACCOUNT_ID;
if (keys.CLOUDFLARE_ACCOUNT_ID2 && keys.CLOUDFLARE_AI_TOKEN2) Object.assign(process.env, { CLOUDFLARE_API_KEY: keys.CLOUDFLARE_AI_TOKEN2, CLOUDFLARE_ACCOUNT_ID: keys.CLOUDFLARE_ACCOUNT_ID2 });
export const ready = Boolean(process.env.CLOUDFLARE_API_KEY);
