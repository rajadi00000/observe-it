import { http, HttpResponse } from 'msw';
import type { TelemetryEvent } from 'observe-it';

export const handlers = [
  http.post('/api/logs', async ({ request }) => {
    const events = (await request.json()) as TelemetryEvent[];

    // Group by type for a readable console summary.
    const summary = events.reduce<Record<string, number>>((acc, e) => {
      acc[e.type] = (acc[e.type] ?? 0) + 1;
      return acc;
    }, {});

    // eslint-disable-next-line no-console
    console.debug(
      `%c[MSW] POST /api/logs — ${events.length} event(s)`,
      'color: #10b981; font-weight: bold',
      summary,
      events,
    );

    // Return 204 No Content — the same contract expected in production.
    return new HttpResponse(null, { status: 204 });
  }),
];
