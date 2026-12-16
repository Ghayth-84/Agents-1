// Unit tests: src/server/js/head/02-paths.js (app path -> server path).
'use strict';
const test = require('node:test');
const assert = require('assert');
const { load } = require('../lib/load');
const { SRS } = load(['02-paths.js']);
const map = (p, cid = 'c1') => JSON.parse(JSON.stringify(SRS.paths.map(p, cid)));
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return 'no error'; };

test('app/config -> config/main; the "app" collection = the list of that one doc (read only, e.g. the export)', () => {
  assert.deepStrictEqual(map('app/config'), { kind: 'config', isDoc: true, appPath: 'app/config', fsPath: 'companies/c1/config/main', id: 'config', privPath: null });
  assert.deepStrictEqual(map('app'), { kind: 'appcol', isDoc: false, appPath: 'app', fsPath: 'companies/c1/config/main', id: 'app', privPath: null });
});
test('users -> members (+ private/main)', () => {
  assert.deepStrictEqual(map('users'), { kind: 'members', isDoc: false, appPath: 'users', fsPath: 'companies/c1/members', id: 'users', privPath: null });
  assert.deepStrictEqual(map('users/u1'), { kind: 'member', isDoc: true, appPath: 'users/u1', fsPath: 'companies/c1/members/u1', id: 'u1', privPath: 'companies/c1/members/u1/private/main' });
});
test('every other path gets companies/{cid}/ in front', () => {
  assert.deepStrictEqual(map('jobs'), { kind: 'plain', isDoc: false, appPath: 'jobs', fsPath: 'companies/c1/jobs', id: 'jobs', privPath: null });
  assert.deepStrictEqual(map('jobs/j1/notes/n1', 'Co_9-x'), { kind: 'plain', isDoc: true, appPath: 'jobs/j1/notes/n1', fsPath: 'companies/Co_9-x/jobs/j1/notes/n1', id: 'n1', privPath: null });
  assert.strictEqual(map('accesslog/ax_1').fsPath, 'companies/c1/accesslog/ax_1');
  assert.strictEqual(map('jobs/j1/events').isDoc, false);
});
test('server names and unknown app/ or users/ paths are refused (invalid-argument)', () => {
  for (const p of ['config/main', 'config', 'members/u1', 'members', 'app/other', 'app/config/x', 'users/u1/private', 'users/u1/private/main'])
    assert.strictEqual(code(() => SRS.paths.map(p, 'c1')), 'invalid-argument', p);
});
test('bad paths and company ids are refused (invalid-argument)', () => {
  for (const p of ['', 'jobs//x', '/jobs', 'jobs/', 'jobs/..', 'jobs/.', 'jobs/__x__', 'a'.repeat(1025), 'jobs/' + 'x'.repeat(401), null, 5])
    assert.strictEqual(code(() => SRS.paths.map(p, 'c1')), 'invalid-argument', String(p).slice(0, 30));
  for (const c of ['', 'a/b', 'c 1', null, 'x'.repeat(129)])
    assert.strictEqual(code(() => SRS.paths.map('jobs', c)), 'invalid-argument', String(c));
});
test('one server path per app path (no two app paths share one)', () => {
  const ps = ['app/config', 'users', 'users/a', 'jobs', 'jobs/a', 'jobs/a/notes', 'jobs/a/notes/b', 'teams/a', 'vanstock/a'];
  const seen = new Map();
  for (const p of ps) { const f = SRS.paths.map(p, 'c1').fsPath; assert.ok(!seen.has(f), p + ' and ' + seen.get(f)); seen.set(f, p); }
});
