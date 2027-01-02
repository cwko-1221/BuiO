import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve('pokemon-rpg-app/art-sources/overhaul/pokemon-video');
const jobs = [
  ['lapras-batch3-retry.original.mp4', 'https://a.lovart.ai/artifacts/generator/g5hcMn44Yx2qMbIS.mp4'],
  ['gyarados-batch4.original.mp4', 'https://a.lovart.ai/artifacts/generator/U9TCYa7G1UIGuOrX.mp4'],
  ['gardevoir-batch4.original.mp4', 'https://a.lovart.ai/artifacts/generator/NA4QM64mExDXENHM.mp4'],
  ['dragonite-batch4.original.mp4', 'https://a.lovart.ai/artifacts/generator/zidrjyLvhQ3Ps2GW.mp4'],
  ['mewtwo-batch4.original.mp4', 'https://a.lovart.ai/artifacts/generator/lVEchwoHbM1J16jo.mp4']
];
await fs.mkdir(root, { recursive: true });
await Promise.all(jobs.map(async ([filename, url]) => {
  const target = path.join(root, filename);
  try { const stat = await fs.stat(target); if (stat.size > 100_000) return; } catch {}
  const response = await fetch(url);
  assert(response.ok, `${filename}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert(bytes.length > 100_000, `${filename}: suspiciously small (${bytes.length} bytes)`);
  await fs.writeFile(`${target}.download`, bytes);
  await fs.rename(`${target}.download`, target);
  console.log(`${filename} ${bytes.length}`);
}));
