// ── React components ──────────────────────────────────────────────────────────
export { ObservabilityWrapper } from './react/ObservabilityWrapper';
export type { ObservabilityWrapperProps } from './react/ObservabilityWrapper';
export { ErrorBoundary } from './react/ErrorBoundary';
export type { ErrorBoundaryProps } from './react/ErrorBoundary';

// ── Core classes (usable outside React, e.g. vanilla JS) ─────────────────────
export { TelemetryBuffer } from './core/TelemetryBuffer';
export { EventTracker } from './core/EventTracker';
export { PerformanceMonitor } from './core/PerformanceMonitor';

// ── Types ────────────────────────────────────────────────────────────────────
export type {
  TelemetryEvent,
  EventType,
  Breadcrumb,
  PerformanceWarning,
  ObservabilityConfig,
} from './core/types';
