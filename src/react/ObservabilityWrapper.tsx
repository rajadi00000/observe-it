import { Component, type ErrorInfo, type ReactNode } from 'react';
import { TelemetryBuffer } from '../core/TelemetryBuffer';
import { EventTracker } from '../core/EventTracker';
import { PerformanceMonitor } from '../core/PerformanceMonitor';
import { GlobalErrorTracker } from '../core/GlobalErrorTracker';
import { NavigationTracker } from '../core/NavigationTracker';
import { VitalsMonitor } from '../core/VitalsMonitor';
import { ErrorBoundary } from './ErrorBoundary';
import { ObservabilityContext, type ObservabilityContextValue } from './ObservabilityContext';
import { generateId, generateSessionId, getSamplingDecision } from '../core/utils';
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
 * It composes all observability layers in the correct order:
 *
 * ```
 * ObservabilityWrapper (provides ObservabilityContext)
 *   ├── TelemetryBuffer        — batches & ships events off-thread
 *   ├── EventTracker           — global click instrumentation (event delegation)
 *   ├── PerformanceMonitor     — real-time API latency via PerformanceObserver
 *   ├── GlobalErrorTracker     — window.onerror + unhandledrejection
 *   ├── NavigationTracker      — SPA route changes via History API patch
 *   ├── VitalsMonitor          — Core Web Vitals (CLS, INP, LCP, FCP, TTFB)
 *   └── ErrorBoundary          — React crash capture + breadcrumb context
 *         └── {children}
 * ```
 *
 * ## Sampling
 *
 * When a session is not sampled, all subsystems are completely skipped —
 * no listeners, no allocations, no network calls. The sampling decision is
 * persisted in `sessionStorage` so it stays stable across hot-reloads and
 * React strict-mode double-mounts.
 */
export class ObservabilityWrapper extends Component<ObservabilityWrapperProps> {
  private buffer: TelemetryBuffer | null = null;
  private eventTracker: EventTracker | null = null;
  private perfMonitor: PerformanceMonitor | null = null;
  private globalErrors: GlobalErrorTracker | null = null;
  private navTracker: NavigationTracker | null = null;
  private vitals: VitalsMonitor | null = null;
  private sessionId = '';
  private sampled = false;

  componentDidMount(): void {
    const { config } = this.props;

    // Sampling decision is persisted in sessionStorage — stable across
    // hot-reloads and double-mounts (React 18 strict mode).
    this.sampled = getSamplingDecision(config.sampleRate ?? 1.0);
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

    if (!config.disableGlobalErrors) {
      this.globalErrors = new GlobalErrorTracker(this.sessionId, onEvent);
    }

    if (!config.disableNavigation) {
      this.navTracker = new NavigationTracker(this.sessionId, onEvent);
    }

    if (!config.disableVitals) {
      this.vitals = new VitalsMonitor(this.sessionId, onEvent);
    }
  }

  componentWillUnmount(): void {
    this.eventTracker?.destroy();
    this.perfMonitor?.destroy();
    this.globalErrors?.destroy();
    this.navTracker?.destroy();
    this.vitals?.destroy();
    this.buffer?.destroy();
  }

  private handleError = (
    error: Error,
    info: ErrorInfo,
    breadcrumbs: readonly Breadcrumb[],
  ): void => {
    if (!this.sampled || !this.buffer) return;

    const MAX_STACK = 2_000;

    this.buffer.push({
      id: generateId(),
      type: 'error',
      timestamp: Date.now(),
      sessionId: this.sessionId,
      payload: {
        message: error.message,
        // Truncate stack traces to keep beacons within the 64 KB spec limit.
        stack: (error.stack ?? '').slice(0, MAX_STACK),
        componentStack: (info.componentStack ?? '').slice(0, MAX_STACK),
        breadcrumbs: [...breadcrumbs],
      },
    });
  };

  private getBreadcrumbs = (): readonly Breadcrumb[] => {
    return this.eventTracker?.getBreadcrumbs() ?? [];
  };

  /**
   * Stable arrow field — safe to pass as a context value without causing
   * consumer re-renders on every `ObservabilityWrapper` render.
   * Reads `this.sampled` and `this.sessionId` at call time, so it reflects
   * the correct post-mount state even though it is defined at class creation.
   */
  private track = (eventName: string, data?: Record<string, unknown>): void => {
    if (!this.sampled || !this.buffer) return;
    this.buffer.push({
      id: generateId(),
      type: 'custom',
      timestamp: Date.now(),
      sessionId: this.sessionId,
      payload: { eventName, ...data },
    });
  };

  render(): ReactNode {
    const contextValue: ObservabilityContextValue = {
      track: this.track,
      sampled: this.sampled,
      sessionId: this.sessionId,
    };

    return (
      <ObservabilityContext.Provider value={contextValue}>
        <ErrorBoundary
          onError={this.handleError}
          getBreadcrumbs={this.getBreadcrumbs}
          fallback={this.props.fallback}
        >
          {this.props.children}
        </ErrorBoundary>
      </ObservabilityContext.Provider>
    );
  }
}

export interface ObservabilityWrapperProps {
  config: ObservabilityConfig;
  children: ReactNode;
  /** Custom crash fallback passed through to the inner ErrorBoundary. */
  fallback?: ReactNode;
}

