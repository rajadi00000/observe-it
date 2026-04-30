import type { PerformanceWarning, TelemetryEvent } from './types';
import { generateId } from './utils';

/** Only application-level network calls are tracked. Static assets are excluded. */
const TRACKED_INITIATORS = new Set(['fetch', 'xmlhttprequest']);

/**
 * PerformanceMonitor taps into the browser's `PerformanceObserver` API to
 * detect slow network requests in real-time — without polling or patching
 * global methods like `fetch` or `XMLHttpRequest`.
 *
 * ## What is measured
 *
 * For every `fetch` / XHR request that exceeds the configured `threshold`:
 *
 * - **Duration** — total elapsed time from request start to response end.
 * - **TTFB (Time to First Byte)** — `responseStart − requestStart`.
 *   A high TTFB indicates backend / CDN latency rather than payload size.
 *
 * ## What is NOT measured
 *
 * Scripts, stylesheets, images, and fonts are intentionally ignored.
 * Those are build-pipeline concerns, not runtime concerns.
 *
 * ## Fail-safe
 *
 * The observer is initialised inside a try/catch. Sandboxed iframes and some
 * browser extensions restrict `PerformanceObserver`. Failures are silent.
 */
export class PerformanceMonitor {
  private observer: PerformanceObserver | null = null;
  private readonly sessionId: string;
  private readonly threshold: number;
  private readonly onEvent: (event: TelemetryEvent) => void;

  constructor(
    sessionId: string,
    threshold: number,
    onEvent: (event: TelemetryEvent) => void,
  ) {
    this.sessionId = sessionId;
    this.threshold = threshold;
    this.onEvent = onEvent;
    this.init();
  }

  /** Disconnect the observer, freeing its internal entry buffer. */
  destroy(): void {
    this.observer?.disconnect();
    this.observer = null;
  }

  // ---------------------------------------------------------------------------
  // Private
  // ---------------------------------------------------------------------------

  private init(): void {
    if (typeof PerformanceObserver === 'undefined') return;

    try {
      this.observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          this.processEntry(entry);
        }
      });

      // `buffered: true` captures entries that fired before the observer was
      // registered — for example, the very first API call on page load.
      this.observer.observe({ type: 'resource', buffered: true });
    } catch {
      // Silently ignore — telemetry failures must never surface to users.
    }
  }

  private processEntry(entry: PerformanceEntry): void {
    if (!(entry instanceof PerformanceResourceTiming)) return;
    if (!TRACKED_INITIATORS.has(entry.initiatorType)) return;
    if (entry.duration <= this.threshold) return;

    // responseStart is 0 when the browser cannot expose cross-origin timing
    // without the `Timing-Allow-Origin` response header.
    const ttfb =
      entry.responseStart > 0
        ? Math.round(entry.responseStart - entry.requestStart)
        : null;

    const warning: PerformanceWarning = {
      url: entry.name,
      duration: Math.round(entry.duration),
      ttfb,
      threshold: this.threshold,
    };

    this.onEvent({
      id: generateId(),
      type: 'performance',
      timestamp: Date.now(),
      sessionId: this.sessionId,
      payload: warning as unknown as Record<string, unknown>,
    });
  }
}
