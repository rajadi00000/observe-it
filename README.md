# observe-it

> Zero-main-thread-blocking observability wrapper for React applications.

An infrastructure-grade telemetry library built on bare browser APIs — no third-party dependencies. Every event is queued, processed during idle time, and shipped via a non-blocking beacon, ensuring your monitoring tool **never** degrades the app it monitors.

---

## System Design

```
User Action (click / crash / slow fetch / route change)
             │
             ▼
 ┌─────────────────────────────┐   ┌──────────────────────────────┐
 │     Global Click Listener   │   │      GlobalErrorTracker       │
 │       (EventTracker)        │   │  window.onerror              │
 │  Element.closest('[data-    │   │  window.unhandledrejection    │
 │  track-id]')                │   └──────────────┬───────────────┘
 └──────────────┬──────────────┘                  │
                │                                 │
 ┌──────────────┴──────────────────────────────────┴────────────────┐
 │                       TelemetryBuffer                            │
 │  push() → scheduleIdleFlush() → requestIdleCallback / setTimeout │
 └────────────────────────────────────┬─────────────────────────────┘
              ┌──────────────┬────────┘
              │              │
 ┌────────────┴─────┐  ┌─────┴─────────────┐  ┌───────────────────┐
 │ NavigationTracker│  │ PerformanceMonitor │  │   VitalsMonitor   │
 │ history.pushState│  │ PerformanceObserver│  │ web-vitals library│
 │ replaceState     │  │ fetch/XHR > 500ms  │  │ CLS,INP,LCP,FCP,  │
 │ popstate         │  │ TTFB calculation   │  │ TTFB              │
 └──────────────────┘  └────────────────────┘  └───────────────────┘
              │
              ▼
    navigator.sendBeacon(endpoint, batch)
              │
              ▼
    POST /api/logs  ──────────►  Supabase / Firebase / any HTTP endpoint

 ┌────────────────────────────────────────────────────────────────┐
 │                      React ErrorBoundary                       │
 │  componentDidCatch → merges error with interaction breadcrumbs │
 │  "Try Again" resets state without a page reload                │
 └────────────────────────────────────────────────────────────────┘
```

---

## The Observer Effect Problem

> How do you ensure your monitoring tool doesn't slow down the app it monitors?

| Concern | Solution | Rationale |
|---|---|---|
| Blocking the main thread | `requestIdleCallback` | Defers all network writes to browser-idle gaps; cannot cause jank |
| Data loss on tab close | `navigator.sendBeacon` | OS-level fire-and-forget; completes after the page is gone |
| Per-element listener overhead | Event delegation on `window` | One listener; zero marginal cost as the app grows |
| Telemetry errors crashing the app | All subsystems wrapped in try/catch | Monitoring code **must** be invisible to the end user |
| High ingestion costs at scale | `sampleRate` config (0–1) | Track only a fraction of sessions in production |
| Safari / older browser support | `setTimeout` fallback | Graceful degradation when `requestIdleCallback` is unavailable |
| Oversized beacon payloads | String truncation + batch splitting | Stays within the sendBeacon ~64 KB spec limit |
| Inconsistent sampling on hot-reload | `sessionStorage` persistence | Decision is stable for the entire session, not re-rolled on re-mount |

---

## Quick Start

```bash
npm install observe-it
```

```tsx
import { ObservabilityWrapper } from 'observe-it';

export function Root() {
  return (
    <ObservabilityWrapper
      config={{
        endpoint: '/api/logs',
        sampleRate: 0.1,           // Only track 10% of users to save costs
        performanceThreshold: 500, // Flag API calls slower than 500 ms
        debug: false,
        // Optional — all default to false (enabled):
        // disableVitals: false,        // Core Web Vitals reporting
        // disableNavigation: false,    // SPA route-change tracking
        // disableGlobalErrors: false,  // window.onerror + unhandledrejection
      }}
    >
      <App />
    </ObservabilityWrapper>
  );
}
```

### Manual Tracking via `useObservability`

For events that can't be expressed as HTML attributes (form submits, A/B exposures, checkout steps), use the hook:

```tsx
import { useObservability } from 'observe-it';

function CheckoutForm() {
  const { track } = useObservability();

  const handleSubmit = () => {
    track('checkout-completed', { step: 4, total: 149.99, currency: 'USD' });
  };
}
```

### Tracking Interactions

Add `data-track-id` to any element. No component code changes required.

```html
<button data-track-id="add-to-cart">Add to Cart</button>
<nav    data-track-id="main-nav">…</nav>
<li     data-track-id="product-item">…</li>
```

