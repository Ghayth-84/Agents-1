# Next steps (paused Dec 16 2026, owner's request to save usage)

Draft — finished at the end of the session.

## Waiting to be pasted into server/README.md (from A3 part 2 fix round 2, commit 17b5f72)
```
### Sign-in server functions (step A3)
- createInvite / redeemInvite / cancelInvite / listInvites (callables), cleanupStaleRedeems (daily 03:47 Toronto),
  confirmMemberName, signOutMember. Code: server/functions/lib/invites.js, rateLimit.js, callers.js.
- Invite codes have 140 bits. Only a SHA-256 hash is stored (invites/{id}, closed to the app). Guessing a code is not
  realistic.
- Failure counters (ops/rateLimits/redeem, keys are hashes): a wrong code counts for the IP; a real invite's code with the
  wrong email (or a used / canceled / expired invite) counts for the IP and the typed email. Limits per hour: 30 per IP,
  10 per email. The counters only change WHICH error message a failing try gets ("too many tries"); a correct code
  with its own email ALWAYS works. A call with no IP counts under one shared "no IP" key.
- Set a TTL policy on the real project: collection group "redeem", field "expireAt" (old counters are deleted).
- LAUNCH BLOCKER - check on the real project before going live: which X-Forwarded-For entry Cloud Functions (2nd gen) /
  Cloud Run really puts at the RIGHT-MOST place (lib/callers.js clientIp uses the right-most entry; the left-most can be
  written by the client). If it is not the client's IP, the IP counters are wrong.
- signOutMember revokes the WHOLE Auth account (every device, every company). Only the company's main owner can sign out
  another owner. Check on the real project that a revoke really ends refresh tokens (the emulator does not).
- Redeem without sign-in makes a NEW account; signed in (verified email = invite email) it adds the EXISTING account.
  The member gets name (typed by the person), inviteName (typed by the owner) and nameConfirmed:false until the owner
  confirms with confirmMemberName.
- Redeem lock: a redeem marks the invite "redeeming" (a fresh token, the uid the new account will get). A lock older than
  2 min may be taken over by a new try (it reuses the same account). When a failed redeem removes its half-made
  account, it first marks the lock "deleting" in a transaction (only if the lock is still its own, no member doc, the
  account in no company); no redeem try takes a "deleting" lock over.
- Stuck invites (owner decision, Dec 16 2026): listInvites shows a "redeeming" invite as "joining" (joiningSince). The
  owner may cancel it once the lock is older than 10 minutes. The cancel removes a half-made new account (only when it
  is in no company and has no member doc); an account that joined signed in, or is in a company, is kept. If the
  person's member doc exists, the invite is marked used instead ({canceled:false, used:true}). cleanupStaleRedeems does
  the same after 24 h and reopens the invite.
- Needs a composite index on the real project: invites (cid ASC, createdAt DESC); add any index the console asks for.
- Operator tool: node tools/create-company.js ... prints the company id first; if the links fail, run the printed
  --links-only command (do not run the full command again). --json prints JSON Lines: {"step":"company",...} then
  {"step":"links",...}; on a links failure {"step":"links","error","retry"}, exit code 3.
```

## Client changes still needed (src/server/js/late/03-auth-ui.js)
1. redeem "already-exists" text: "An account with this email already exists. Sign in first, then use the code."
2. Signed-in "I have an invite code" form (code + optional name) → SRS.callable("redeemInvite", {code, name}) on the
   sign-in app, no email/password; reload userCompanies after. permission-denied → "This invite is for another email, or
   verify your email first."
3. Invite form role list: drop "solo" (server refuses it).
4. Team card: "Name not confirmed (owner typed: X)" when nameConfirmed === false + Confirm button → confirmMemberName
   {cid, uid, name?} with {company:true}.
5. Invite list: status "joining" with joiningSince ("Joining… since 14:02"); Cancel button on it (greyed until +10 min or
   handle the refusal); failed-precondition text "Someone is joining with this invite right now. Try again in a few
   minutes."; cancel answer {canceled:false, used:true} → "This person has already joined", reload.

## Rules change still needed (inviteName / nameConfirmed member fields)
publicMemberFields + memberFieldsOk + memberUpdateShapeOk must accept the two fields (the app must not be able to set
them). Until then, the owner cannot edit a member who joined by invite. Must deploy together with the functions.
