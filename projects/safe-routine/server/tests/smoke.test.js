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
// The emulator address: firebase emulators:exec sets FIRESTORE_EMULATOR_HOST; default 127.0.0.1:8080.
const [EMU_HOST, EMU_PORT_TEXT] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
const EMU_PORT = Number(EMU_PORT_TEXT);

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-saferoutine",
    firestore: {
      rules: fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8"),
      host: EMU_HOST,
      port: EMU_PORT,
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
  const db = env.authenticatedContext("alice", { email_verified: true, auth_time: Math.floor(Date.now() / 1000) }).firestore();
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