The tracker uses `Element.closest()` to walk up the DOM, so placing the
attribute on a container element covers all of its children automatically.

---

## API Reference

### `<ObservabilityWrapper>`

| Prop | Type | Required | Description |
|---|---|---|---|
| `config` | `ObservabilityConfig` | ✅ | See table below |
| `fallback` | `ReactNode` | — | Custom crash UI (overrides the built-in recovery screen) |

### `ObservabilityConfig`

| Property | Type | Default | Description |
|---|---|---|---|
| `endpoint` | `string` | required | URL that receives a `POST` with a JSON array of `TelemetryEvent` |
| `sampleRate` | `0–1` | `1.0` | Fraction of user sessions to instrument |
| `performanceThreshold` | `number` (ms) | `500` | Requests slower than this emit a `"performance"` event |
| `breadcrumbLimit` | `number` | `10` | Max interactions stored before oldest is evicted |
| `debug` | `boolean` | `false` | Log every event to the browser console |

### `TelemetryEvent` Schema

```typescript
{
  id: string;        // UUID (crypto.randomUUID) or timestamp fallback
  type: 'click' | 'error' | 'performance' | 'navigation';
  timestamp: number; // Date.now() — Unix ms
  sessionId: string; // Tab-scoped ID from sessionStorage

  // Payload shape per type:
  // click       → { trackId: string, elementTag: string }
  // error       → { message, stack, componentStack, breadcrumbs: Breadcrumb[] }
  // performance → { url, duration, ttfb, threshold }
}
```

---

## Backend Examples

### Next.js App Router

```typescript
// app/api/logs/route.ts
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const events = await req.json();
  // Insert into Supabase, Postgres, or any datastore here
  console.log('[telemetry]', JSON.stringify(events, null, 2));
  return new NextResponse(null, { status: 204 });
}
```

### Supabase Edge Function

```typescript
// supabase/functions/logs/index.ts
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

Deno.serve(async (req) => {
  const events = await req.json();
  await supabase.from('telemetry_events').insert(events);
  return new Response(null, { status: 204 });
});
```

---

## Local Development

```bash
git clone <repo> && cd observe-it
npm install

# Start the interactive demo (http://localhost:3000)
npm run dev

# Type-check the full project
npm run type-check

# Build the distributable library
npm run build
```

Open DevTools → **Console** to see live telemetry events (debug mode is
enabled in the demo). Open DevTools → **Network** to watch `sendBeacon`
calls appear when the idle callback fires.

---

## Architecture Decision Log

### Why `requestIdleCallback` instead of `setTimeout(fn, 0)`?

`setTimeout(fn, 0)` is still scheduled in the task queue and can compete
with frame rendering. `requestIdleCallback` is explicitly scheduled by the
browser's task scheduler into a gap between frames where no layout, paint,
or script work is pending. It cannot cause jank.

### Why `navigator.sendBeacon` instead of `fetch`?

When a user closes a tab, any in-flight `fetch` requests are cancelled by
the browser. `sendBeacon` enqueues a low-priority HTTP request at the browser
(and OS) network layer before page teardown. It is designed precisely for
analytics and telemetry delivery.

### Why Event Delegation instead of wrapping every component?

Wrapping: every developer must call `track('click', id)` → maintenance
burden, typo risk, easy to forget. Delegation: one listener on `window`,
zero per-component code. The wrapper is invisible to the rest of the codebase.

### Why a class component for ErrorBoundary?

As of React 18, `getDerivedStateFromError` and `componentDidCatch` are only
available on class components. There is no hooks-based equivalent. This is an
intentional React design decision and is unlikely to change.

---

## Project Structure

```
observe-it/
├── src/
│   ├── core/
│   │   ├── types.ts              # Shared TypeScript event schemas
│   │   ├── utils.ts              # generateId, generateSessionId
│   │   ├── TelemetryBuffer.ts    # Phase 1 — idle flush + sendBeacon
│   │   ├── EventTracker.ts       # Phase 2 — delegated click listener
│   │   └── PerformanceMonitor.ts # Phase 3 — PerformanceObserver
│   ├── react/
│   │   ├── ErrorBoundary.tsx     # Phase 4 — crash capture + recovery UI
│   │   ├── ObservabilityWrapper.tsx  # Composite entrypoint component
│   │   └── index.ts
│   └── index.ts                  # Public library exports
├── demo/                         # Interactive demo application
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       └── CrashyButton.tsx
├── vite.config.ts                # Dev server + library build (dual-mode)
├── tsconfig.json
└── package.json
```
