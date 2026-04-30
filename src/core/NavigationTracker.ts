import type { NavigationPayload, TelemetryEvent } from './types';
import { generateId } from './utils';

type NavigationType = NavigationPayload['navigationType'];

/**
 * NavigationTracker instruments SPA route changes without requiring a
 * router-specific plugin. It works by:
 *
 * 1. **Patching `history.pushState` and `history.replaceState`** — the methods
 *    called by React Router, Next.js App Router, TanStack Router, etc. when the
 *    user navigates. The originals are saved and restored on `destroy()`.
 *
 * 2. **Listening to `popstate`** — fired by the browser when the user hits
 *    Back/Forward, or when code calls `history.go()`.
 *
 * The tracker records the URL navigated from so engineers can reconstruct full
 * funnel paths from the event stream.
 */
export class NavigationTracker {
  private readonly sessionId: string;
  private readonly onEvent: (event: TelemetryEvent) => void;
  private currentUrl: string;

  // Saved originals — needed to restore `history` on destroy().
  private readonly originalPushState: typeof history.pushState;
  private readonly originalReplaceState: typeof history.replaceState;

  constructor(sessionId: string, onEvent: (event: TelemetryEvent) => void) {
    this.sessionId = sessionId;
    this.onEvent = onEvent;
    this.currentUrl = location.href;

    this.originalPushState = history.pushState.bind(history);
    this.originalReplaceState = history.replaceState.bind(history);

    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;

    history.pushState = function (
      data: unknown,
      unused: string,
      url?: string | URL | null,
    ): void {
      self.originalPushState(data, unused, url);
      self.emit('push');
    };

    history.replaceState = function (
      data: unknown,
      unused: string,
      url?: string | URL | null,
    ): void {
      self.originalReplaceState(data, unused, url);
      self.emit('replace');
    };

    window.addEventListener('popstate', this.handlePopState, { passive: true });
  }

  /** Restore original history methods and remove the popstate listener. */
  destroy(): void {
    history.pushState = this.originalPushState;
    history.replaceState = this.originalReplaceState;
    window.removeEventListener('popstate', this.handlePopState);
  }

  // ---------------------------------------------------------------------------
  // Private
  // ---------------------------------------------------------------------------

  private emit(navigationType: NavigationType): void {
    try {
      const previousUrl = this.currentUrl;
      this.currentUrl = location.href;

      const payload: NavigationPayload = {
        url: this.currentUrl,
        previousUrl,
        navigationType,
      };

      this.onEvent({
        id: generateId(),
        type: 'navigation',
        timestamp: Date.now(),
        sessionId: this.sessionId,
        payload,
      });
    } catch {
      // Telemetry failures must never propagate.
    }
  }

  private handlePopState = (): void => {
    this.emit('pop');
  };
}
