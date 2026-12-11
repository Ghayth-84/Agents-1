# SafeRoutine server (Firestore rules)

Local only. Uses the Firebase Emulator Suite with project id `demo-saferoutine`
(a "demo-" project needs no Firebase account and never reaches a real Firebase project; the CLI itself may still try a news/settings check at firebase-public.firebaseio.com, which the proxy blocks harmlessly).
Needs Java 21 and Node. The first `npm test` downloads the Firestore emulator JAR
(from storage.googleapis.com) into `~/.cache/firebase/emulators/`.

## Commands (run inside `server/`)
- `npm install` - local dev tools, pinned versions.
- `npm run build-rules` - join `rules/*.rules` into `firestore.rules`.
- `npm run check-rules` - exit 1 if `firestore.rules` is not the built result.
- `npm test` - start the Firestore emulator (port 8080, no UI) and run `node --test tests/`.

## Rule parts (`rules/`)
`firestore.rules` is a built file: never edit it by hand. It is the parts joined in name order:

| Part | Holds |
|---|---|
| `00-head.rules` | `rules_version`, `service cloud.firestore {`, `match /databases/{database}/documents {` |
| `10-deny-all.rules` ... `98-*.rules` | bodies: `match` blocks for one area each (e.g. `20-jobs.rules`) |
| `99-tail.rules` | the two closing `}` |

Name format: two digits, a dash, lower-case name, `.rules`. Each number is used once.
Each part ends with a newline. Indent body parts by 4 spaces (they sit inside two blocks).
Shared helper functions go in a low number (e.g. `05-helpers.rules`) so they come first.
Each area gets its own test file in `tests/` (e.g. `tests/jobs.test.js`).
