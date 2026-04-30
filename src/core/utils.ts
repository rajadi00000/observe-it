/**
 * Generates a unique identifier. Uses the Web Crypto API (UUID v4) when
 * available, falling back to a timestamp + random string for older runtimes.
 */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Returns the observability session ID for the current browser tab.
 *
 * The ID is written to `sessionStorage` on first call so it survives
 * SPA soft-navigations but is discarded when the tab is closed, keeping
 * sessions tightly scoped to a single user journey.
 */
export function generateSessionId(): string {
  const STORAGE_KEY = '__obs_sid__';
  try {
    let id = sessionStorage.getItem(STORAGE_KEY);
    if (!id) {
      id = generateId();
      sessionStorage.setItem(STORAGE_KEY, id);
    }
    return id;
  } catch {
    // sessionStorage may be blocked by browser policy (e.g. strict private mode).
    return generateId();
  }
}

/**
 * Determines whether the current session should be instrumented.
 *
 * The decision is persisted in `sessionStorage` so it remains stable across
 * hot-reloads, React strict-mode double-mounts, and SPA navigations within
 * the same tab. Without persistence, a `sampleRate: 0.1` config would roll
 * the dice every time `ObservabilityWrapper` re-mounts, producing inconsistent
 * coverage within a single user journey.
 */
export function getSamplingDecision(sampleRate: number): boolean {
  const STORAGE_KEY = '__obs_sampled__';
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (stored !== null) {
      return stored === '1';
    }
    const sampled = Math.random() < sampleRate;
    sessionStorage.setItem(STORAGE_KEY, sampled ? '1' : '0');
    return sampled;
  } catch {
    return Math.random() < sampleRate;
  }
}
