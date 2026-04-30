import React, { useState } from 'react';

/**
 * CrashyButton intentionally throws on the render cycle after the button is
 * clicked. This demonstrates that:
 *
 * 1. The ErrorBoundary catches the crash without a full page reload.
 * 2. The telemetry report is enriched with the breadcrumb trail from all
 *    previous data-track-id clicks (visible in the console).
 * 3. "Try Again" re-mounts this component from a clean state.
 */
export function CrashyButton() {
  const [shouldCrash, setShouldCrash] = useState(false);

  if (shouldCrash) {
    throw new Error(
      'Intentional render error from CrashyButton — check the console for the enriched error report with breadcrumbs.',
    );
  }

  return (
    <button
      type="button"
      data-track-id="crash-trigger"
      onClick={() => setShouldCrash(true)}
      style={style}
    >
      Trigger Crash → See ErrorBoundary + breadcrumbs
    </button>
  );
}

const style: React.CSSProperties = {
  padding: '0.6rem 1.2rem',
  background: '#dc2626',
  color: '#fff',
  border: 'none',
  borderRadius: 6,
  cursor: 'pointer',
  fontWeight: 500,
  fontSize: '0.95rem',
  transition: 'background 0.15s',
};
