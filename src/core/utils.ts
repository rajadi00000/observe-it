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
