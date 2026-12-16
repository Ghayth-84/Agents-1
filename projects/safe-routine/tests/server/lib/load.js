// Loads src/server/js/head/<files> into a fresh node "window" (vm context) for the unit tests, with a small
// stand-in for firebase.firestore (Timestamp, FieldValue.serverTimestamp, FieldPath).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT } = require('./req');

class Timestamp {
  constructor(seconds, nanoseconds) { this.seconds = seconds; this.nanoseconds = nanoseconds; }
  toDate() { return new Date(this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6)); }
  static fromIso(s) { const ms = Date.parse(s); return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6 + 123); }
}
const SERVER_TS = Object.freeze({ _serverTimestamp: true });

function load(files) {
  const ctx = { console, Date, JSON, Math, Object, Array, Error, Map, Set, Promise, setTimeout, clearTimeout };
  ctx.window = ctx;
  ctx.firebase = {
    firestore: {
      Timestamp,
      FieldValue: { serverTimestamp: () => SERVER_TS },
      FieldPath: class FieldPath { constructor(...p) { this.parts = p; } },
    },
  };
  vm.createContext(ctx);
  for (const f of files) {
    const file = path.join(ROOT, 'src', 'server', 'js', 'head', f);
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  }
  return ctx;
}

module.exports = { load, Timestamp, SERVER_TS };
