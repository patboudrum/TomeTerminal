import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [sveltekit()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  test: {
    include: ['src/**/*.{test,spec}.ts'],
    environment: 'node',
    coverage: {
      // The dice and table engines must stay fully covered; other folders are not measured.
      include: ['src/lib/dice/*.ts', 'src/lib/tables/*.ts', 'src/lib/tables/exchange/*.ts'],
      exclude: ['**/*.test.ts'],
      thresholds: { 100: true }
    }
  }
});
