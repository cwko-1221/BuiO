import sharp from 'sharp';

const [masterPath, layerPath, outputPath] = process.argv.slice(2);
if (!masterPath || !layerPath || !outputPath) throw new Error('usage: node compose_master_with_layer_exact.mjs <master> <layer> <output>');
const [master, layer] = await Promise.all([
  sharp(masterPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
  sharp(layerPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
]);
if (master.info.width !== layer.info.width || master.info.height !== layer.info.height) throw new Error('master/layer dimensions differ');
const out = Buffer.alloc(master.data.length);
for (let i = 0; i < out.length; i += 4) {
  const sa = layer.data[i + 3] / 255;
  const da = master.data[i + 3] / 255;
  if (sa <= 0) {
    out[i] = master.data[i]; out[i + 1] = master.data[i + 1]; out[i + 2] = master.data[i + 2]; out[i + 3] = master.data[i + 3];
    continue;
  }
  const oa = sa + da * (1 - sa);
  for (let channel = 0; channel < 3; channel += 1) {
    out[i + channel] = oa > 0 ? Math.round((layer.data[i + channel] * sa + master.data[i + channel] * da * (1 - sa)) / oa) : 0;
  }
  out[i + 3] = Math.round(oa * 255);
}
await sharp(out, { raw: { width: master.info.width, height: master.info.height, channels: 4 } }).png({ compressionLevel: 9 }).toFile(outputPath);
console.log(JSON.stringify({ master: masterPath, layer: layerPath, output: outputPath, dimensions: `${master.info.width}x${master.info.height}` }));
