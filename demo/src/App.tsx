import React, { useState } from 'react';
import { useObservability } from 'observe-it';
import { CrashyButton } from './CrashyButton';

type ApiState = 'idle' | 'loading' | 'done' | 'error';

export default function App() {
  const [count, setCount] = useState(0);
  const [apiState, setApiState] = useState<ApiState>('idle');
  const [apiNote, setApiNote] = useState('');
  const [customSent, setCustomSent] = useState(false);

  const { track } = useObservability();

  const handleSlowApi = async () => {
    setApiState('loading');
    setApiNote('');
    try {
      // Real network request — PerformanceObserver captures the actual timing.
      // Open DevTools → Console to see the performance event if duration > 300ms.
      const res = await fetch('https://jsonplaceholder.typicode.com/posts/1');
      await res.json();
      setApiState('done');
      setApiNote(
        'Done! If the request exceeded 300 ms, a ⚡ performance event was logged to the console.',
      );
    } catch {
      setApiState('error');
      setApiNote('Request failed — check your network connection.');
    }
  };

  const handleCustomTrack = () => {
    track('demo-form-submitted', { step: 3, cartTotal: 49.99, currency: 'USD' });
    setCustomSent(true);
    setTimeout(() => setCustomSent(false), 2500);
  };

  return (
    <div style={appStyle}>
      <header style={headerStyle}>
        <div>
          <h1 style={h1Style}>observe-it</h1>
          <p style={subtitleStyle}>
            Zero-main-thread-blocking observability for React
          </p>
        </div>
        <div style={badgeRow}>
          <Badge label="requestIdleCallback" color="#0ea5e9" />
          <Badge label="sendBeacon" color="#8b5cf6" />
          <Badge label="PerformanceObserver" color="#10b981" />
          <Badge label="Core Web Vitals" color="#f59e0b" />
          <Badge label="MSW" color="#e879f9" />
        </div>
      </header>

      <main style={mainStyle}>
        {/* ── Phase 1 callout ─────────────────────────────────────────── */}
        <div style={calloutStyle}>
          <strong>All events POST to <code>/api/logs</code> — intercepted by MSW.</strong>
          {' '}Open <strong>DevTools → Console</strong> to see the{' '}
          <span style={{ color: '#10b981' }}>[MSW]</span> summary and individual{' '}
          <span style={{ color: '#7dd3fc' }}>[observe-it]</span> events.
          Check <strong>DevTools → Network</strong> to see the{' '}
          <code>sendBeacon</code> calls fire with a real <strong>204</strong> status.
        </div>

        {/* ── Phase 2: Event delegation ───────────────────────────────── */}
        <section style={sectionStyle}>
          <h2 style={sectionTitle}>Phase 2 — Event Delegation</h2>
          <p style={bodyText}>
            Only <code>data-track-id</code> attributes — no <code>onClick</code>{' '}
            tracking calls. A single delegated listener on <code>window</code>{' '}
            picks them up automatically, including dynamic elements.
          </p>
          <div style={buttonRow}>
            <button
              type="button"
              data-track-id="counter-increment"
              onClick={() => setCount((c) => c + 1)}
              style={primaryBtn}
            >
              + Increment — count: {count}
            </button>
            <button
              type="button"
              data-track-id="counter-reset"
              onClick={() => setCount(0)}
              style={secondaryBtn}
            >
              Reset
            </button>
          </div>
        </section>

        {/* ── Phase 3: Performance monitor ────────────────────────────── */}
        <section style={sectionStyle}>
          <h2 style={sectionTitle}>Phase 3 — Performance Monitor</h2>
          <p style={bodyText}>
            Fires a real <code>fetch</code> to a public API.{' '}
            <code>PerformanceObserver</code> reads the resource timing entry and
            emits a warning if the duration exceeds{' '}
            <strong>300 ms</strong> (the demo threshold).
          </p>
          <button
            type="button"
            data-track-id="api-trigger"
            onClick={handleSlowApi}
            disabled={apiState === 'loading'}
            style={apiState === 'loading' ? disabledBtn : primaryBtn}
          >
            {apiState === 'loading' ? 'Fetching…' : 'Trigger API Call'}
          </button>
          {apiNote && (
            <p style={noteStyle}>
              {apiState === 'error' ? '❌' : '✅'} {apiNote}
            </p>
          )}
        </section>

        {/* ── Phase 4: Error boundary ──────────────────────────────────── */}
        <section style={sectionStyle}>
          <h2 style={sectionTitle}>Phase 4 — Error Boundary + Breadcrumbs</h2>
          <p style={bodyText}>
            Click some buttons above to build a breadcrumb trail, then trigger
            the crash. The error report will include all previous interactions
            as context. Use <strong>"Try Again"</strong> to recover without a
            page reload.
          </p>
          <CrashyButton />
        </section>

        {/* ── Phase 5: useObservability hook ──────────────────────────── */}
        <section style={sectionStyle}>
          <h2 style={sectionTitle}>Phase 5 — <code>useObservability</code> Hook</h2>
          <p style={bodyText}>
            For events that can't be expressed as HTML attributes (form submits,
            A/B exposures, checkout steps), call <code>track()</code> directly.
            It goes through the same <code>TelemetryBuffer</code>, so it inherits
            all zero-blocking guarantees.
          </p>
          <pre style={snippetStyle}>{`const { track } = useObservability();
track('form-submitted', { step: 3, cartTotal: 49.99 });`}</pre>
          <button
            type="button"
            data-track-id="manual-track"
            onClick={handleCustomTrack}
            style={primaryBtn}
          >
            {customSent ? '✅ Sent!' : 'Send Custom Event'}
          </button>
        </section>

        {/* ── Phase 6: Core Web Vitals / Global Errors callout ────────── */}
        <section style={sectionStyle}>
          <h2 style={sectionTitle}>Phase 6 — Core Web Vitals + Global Errors</h2>
          <p style={bodyText}>
            <strong>Core Web Vitals</strong> (CLS, INP, LCP, FCP, TTFB) are
            reported automatically via{' '}
            <code>web-vitals</code> when the page tab loses focus or the user
            navigates away. Refresh the page and switch tabs — you should see a{' '}
            <code>vital</code> event in the console.
          </p>
          <p style={bodyText}>
            <strong>Global errors</strong> (<code>window.onerror</code>) and{' '}
            <strong>unhandled promise rejections</strong> are also captured.
            These two types catch crashes that happen outside React's component
            tree — third-party scripts, raw async callbacks, etc.
          </p>
        </section>
      </main>
    </div>
  );
}

