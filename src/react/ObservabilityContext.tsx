import { createContext, useContext } from 'react';

export interface ObservabilityContextValue {
  /**
   * Manually emit a custom telemetry event. The event is queued through the
   * same `TelemetryBuffer` as all automatic events, so it inherits all
   * zero-blocking and sendBeacon guarantees.
   *
   * @example
   * const { track } = useObservability();
   * track('checkout-step', { step: 2, cartTotal: 49.99 });
   *
   * @param eventName  A descriptive name for the event (becomes `payload.eventName`).
   * @param data       Optional additional key/value metadata.
   */
  track: (eventName: string, data?: Record<string, unknown>) => void;

  /**
   * Whether the current session is being instrumented. Reads `false` when the
   * session was excluded by `sampleRate` or before the wrapper has mounted.
   */
  sampled: boolean;

  /** The current session ID. Empty string when unsampled or before mount. */
  sessionId: string;
}

const noop = () => {
  /* no-op for un-sampled or unwrapped consumers */
};

/**
 * Default context value used when a component calls `useObservability()` outside
 * an `<ObservabilityWrapper>`. The `track` function is a safe no-op so
 * consuming components don't need a guard.
 */
export const ObservabilityContext = createContext<ObservabilityContextValue>({
  track: noop,
  sampled: false,
  sessionId: '',
});

/**
 * Returns the observability API for the nearest `<ObservabilityWrapper>`.
 *
 * @example
 * function CheckoutForm() {
 *   const { track } = useObservability();
 *
 *   const handleSubmit = () => {
 *     track('form-submitted', { formId: 'checkout', step: 3 });
 *   };
 * }
 */
export function useObservability(): ObservabilityContextValue {
  return useContext(ObservabilityContext);
}
