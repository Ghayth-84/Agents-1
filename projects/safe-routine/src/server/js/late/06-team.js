/* ------------------------- TEAM: NAME CHECK AND INVITES (step A3, server build only) -------------------------
   The app's Team screen (05-equipment.js renderTeam) gets two server parts:
   - A person who joined by invite typed his own name (owner decision 3, Dec 16 2026): the member doc has
     nameConfirmed false and inviteName (what the owner typed). The card says "Name not confirmed (owner typed: X)";
     an owner gets "Confirm name" (confirmMemberName {cid, uid, name?}: name only when the owner corrects it).
   - A rejoined person (rejoinedAt): "Rejoined — check licence, TSSA and teams" until the owner presses its own button
     "Licence, TSSA and teams checked" (owner decision i, Dec 19 2026: confirmMemberName {cid, uid, rejoinChecked: true});
     "Confirm name" is about the name only and does not end it.
   - "Invites" (owner only): listInvites {cid} -> {invites: [...]} with status open / expired / joining / used / canceled.
     "Cancel" on open and joining invites (cancelInvite {cid, inviteId}). A joining invite can be canceled only 10 minutes
     after joiningSince (owner decision, Dec 16 2026): the button is grey until then, and the server's refusal has its own
     text too. The list is read once when the owner opens Team (and after a cancel, or with Reload), not on every redraw.
   Error messages never show the server's own text. */
