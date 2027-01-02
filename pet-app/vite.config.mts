import { existsSync, writeFileSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { bakeFloor } from './src/coast3d/realms/seabed';
import { join, resolve } from 'node:path';
import { brotliCompress, brotliCompressSync, constants as zlibConstants } from 'node:zlib';
import { promisify } from 'node:util';
import { defineConfig, type Plugin } from 'vite';
import { ASSETS } from './src/coast3d/assets';
import { compactCoastModels } from './lib/compact-coast-models.mjs';
import { withoutBrandedPets } from './lib/branded-pets-build.mjs';

function compactSeabed(): Plugin {
  let source:Uint8Array, fileName:string;
  return {
    name:'moonbay-compact-seabed',
    apply:'build',
    config(){
      source=bakeFloor();
      fileName='assets/seabed-'+createHash('sha256').update(source).digest('hex').slice(0,16)+'.bin';
      return {define:{__MOONBAY_FLOOR__:JSON.stringify(fileName)}};
    },
    buildStart(){this.emitFile({type:'asset',fileName,source});},
  };
}

function requireMoonbayModels(): Plugin {
  return {
    name: 'moonbay-3d-final-models',
    apply: 'build',
    configResolved(config) {
      if (config.env.VITE_COAST3D_RELEASE !== '1') return;
      const missing = Object.keys(ASSETS).filter(id => !existsSync(join(config.root,'src/coast3d/models',id+'.glb')));
      if (missing.length) throw Error('Moonbay 3D release requires approved GLBs: '+missing.join(', '));
    },
  };
}

function precompressRapierWasm(): Plugin {
  return {
    name: 'pet-rapier-wasm-brotli',
    apply: 'build',
    writeBundle(outputOptions, bundle) {
      if (!outputOptions.dir) return;
      for (const output of Object.values(bundle)) {
        if (output.type !== 'asset' || !/rapier_wasm3d_bg.*\.wasm$/i.test(output.fileName)) continue;
        // Pay the compression cost once at build time instead of on every student's cold load.
        const source = Buffer.from(output.source);
        const compressed = brotliCompressSync(source, {
          params: {
            [zlibConstants.BROTLI_PARAM_MODE]: zlibConstants.BROTLI_MODE_GENERIC,
            [zlibConstants.BROTLI_PARAM_QUALITY]: 11,
          },
        });
        writeFileSync(join(resolve(outputOptions.dir), `${output.fileName}.br`), compressed);
      }
    },
  };
}

/** Models and sampled data are sent packed: a third of their size, and packed once here rather than, less tightly, for every pupil. */
function packModels(): Plugin {
  const pack = promisify(brotliCompress);
  let root = '';
  return {
    name: 'moonbay-packed-models',
    apply: 'build',
    enforce: 'post',
    configResolved(config) { root = resolve(config.root, config.build.outDir, 'assets'); },
    async closeBundle() {
      const files: string[] = [];
      for (const dir of [root, join(root, 'compact-v1')]) {
        if (existsSync(dir)) files.push(...(await readdir(dir)).filter(name => /\.(?:glb|bin)$/.test(name)).map(name => join(dir, name)));
      }
      let before = 0, after = 0, next = 0;
      await Promise.all(Array.from({ length: 4 }, async () => {
        while (next < files.length) {
          const file = files[next++], source = await readFile(file);
          const packed = await pack(source, { params: {
            [zlibConstants.BROTLI_PARAM_QUALITY]: 9, [zlibConstants.BROTLI_PARAM_LGWIN]: 22, [zlibConstants.BROTLI_PARAM_SIZE_HINT]: source.length,
          } });
          if (packed.length > source.length * .95) continue;
          await writeFile(file + '.br', packed);
          before += source.length; after += packed.length;
        }
      }));
      console.info('[moonbay packed models]', { files: files.length, megabytes: Math.round(before / 1e6), packed: Math.round(after / 1e6) });
    },
  };
}

export default defineConfig({
  base: '/pet/',
  define: { __ORIGINAL_PETS_ONLY__: JSON.stringify(process.env.ORIGINAL_PETS_ONLY === '1') },
  plugins: [requireMoonbayModels(), compactSeabed(), precompressRapierWasm(), compactCoastModels(), packModels(), ...(process.env.ORIGINAL_PETS_ONLY === '1' ? [withoutBrandedPets()] : [])],
  // Rapier's standard ESM build imports a WASM module. Keep it out of dependency
  // prebundling so dev mode uses one shared WebAssembly instance for its glue code.
  optimizeDeps: {
    exclude: ['@dimforge/rapier3d'],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id) { return id.includes('node_modules/phaser') ? 'phaser' : undefined; },
      },
    },
  },
});
