"use strict";
// Invite codes (step A3, owner decision 3: one use, 7 days, bound to the email, shown in the app for the owner to send).
// A code is 28 characters of Crockford base 32 (0-9 and A-Z without I, L, O, U), each chosen with crypto.randomInt:
// 28 x 5 = 140 bits of entropy (at least 128 asked). Shown in 7 groups of 4 with "-" (e.g. K7QX-93MZ-...), 34
// characters, which fits the app's join form (/^[A-Za-z0-9-]{4,64}$/ after removing spaces, 03-auth-ui.js).
// Typing help: lower case is upper-cased; spaces and "-" are ignored; O -> 0, I and L -> 1 (Crockford).
// Only the SHA-256 (hex) of the normalized code is stored; the code itself is never stored or logged.
const crypto = require("crypto");

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base 32
const CODE_LEN = 28;
const GROUP = 4;
const CODE_RE = new RegExp(`^[${ALPHABET}]{${CODE_LEN}}$`);

function newCode() {
  let raw = "";
  for (let i = 0; i < CODE_LEN; i++) raw += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return raw;
}
// "K7QX93MZ..." -> "K7QX-93MZ-..."
function formatCode(raw) {
  const parts = [];
  for (let i = 0; i < raw.length; i += GROUP) parts.push(raw.slice(i, i + GROUP));
  return parts.join("-");
}
// What the person typed -> the raw code, or null when it can not be one of our codes.
function normalizeCode(input) {
  if (typeof input !== "string" || input.length > 200) return null;
  const s = input.toUpperCase().replace(/[\s-]+/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return CODE_RE.test(s) ? s : null;
}
const sha256Hex = (s) => crypto.createHash("sha256").update(s, "utf8").digest("hex");
const codeHash = (raw) => sha256Hex("invite:" + raw);

module.exports = { ALPHABET, CODE_LEN, newCode, formatCode, normalizeCode, codeHash, sha256Hex };
