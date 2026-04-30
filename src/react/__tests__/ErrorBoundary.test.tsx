import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { ErrorBoundary } from '../ErrorBoundary';

// React logs caught errors to console.error — suppress for test output cleanliness.
const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

afterAll(() => {
  consoleErrorSpy.mockRestore();
});

function Bomb({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) throw new Error('test explosion');
  return <div>Safe content</div>;
}

describe('ErrorBoundary', () => {
  it('renders children when there is no error', () => {
    render(
      <ErrorBoundary onError={vi.fn()} getBreadcrumbs={() => []}>
        <Bomb shouldThrow={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Safe content')).toBeInTheDocument();
  });

  it('renders the built-in fallback UI when a child throws', () => {
    render(
      <ErrorBoundary onError={vi.fn()} getBreadcrumbs={() => []}>
        <Bomb shouldThrow={true} />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/something went wrong/i)).toBeInTheDocument();
  });

  it('shows the error message in the built-in fallback', () => {
    render(
      <ErrorBoundary onError={vi.fn()} getBreadcrumbs={() => []}>
        <Bomb shouldThrow={true} />
      </ErrorBoundary>,
    );
    expect(screen.getByText(/test explosion/i)).toBeInTheDocument();
  });

  it('renders custom fallback prop instead of built-in UI', () => {
    render(
      <ErrorBoundary
        onError={vi.fn()}
        getBreadcrumbs={() => []}
        fallback={<div>My custom error screen</div>}
      >
        <Bomb shouldThrow={true} />
      </ErrorBoundary>,
    );
    expect(screen.getByText('My custom error screen')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('calls onError with the error and current breadcrumbs', () => {
    const onError = vi.fn();
    const breadcrumbs = [{ trackId: 'btn-1', timestamp: 1, elementTag: 'button' }];

    render(
      <ErrorBoundary onError={onError} getBreadcrumbs={() => breadcrumbs}>
        <Bomb shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(onError).toHaveBeenCalledOnce();
    const [error, , crumbs] = onError.mock.calls[0];
    expect(error.message).toBe('test explosion');
    expect(crumbs).toEqual(breadcrumbs);
  });

  it('"Try Again" button recovers the component tree without reloading', () => {
    // Use an external mutable ref so we can stop the component throwing
    // AFTER we've verified the error boundary caught it.
    // (A renderCount approach fails because React 18 dev double-invokes
    // the throwing component, incrementing the counter before the boundary catches.)
    const throwConfig = { shouldThrow: true };

    function ControlledBomb() {
      if (throwConfig.shouldThrow) throw new Error('controlled test error');
      return <div>Recovered</div>;
    }

    render(
      <ErrorBoundary onError={vi.fn()} getBreadcrumbs={() => []}>
        <ControlledBomb />
      </ErrorBoundary>,
    );

    // Verify the error boundary is showing the fallback UI.
    expect(screen.getByText(/something went wrong/i)).toBeInTheDocument();

    // Stop throwing, THEN click "Try Again" — the re-mounted subtree succeeds.
    throwConfig.shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    expect(screen.getByText('Recovered')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
