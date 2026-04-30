import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventTracker } from '../EventTracker';
import type { TelemetryEvent } from '../types';

describe('EventTracker', () => {
  let onEvent: ReturnType<typeof vi.fn<(event: TelemetryEvent) => void>>;
  let tracker: EventTracker;

  beforeEach(() => {
    onEvent = vi.fn<(event: TelemetryEvent) => void>();
    tracker = new EventTracker('session-xyz', 3 /* maxBreadcrumbs */, onEvent);
  });

  afterEach(() => {
    tracker.destroy();
  });

  // ── Delegation ────────────────────────────────────────────────────────────

  it('calls onEvent when an element with data-track-id is clicked', () => {
    const btn = document.createElement('button');
    btn.setAttribute('data-track-id', 'save-button');
    document.body.appendChild(btn);

    btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(onEvent).toHaveBeenCalledOnce();
    const evt = onEvent.mock.calls[0][0];
    expect(evt.type).toBe('click');
    expect(evt.payload).toMatchObject({ trackId: 'save-button', elementTag: 'button' });

    document.body.removeChild(btn);
  });

  it('does NOT call onEvent when the clicked element has no data-track-id', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);

    div.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(onEvent).not.toHaveBeenCalled();
    document.body.removeChild(div);
  });

  it('uses .closest() to instrument child elements of a tracked container', () => {
    const nav = document.createElement('nav');
    nav.setAttribute('data-track-id', 'main-nav');
    const span = document.createElement('span');
    nav.appendChild(span);
    document.body.appendChild(nav);

    // Click on the child span — the tracker should bubble up to the nav.
    span.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(onEvent).toHaveBeenCalledOnce();
    const evt = onEvent.mock.calls[0][0];
    expect(evt.payload).toMatchObject({ trackId: 'main-nav', elementTag: 'nav' });

    document.body.removeChild(nav);
  });

  // ── Breadcrumb rolling buffer ─────────────────────────────────────────────

  it('stores breadcrumbs up to maxBreadcrumbs', () => {
    for (let i = 0; i < 3; i++) {
      const btn = document.createElement('button');
      btn.setAttribute('data-track-id', `btn-${i}`);
      document.body.appendChild(btn);
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      document.body.removeChild(btn);
    }

    expect(tracker.getBreadcrumbs()).toHaveLength(3);
  });

  it('evicts the oldest breadcrumb when maxBreadcrumbs is exceeded', () => {
    // maxBreadcrumbs is 3; add 4 clicks.
    for (let i = 0; i < 4; i++) {
      const btn = document.createElement('button');
      btn.setAttribute('data-track-id', `btn-${i}`);
      document.body.appendChild(btn);
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      document.body.removeChild(btn);
    }

    const crumbs = tracker.getBreadcrumbs();
    expect(crumbs).toHaveLength(3);
    // The oldest (btn-0) should be gone; btn-1 is now the earliest.
    expect(crumbs[0].trackId).toBe('btn-1');
    expect(crumbs[2].trackId).toBe('btn-3');
  });

  it('returns a copy from getBreadcrumbs() — mutating it does not affect internal state', () => {
    const btn = document.createElement('button');
    btn.setAttribute('data-track-id', 'immutable-test');
    document.body.appendChild(btn);
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    document.body.removeChild(btn);

    const snapshot = tracker.getBreadcrumbs() as ReturnType<
      typeof tracker.getBreadcrumbs
    > & { push?: unknown };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (snapshot as any).push({ trackId: 'injected', timestamp: 0, elementTag: 'div' });

    // Internal state must be unchanged.
    expect(tracker.getBreadcrumbs()).toHaveLength(1);
  });

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  it('stops tracking clicks after destroy()', () => {
    tracker.destroy();
    const btn = document.createElement('button');
    btn.setAttribute('data-track-id', 'ghost-button');
    document.body.appendChild(btn);
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    document.body.removeChild(btn);

    expect(onEvent).not.toHaveBeenCalled();
  });
});
