import type { GlobalErrorPayload, TelemetryEvent, UnhandledRejectionPayload } from './types';
import { generateId } from './utils';

/**
 * GlobalErrorTracker captures two classes of errors that React's ErrorBoundary
 * cannot catch:
 *
 * 1. **Uncaught synchronous errors** — scripts that throw outside any React
 *    render cycle (e.g. a broken third-party script, an async callback that
 *    escaped the component tree).
 *
 * 2. **Unhandled Promise rejections** — `async` functions whose caller forgot
 *    to `await`, or `.then()` chains with a missing `.catch()`.
 *
 * Both listeners are `passive` and swallow their own errors, so they can never
 * interfere with the host application.
 */
export class GlobalErrorTracker {
  private readonly sessionId: string;
  private readonly onEvent: (event: TelemetryEvent) => void;

  constructor(sessionId: string, onEvent: (event: TelemetryEvent) => void) {
    this.sessionId = sessionId;
    this.onEvent = onEvent;
    window.addEventListener('error', this.handleError, { passive: true });
    window.addEventListener('unhandledrejection', this.handleRejection, { passive: true });
  }

  destroy(): void {
    window.removeEventListener('error', this.handleError);
    window.removeEventListener('unhandledrejection', this.handleRejection);
  }

  // ---------------------------------------------------------------------------
  // Private
  // ---------------------------------------------------------------------------

  private handleError = (event: ErrorEvent): void => {
    try {
      const payload: GlobalErrorPayload = {
        message: event.message ?? 'Unknown error',
        filename: event.filename ?? '',
        lineno: event.lineno ?? 0,
        colno: event.colno ?? 0,
        stack: event.error instanceof Error ? (event.error.stack ?? '') : '',
      };

      this.onEvent({
        id: generateId(),
        type: 'global-error',
        timestamp: Date.now(),
        sessionId: this.sessionId,
        payload,
      });
    } catch {
      // Telemetry failures must never propagate.
    }
  };

  private handleRejection = (event: PromiseRejectionEvent): void => {
    try {
      const reason =
        event.reason instanceof Error
          ? `${event.reason.message}\n${event.reason.stack ?? ''}`
          : String(event.reason ?? 'Unknown rejection');

      const payload: UnhandledRejectionPayload = { reason };

      this.onEvent({
        id: generateId(),
        type: 'unhandled-rejection',
        timestamp: Date.now(),
        sessionId: this.sessionId,
        payload,
      });
    } catch {
      // Telemetry failures must never propagate.
    }
  };
}
