import { onCLS, onFCP, onINP, onLCP, onTTFB } from 'web-vitals';
import type { Metric } from 'web-vitals';
import type { TelemetryEvent, WebVitalsPayload } from './types';
import { generateId } from './utils';

/**
 * VitalsMonitor uses Google's `web-vitals` library to report the five
 * Core Web Vitals in real-time.
 *
 * | Metric | What it measures |
 * |--------|-----------------|
 * | CLS    | Layout shift — visual stability |
 * | INP    | Interaction to Next Paint — responsiveness (replaces FID) |
 * | LCP    | Largest Contentful Paint — perceived load speed |
 * | FCP    | First Contentful Paint — time to first render |
 * | TTFB   | Time to First Byte — server/CDN latency |
 *
 * Each metric is reported only when it has a stable value (LCP/CLS are
 * reported on page hide or when the user interacts). This follows the
 * spec-recommended approach of the `web-vitals` library.
 *
 * Note: `web-vitals` is the only non-zero runtime dependency in this
 * library. It is intentionally included — it is Google's first-party,
 * 2 KB reference implementation of the same APIs the browser DevTools
 * Lighthouse panel uses. Re-implementing it would be pointless.
 */
export class VitalsMonitor {
  constructor(sessionId: string, onEvent: (event: TelemetryEvent) => void) {
    const report = (metric: Metric): void => {
      try {
        const payload: WebVitalsPayload = {
          name: metric.name,
          value: metric.value,
          rating: metric.rating,
          delta: metric.delta,
          metricId: metric.id,
        };

        onEvent({
          id: generateId(),
          type: 'vital',
          timestamp: Date.now(),
          sessionId,
          payload,
        });
      } catch {
        // Telemetry failures must never propagate.
      }
    };

    // reportAllChanges: false (default) — only report the final stable value.
    // This reduces event volume while still capturing production-accurate scores.
    onCLS(report);
    onFCP(report);
    onINP(report);
    onLCP(report);
    onTTFB(report);
  }

  /**
   * VitalsMonitor has no cleanup. The `web-vitals` library registers its own
   * observers internally and does not expose a teardown API. The observers are
   * lightweight and disconnected automatically when the page is hidden.
   */
  destroy(): void {
    // No-op — see JSDoc above.
  }
}
