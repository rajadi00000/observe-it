import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TelemetryBuffer } from '../TelemetryBuffer';
import type { TelemetryEvent } from '../types';

const makeClickEvent = (): TelemetryEvent => ({
  id: 'evt-1',
  type: 'click',
  timestamp: Date.now(),
  sessionId: 'session-abc',
  payload: { trackId: 'cta-button', elementTag: 'button' },
});

describe('TelemetryBuffer', () => {
  let buffer: TelemetryBuffer;

  beforeEach(() => {
    vi.useFakeTimers();
    // sendBeacon is already a spy from setup.ts — just reset its call count.
    vi.mocked(navigator.sendBeacon).mockClear();
    buffer = new TelemetryBuffer('/api/logs');
  });

  afterEach(() => {
    buffer.destroy();
    vi.useRealTimers();
  });

  // ── Batching ─────────────────────────────────────────────────────────────

  it('does not send immediately when under BATCH_SIZE_LIMIT', () => {
    buffer.push(makeClickEvent());
    expect(navigator.sendBeacon).not.toHaveBeenCalled();
  });

  it('flushes via sendBeacon after the idle deadline', () => {
    buffer.push(makeClickEvent());
    vi.runAllTimers(); // advance past the idle/setTimeout delay
    expect(navigator.sendBeacon).toHaveBeenCalledOnce();
  });

  it('sends a JSON blob to the configured endpoint', () => {
    const event = makeClickEvent();
    buffer.push(event);
    vi.runAllTimers();

    const [url, body] = vi.mocked(navigator.sendBeacon).mock.calls[0];
    expect(url).toBe('/api/logs');
    const text = (body as Blob).text
      ? // real Blob in jsdom
        (body as Blob).type
      : typeof body === 'string'
        ? body
        : JSON.stringify(body);
    expect(text).toContain('application/json');
  });

  it('flushes immediately when BATCH_SIZE_LIMIT (20) is reached', () => {
    for (let i = 0; i < 20; i++) {
      buffer.push(makeClickEvent());
    }
    // No timer advancement needed — batch trigger is synchronous.
    expect(navigator.sendBeacon).toHaveBeenCalledOnce();
  });

  it('drains the queue atomically — no double send', () => {
    for (let i = 0; i < 3; i++) buffer.push(makeClickEvent());
    vi.runAllTimers();
    // Second timer run should not trigger another send (queue is empty).
    vi.runAllTimers();
    expect(navigator.sendBeacon).toHaveBeenCalledOnce();
  });

  // ── Lifecycle ────────────────────────────────────────────────────────────

  it('flushes remaining events on destroy()', () => {
    buffer.push(makeClickEvent());
    buffer.destroy();
    expect(navigator.sendBeacon).toHaveBeenCalledOnce();
  });

  it('ignores push() calls after destroy()', () => {
    buffer.destroy();
    buffer.push(makeClickEvent());
    vi.runAllTimers();
    // Only the destroy flush counts (queue was empty at destroy time).
    expect(navigator.sendBeacon).not.toHaveBeenCalled();
  });

  // ── Page lifecycle ────────────────────────────────────────────────────────

  it('flushes when the tab becomes hidden (visibilitychange)', () => {
    buffer.push(makeClickEvent());
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(navigator.sendBeacon).toHaveBeenCalledOnce();
    // Restore
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  // ── Size guard ────────────────────────────────────────────────────────────

  it('still sends when a single large event would exceed MAX_BEACON_BYTES', () => {
    const bigEvent: TelemetryEvent = {
      id: 'big-evt',
      type: 'error',
      timestamp: Date.now(),
      sessionId: 'session-abc',
      payload: {
        message: 'boom',
        // 70 000 char string — larger than the 60 KB beacon limit.
        stack: 'x'.repeat(70_000),
        componentStack: '',
        breadcrumbs: [],
      },
    };
    buffer.push(bigEvent);
    vi.runAllTimers();
    // The buffer should still call sendBeacon (with truncated payload).
    expect(navigator.sendBeacon).toHaveBeenCalledOnce();
  });
});
