// Unit tests: src/server/js/head/03-values.js (Timestamp <-> ISO text, side table, server-time fields, plain copy).
'use strict';
const test = require('node:test');
const assert = require('assert');
const { load, Timestamp, SERVER_TS } = require('../lib/load');
const { SRS } = load(['03-values.js']);
const V = SRS.values;
const J = (x) => JSON.parse(JSON.stringify(x));
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return 'no error'; };

test('read: Timestamps become ISO text, deep (maps and lists), other values unchanged', () => {
  const t1 = Timestamp.fromIso('2026-12-11T14:03:00.000Z'), t2 = Timestamp.fromIso('2026-01-02T03:04:05.678Z');
  const out = V.readDoc('companies/c/jobs/a', { at: t1, n: 3, s: 'x', b: false, z: null, m: { x: [1, { y: t2 }] } });
  assert.deepStrictEqual(J(out), { at: '2026-12-11T14:03:00.000Z', n: 3, s: 'x', b: false, z: null, m: { x: [1, { y: '2026-01-02T03:04:05.678Z' }] } });
});
test('write: an unchanged ISO value read from a Timestamp is written back as the SAME Timestamp', () => {
  const t1 = Timestamp.fromIso('2026-12-11T14:03:00.000Z'), t2 = Timestamp.fromIso('2026-01-02T03:04:05.678Z');
  const p = 'companies/c/jobs/b';
  const app = V.readDoc(p, { at: t1, m: { x: [1, { y: t2 }] }, name: 'A' });
  const back = V.toServer(p, J(app), 'set');
  assert.strictEqual(back.at, t1);
  assert.strictEqual(back.m.x[1].y, t2);
  assert.strictEqual(back.name, 'A');
  // changed value: stays text
  const ch = J(app); ch.at = '2026-12-12T00:00:00.000Z';
  assert.strictEqual(V.toServer(p, ch, 'set').at, '2026-12-12T00:00:00.000Z');
  // another doc path: not restored
  assert.strictEqual(V.toServer('companies/c/jobs/other', J(app), 'set').at, '2026-12-11T14:03:00.000Z');
  // update: only the keys sent
  const up = V.toServer(p, { name: 'B' }, 'update');
  assert.deepStrictEqual(Object.keys(up), ['name']);
  assert.strictEqual(V.toServer(p, { at: app.at }, 'update').at, t1);
});
test('a list that moved keeps its Timestamps (matched by value in the same field shape, not by position)', () => {
  const t1 = Timestamp.fromIso('2026-12-01T10:00:00.000Z'), t2 = Timestamp.fromIso('2026-12-02T10:00:00.000Z');
  const p = 'companies/c/jobs/shift';
  const app = J(V.readDoc(p, { log: [{ at: t1, s: 'a' }, { at: t2, s: 'b' }] }));
  app.log.unshift({ at: '2026-12-03T10:00:00.000Z', s: 'new' }); // a new line in front: the old ones move down
  let back = V.toServer(p, app, 'set');
  assert.strictEqual(back.log[0].at, '2026-12-03T10:00:00.000Z');
  assert.strictEqual(back.log[1].at, t1);
  assert.strictEqual(back.log[2].at, t2);
  app.log.splice(1, 1); // the first old line removed
  back = V.toServer(p, app, 'set');
  assert.strictEqual(back.log[1].at, t2);
  // the same ISO text in another field shape is not turned into a Timestamp
  assert.strictEqual(V.toServer(p, { note: '2026-12-01T10:00:00.000Z', log: [{ s: '2026-12-01T10:00:00.000Z' }] }, 'set').note, '2026-12-01T10:00:00.000Z');
  assert.strictEqual(V.toServer(p, { log: [{ s: '2026-12-01T10:00:00.000Z' }] }, 'set').log[0].s, '2026-12-01T10:00:00.000Z');
});
test('a doc read again without Timestamps forgets the old ones', () => {
  const p = 'companies/c/jobs/c';
  const t1 = Timestamp.fromIso('2026-12-11T14:03:00.000Z');
  V.readDoc(p, { at: t1 });
  V.readDoc(p, { at: '2026-12-11T14:03:00.000Z' });
  assert.strictEqual(V.toServer(p, { at: '2026-12-11T14:03:00.000Z' }, 'set').at, '2026-12-11T14:03:00.000Z');
  V.readDoc(p, { at: t1 }); V.readDoc(p, null);
  assert.strictEqual(V.toServer(p, { at: '2026-12-11T14:03:00.000Z' }, 'set').at, '2026-12-11T14:03:00.000Z');
});
test('server-time fields: accesslog.at becomes serverTimestamp(); other paths and missing fields unchanged', () => {
  assert.deepStrictEqual(J(V.serverTimeFields('companies/c/accesslog/ax_1')), ['at']);
  assert.deepStrictEqual(J(V.serverTimeFields('companies/c/jobs/j1')), []);
  assert.deepStrictEqual(J(V.serverTimeFields('companies/c/accesslog')), []);
  assert.deepStrictEqual(J(V.serverTimeFields('companies/c/x/accesslog/ax_1')), []);
  const w = V.toServer('companies/c/accesslog/ax_1', { at: '2026-12-11T14:03:00.000Z', byId: 'u1' }, 'set');
  assert.strictEqual(w.at, SERVER_TS);
  assert.strictEqual(w.byId, 'u1');
  assert.ok(!('at' in V.toServer('companies/c/accesslog/ax_2', { byId: 'u1' }, 'set')));
  assert.strictEqual(V.toServer('companies/c/jobs/j1', { at: '2026-12-11T14:03:00.000Z' }, 'set').at, '2026-12-11T14:03:00.000Z');
});
test('write copy is plain JSON, like MemDB (undefined left out, Date -> ISO, NaN -> null)', () => {
  const w = V.toServer('companies/c/jobs/d', { a: undefined, d: new Date('2026-12-11T14:03:00.000Z'), n: NaN, l: [undefined, 1], m: { u: undefined, k: 1 } }, 'set');
  assert.deepStrictEqual(J(w), { d: '2026-12-11T14:03:00.000Z', n: null, l: [null, 1], m: { k: 1 } });
  assert.ok(!('a' in w));
});
test('write refuses non-records (invalid-argument)', () => {
  assert.strictEqual(code(() => V.toServer('companies/c/jobs/e', [1], 'set')), 'invalid-argument');
  assert.strictEqual(code(() => V.toServer('companies/c/jobs/e', null, 'set')), 'invalid-argument');
  const circ = {}; circ.self = circ;
  assert.strictEqual(code(() => V.toServer('companies/c/jobs/e', circ, 'set')), 'invalid-argument');
});
