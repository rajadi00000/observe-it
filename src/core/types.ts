// ── Event type registry ───────────────────────────────────────────────────────

export type EventType =
  | 'click'
  | 'error'
  | 'performance'
  | 'navigation'
  | 'vital'
  | 'global-error'
  | 'unhandled-rejection'
  | 'custom';

// ── Payload shapes (one per event type) ──────────────────────────────────────

/** A single entry in the interaction breadcrumb trail. */
export interface Breadcrumb {
  /** Value of the `data-track-id` attribute on the interacted element. */
  trackId: string;
  /** Unix timestamp (ms) of the interaction. */
  timestamp: number;
  /** Lowercase HTML tag of the element (e.g. `"button"`). */
  elementTag: string;
}

export interface ClickPayload {
  trackId: string;
  elementTag: string;
}

export interface ErrorPayload {
  message: string;
  /** Stack trace, truncated to 2 000 chars to stay within beacon limits. */
  stack: string;
  /** React component stack, truncated to 2 000 chars. */
  componentStack: string;
  breadcrumbs: readonly Breadcrumb[];
}

/**
 * Payload for `type === "performance"` events.
 * Emitted when a fetch/XHR request exceeds the configured threshold.
 */
export interface PerformanceWarningPayload {
  /** Absolute URL of the slow resource. */
  url: string;
  /** Total request duration in ms. */
  duration: number;
  /**
   * Time to First Byte in ms (responseStart − requestStart).
   * `null` when unavailable (cross-origin without `Timing-Allow-Origin` header).
   */
  ttfb: number | null;
  /** The threshold (ms) that was exceeded. */
  threshold: number;
}

/** Backward-compatible alias. */
export type PerformanceWarning = PerformanceWarningPayload;

export interface NavigationPayload {
  /** URL navigated to. */
  url: string;
  /** URL navigated from. */
  previousUrl: string;
  navigationType: 'push' | 'replace' | 'pop';
}

export interface WebVitalsPayload {
  /** Metric name: CLS, FCP, INP, LCP, or TTFB. */
  name: string;
  value: number;
  rating: 'good' | 'needs-improvement' | 'poor';
  /** Change in value since the last report for the same metric. */
  delta: number;
  /** Unique metric report ID from the web-vitals library. */
  metricId: string;
}

export interface GlobalErrorPayload {
  message: string;
  filename: string;
  lineno: number;
  colno: number;
  stack: string;
}

export interface UnhandledRejectionPayload {
  reason: string;
}

// ── Base fields shared by every event ────────────────────────────────────────

interface TelemetryEventBase {
  /** Unique event identifier (UUID v4 or timestamp-random fallback). */
  id: string;
  /** Unix timestamp (ms) when the event occurred. */
  timestamp: number;
  /** Tab-scoped session identifier, persisted in sessionStorage. */
  sessionId: string;
}

// ── Discriminated union ───────────────────────────────────────────────────────

/**
 * Every event the library can emit. Narrow on `type` to get the exact
 * `payload` shape with no casts.
 *
 * @example
 * if (event.type === 'performance') {
 *   console.log(event.payload.ttfb); // typed as number | null ✅
 * }
 */
export type TelemetryEvent = TelemetryEventBase &
  (
    | { type: 'click'; payload: ClickPayload }
    | { type: 'error'; payload: ErrorPayload }
    | { type: 'performance'; payload: PerformanceWarningPayload }
    | { type: 'navigation'; payload: NavigationPayload }
    | { type: 'vital'; payload: WebVitalsPayload }
    | { type: 'global-error'; payload: GlobalErrorPayload }
    | { type: 'unhandled-rejection'; payload: UnhandledRejectionPayload }
    | { type: 'custom'; payload: Record<string, unknown> }
  );

// ── Configuration ─────────────────────────────────────────────────────────────

/** Configuration passed to `<ObservabilityWrapper config={...}>`. */
export interface ObservabilityConfig {
  /**
   * Backend endpoint that accepts `POST` with a JSON array of `TelemetryEvent`.
   * @example "/api/logs"
   */
  endpoint: string;

  /**
   * Fraction of users to instrument (0–1). Defaults to `1.0`.
   * Set to `0.1` to track 10% of sessions and reduce ingestion costs.
   * The decision is persisted in `sessionStorage` so hot-reloads don't
   * re-roll the dice mid-session.
   */
  sampleRate?: number;

  /**
   * API request duration threshold in ms. Requests exceeding this value
   * are emitted as `"performance"` events. Defaults to `500`.
   */
  performanceThreshold?: number;

  /**
   * Maximum breadcrumbs to retain in the rolling buffer before evicting
   * the oldest entry. Defaults to `10`.
   */
  breadcrumbLimit?: number;

  /**
   * When `true`, every telemetry event is also `console.debug`-logged.
   * Useful during local development. Defaults to `false`.
   */
  debug?: boolean;

  /**
   * Disable Core Web Vitals (CLS, INP, LCP, FCP, TTFB) reporting.
   * Defaults to `false`.
   */
  disableVitals?: boolean;

  /**
   * Disable SPA navigation tracking (History API + popstate).
   * Defaults to `false`.
   */
  disableNavigation?: boolean;

  /**
   * Disable `window.onerror` and `window.unhandledrejection` tracking.
   * Defaults to `false`.
   */
  disableGlobalErrors?: boolean;
}
