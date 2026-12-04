import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['electron/**/*.spec.ts'],
    globals: false,
    restoreMocks: true,
    clearMocks: true,
  },
});
