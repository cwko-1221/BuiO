import { existsSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { bakeFloor } from './src/coast3d/realms/seabed';
import { join, resolve } from 'node:path';
import { brotliCompressSync, constants as zlibConstants } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import { ASSETS } from './src/coast3d/assets';
import { compactCoastModels } from './lib/compact-coast-models.mjs';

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

export default defineConfig({
  base: '/pet/',
  plugins: [requireMoonbayModels(), compactSeabed(), precompressRapierWasm(), compactCoastModels()],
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
