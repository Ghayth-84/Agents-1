"use strict";
// Event-age guard for the event triggers with retry: true (review round 3, S1). A retried event that keeps failing
// (a permanent error) would be tried again for the whole retry window. After MAX_EVENT_AGE_MS the event is dropped
// with ONE warning line (the run then ends without an error, so it is not retried again). The daily jobs pick the
// work up: sweepDownloadTokens (token strip) and catchUpTagFileCopies (record copies).
// event.time = when the event happened (CloudEvents "time"); it stays the same on every retry of that event.

const MAX_EVENT_AGE_MS = 60 * 60 * 1000;

// true only when event.time is a readable time older than maxAgeMs. No or unreadable time: false (the event runs).
function eventTooOld(event, nowMs, maxAgeMs = MAX_EVENT_AGE_MS) {
  const t = Date.parse(event && event.time);
  return Number.isFinite(t) && nowMs - t > maxAgeMs;
}

// handler wrapped with the guard. now: the clock (tests pass a fake one).
function withEventAgeGuard(name, handler, { log = console, now = Date.now, maxAgeMs = MAX_EVENT_AGE_MS } = {}) {
  return async (event) => {
    if (eventTooOld(event, now(), maxAgeMs)) {
      log.warn(`${name}: event older than ${Math.round(maxAgeMs / 60000)} min, dropped (no more retries); `
        + "the daily job does this work", { eventId: event && event.id, time: event && event.time });
      return;
    }
    return handler(event);
  };
}

module.exports = { MAX_EVENT_AGE_MS, eventTooOld, withEventAgeGuard };
