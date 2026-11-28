import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'cards',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
