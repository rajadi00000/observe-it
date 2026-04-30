import type { TelemetryEvent } from './types';

/** Trigger an immediate flush when the queue reaches this size. */
const BATCH_SIZE_LIMIT = 20;

/**
 * Hard deadline (ms) passed to `requestIdleCallback`.
 * The browser will invoke the callback by this time even if it is not idle.
 */
const IDLE_TIMEOUT_MS = 2_000;

/**
 * TelemetryBuffer is the core dispatcher for all telemetry.
 *
 * ## Zero-main-thread-blocking guarantee
 *
 * Events are queued in memory and flushed under two conditions:
 *
 * 1. **Idle flush** — `requestIdleCallback` (or a `setTimeout` fallback)
 *    defers the network write until the browser has spare cycles. Normal
 *    user interactions are never delayed.
 *
 * 2. **Beacon flush** — `navigator.sendBeacon` is used for the final HTTP
 *    call. It is fire-and-forget at the OS network layer, meaning the request
 *    completes even if the user closes the tab milliseconds after it is sent.
 *    A `keepalive: true` fetch is used as a fallback.
 *
 * Both `beforeunload` and `visibilitychange` (hidden) flush the queue
 * synchronously so no events are silently dropped on page exit.
 */
export class TelemetryBuffer {
  private readonly endpoint: string;
  private queue: TelemetryEvent[] = [];

  // Track the pending scheduler handle and which API was used so we cancel
  // via the correct method (cancelIdleCallback vs clearTimeout).
  private schedulerHandle: number | null = null;
  private usingSetTimeoutFallback = false;

  private destroyed = false;

  constructor(endpoint: string) {
    this.endpoint = endpoint;
    window.addEventListener('beforeunload', this.flushSync, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange, {
      passive: true,
    });
  }

  /** Enqueue an event. A flush is scheduled automatically. */
  push(event: TelemetryEvent): void {
    if (this.destroyed) return;
    this.queue.push(event);
    if (this.queue.length >= BATCH_SIZE_LIMIT) {
      // Queue is full — flush immediately without waiting for idle time.
      this.cancelScheduler();
      this.flush();
    } else {
      this.scheduleIdleFlush();
    }
  }

  /** Tear down listeners and perform a final synchronous flush. */
  destroy(): void {
    this.destroyed = true;
    window.removeEventListener('beforeunload', this.flushSync);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.cancelScheduler();
    this.flush();
  }

  // ---------------------------------------------------------------------------
  // Private
  // ---------------------------------------------------------------------------

  private scheduleIdleFlush(): void {
    if (this.schedulerHandle !== null) return; // already pending

    if (typeof window.requestIdleCallback === 'function') {
      this.usingSetTimeoutFallback = false;
      this.schedulerHandle = window.requestIdleCallback(
        () => {
          this.schedulerHandle = null;
          this.flush();
        },
        { timeout: IDLE_TIMEOUT_MS },
      );
    } else {
      // Safari < 16 and some older browsers do not support requestIdleCallback.
      // setTimeout(0) is a reasonable approximation for "after the current task".
      this.usingSetTimeoutFallback = true;
      this.schedulerHandle = window.setTimeout(() => {
        this.schedulerHandle = null;
        this.flush();
      }, 300);
    }
  }

  private cancelScheduler(): void {
    if (this.schedulerHandle === null) return;
    if (this.usingSetTimeoutFallback) {
      window.clearTimeout(this.schedulerHandle);
    } else {
      window.cancelIdleCallback(this.schedulerHandle);
    }
    this.schedulerHandle = null;
  }

  private flush(): void {
    if (this.queue.length === 0) return;

    // Drain atomically — splice returns the removed items.
    const batch = this.queue.splice(0);
    const payload = JSON.stringify(batch);

    if (typeof navigator.sendBeacon === 'function') {
      // sendBeacon: non-blocking, survives page unload, no CORS preflight for Blob.
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon(this.endpoint, blob);
    } else {
      // Fallback: keepalive fetch so the request outlives the document.
      void fetch(this.endpoint, {
        method: 'POST',
        body: payload,
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
      }).catch(() => {
        // Telemetry failures must never surface to users. Swallow silently.
      });
    }
  }

  // Arrow functions so they can be passed directly to addEventListener.
  private flushSync = (): void => {
    this.cancelScheduler();
    this.flush();
  };

  private handleVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      // Page may be backgrounded and never get `beforeunload` (mobile browsers).
      this.flushSync();
    }
  };
}
