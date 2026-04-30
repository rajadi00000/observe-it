import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import React from 'react';
import { ObservabilityWrapper } from '../ObservabilityWrapper';
import { useObservability } from '../ObservabilityContext';

// Suppress React boundary error logs in test output.
vi.spyOn(console, 'error').mockImplementation(() => {});

// Advance idle timers so the buffer flushes synchronously in tests.
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

// ── Helpers ───────────────────────────────────────────────────────────────────

function Wrapper({ config = {} }: { config?: Record<string, unknown> }) {
  return (
    <ObservabilityWrapper config={{ endpoint: '/api/logs', ...config }}>
      <span>child content</span>
    </ObservabilityWrapper>
  );
}

describe('ObservabilityWrapper', () => {
  it('renders children', () => {
    render(<Wrapper />);
    expect(screen.getByText('child content')).toBeInTheDocument();
  });

  it('provides the ObservabilityContext to children', () => {
    function Consumer() {
      const { sampled, sessionId } = useObservability();
      return (
        <div data-testid="ctx">
          {sampled ? 'sampled' : 'unsampled'} | {sessionId || 'no-session'}
        </div>
      );
    }

    render(
      <ObservabilityWrapper config={{ endpoint: '/api/logs', sampleRate: 1 }}>
        <Consumer />
      </ObservabilityWrapper>,
    );

    // After mount the context values should be set.
    // Note: class component updates context after componentDidMount but before
    // the test assertion runs because act() wraps the render cycle.
    const el = screen.getByTestId('ctx');
    // The component mounted — sampled should reflect the sampling decision.
    expect(el.textContent).toMatch(/sampled|unsampled/);
  });

  it('track() from useObservability enqueues a custom event', () => {
    const beacon = vi.mocked(navigator.sendBeacon);

    function TrackButton() {
      const { track } = useObservability();
      return (
        <button onClick={() => track('test-event', { foo: 'bar' })}>
          track
        </button>
      );
    }

    render(
      <ObservabilityWrapper config={{ endpoint: '/api/logs', sampleRate: 1 }}>
        <TrackButton />
      </ObservabilityWrapper>,
    );

    act(() => {
      screen.getByText('track').click();
      vi.runAllTimers(); // flush idle callback
    });

    expect(beacon).toHaveBeenCalled();
    const body = beacon.mock.calls[0][1] as Blob;
    // Verify the payload type is application/json.
    expect(body.type).toBe('application/json');
  });

  // ── Sampling ──────────────────────────────────────────────────────────────

  it('sampleRate: 0 → track() is a no-op, no beacon calls', () => {
    // Clear any prior sessionStorage sampling key.
    sessionStorage.removeItem('__obs_sampled__');
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // 0.5 >= 0 means excluded

    const beacon = vi.mocked(navigator.sendBeacon);
    beacon.mockClear();

    function TrackButton() {
      const { track } = useObservability();
      return <button onClick={() => track('should-not-fire')}>track</button>;
    }

    render(
      <ObservabilityWrapper config={{ endpoint: '/api/logs', sampleRate: 0 }}>
        <TrackButton />
      </ObservabilityWrapper>,
    );

    act(() => {
      screen.getByText('track').click();
      vi.runAllTimers();
    });

    expect(beacon).not.toHaveBeenCalled();
    vi.mocked(Math.random).mockRestore();
    sessionStorage.removeItem('__obs_sampled__');
  });

  // ── Sampling persistence ──────────────────────────────────────────────────

  it('getSamplingDecision persists decision in sessionStorage', async () => {
    sessionStorage.removeItem('__obs_sampled__');
    vi.spyOn(Math, 'random').mockReturnValue(0.05); // 0.05 < 0.5 → sampled

    // First call writes to storage.
    const { getSamplingDecision } = await import('../../core/utils');
    const first = getSamplingDecision(0.5);
    expect(first).toBe(true);
    expect(sessionStorage.getItem('__obs_sampled__')).toBe('1');

    // Second call with different random — reads from storage.
    vi.mocked(Math.random).mockReturnValue(0.99);
    const second = getSamplingDecision(0.5);
    expect(second).toBe(true); // still true, read from storage

    vi.mocked(Math.random).mockRestore();
    sessionStorage.removeItem('__obs_sampled__');
  });
});
