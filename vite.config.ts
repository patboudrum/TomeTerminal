import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vitest/config';

/**
 * What pdf.js loads on demand (fonts, CMaps, wasm decoders, colour profiles) is fetched by URL,
 * so it must be served as files: copied from the package into `static/pdfjs/` (not versioned),
 * once per version of pdf.js. Nothing is fetched from the network at run time (ADR-044).
 */
function pdfjsAssets(): Plugin {
  const from = new URL('./node_modules/pdfjs-dist/', import.meta.url);
  const to = new URL('./static/pdfjs/', import.meta.url);
  return {
    name: 'tome-terminal:pdfjs-assets',
    config() {
      const version = (
        JSON.parse(readFileSync(new URL('package.json', from), 'utf8')) as {
          version: string;
        }
      ).version;
      const stamp = new URL('version.txt', to);
      if (existsSync(stamp) && readFileSync(stamp, 'utf8') === version) return;
      for (const folder of ['wasm', 'cmaps', 'standard_fonts', 'iccs']) {
        cpSync(new URL(`${folder}/`, from), new URL(`${folder}/`, to), { recursive: true });
      }
      writeFileSync(stamp, version);
    }
  };
}

export default defineConfig({
  plugins: [pdfjsAssets(), sveltekit()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    // Cargo keeps files under target/ locked on Windows: watching them fails with EBUSY.
    watch: { ignored: ['**/src-tauri/**'] }
  },
  test: {
    include: ['src/**/*.{test,spec}.ts'],
    environment: 'node',
    // Otherwise empty in tests; this one goes into the exported page.
    css: { include: [/export\.css/] },
    coverage: {
      // The dice, table, oracle and PDF-sheet engines must stay fully covered; other folders are
      // not measured.
      include: [
        'src/lib/sheets/*.ts',
        'src/lib/sheets/formula/*.ts',
        'src/lib/sheets/roll/*.ts',
        'src/lib/sheets/template/*.ts',
        'src/lib/sheets/editor/*.ts',
        'src/lib/sheets/play/*.ts',
        'src/lib/sheets/upgrade/*.ts',
        'src/lib/sheets/pack/*.ts',
        'src/lib/sheets/export/*.ts',
        'src/lib/sheets/history/*.ts',
        'src/lib/ai/*.ts',
        'src/lib/ai/context/*.ts',
        'src/lib/ai/chat/*.ts',
        'src/lib/ai/actions/*.ts',
        'src/lib/dice/*.ts',
        'src/lib/tables/*.ts',
        'src/lib/tables/exchange/*.ts',
        'src/lib/oracles/*.ts'
      ],
      // The service only wires the library to Tauri and the screen: the smoke test runs it for real.
      exclude: [
        '**/*.test.ts',
        'src/lib/ai/service.svelte.ts',
        'src/lib/ai/chat/service.svelte.ts',
        'src/lib/ai/self-check.ts',
        'src/lib/sheets/template/service.svelte.ts',
        'src/lib/sheets/play/service.svelte.ts',
        'src/lib/sheets/export/run.ts',
        'src/lib/sheets/pack/transfer.ts',
        'src/lib/sheets/history/service.svelte.ts'
      ],
      thresholds: { 100: true }
    }
  }
});
