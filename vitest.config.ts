import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/shared/src/**/*.test.ts',
      'server/src/**/*.test.ts',
      'client/src/**/*.test.ts',
      'desktop/src/**/*.test.ts'
    ],
    environment: 'node',
    testTimeout: 15000
  }
});
