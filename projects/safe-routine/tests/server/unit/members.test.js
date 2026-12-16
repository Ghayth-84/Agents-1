// Unit tests: src/server/js/head/06-view-members.js (the users view: public / private split, role log).
'use strict';
const test = require('node:test');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { load, SERVER_TS } = require('../lib/load');
const { ROOT } = require('../lib/req');
const { SRS } = load(['02-paths.js', '03-values.js', '06-view-members.js']);
const M = SRS.views.member;
const J = (x) => JSON.parse(JSON.stringify(x));
let n = 0;
const sess = { uid: 'boss', cid: 'c1', newId: () => 'log' + (++n), serverTime: () => SERVER_TS };
const m = SRS.paths.map('users/u1', 'c1');
const plan = (type, data, prev) => { n = 0; return M.plan(sess, m, type, data, prev); };
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return 'no error'; };
const MP = 'companies/c1/members/u1', PP = MP + '/private/main';

test('the field lists are the same as the rules (05-helpers.rules)', () => {
  const rules = fs.readFileSync(path.join(ROOT, 'server', 'rules', '05-helpers.rules'), 'utf8');
  const list = (fn) => {
    const m = new RegExp('function ' + fn + '\\(\\) \\{\\s*return \\[([^\\]]*)\\]').exec(rules);
    return m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean).sort();
  };
  assert.deepStrictEqual(J(M.PUBLIC).sort(), list('publicMemberFields'));
  assert.deepStrictEqual(J(M.PRIVATE).sort(), list('privateMemberFields'));
});
test('split: public / private by name; tssaOnFile follows the TSSA number; unknown names listed', () => {
  const s = M.split({ name: 'A', role: 'technician', email: 'a@x', address: '1 St', tssaCertNumber: ' T1 ', wasApprentice: true, junk: 1, u: undefined });
  assert.deepStrictEqual(J(s), { pub: { name: 'A', role: 'technician', tssaOnFile: true }, priv: { email: 'a@x', address: '1 St', tssaCertNumber: ' T1 ' }, bad: ['wasApprentice', 'junk'] });
  assert.strictEqual(M.split({ tssaCertNumber: '  ' }).pub.tssaOnFile, false);
  assert.ok(!('tssaOnFile' in M.split({ name: 'x' }).pub));
});
test('new person (set, no doc): member doc + roleLog "create" + private doc, in that order', () => {
  const ops = plan('set', { name: 'A', role: 'technician', active: true, createdAt: '2026-12-11T00:00:00.000Z', email: 'a@x', tssaCertNumber: 'T1', credentials: [] }, { exists: false, pub: null });
  assert.strictEqual(ops.length, 3);
  assert.deepStrictEqual(J(ops[0]), { type: 'set', path: MP, data: { name: 'A', role: 'technician', active: true, createdAt: '2026-12-11T00:00:00.000Z', tssaOnFile: true, roleLogId: 'log1' } });
  assert.strictEqual(ops[1].path, MP + '/roleLog/log1');
  assert.strictEqual(ops[1].data.at, SERVER_TS);
  assert.deepStrictEqual(J(ops[1].data), { at: { _serverTimestamp: true }, byId: 'boss', role: 'technician', change: 'create' });
  assert.deepStrictEqual(J(ops[2]), { type: 'set', path: PP, data: { email: 'a@x', tssaCertNumber: 'T1', credentials: [] } });
});
test('new person with no private fields: no private doc; a new person needs a role and no extra roles', () => {
  const ops = plan('set', { name: 'A', role: 'owner', active: true }, { exists: false });
  assert.deepStrictEqual(J(ops.map((o) => o.path)), [MP, MP + '/roleLog/log1']);
  assert.strictEqual(code(() => plan('set', { name: 'A' }, { exists: false })), 'invalid-argument');
  assert.strictEqual(code(() => plan('set', { name: 'A', role: 'technician', roles: ['accountant'] }, { exists: false })), 'unimplemented');
});
test('update of public and private fields: member update + private merge (only the fields sent), no role log', () => {
  const ops = plan('update', { name: 'B', address: '2 St', gasLicence: 'G2' }, { exists: true, pub: { name: 'A', role: 'technician', roleLogId: 'old' } });
  assert.deepStrictEqual(J(ops), [
    { type: 'update', path: MP, data: { name: 'B', gasLicence: 'G2' } },
    { type: 'set', path: PP, data: { address: '2 St' }, opts: { mergeFields: ['address'] } },
  ]);
});
test('update of private fields only: no member write; update of nothing: an empty member update (record must exist)', () => {
  assert.deepStrictEqual(J(plan('update', { tssaCertNumber: '' }, { exists: true, pub: { role: 'owner' } })), [
    { type: 'update', path: MP, data: { tssaOnFile: false } },
    { type: 'set', path: PP, data: { tssaCertNumber: '' }, opts: { mergeFields: ['tssaCertNumber'] } },
  ]);
  assert.deepStrictEqual(J(plan('update', { address: 'x' }, { exists: true, pub: { role: 'owner' } })).map((o) => o.path), [PP]);
  assert.deepStrictEqual(J(plan('update', {}, { exists: true, pub: { role: 'owner' } })), [{ type: 'update', path: MP, data: {} }]);
});
test('main role change: a NEW roleLog entry "main" with from = old role, and roleLogId points at it', () => {
  const ops = plan('update', { role: 'dispatcher', name: 'B' }, { exists: true, pub: { role: 'technician', roleLogId: 'old' } });
  assert.deepStrictEqual(J(ops[0]), { type: 'update', path: MP, data: { role: 'dispatcher', name: 'B', roleLogId: 'log1' } });
  assert.deepStrictEqual(J(ops[1]), { type: 'set', path: MP + '/roleLog/log1', data: { at: { _serverTimestamp: true }, byId: 'boss', role: 'dispatcher', change: 'main', from: 'technician' } });
  // the same role again: no log
  assert.strictEqual(plan('update', { role: 'technician' }, { exists: true, pub: { role: 'technician' } }).length, 1);
});
test('set on an existing person: whole record; server-kept fields stay; role change logged; no number = tssaOnFile false', () => {
  const prev = { exists: true, pub: { name: 'A', role: 'technician', roleLogId: 'old', roles: ['accountant'], activeRole: 'technician', tssaOnFile: true } };
  const ops = plan('set', { name: 'A2', role: 'technician', active: true }, prev);
  assert.deepStrictEqual(J(ops), [
    { type: 'set', path: MP, data: { name: 'A2', role: 'technician', active: true, roleLogId: 'old', roles: ['accountant'], activeRole: 'technician', tssaOnFile: false } },
    { type: 'set', path: PP, data: {} },
  ]);
  const ops2 = plan('set', { name: 'A', role: 'supervisor', active: true, tssaCertNumber: 'T', roleLogId: 'old', roles: ['accountant'] }, prev);
  assert.strictEqual(ops2[0].data.roleLogId, 'log1');
  assert.strictEqual(ops2[0].data.tssaOnFile, true);
  assert.deepStrictEqual(J(ops2[1].data), { at: { _serverTimestamp: true }, byId: 'boss', role: 'supervisor', change: 'main', from: 'technician' });
});
test('refused writes: unknown field, roleLogId changed, extra roles changed, delete, update of a missing person', () => {
  const prev = { exists: true, pub: { role: 'technician', roleLogId: 'old', roles: ['accountant'] } };
  assert.strictEqual(code(() => plan('update', { wasApprentice: true }, prev)), 'invalid-argument');
  assert.strictEqual(code(() => plan('update', { roleLogId: 'mine' }, prev)), 'invalid-argument');
  assert.strictEqual(code(() => plan('update', { roles: ['dispatcher'] }, prev)), 'unimplemented');
  assert.deepStrictEqual(J(plan('update', { roles: ['accountant'], roleLogId: 'old', name: 'x' }, prev)), [{ type: 'update', path: MP, data: { name: 'x' } }]);
  assert.strictEqual(code(() => plan('delete', undefined, prev)), 'unimplemented');
  assert.strictEqual(code(() => plan('update', { name: 'x' }, { exists: false })), 'not-found');
  assert.strictEqual(code(() => plan('update', { name: 'x' }, undefined)), 'unimplemented');
});
test('ownerNow: active, active role owner, and held', () => {
  assert.strictEqual(M.ownerNow({ role: 'owner', active: true }), true);
  assert.strictEqual(M.ownerNow({ role: 'owner', active: false }), false);
  assert.strictEqual(M.ownerNow({ role: 'owner', active: true, activeRole: 'technician', roles: ['technician'] }), false);
  assert.strictEqual(M.ownerNow({ role: 'technician', active: true, activeRole: 'owner' }), false);
  assert.strictEqual(M.ownerNow(null), false);
});
