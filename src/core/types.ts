/** All event categories the wrapper can emit. */
export type EventType = 'click' | 'error' | 'performance' | 'navigation';

/** A single structured telemetry event sent to the backend. */
export interface TelemetryEvent {
  /** Unique event identifier (UUID when available, timestamp-random fallback). */
  id: string;
  /** Category of the event. */
  type: EventType;
  /** Unix timestamp (ms) when the event occurred. */
  timestamp: number;
  /** Tab-scoped session identifier, persisted in sessionStorage. */
  sessionId: string;
  /** Event-specific data — shape varies by `type`. */
  payload: Record<string, unknown>;
}

/** A single entry in the interaction breadcrumb trail. */
export interface Breadcrumb {
  /** Value of the `data-track-id` attribute on the interacted element. */
  trackId: string;
  /** Unix timestamp (ms) of the interaction. */
  timestamp: number;
  /** Lowercase HTML tag of the element (e.g. `"button"`). */
  elementTag: string;
}

/**
 * Payload shape for `type === "performance"` events.
 * Emitted when a fetch/XHR request exceeds the configured threshold.
 */
export interface PerformanceWarning {
  /** Absolute URL of the slow resource. */
  url: string;
  /** Total request duration in ms. */
  duration: number;
  /**
   * Time to First Byte in ms (responseStart − requestStart).
   * `null` when the timing data is unavailable (cross-origin without CORS headers).
   */
  ttfb: number | null;
  /** The threshold (ms) that was exceeded. */
  threshold: number;
}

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
   * When `true`, every telemetry event is also logged to the browser console
   * via `console.debug`. Useful during local development. Defaults to `false`.
   */
  debug?: boolean;
}
