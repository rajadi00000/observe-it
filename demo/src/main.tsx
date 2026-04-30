import React from 'react';
import ReactDOM from 'react-dom/client';
import { ObservabilityWrapper } from 'observe-it';
import App from './App';

async function prepare(): Promise<void> {
  if (import.meta.env.DEV) {
    // Start MSW so POST /api/logs is intercepted and logged locally.
    // Remove this block when deploying — the real backend takes over.
    const { worker } = await import('./mocks/browser');
    await worker.start({
      onUnhandledRequest: 'bypass', // don't warn on non-intercepted requests
    });
  }
}

prepare().then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <ObservabilityWrapper
        config={{
          endpoint: '/api/logs',
          sampleRate: 1.0,           // Track all sessions in the demo
          performanceThreshold: 300, // Flag requests > 300ms (lower for demo visibility)
          breadcrumbLimit: 10,
          debug: true,               // Log every event individually to console
          // All optional features are enabled by default:
          // disableVitals: false
          // disableNavigation: false
          // disableGlobalErrors: false
        }}
      >
        <App />
      </ObservabilityWrapper>
    </React.StrictMode>,
  );
});
