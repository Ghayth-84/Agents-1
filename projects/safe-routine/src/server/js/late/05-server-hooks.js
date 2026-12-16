/* ------------------------- SERVER HOOKS (step A3, server build only) -------------------------
   The app has small hooks that do nothing in the default build (owner answer 1); the server build fills them here:
   - draftWs(): the drafts / pending safety entries key part = this company + the signed-in person, so unsent work on
     this phone stays with that person in that company and is sent only if the same person signs in again (owner
     answer 5). Nothing here ever deletes it.
   - axLineMine(x): the access log sends only the signed-in person's own queued lines (SR24); lines of an earlier
     person on this phone stay queued until that person signs in again.
   - addPersonButton(): Team → "Invite person" (an invite code, 03-auth-ui.js), never a person record without an
     account.
   - setUser(): only the signed-in person (no "viewing as"); the person pickers are taken off the page, and the side
     card / More sheet get "Signed in as … / Sign out" instead. */
// @overrides: draftWs, axLineMine, addPersonButton, setUser, drawSide, openMoreSheet
(function(){
  "use strict";
  window.draftWs = function draftWs(){
    const s = SRS.session;
    return s && s.cid && s.uid ? "c:" + s.cid + ":" + s.uid : "c:-";
  };
  window.axLineMine = function axLineMine(x){
    const s = SRS.session;
    return !!(s && x && x.rec && typeof x.rec.byId === "string" && x.rec.byId === s.uid);
  };
  window.addPersonButton = function addPersonButton(){
    return {label:"Invite person", open:()=> SRS.authUi.inviteForm()};
  };
  const appSetUser = window.setUser;
  window.setUser = function setUser(userId, silent){
    const uid = SRS.auth && SRS.auth().currentUser ? SRS.auth().currentUser.uid : null;
    if (!uid || userId !== uid || !SRS.session || SRS.session.uid !== uid) return false;
    return appSetUser(userId, silent);
  };
  /* "Signed in as … / Sign out" (in place of the person picker). */
  function signedInBlock(){
    const u = SRS.auth().currentUser;
    const b = el(`<div data-signedin class="stack tight"><div class="hint">Signed in as <b>${esc(u && u.email || "")}</b></div><button type="button" class="btn sm" data-signoutbtn>Sign out</button></div>`);
    b.querySelector("[data-signoutbtn]").addEventListener("click", async ()=>{
      if (typeof draftsUnsaved === "function" && draftsUnsaved() && !confirm("Some typing is not stored on this phone yet. Sign out anyway?")) return;
      SRS.signOutNow();
    });
    return b;
  }
  const appDrawSide = window.drawSide;
  window.drawSide = function drawSide(){
    appDrawSide();
    const side = document.getElementById("side"); if (!side) return;
    const sel = side.querySelector("#roleSel"), lab = side.querySelector('label[for="roleSel"]');
    if (sel){ if (lab) lab.remove(); sel.replaceWith(signedInBlock()); }
  };
  const appMore = window.openMoreSheet;
  window.openMoreSheet = function openMoreSheet(rest){
    const r = appMore(rest);
    const sel = document.getElementById("roleSel2");
    if (sel){ const f = sel.closest(".field") || sel; f.replaceWith(signedInBlock()); }
    return r;
  };
})();
