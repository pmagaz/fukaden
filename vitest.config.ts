import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/*', 'tools/*'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'html', 'lcov'],
      include: ['packages/*/src/**', 'tools/*/src/**'],
      exclude: ['**/*.test.{ts,tsx}', '**/main.ts', '**/make-fixtures.ts'],
      thresholds: {
        // Phase 2 gate: the rules engine keeps ≥ 90% line coverage.
        'packages/engine/src/**': { lines: 90, statements: 90, functions: 90, branches: 80 },
      },
    },
  },
});
