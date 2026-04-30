import '@testing-library/jest-dom';
import { vi, beforeEach } from 'vitest';

// NOTE: requestIdleCallback is intentionally excluded from fake timers
// (see vitest.config.ts fakeTimers.toFake). jsdom does not provide rIC, so
// TelemetryBuffer correctly falls back to its setTimeout branch in tests.

// ── navigator.sendBeacon ──────────────────────────────────────────────────────
Object.defineProperty(globalThis.navigator, 'sendBeacon', {
  writable: true,
  value: vi.fn(() => true),
});

// ── PerformanceObserver ───────────────────────────────────────────────────────
class MockPerformanceObserver {
  static instances: MockPerformanceObserver[] = [];
  callback: PerformanceObserverCallback;

  constructor(callback: PerformanceObserverCallback) {
    this.callback = callback;
    MockPerformanceObserver.instances.push(this);
  }
  observe() {}
  disconnect() {}
  takeRecords(): PerformanceEntryList {
    return [];
  }
  static supportedEntryTypes: ReadonlyArray<string> = ['resource', 'navigation'];
}

(globalThis as Record<string, unknown>).PerformanceObserver =
  MockPerformanceObserver as unknown as typeof PerformanceObserver;

beforeEach(() => {
  vi.mocked(navigator.sendBeacon).mockClear();
  MockPerformanceObserver.instances = [];
});

export { MockPerformanceObserver };
