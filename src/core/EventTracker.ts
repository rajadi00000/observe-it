import type { Breadcrumb, TelemetryEvent } from './types';
import { generateId } from './utils';

/**
 * EventTracker wires a **single** delegated listener on `window` to intercept
 * clicks anywhere in the document.
 *
 * ## Why event delegation?
 *
 * Asking every developer to call `track()` on every button is a maintenance
 * burden and a documentation liability. With delegation, a single root listener
 * calls `Element.closest('[data-track-id]')` to walk up the DOM. This means:
 *
 * - Zero per-component instrumentation code.
 * - Works on dynamically injected elements (e.g. modals, portals).
 * - One listener → zero marginal cost as the app grows.
 *
 * ## Breadcrumb rolling buffer
 *
 * The last N tracked interactions are retained in a circular buffer. When
 * an `ErrorBoundary` catches a crash, it reads this buffer and attaches the
 * breadcrumbs to the error report, giving engineers the "what did the user
 * click before it crashed?" context.
 */
export class EventTracker {
  private readonly sessionId: string;
  private readonly maxBreadcrumbs: number;
  private readonly onEvent: (event: TelemetryEvent) => void;
  private breadcrumbs: Breadcrumb[] = [];

  constructor(
    sessionId: string,
    maxBreadcrumbs: number,
    onEvent: (event: TelemetryEvent) => void,
  ) {
    this.sessionId = sessionId;
    this.maxBreadcrumbs = maxBreadcrumbs;
    this.onEvent = onEvent;
    // passive: true — we never call preventDefault, letting the browser
    // optimise scroll and touch handling.
    window.addEventListener('click', this.handleClick, { passive: true });
  }

  /** Returns a frozen snapshot of the current breadcrumb trail. */
  getBreadcrumbs(): readonly Breadcrumb[] {
    return [...this.breadcrumbs];
  }

  /** Remove the global click listener. */
  destroy(): void {
    window.removeEventListener('click', this.handleClick);
  }

  // ---------------------------------------------------------------------------
  // Private
  // ---------------------------------------------------------------------------

  private handleClick = (event: MouseEvent): void => {
    const target = event.target as Element | null;
    if (!target) return;

    // Walk up the DOM tree to find the closest ancestor (or self) that declares
    // a tracking ID. This lets developers place `data-track-id` on a container
    // (e.g. <li data-track-id="nav-item">) and have all child elements fire it.
    const tracked = target.closest('[data-track-id]') as HTMLElement | null;
    if (!tracked) return;

    const trackId = tracked.getAttribute('data-track-id') ?? 'unknown';
    const elementTag = tracked.tagName.toLowerCase();
    const now = Date.now();

    // Rolling buffer — evict the oldest breadcrumb when the limit is reached.
    this.breadcrumbs.push({ trackId, timestamp: now, elementTag });
    if (this.breadcrumbs.length > this.maxBreadcrumbs) {
      this.breadcrumbs.shift();
    }

    this.onEvent({
      id: generateId(),
      type: 'click',
      timestamp: now,
      sessionId: this.sessionId,
      payload: { trackId, elementTag },
    });
  };
}
