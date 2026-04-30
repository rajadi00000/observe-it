// ── React components & hooks ──────────────────────────────────────────────────
export { ObservabilityWrapper } from './react/ObservabilityWrapper';
export type { ObservabilityWrapperProps } from './react/ObservabilityWrapper';
export { ErrorBoundary } from './react/ErrorBoundary';
export type { ErrorBoundaryProps } from './react/ErrorBoundary';
export { ObservabilityContext, useObservability } from './react/ObservabilityContext';
export type { ObservabilityContextValue } from './react/ObservabilityContext';

// ── Core classes (usable outside React, e.g. vanilla JS) ─────────────────────
export { TelemetryBuffer } from './core/TelemetryBuffer';
export { EventTracker } from './core/EventTracker';
export { PerformanceMonitor } from './core/PerformanceMonitor';
export { GlobalErrorTracker } from './core/GlobalErrorTracker';
export { NavigationTracker } from './core/NavigationTracker';
export { VitalsMonitor } from './core/VitalsMonitor';

// ── Types ────────────────────────────────────────────────────────────────────
export type {
  TelemetryEvent,
  EventType,
  Breadcrumb,
  ClickPayload,
  ErrorPayload,
  PerformanceWarningPayload,
  PerformanceWarning,
  NavigationPayload,
  WebVitalsPayload,
  GlobalErrorPayload,
  UnhandledRejectionPayload,
  ObservabilityConfig,
} from './core/types';
