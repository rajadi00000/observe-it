import React from 'react';
import ReactDOM from 'react-dom/client';
import { ObservabilityWrapper } from 'observe-it';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ObservabilityWrapper
      config={{
        endpoint: '/api/logs',
        sampleRate: 1.0,           // Track all sessions in the demo
        performanceThreshold: 300, // Flag requests > 300ms (lower for demo visibility)
        breadcrumbLimit: 10,
        debug: true,               // Log every event to the console
      }}
    >
      <App />
    </ObservabilityWrapper>
  </React.StrictMode>,
);
