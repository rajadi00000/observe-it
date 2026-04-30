import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/__tests__/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // Exclude requestIdleCallback from fake timers. jsdom does not provide rIC,
    // so TelemetryBuffer falls back to its setTimeout branch — which IS faked
    // and controlled with vi.runAllTimers(). This avoids the rIC/clearTimeout
    // handle-type mismatch that appears when vitest fakes rIC but we cancel it
    // with a clearTimeout polyfill.
    fakeTimers: {
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/__tests__/**', 'src/**/*.test.*'],
    },
  },
  resolve: {
    alias: {
      'observe-it': resolve(__dirname, 'src/index.ts'),
    },
  },
});
