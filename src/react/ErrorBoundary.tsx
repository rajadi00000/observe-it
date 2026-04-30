import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import type { Breadcrumb } from '../core/types';

export interface ErrorBoundaryProps {
  children: ReactNode;
  /** Called whenever a descendant component throws during render. */
  onError: (error: Error, info: ErrorInfo, breadcrumbs: readonly Breadcrumb[]) => void;
  /** Callback that returns the current breadcrumb trail at crash time. */
  getBreadcrumbs: () => readonly Breadcrumb[];
  /**
   * Custom fallback UI. When omitted, the built-in recovery screen is shown.
   * The built-in screen provides a "Try Again" button that resets component
   * state without forcing a full page reload.
   */
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * ErrorBoundary is a React class component — the only way to implement
 * `getDerivedStateFromError` and `componentDidCatch`, which have no hooks
 * equivalent as of React 18.
 *
 * On catch it:
 * 1. Reads the current interaction breadcrumbs (the "what did they click?").
 * 2. Forwards the enriched report to the telemetry pipeline.
 * 3. Renders a recovery UI instead of a blank screen.
 *
 * The "Try Again" reset calls `setState` to clear `hasError`, which causes
 * React to re-mount the subtree with a clean slate — no page reload required.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const breadcrumbs = this.props.getBreadcrumbs();
    this.props.onError(error, info, breadcrumbs);
  }

  private reset = (): void => {
    this.setState({ hasError: false, error: null });
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    if (this.props.fallback) return this.props.fallback;

    return (
      <div role="alert" style={containerStyle}>
        <div style={cardStyle}>
          <h2 style={titleStyle}>Something went wrong</h2>
          <p style={messageStyle}>
            The error has been captured and logged automatically. You can try
            to recover without a full page reload.
          </p>
          {this.state.error && (
            <pre style={codeStyle}>{this.state.error.message}</pre>
          )}
          <button type="button" style={buttonStyle} onClick={this.reset}>
            Try Again
          </button>
        </div>
      </div>
    );
  }
}

// Inline styles — zero CSS dependencies so the boundary renders correctly
// regardless of whether the host app's stylesheet has loaded.
const containerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '100%',
  padding: '2rem',
  fontFamily: 'system-ui, -apple-system, sans-serif',
};

const cardStyle: React.CSSProperties = {
  maxWidth: 500,
  textAlign: 'center',
};

const titleStyle: React.CSSProperties = {
  fontSize: '1.5rem',
  fontWeight: 700,
  margin: '0 0 0.75rem',
  color: '#111',
};

const messageStyle: React.CSSProperties = {
  color: '#555',
  marginBottom: '1rem',
  lineHeight: 1.6,
};

const codeStyle: React.CSSProperties = {
  background: '#fef2f2',
  border: '1px solid #fecaca',
  borderRadius: 6,
  padding: '0.75rem 1rem',
  fontSize: '0.8rem',
  textAlign: 'left',
  overflowX: 'auto',
  marginBottom: '1.5rem',
  color: '#be123c',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
};

const buttonStyle: React.CSSProperties = {
  padding: '0.6rem 1.4rem',
  background: '#2563eb',
  color: '#fff',
  border: 'none',
  borderRadius: 6,
  cursor: 'pointer',
  fontSize: '1rem',
  fontWeight: 500,
};
