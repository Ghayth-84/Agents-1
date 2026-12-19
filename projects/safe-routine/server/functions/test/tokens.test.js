// Launch gate 7 (b): the download-token strip (functions stripTokensOnUpload / stripTokensOnMetadata, lib/tokens.js).
//
// IMPORTANT (found here, Dec 2026): the Firebase Storage EMULATOR cannot show "the token is gone". It keeps download
// tokens apart from the custom metadata, never lets a file have zero tokens, and makes a new token on every Firebase-API
// metadata read (firebase-tools lib/emulator/storage/metadata.js, apis/firebase.js). So:
//   - part A tests the logic against a fake file that behaves like real Cloud Storage (a null key is deleted);
//   - part B runs the REAL functions on the emulators and proves they run on upload and on metadata change, ask to delete
//     exactly the token that was there, and stop (no endless loop) - but the emulator still shows a token afterwards.
// "Token gone on real Firebase" is NOT tested anywhere here (needs a real test project before launch).
"use strict";
const { test, describe, before, after } = require("node:test");
const assert = require("assert");
const { initializeTestEnvironment } = require("@firebase/rules-unit-testing");
const { ref, uploadBytes, getMetadata } = require("firebase/storage");
const { PROJECT, BUCKET, admin, waitFor, sleep, seedDocs, rulesText, hostPort } = require("./helpers");
const { TOKEN_KEY, MARK_KEY, hasDownloadToken, tokenHash, stripDownloadTokens, sweepDownloadTokens } = require("../lib/tokens");

const quiet = { error() {}, warn() {}, info() {} };

// A fake @google-cloud/storage File. keepTokens = false: real Cloud Storage (a key set to null is deleted).
// keepTokens = true: like the emulator (the token key never goes away).
function fakeFile(meta, { keepTokens = false } = {}) {
  const st = { metadata: Object.assign({}, meta), metageneration: 1, patches: 0 };
  return {
    name: "fake/file",
    st,
    async getMetadata() { return [{ metadata: Object.assign({}, st.metadata), metageneration: String(st.metageneration) }]; },
    async setMetadata(patch, opts) {
      if (opts && opts.ifMetagenerationMatch != null && String(opts.ifMetagenerationMatch) !== String(st.metageneration)) {
        const e = new Error("precondition"); e.code = 412; throw e;
      }
      st.patches += 1;
      for (const [k, v] of Object.entries(patch.metadata || {})) {
        if (v === null) { if (!(keepTokens && k === TOKEN_KEY)) delete st.metadata[k]; } else st.metadata[k] = v;
      }
      st.metageneration += 1;
      return [{}];
    },
  };
}

describe("A. strip logic (fake file, no emulator)", () => {
  test("hasDownloadToken finds the key whatever its value", () => {
    assert.equal(hasDownloadToken({ metadata: { [TOKEN_KEY]: "a,b" } }), true);
    assert.equal(hasDownloadToken({ metadata: { [TOKEN_KEY]: "" } }), true);
    assert.equal(hasDownloadToken({ metadata: { [TOKEN_KEY]: 5 } }), true);
    assert.equal(hasDownloadToken({ metadata: { other: "x" } }), false);
    assert.equal(hasDownloadToken({}), false);
    assert.equal(hasDownloadToken(null), false);
  });

  test("real-storage behaviour: the token key is deleted, other keys stay, the next run does nothing", async () => {
    const f = fakeFile({ [TOKEN_KEY]: "t1,t2", keep: "yes" });
    assert.equal(await stripDownloadTokens(f, quiet), "removed");
    assert.equal(TOKEN_KEY in f.st.metadata, false);
    assert.equal(f.st.metadata.keep, "yes");
    assert.equal(await stripDownloadTokens(f, quiet), "none"); // the event of our own patch: stops here
    assert.equal(f.st.patches, 1);
  });

  test("a NEW token made later (another value) is removed again", async () => {
    const f = fakeFile({ [TOKEN_KEY]: "t1" });
    await stripDownloadTokens(f, quiet);
    f.st.metadata[TOKEN_KEY] = "t-new"; f.st.metageneration += 1;
    assert.equal(await stripDownloadTokens(f, quiet), "removed");
    assert.equal(TOKEN_KEY in f.st.metadata, false);
  });

  test("storage that keeps the token (like the emulator): one delete try, then the loop guard stops", async () => {
    const f = fakeFile({ [TOKEN_KEY]: "t1" }, { keepTokens: true });
    const errors = [];
    const log = { error: (m) => errors.push(m), warn() {}, info() {} };
    assert.equal(await stripDownloadTokens(f, log), "removed");
    assert.equal(await stripDownloadTokens(f, log), "kept-by-storage");
    assert.equal(await stripDownloadTokens(f, log), "kept-by-storage");
    assert.equal(f.st.patches, 1);
    assert.match(errors[0], /NOT removed/);
  });

  test("a metadata change between the read and the patch: the patch is skipped (the newer event handles it)", async () => {
    const f = fakeFile({ [TOKEN_KEY]: "t1" });
    const orig = f.getMetadata;
    f.getMetadata = async () => { const r = await orig(); f.st.metageneration += 1; return r; };
    assert.equal(await stripDownloadTokens(f, quiet), "removed");
    assert.equal(f.st.patches, 0);
  });

  test("a missing file is not an error", async () => {
    const f = { name: "x", async getMetadata() { const e = new Error("nf"); e.code = 404; throw e; } };
    assert.equal(await stripDownloadTokens(f, quiet), "gone");
  });
});

