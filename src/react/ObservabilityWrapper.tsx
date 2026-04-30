import { Component, type ErrorInfo, type ReactNode } from 'react';
import { TelemetryBuffer } from '../core/TelemetryBuffer';
import { EventTracker } from '../core/EventTracker';
import { PerformanceMonitor } from '../core/PerformanceMonitor';
import { ErrorBoundary } from './ErrorBoundary';
import { generateId, generateSessionId } from '../core/utils';
import type { Breadcrumb, ObservabilityConfig, TelemetryEvent } from '../core/types';

export interface ObservabilityWrapperProps {
  config: ObservabilityConfig;
  children: ReactNode;
  /** Custom crash fallback passed through to the inner ErrorBoundary. */
  fallback?: ReactNode;
}

/**
 * ObservabilityWrapper is the single entrypoint developers add to their tree.
 *
 * It composes all four observability layers in the correct order:
 *
 * ```
 * ObservabilityWrapper
 *   ├── TelemetryBuffer     — batches & ships events off-thread
 *   ├── EventTracker        — global click instrumentation (event delegation)
 *   ├── PerformanceMonitor  — real-time API latency via PerformanceObserver
 *   └── ErrorBoundary       — crash capture + breadcrumb context
 *         └── {children}
 * ```
 *
 * ## Sampling
 *
 * When a session is **not** sampled (`Math.random() >= sampleRate`), all
 * subsystems are completely skipped. Unsampled users bear zero overhead —
 * no listeners, no allocations, no network calls.
 */
export class ObservabilityWrapper extends Component<ObservabilityWrapperProps> {
  private buffer: TelemetryBuffer | null = null;
  private eventTracker: EventTracker | null = null;
  private perfMonitor: PerformanceMonitor | null = null;
  private sessionId = '';
  private sampled = false;

  componentDidMount(): void {
    const { config } = this.props;
    const sampleRate = config.sampleRate ?? 1.0;

    this.sampled = Math.random() < sampleRate;
    if (!this.sampled) return;

    this.sessionId = generateSessionId();
    this.buffer = new TelemetryBuffer(config.endpoint);

    const onEvent = (event: TelemetryEvent): void => {
      if (config.debug) {
        // eslint-disable-next-line no-console
        console.debug('[observe-it]', event.type, event);
      }
      this.buffer?.push(event);
    };

    this.eventTracker = new EventTracker(
      this.sessionId,
      config.breadcrumbLimit ?? 10,
      onEvent,
    );

    this.perfMonitor = new PerformanceMonitor(
      this.sessionId,
      config.performanceThreshold ?? 500,
      onEvent,
    );
  }

  componentWillUnmount(): void {
    this.eventTracker?.destroy();
    this.perfMonitor?.destroy();
    this.buffer?.destroy();
  }

  private handleError = (
    error: Error,
    info: ErrorInfo,
    breadcrumbs: readonly Breadcrumb[],
  ): void => {
    if (!this.sampled || !this.buffer) return;

    this.buffer.push({
      id: generateId(),
      type: 'error',
      timestamp: Date.now(),
      sessionId: this.sessionId,
      payload: {
        message: error.message,
        stack: error.stack ?? '',
        componentStack: info.componentStack ?? '',
        // Spread into a new array to satisfy Record<string, unknown> value type.
        breadcrumbs: [...breadcrumbs],
      },
    });
  };

  private getBreadcrumbs = (): readonly Breadcrumb[] => {
    return this.eventTracker?.getBreadcrumbs() ?? [];
  };

  render(): ReactNode {
    return (
      <ErrorBoundary
        onError={this.handleError}
        getBreadcrumbs={this.getBreadcrumbs}
        fallback={this.props.fallback}
      >
        {this.props.children}
      </ErrorBoundary>
    );
  }
}