// @overrides: renderTeam
(function(){
  "use strict";
  const NET = "Can't reach the server. Check the connection and try again.";
  const CANCEL_STUCK_MS = 10 * 60 * 1000; /* server/functions/lib/invites.js CANCEL_STUCK_MS */
  const code = (e)=> String((e && e.code) || "").replace(/^(functions|auth)\//, "");

  /* ---- name not confirmed ---- */
  function confirmMsg(e){
    const c = code(e);
    if (c === "permission-denied") return "Only an owner can confirm names.";
    if (c === "not-found") return "This person is no longer in the company.";
    if (c === "invalid-argument") return "Enter a name of 1 to 100 characters.";
    if (c === "unavailable" || c === "network-request-failed") return NET;
    return "The server had a problem. Try again later.";
  }
  function confirmNameForm(u){
    const b = el(`<form data-srsteam="confirmName" novalidate>${modalHead("Confirm name", "The name this person typed when joining. Correct it if needed.")}
      <div class="stack">
        <div class="hint">The invite said: <b>${esc(u.inviteName || "—")}</b></div>
        <div class="field"><label for="srCName">Full name</label><input id="srCName" name="name" maxlength="100" value="${esc(u.name || "")}"></div>
        <div data-msg role="alert" hidden></div>
      </div>
      <div class="mf"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" data-ok>Confirm name</button></div></form>`);
    const say = (t)=>{ const m = b.querySelector("[data-msg]"); m.textContent = t || ""; m.className = t ? "callout mt bad" : ""; m.hidden = !t; };
    onSubmit(b, async ()=>{
      if (!can.manage()){ say("Only an owner can confirm names."); return; }
      const name = b.name.value.trim();
      if (!name){ say("Enter the person's full name."); return; }
      say("");
      const data = {cid:SRS.session.cid, uid:u.id};
      if (name !== String(u.name || "")) data.name = name;
      let r;
      try{ r = await SRS.callable("confirmMemberName", data, {company:true}); }
      catch(e){ console.error("confirm name", e); say(confirmMsg(e)); return; }
      const x = S.users.find((p)=> p.id === u.id);
      if (x){ x.nameConfirmed = true; if (r && typeof r.name === "string") x.name = r.name; }
      closeOverlay(); toast("Name confirmed."); render();
    });
    showModal(b);
    return b;
  }
  function nameCheck(card, u){
    if (!u || u.nameConfirmed !== false) return;
    const box = el(`<div class="mt" data-nameunconfirmed><span class="pill warn nodot">Name not confirmed (owner typed: ${esc(u.inviteName || "—")})</span></div>`);
    if (can.manage()){
      const b = el(`<button type="button" class="btn sm" data-confirmname style="margin-left:6px">Confirm name</button>`);
      b.addEventListener("click", ()=> confirmNameForm(u));
      box.appendChild(b);
    }
    card.appendChild(box);
  }

  /* A removed person who came back with a new invite (owner decision g, Dec 19 2026): teams, supervisor and skills
     sign-offs start empty; licence / TSSA details were kept and must be checked again. rejoinedAt (server-only) is set
     by redeemInvite and cleared only by the owner's own button here (owner decision i, Dec 19 2026). */
  function checkedMsg(e){
    const c = code(e);
    if (c === "permission-denied") return "Only an owner can do this.";
    if (c === "not-found") return "This person is no longer in the company.";
    if (c === "unavailable" || c === "network-request-failed") return NET;
    return "The server had a problem. Try again later.";
  }
  function rejoinNote(card, u){
    if (!u || !u.rejoinedAt) return;
    const box = el(`<div class="mt" data-rejoinbox><span data-rejoined><span class="pill warn nodot">Rejoined — check licence, TSSA and teams</span></span></div>`);
    if (can.manage()){
      const b = el(`<button type="button" class="btn sm" data-rejoinchecked data-online style="margin-left:6px">Licence, TSSA and teams checked</button>`);
      b.addEventListener("click", withBusy(b, async ()=>{
        if (!can.manage()){ toast("Only an owner can do this.", "bad"); return; }
        if (!(await confirmBox(`Checked for ${u.name || "this person"}?`, "You checked their gas licence, TSSA details and teams (team-manager power, supervisor and skills sign-offs start empty after a rejoin). The note on the card goes away.", "Checked"))) return;
        try{ await SRS.callable("confirmMemberName", {cid:SRS.session.cid, uid:u.id, rejoinChecked:true}, {company:true}); }
        catch(e){ console.error("rejoin check", e); toast(checkedMsg(e), "bad"); return; }
        const x = S.users.find((p)=> p.id === u.id);
        if (x) delete x.rejoinedAt;
        toast("Marked as checked."); render();
      }));
      box.appendChild(b);
    }
    card.appendChild(box);
  }

  /* ---- invites (owner) ---- */
  const inv = {list:null, err:"", loading:false, again:false, cid:null};
  let invBox = null;
  /* A call made while a load runs (e.g. after a cancel) is not lost: one more load runs when this one ends. */
  function loadInvites(){
    if (inv.loading){ inv.again = true; return; }
    inv.loading = true; inv.again = false; inv.err = ""; drawInvites();
    const cid = SRS.session.cid;
    SRS.callable("listInvites", {cid}, {company:true})
      .then((r)=>{ inv.list = r && Array.isArray(r.invites) ? r.invites : []; inv.cid = cid; })
      .catch((e)=>{ console.error("list invites", e); const c = code(e);
        inv.err = c === "unavailable" || c === "network-request-failed" ? NET : c === "permission-denied" ? "Only an owner can see the invites." : "Couldn't load the invites. Try again."; })
      .finally(()=>{ inv.loading = false; drawInvites(); if (inv.again) loadInvites(); });
  }
  function cancelMsg(e){
    const c = code(e);
    /* Same code for "someone is joining" (details.reason "busy") and "already used / canceled / changed meanwhile". */
    if (c === "failed-precondition") return e && e.details && e.details.reason === "busy" ? "Someone is joining with this invite right now. Try again in a few minutes." : "This invite changed. The list is reloaded.";
    if (c === "unavailable") return "Could not finish the cancel. Try again in 10 minutes.";
    if (c === "network-request-failed") return NET;
    if (c === "permission-denied") return "Only an owner can cancel invites.";
    return "Couldn't cancel the invite. Try again later.";
  }
  /* Time only when it is today; else the date too. */
  const when2 = (iso)=>{ const d = new Date(iso); return isBadIso(iso) || d.toDateString() === new Date().toDateString() ? fmtTime(iso) : fmtDateOnly(iso) + " " + fmtTime(iso); };
  const STATUS = {open:["ok","Open"], expired:["slate","Expired"], joining:["warn","Joining…"], used:["info","Joined"], canceled:["slate","Canceled"]};
  function inviteRow(x){
    const st = STATUS[x.status] || ["slate", String(x.status || "?")];
    let when = "";
    if (x.status === "open") when = x.expiresAt ? "Works until " + fmtDateOnly(x.expiresAt) : "";
    else if (x.status === "expired") when = x.expiresAt ? "Expired " + fmtDateOnly(x.expiresAt) : "";
    else if (x.status === "joining") when = x.joiningSince ? "Joining… since " + when2(x.joiningSince) : "Joining…";
    else if (x.status === "used") when = x.usedAt ? "Joined " + fmtDateOnly(x.usedAt) : "";
    else if (x.status === "canceled") when = x.canceledAt ? "Canceled " + fmtDateOnly(x.canceledAt) : "";
    const r = el(`<div class="row between wrap" data-inviteid="${esc(x.id)}" data-status="${esc(x.status)}" style="padding:8px 0;border-top:1px solid var(--border)">
      <div style="min-width:0"><b>${esc(x.name || "")}</b> <span class="hint">${esc(x.email || "")} · ${esc(ROLE_LABELS[x.role] || x.role || "")}</span>
        ${when ? `<div class="hint" data-when>${esc(when)}</div>` : ""}</div>
      <div class="row"><span class="pill ${esc(st[0])}">${esc(st[1])}</span></div></div>`);
    if (x.status === "open" || x.status === "joining"){
      const b = el(`<button type="button" class="btn sm" data-cancelinvite>Cancel</button>`);
      r.querySelector(".row").appendChild(b);
      if (x.status === "joining"){
        const from = Date.parse(x.joiningSince || "") + CANCEL_STUCK_MS, wait = from - Date.now();
        if (Number.isFinite(from) && wait > 0){
          b.disabled = true; b.dataset.waituntil = new Date(from).toISOString();
          const h = el(`<div class="hint" data-cancelfrom>Cancel possible from ${esc(when2(new Date(from).toISOString()))}.</div>`);
          r.firstElementChild.appendChild(h);
          if (wait < 30 * 60 * 1000) setTimeout(()=>{ if (b.isConnected){ b.disabled = false; delete b.dataset.waituntil; h.remove(); } }, wait + 500);
        }
      }
      b.addEventListener("click", withBusy(b, async ()=>{
        if (b.dataset.waituntil) return;
        if (!can.manage()){ toast("Only an owner can cancel invites.", "bad"); return; }
        if (!confirm(`Cancel the invite for ${x.email || x.name || "this person"}?`)) return;
        let r2;
        try{ r2 = await SRS.callable("cancelInvite", {cid:SRS.session.cid, inviteId:x.id}, {company:true}); }
        catch(e){ console.error("cancel invite", e); toast(cancelMsg(e), "bad"); /* unavailable: the server gave the lock a new time; the row must show the new "Cancel possible from". */
          if (code(e) === "failed-precondition" || code(e) === "unavailable") loadInvites(); return; }
        if (r2 && r2.canceled === true) toast("Invite canceled.");
        else if (r2 && r2.used === true) toast("This person has already joined.", "bad");
        else toast("Couldn't cancel the invite. Try again later.", "bad");
        loadInvites();
      }));
    }
    return r;
  }
  function drawInvites(){
    const box = invBox; if (!box || !box.isConnected) return;
    const body = box.querySelector("[data-invitelist]"); body.innerHTML = "";
    if (inv.loading && !inv.list) body.appendChild(el(`<div class="hint">Loading the invites…</div>`));
    else if (inv.err) body.appendChild(el(`<div class="callout bad" role="alert" data-inviteerr>${icon("alert","sm")}<div>${esc(inv.err)}</div></div>`));
    if (inv.list && !inv.err){
      if (!inv.list.length) body.appendChild(el(`<div class="hint">No invites yet.</div>`));
      inv.list.forEach((x)=> body.appendChild(inviteRow(x)));
    }
    const rb = box.querySelector("[data-reloadinvites]"); if (rb) rb.disabled = inv.loading;
  }
  function invitesCard(){
    const c = el(`<div class="card mt" data-invitescard><div class="card-h"><div><h3>Invites</h3><div class="hint">Invite codes made for this company. Only owners see this list.</div></div><button type="button" class="btn sm" data-reloadinvites>Reload</button></div><div data-invitelist></div></div>`);
    c.querySelector("[data-reloadinvites]").addEventListener("click", loadInvites);
    invBox = c;
    return c;
  }

  const appTeam = window.renderTeam;
  window.renderTeam = function renderTeam(){
    const w = appTeam();
    w.querySelectorAll("[data-userid]").forEach((card)=>{ const u = S.users.find((x)=> x.id === card.dataset.userid); nameCheck(card, u); rejoinNote(card, u); });
    if (can.manage() && SRS.session && SRS.session.cid){
      if (inv.cid && inv.cid !== SRS.session.cid){ inv.list = null; inv.cid = null; }
      w.appendChild(invitesCard());
      if (!inv.list && !inv.loading && !inv.err) loadInvites(); else drawInvites();
    }
    return w;
  };
})();
