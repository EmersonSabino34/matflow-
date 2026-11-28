/**
 * Request-time clock for Server Components. Server Components render once
 * per request (behind a runtime data read), so reading the clock is safe;
 * wrapping it keeps that intent explicit.
 */
export function nowMs() {
  return Date.now();
}
