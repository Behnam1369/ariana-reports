import { defineConfig } from 'tsup';
export default defineConfig([
  {
    entry: ['src/index.ts'],
    format: ['esm', 'cjs'],
    dts: true,
    sourcemap: true,
    clean: true,
    target: 'es2022',
    // Heavy export libraries are loaded lazily with dynamic import() and stay external.
    external: ['pdf-lib', '@pdf-lib/fontkit', '@pdf-lib/standard-fonts', 'exceljs'],
  },
  {
    // Self-contained bundle for sandboxed JS engines (no module loader, no network).
    entry: { headless: 'src/headless.ts' },
    format: 'iife',
    globalName: 'ArianaHeadless',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    noExternal: [/.*/],
    // shortcut: no clean here, the first config cleans dist; it runs before this larger build finishes
    clean: false,
  },
]);
