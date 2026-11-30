import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    // PDF export tests take 1-2 s on an idle machine and exceed the 5 s default when the CPU is busy (CI, parallel package runs).
    testTimeout: 30_000,
  },
});
