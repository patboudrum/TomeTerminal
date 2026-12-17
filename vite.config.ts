import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [sveltekit()],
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
      // The dice, table and oracle engines must stay fully covered; other folders are not measured.
      include: [
        'src/lib/dice/*.ts',
        'src/lib/tables/*.ts',
        'src/lib/tables/exchange/*.ts',
        'src/lib/oracles/*.ts'
      ],
      exclude: ['**/*.test.ts'],
      thresholds: { 100: true }
    }
  }
});