describe("A2. backstop sweep (fake bucket with pages, no emulator)", () => {
  // A fake bucket: getFiles returns one page at a time, like @google-cloud/storage with autoPaginate false.
  function fakeBucket(files) {
    const calls = [];
    return {
      calls,
      async getFiles({ prefix, maxResults, pageToken }) {
        calls.push({ prefix, maxResults, pageToken });
        const start = pageToken ? Number(pageToken) : 0;
        const page = files.slice(start, start + maxResults);
        for (const f of page) f.metadata = { metadata: Object.assign({}, f.st.metadata), metageneration: String(f.st.metageneration) };
        const next = start + maxResults < files.length ? { pageToken: String(start + maxResults) } : null;
        return [page, next, {}];
      },
    };
  }
  test("every page is read; a token is removed; no token and an already-tried token are only counted", async () => {
    const none = fakeFile({ a: "1" });
    const tok1 = fakeFile({ [TOKEN_KEY]: "t1" });
    const tok2 = fakeFile({ [TOKEN_KEY]: "t2", keep: "y" });
    const tried = fakeFile({ [TOKEN_KEY]: "t3" }, { keepTokens: true });
    tried.st.metadata[MARK_KEY] = tokenHash({ metadata: { [TOKEN_KEY]: "t3" } });
    const none2 = fakeFile({});
    const b = fakeBucket([none, tok1, tok2, tried, none2]);
    const lines = [];
    const log = { info: (l) => lines.push(["info", l]), error: (l) => lines.push(["error", l]), warn() {} };
    const n = await sweepDownloadTokens({ bucket: b, prefix: "companies/", pageSize: 2, log });
    assert.deepEqual(n, { checked: 5, withToken: 3, removed: 2, keptByStorage: 1 });
    assert.equal(b.calls.length, 3); // 3 pages of at most 2
    assert.ok(b.calls.every((c) => c.prefix === "companies/" && c.maxResults === 2));
    assert.equal(hasDownloadToken({ metadata: tok1.st.metadata }), false);
    assert.equal(tok2.st.metadata.keep, "y");
    assert.equal(tried.st.patches, 0); // not patched again
    assert.equal(none.st.patches, 0);
    assert.equal(lines.length, 1);
    assert.equal(lines[0][0], "error"); // a kept token is reported as an error line
    assert.match(lines[0][1], /token sweep summary: 5 file\(s\) checked, 3 with a token, 2 delete\(s\) sent, 1 kept/);
  });
  test("nothing to do: one info line, no patch", async () => {
    const b = fakeBucket([fakeFile({}), fakeFile({ x: "1" })]);
    const lines = [];
    const n = await sweepDownloadTokens({ bucket: b, pageSize: 10, log: { info: (l) => lines.push(l), error: () => assert.fail("no error") } });
    assert.deepEqual(n, { checked: 2, withToken: 0, removed: 0, keptByStorage: 0 });
    assert.equal(lines.length, 1);
  });
});

