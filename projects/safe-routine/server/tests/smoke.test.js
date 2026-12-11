// Smoke test: the Firestore emulator runs and the built deny-all rules are loaded.
// Run with: npm test (starts the emulator, project demo-saferoutine, no Firebase account).
"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const {
  initializeTestEnvironment,
  assertFails,
} = require("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc } = require("firebase/firestore");

let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-saferoutine",
    firestore: {
      rules: fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
  await env.clearFirestore();
});

after(async () => {
  if (env) await env.cleanup();
});

test("unauthenticated read is refused", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, "smoke/one")));
});

test("authenticated write is refused", async () => {
  const db = env.authenticatedContext("alice").firestore();
  await assertFails(setDoc(doc(db, "smoke/one"), { a: 1 }));
});

test("with rules disabled, a write and a read work (emulator is running)", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "smoke/two"), { hello: "world" });
    const snap = await getDoc(doc(db, "smoke/two"));
    assert.equal(snap.exists(), true);
    assert.deepEqual(snap.data(), { hello: "world" });
  });
});
