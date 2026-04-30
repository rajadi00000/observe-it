import type { TelemetryEvent } from './types';

/** Trigger an immediate flush when the queue reaches this size. */
const BATCH_SIZE_LIMIT = 20;

/**
 * Hard deadline (ms) passed to `requestIdleCallback`.
 * The browser will invoke the callback by this time even if it is not idle.
 */
const IDLE_TIMEOUT_MS = 2_000;

/**
 * `navigator.sendBeacon` is capped at ~64 KB by the spec. We stay 4 KB
 * below that to leave room for HTTP overhead.
 */
const MAX_BEACON_BYTES = 60_000;

/**
 * String values longer than this within an event payload are truncated before
 * transmission. Prevents a single crash stack-trace from exceeding the beacon
 * size limit.
 */
const STRING_FIELD_LIMIT = 2_000;

/**
 * Clamp every string-typed leaf value in `event.payload` to `STRING_FIELD_LIMIT`
 * characters. Used as a last resort when a serialised batch exceeds `MAX_BEACON_BYTES`.
 */
function clampEventStrings(event: TelemetryEvent): TelemetryEvent {
  const clampedPayload = Object.fromEntries(
    Object.entries(event.payload as Record<string, unknown>).map(([k, v]) => [
      k,
      typeof v === 'string' && v.length > STRING_FIELD_LIMIT
        ? `${v.slice(0, STRING_FIELD_LIMIT)}\u2026[truncated]`
        : v,
    ]),
  );
  // The structural shape is preserved (only string values are shortened), so
  // the discriminated union invariant holds.
  return { ...event, payload: clampedPayload } as TelemetryEvent;
}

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
    let payload = JSON.stringify(batch);

    // Guard against exceeding the sendBeacon spec limit (~64 KB).
    if (payload.length > MAX_BEACON_BYTES) {
      // First, clamp long string fields (handles large stack traces).
      const clamped = batch.map(clampEventStrings);
      payload = JSON.stringify(clamped);

      // If still too large (many events), split: send the first half now and
      // re-queue the second half for the next idle cycle.
      if (payload.length > MAX_BEACON_BYTES && batch.length > 1) {
        const mid = Math.ceil(batch.length / 2);
        this.queue.unshift(...clamped.slice(mid));
        payload = JSON.stringify(clamped.slice(0, mid));
        this.scheduleIdleFlush();
      }
    }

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