describe("B. the real functions on the emulators", () => {
  const C = "companies/tokA";
  let bucket, env;

  before(async () => {
    let db;
    ({ db, bucket } = admin());
    env = await initializeTestEnvironment({
      projectId: PROJECT,
      firestore: { rules: rulesText("firestore.rules"), ...hostPort("FIRESTORE_EMULATOR_HOST") },
      storage: { rules: rulesText("storage.rules"), ...hostPort("FIREBASE_STORAGE_EMULATOR_HOST") },
    });
    await seedDocs(db, {
      [C]: { name: "Token Co", ownerUid: "ownerT" },
      [`${C}/members/ownerT`]: { name: "Olga", role: "owner", active: true },
      [`${C}/members/techT`]: { name: "Tariq", role: "technician", active: true },
      [`${C}/jobs/jT`]: { refNumber: "JOB-1", status: "working", customerId: "c1", technicianId: "techT", teamId: null,
        scheduledAt: new Date().toISOString(), tz: "America/Toronto" },
    });
  });
  after(async () => { if (env) await env.cleanup(); });

  const md = async (name) => (await bucket.file(name).getMetadata())[0];
  // The function ran on this exact token: its delete mark names the token now on the file, or the token is gone.
  const handled = (name) => waitFor(async () => {
    const m = await md(name);
    return !hasDownloadToken(m) || (m.metadata && m.metadata[MARK_KEY] === tokenHash(m)) ? m : null;
  }, { what: "the strip function to handle " + name });
  // No endless loop: the metadata stops changing.
  async function settled(name) {
    const a = (await md(name)).metageneration;
    await sleep(3000);
    const b = (await md(name)).metageneration;
    assert.equal(b, a, "the metadata kept changing: the strip function loops");
  }

  test("upload WITH a token (Admin SDK, a comma list): the function asks to delete exactly it, then stops", async (t) => {
    const name = `${C}/jobs/jT/files/techT/tok_admin_01`;
    await bucket.file(name).save(Buffer.from("x"), {
      contentType: "image/jpeg", metadata: { metadata: { [TOKEN_KEY]: "11111111-aaaa,22222222-bbbb" } },
    });
    const m = await handled(name);
    await settled(name);
    assert.equal(m.contentType, "image/jpeg");
    t.diagnostic(hasDownloadToken(m) ? "emulator still shows a token (emulator limit, see the file header)" : "token gone");
  });

  test("upload by a technician through the rules with his own token: handled, then stops", async () => {
    const name = `${C}/jobs/jT/tagfiles/techT/tok_client_01`;
    const st = env.authenticatedContext("techT", { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).storage(`gs://${BUCKET}`);
    await uploadBytes(ref(st, name), new Uint8Array(16), {
      contentType: "image/jpeg", customMetadata: { [TOKEN_KEY]: "my-own-token" },
    });
    await handled(name);
    await settled(name);
  });

  test("a token added LATER by a metadata change is handled again (new mark)", async () => {
    const name = `${C}/jobs/jT/files/techT/tok_later_01`;
    await bucket.file(name).save(Buffer.from("x"), { contentType: "image/png" });
    const first = await handled(name);
    await settled(name);
    await bucket.file(name).setMetadata({ metadata: { [TOKEN_KEY]: "added-later" } });
    const second = await waitFor(async () => {
      const m = await md(name);
      return m.metadata && m.metadata[MARK_KEY] && m.metadata[MARK_KEY] !== (first.metadata || {})[MARK_KEY]
        && (!hasDownloadToken(m) || m.metadata[MARK_KEY] === tokenHash(m)) ? m : null;
    }, { what: "the later token to be handled" });
    assert.ok(second);
    await settled(name);
  });

  test("a reader's getMetadata makes a new token on the emulator; the function handles it and stops", async () => {
    const name = `${C}/jobs/jT/files/techT/tok_read_01`;
    await bucket.file(name).save(Buffer.from("x"), { contentType: "image/jpeg" });
    const first = await handled(name);
    await settled(name);
    const st = env.authenticatedContext("ownerT", { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).storage(`gs://${BUCKET}`);
    await getMetadata(ref(st, name)); // allowed by the rules (owner)
    await waitFor(async () => {
      const m = await md(name);
      return m.metadata && m.metadata[MARK_KEY] !== (first.metadata || {})[MARK_KEY] ? m : null;
    }, { what: "the read-made token to be handled" });
    await settled(name);
  });

  test("backstop sweep on the emulator (paged, one prefix): every file with a token ends up handled; a 2nd run sends nothing", async () => {
    const P = `${C}/jobs/jT/files/techT/sweep_`;
    for (let i = 0; i < 3; i++) {
      await bucket.file(P + i).save(Buffer.from("s"), { contentType: "image/jpeg", metadata: { metadata: { [TOKEN_KEY]: "sw" + i } } });
    }
    await bucket.file(P + "none").save(Buffer.from("s"), { contentType: "image/jpeg" });
    for (let i = 0; i < 3; i++) await handled(P + i);
    for (let i = 0; i < 3; i++) await settled(P + i);
    const n1 = await sweepDownloadTokens({ bucket, prefix: P, pageSize: 2, log: quiet });
    assert.equal(n1.checked, 4);
    assert.equal(n1.withToken, n1.removed + n1.keptByStorage);
    for (const x of ["0", "1", "2", "none"]) {
      const m = await md(P + x);
      assert.ok(!hasDownloadToken(m) || m.metadata[MARK_KEY] === tokenHash(m), "handled " + x);
    }
    for (let i = 0; i < 3; i++) await settled(P + i);
    const n2 = await sweepDownloadTokens({ bucket, prefix: P, pageSize: 2, log: quiet });
    assert.equal(n2.removed, 0, "second sweep sends no delete");
    assert.equal(n2.withToken, n2.keptByStorage);
  });

  test("the file content and other custom metadata are not changed", async () => {
    const name = `${C}/jobs/jT/files/techT/tok_keep_01`;
    await bucket.file(name).save(Buffer.from("hello"), {
      contentType: "application/pdf", metadata: { metadata: { keep: "yes", [TOKEN_KEY]: "t" } },
    });
    const m = await handled(name);
    await settled(name);
    assert.equal(m.metadata.keep, "yes");
    const [buf] = await bucket.file(name).download();
    assert.equal(buf.toString(), "hello");
  });
});