// ── Small badge component ──────────────────────────────────────────────────────
function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span
      style={{
        padding: '0.25rem 0.65rem',
        background: `${color}22`,
        color,
        border: `1px solid ${color}55`,
        borderRadius: 999,
        fontSize: '0.75rem',
        fontWeight: 600,
        fontFamily: 'monospace',
      }}
    >
      {label}
    </span>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────────
const appStyle: React.CSSProperties = {
  minHeight: '100dvh',
  background: '#0f172a',
  color: '#e2e8f0',
  fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
};

const headerStyle: React.CSSProperties = {
  padding: '2rem',
  borderBottom: '1px solid #1e293b',
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  flexWrap: 'wrap',
  gap: '1rem',
};

const h1Style: React.CSSProperties = {
  margin: 0,
  fontSize: '1.8rem',
  fontWeight: 700,
  letterSpacing: '-0.02em',
};

const subtitleStyle: React.CSSProperties = {
  margin: '0.25rem 0 0',
  color: '#64748b',
  fontSize: '0.95rem',
};

const badgeRow: React.CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  flexWrap: 'wrap',
  alignItems: 'center',
};

const mainStyle: React.CSSProperties = {
  maxWidth: 720,
  margin: '0 auto',
  padding: '2rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '1.5rem',
};

const calloutStyle: React.CSSProperties = {
  background: '#0c1a2e',
  border: '1px solid #1e3a5f',
  borderRadius: 8,
  padding: '1rem 1.25rem',
  fontSize: '0.9rem',
  color: '#93c5fd',
  lineHeight: 1.6,
};

const sectionStyle: React.CSSProperties = {
  background: '#1e293b',
  borderRadius: 12,
  padding: '1.5rem',
};

const sectionTitle: React.CSSProperties = {
  margin: '0 0 0.5rem',
  fontSize: '1.05rem',
  fontWeight: 600,
  color: '#7dd3fc',
};

const bodyText: React.CSSProperties = {
  margin: '0 0 1rem',
  color: '#94a3b8',
  lineHeight: 1.65,
  fontSize: '0.93rem',
};

const buttonRow: React.CSSProperties = {
  display: 'flex',
  gap: '0.75rem',
  flexWrap: 'wrap',
};

const baseBtn: React.CSSProperties = {
  padding: '0.6rem 1.2rem',
  border: 'none',
  borderRadius: 6,
  cursor: 'pointer',
  fontWeight: 500,
  fontSize: '0.95rem',
};

const primaryBtn: React.CSSProperties = {
  ...baseBtn,
  background: '#2563eb',
  color: '#fff',
};

const secondaryBtn: React.CSSProperties = {
  ...baseBtn,
  background: '#334155',
  color: '#e2e8f0',
};

const disabledBtn: React.CSSProperties = {
  ...baseBtn,
  background: '#334155',
  color: '#64748b',
  cursor: 'not-allowed',
};

const noteStyle: React.CSSProperties = {
  marginTop: '0.75rem',
  fontSize: '0.875rem',
  color: '#94a3b8',
  lineHeight: 1.5,
};

const snippetStyle: React.CSSProperties = {
  background: '#0f172a',
  border: '1px solid #334155',
  borderRadius: 6,
  padding: '0.75rem 1rem',
  fontSize: '0.82rem',
  color: '#7dd3fc',
  fontFamily: 'monospace',
  marginBottom: '1rem',
  overflowX: 'auto',
};
