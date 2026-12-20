// node pack.mjs <blender out dir> [name ...]: the realms' packer, writing to the Snow Kingdom's own folder.
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const realms = path.resolve(import.meta.dirname, '../realms/pack.mjs'), here = path.resolve(import.meta.dirname, '../realms/.pack-snow.mjs');
await writeFile(here, (await readFile(realms, 'utf8')).replace('coast3d/realms/models', 'coast3d/snow/models'));
try { await import(pathToFileURL(here)); } finally { await rm(here, { force: true }); }
