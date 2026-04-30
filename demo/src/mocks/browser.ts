import { setupWorker } from 'msw/browser';
import { handlers } from './handlers';

/**
 * MSW service worker for the dev demo.
 *
 * Intercepts `POST /api/logs` and logs a pretty summary to the console instead
 * of hitting a real backend. This makes the demo fully self-contained — every
 * telemetry event shows up as a green `[MSW]` entry in DevTools → Console AND
 * as a `204` in DevTools → Network.
 */
export const worker = setupWorker(...handlers);
