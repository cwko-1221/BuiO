import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const padded = size => Math.ceil(size / 4) * 4;

function chunk(type, bytes, padding) {
  const result = Buffer.alloc(8 + padded(bytes.length), padding);
  result.writeUInt32LE(result.length - 8);
  result.writeUInt32LE(type, 4);
  bytes.copy(result, 8);
  return result;
}

export async function compactModel(source) {
  const header = 12;
  if (source.length < 28 || source.toString('ascii', 0, 4) !== 'glTF' || source.readUInt32LE(4) !== 2 ||
      source.readUInt32LE(8) !== source.length || source.readUInt32LE(header + 4) !== JSON_CHUNK) return;
  const binHeader = header + 8 + source.readUInt32LE(header);
  if (binHeader + 8 > source.length || source.readUInt32LE(binHeader + 4) !== BIN_CHUNK ||
      binHeader + 8 + source.readUInt32LE(binHeader) !== source.length) return;
  const document = JSON.parse(source.toString('utf8', header + 8, binHeader));
  if (document.buffers?.length !== 1 || document.buffers[0].uri || document.extensionsUsed?.includes('EXT_meshopt_compression')) return;
  const views = document.bufferViews ?? [];
  const binary = source.subarray(binHeader + 8);
  if (views.some(view => view.buffer !== 0 || (view.byteOffset ?? 0) + view.byteLength > binary.length)) return;
  // Geometry, animation and references retain their original bytes and indices.
  const contents = views.map(view => binary.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength));
  let changed = false;
  const images = new Map((document.images ?? []).filter(image => Number.isInteger(image.bufferView)).map(image => [image.bufferView, image.mimeType]));
  for (const [index, format] of images) {
    if (!['image/webp', 'image/jpeg', 'image/png'].includes(format)) continue;
    const input = contents[index];
    if (!input) continue;
    const image = sharp(input);
    const { width, height } = await image.metadata();
    if (Math.max(width ?? 0, height ?? 0) <= 384) continue;
    const resized = image.resize({ width: 384, height: 384, fit: 'inside', withoutEnlargement: true });
    if (format === 'image/webp') resized.webp({ quality: 82 });
    else if (format === 'image/jpeg') resized.jpeg({ quality: 83, mozjpeg: true });
    else resized.png();
    const output = await resized.toBuffer();
    if (output.length >= input.length) continue;
    contents[index] = output;
    changed = true;
  }
  if (!changed) return;
  let offset = 0;
  for (const [index, view] of views.entries()) {
    view.byteOffset = offset;
    view.byteLength = contents[index].length;
    offset += padded(view.byteLength);
  }
  document.buffers[0].byteLength = offset;
  const compactBinary = Buffer.alloc(offset);
  views.forEach((view, index) => contents[index].copy(compactBinary, view.byteOffset));
  const chunks = [chunk(JSON_CHUNK, Buffer.from(JSON.stringify(document)), 0x20), chunk(BIN_CHUNK, compactBinary, 0)];
  const result = Buffer.concat([source.subarray(0, header), ...chunks]);
  result.writeUInt32LE(result.length, 8);
  if (result.length < source.length) return result;
}

export function compactCoastModels() {
  return {
    name: 'pet-coast-compact-models',
    apply: 'build',
    async writeBundle(options, bundle) {
      if (!options.dir) return;
      const folder = path.resolve(options.dir, 'assets', 'compact-v1');
      await mkdir(folder, { recursive: true });
      let saved = 0;
      let models = 0;
      for (const asset of Object.values(bundle)) {
        if (asset.type !== 'asset' || !asset.fileName.endsWith('.glb') ||
            !asset.originalFileNames.some(name => /(?:^|\/)coast(?:3d)?\//.test(name.replaceAll('\\', '/')))) continue;
        const bytes = Buffer.from(asset.source);
        const compact = await compactModel(bytes);
        if (!compact) continue;
        await writeFile(path.join(folder, path.basename(asset.fileName)), compact);
        saved += bytes.length - compact.length;
        models++;
      }
      console.info('[moonbay compact models]', { models, savedBytes: saved });
    },
  };
}
