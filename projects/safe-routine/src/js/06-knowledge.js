/* ------------------------------ KNOWLEDGE ------------------------------
   Short articles in our own words (no copied code or course text). Static content in the app, not from the database.
   Every article is a DRAFT until the owner marks it reviewed. Limits named in them are NOT checked rules (see CODE-RULES.md). */
/* Owner decision (round 14, A-4): every specific number or limit in an article carries a visible "not verified" tag until the
   owner approves it. "Mark reviewed" removes only the Draft label — these tags stay. (Static text, no user input.) */
function nv(t){ return `<span class="nv">${esc(t)}<small class="nvtag" title="This number is not checked against the code yet">not verified</small></span>`; }
const KB_DRAFT = "Draft — not checked against the code";
const KB_CATS = {gas:"Gas appliances", combustion:"Combustion", airflow:"Airflow", safety:"Safety & code", refrigeration:"Refrigeration"};
const KB = [
 {id:"rating-plate", cat:"gas", slug:"how-to-read-a-furnace-rating-plate", title:"How to read a gas furnace rating plate",
  description:"What each line on a gas furnace rating plate means — input, gas type, inlet and manifold pressure, temperature rise — and why technicians check it on every call.",
  tags:["furnace","rating plate","nameplate","input","manifold pressure","temperature rise"],
  body:`
<p>The rating plate is the furnace's ID card. Before setting gas pressure, checking temperature rise or ordering parts, read it first — most mistakes on a service call start with skipping it.</p>
<h3>Where to find it</h3>
<p>Usually on the inside of the burner-compartment door or on the cabinet next to the burners. The wiring diagram is often a separate label nearby.</p>
<h3>What it tells you</h3>
<ul>
<li><b>Manufacturer, model and serial number.</b> Needed for parts, warranty and the equipment record. Many serial numbers encode the build date, but the format differs by manufacturer.</li>
<li><b>Gas type.</b> Natural gas or propane. It must match the supply — a conversion kit and its label are required to change it.</li>
<li><b>Input rating (BTU/h).</b> The maximum firing rate, per stage on two-stage or modulating units. This is what you verify when clocking the meter.</li>
<li><b>Output or heating capacity.</b> Heat delivered to the air after efficiency losses.</li>
<li><b>Inlet gas pressure (minimum / maximum).</b> The supply pressure range the appliance is designed for.</li>
<li><b>Manifold pressure.</b> The pressure the gas valve should deliver to the burners. Set it to the plate and the installation instructions, not by habit.</li>
<li><b>Temperature rise range.</b> The allowed difference between supply and return air. Your measured rise must fall inside it (see “Temperature rise”).</li>
<li><b>Electrical data.</b> Voltage, frequency and current.</li>
<li><b>Maximum outlet air temperature, clearances to combustibles, and the certification mark.</b></li>
</ul>
<h3>In SafeRoutine</h3>
<p>Photograph the plate under <b>Photos → Nameplate</b> and fill the equipment passport from it. The next technician then has the data before opening the door.</p>`,
  sources:[]},
 {id:"temp-rise", cat:"airflow", slug:"furnace-temperature-rise-explained", title:"Temperature rise: what it is and how to check it",
  description:"Furnace temperature rise is supply air minus return air at steady state. Learn why it must stay in the rating-plate range, what high or low rise points to, and how to estimate airflow from it.",
  tags:["temperature rise","delta T","airflow","CFM","furnace","high limit"],
  body:`
<p><b>Temperature rise (ΔT)</b> is the supply air temperature minus the return air temperature while the furnace runs at steady state. It shows whether heat input and airflow are in balance.</p>
<h3>Why it matters</h3>
<p>Every gas furnace lists an allowed rise range on its rating plate. Running outside it shortens equipment life and can create safety problems.</p>
<h3>Taking the reading</h3>
<ul>
<li>Let the furnace reach steady state first — the installation instructions give the time; it is usually several minutes.</li>
<li>Measure <b>return</b> air in the return duct ahead of the furnace.</li>
<li>Measure <b>supply</b> air in the supply trunk, far enough downstream that the probe can't “see” the heat exchanger — radiant heat reads high.</li>
<li>Use calibrated probes, ideally the same type for both.</li>
</ul>
<h3>Reading the result</h3>
<ul>
<li><b>Rise too high</b> — commonly restricted airflow (dirty filter, closed or blocked registers, undersized ducts, dirty blower or coil, blower speed too low) or over-firing. Expect high-limit trips and heat-exchanger stress.</li>
<li><b>Rise too low</b> — commonly too much airflow or under-firing. Can lead to condensation in the heat exchanger or venting.</li>
</ul>
<h3>Estimating airflow</h3>
<p>A common field estimate at standard air: <span class="mono">CFM ≈ output BTU/h ÷ (${nv("1.08")} × ΔT)</span>. Example: ${nv("60,000 BTU/h")} output and a ${nv("50 °F")} rise → ${nv("60,000 ÷ 54 ≈ 1,110 CFM")}. It's an estimate, not a substitute for proper airflow measurement.</p>
<h3>In SafeRoutine</h3>
<p>Record supply, return and ΔT under <b>Readings</b>. The values stay in the job and the equipment history.</p>`,
  sources:[]},
 {id:"air-free-co", cat:"combustion", slug:"air-free-co-vs-as-measured-co", title:"Air-free CO vs as-measured CO",
  description:"Why flue CO is reported air-free, the formula to convert as-measured CO using O₂, a worked example, and what it means for furnace combustion testing.",
  tags:["carbon monoxide","CO","air-free","combustion analysis","O2","flue gas"],
  body:`
<p>Flue gas is diluted by excess air. The more excess air, the lower the CO reading looks — so a poorly burning appliance can appear fine. <b>Air-free CO</b> removes that dilution so readings can be compared fairly.</p>
<h3>The conversion</h3>
<p class="mono">CO air-free = CO measured × ${nv("20.9")} ÷ (${nv("20.9")} − O₂%)</p>
<p>${nv("20.9")} is the percentage of oxygen in normal air. Most combustion analyzers calculate air-free CO for you — know which number your screen is showing.</p>
<h3>Example</h3>
<p>${nv("50 ppm")} measured with ${nv("10.9 % O₂")}: ${nv("50 × 20.9 ÷ 10.0")} ≈ <b>${nv("105 ppm air-free")}</b> — more than double what the screen first showed.</p>
<h3>Limits</h3>
<p>Use the limit in the manufacturer's instructions and the standards that apply to the appliance. For furnaces, ${nv("400 ppm air-free")} is a limit commonly cited in North America — confirm what applies to the unit you're working on. Rising CO compared with last year's reading is a warning sign even below a limit.</p>
<h3>Remember</h3>
<ul>
<li>Sample where the manufacturer specifies, before any dilution (e.g. before a draft hood).</li>
<li>Flue CO is not room CO. Checking ambient CO in the space is a separate test.</li>
<li>High CO is an unsafe condition — see “Red tags in Ontario”.</li>
</ul>
<h3>In SafeRoutine</h3>
<p>Enter air-free CO and O₂ under <b>Readings</b>. A very high CO entry triggers a warning before you leave the job.</p>`,
  sources:[]},
 {id:"red-tag-ontario", cat:"safety", slug:"red-tag-gas-appliance-ontario", title:"Red tags in Ontario: an overview for gas technicians",
  description:"An overview of unacceptable conditions on gas appliances in Ontario — immediate hazard vs. no immediate hazard, notices, and what to document — with links to the regulation.",
  tags:["red tag","unacceptable condition","TSSA","O. Reg. 212/01","immediate hazard","Ontario"],
  body:`
<p>In Ontario, unsafe gas installations are handled under the <b>Technical Standards and Safety Act</b> and <b>O. Reg. 212/01 (Gaseous Fuels)</b>, administered by TSSA. This is a summary only — read the regulation itself and follow your training.</p>
<h3>Two kinds of unacceptable condition</h3>
<ul>
<li><b>Immediate hazard</b> — a condition that could cause harm right now. The gas supply to the affected appliance or piping is shut off, a warning tag is attached, and the required notices are given.</li>
<li><b>No immediate hazard</b> — a condition that breaks the code but isn't immediately dangerous. It is tagged and the user is told what must be corrected and by when.</li>
</ul>
<h3>Notices</h3>
<p>The regulation requires notice to the user and to the gas distributor, including written notice to the distributor within a set time (${nv("14 days")} is the period commonly taught). Incidents such as suspected CO poisoning, fire or explosion involving gas must be reported to TSSA. Confirm the exact steps for your situation in the regulation.</p>
<h3>Document it properly</h3>
<ul>
<li>Objective observations — what you saw and measured, not opinions.</li>
<li>The code clause or regulation section involved.</li>
<li>Photos of the condition and of the attached tag.</li>
<li>Who you notified, how, and when.</li>
</ul>
<p>A tag stays until the condition is corrected. Don't remove another technician's tag without correcting the condition.</p>
<h3>In SafeRoutine</h3>
<p>Use the job's <b>Safety</b> tab. It records the hazard level, gas shut-off, notices and the ${nv("14-day")} written-notice countdown, and the red tag shows on the equipment passport for the next technician.</p>`,
  sources:[["O. Reg. 212/01 — Gaseous Fuels (Ontario e-Laws)","https://www.ontario.ca/laws/regulation/010212"],["TSSA (Technical Standards and Safety Authority)","https://www.tssa.org"]]},
 {id:"a2l-refrigerants", cat:"refrigeration", slug:"a2l-refrigerants-r454b-r32-for-technicians", title:"A2L refrigerants (R-454B, R-32): what changes for technicians",
  description:"What the A2L safety class means, why new air conditioners and heat pumps use R-454B and R-32, and the tool, handling and service changes technicians should know.",
  tags:["A2L","R-454B","R-32","R-410A","refrigerant","heat pump","GWP"],
  body:`
<p>New residential air conditioners and heat pumps are moving from R-410A to lower-GWP refrigerants such as <b>R-454B</b> and <b>R-32</b>. Both are classed <b>A2L</b>.</p>
<h3>What “A2L” means</h3>
<p>In the refrigerant safety classification, the letter is toxicity (<b>A</b> = lower) and the number is flammability (1 = no flame spread, <b>2L</b> = lower flammability with a low burning velocity, 2 and 3 = higher). R-410A is A1. A2L refrigerants can burn under the right conditions, so they're handled with more care.</p>
<h3>Why the change</h3>
<p>The global HFC phase-down (the Kigali Amendment to the Montreal Protocol) and Canadian rules limit high-GWP refrigerants in new equipment. Approximate GWP: R-410A ≈ ${nv("2,090")}, R-32 ≈ ${nv("675")}, R-454B ≈ ${nv("470")}.</p>
<h3>What changes on the job</h3>
<ul>
<li><b>Tools</b> — recovery machines, vacuum pumps and leak detectors must be rated for A2L refrigerants (spark-resistant, able to detect the gas).</li>
<li><b>Equipment</b> — many A2L systems have a refrigerant leak sensor and mitigation controls (for example, running the blower on a leak). Don't bypass them.</li>
<li><b>No mixing or retrofits</b> — an R-410A system isn't converted to an A2L refrigerant. Charge only what the nameplate states.</li>
<li><b>Charge and space limits</b> — installation rules tie the allowed charge to room size and ventilation. Follow the installation instructions and current codes (CSA B52 and product standards).</li>
<li><b>Training</b> — in Ontario an ODP card is still required to handle refrigerants; A2L-specific training from manufacturers or your school is strongly advised.</li>
</ul>
<h3>In SafeRoutine</h3>
<p>Record the refrigerant type on the equipment passport and log refrigerant added or recovered under <b>Readings</b>.</p>`,
  sources:[["A2L compliance and what it means for Canada (Plumbing & HVAC)","https://plumbingandhvac.ca/a2l-compliance-and-what-it-means-for-canada/"]]},
];
const kbById = id=> KB.find(a=>a.id===id);
/* Reviewed marks live in app/config (kbReviewed: {articleId:{by, at}}). Anything unreadable counts as not reviewed. */
function kbReviewed(id){ const m = S.config.kbReviewed; const r = m && typeof m==="object" && Object.hasOwn(m, id) ? m[id] : null; return r && typeof r==="object" ? r : null; }
function kbChip(id){
  const a = kbById(id); if (!a) return null;
  const b = el(`<button type="button" class="chip">${icon("book","sm")} ${esc(a.title)}</button>`);
  b.addEventListener("click", ()=>openArticle(id)); return b;
}
function kbLinks(ids){
  const row = el(`<div class="chips" style="margin-top:8px"></div>`);
  ids.forEach(id=>{ const c = kbChip(id); if (c) row.appendChild(c); });
  return row;
}
/* Opening an article leaves the page: ask first if something typed on it isn't saved yet. */
async function openArticle(id){
  if (hasDraft($("#main")) && !(await confirmBox("Leave this page?", "What you typed here isn't saved yet. Open the article and lose it?", "Open article", true))) return;
  S.view = {tab:"knowledge", jobId:null, jobTab:"overview", equipmentId:null, customerId:null, articleId:id}; closeOverlay(); render(); scrollMainTop();
}
function renderKnowledge(){
  if (S.view.articleId) return renderArticle(S.view.articleId);
  const cat = Object.hasOwn(KB_CATS, S.ui.kbCat||"") ? S.ui.kbCat : "";
  const wrap = el(`<div class="lpage"><div class="pagehead"><div><h1>Knowledge</h1><div class="sub">Short, practical articles for technicians. Drafts are not checked against the code — always follow the code and the manufacturer's instructions.</div>${S.role!=="solo"?`<div class="hint" data-axhelp style="margin-top:4px">${icon("lock","sm")} Privacy: ${esc(AX_NOTE)} The owner can read this log.</div>`:""}</div></div>
    <input class="in lsearch" id="q" data-nodraft="1" placeholder="Search articles…" value="${esc(S.ui.kbQ||"")}" aria-label="Search articles">
    <div class="seg lchips"><button data-c="" class="${!cat?"active":""}">All</button>${Object.entries(KB_CATS).map(([k,v])=>`<button data-c="${esc(k)}" class="${cat===k?"active":""}">${esc(v)}</button>`).join("")}</div>
    <div id="l"></div></div>`);
  $$("[data-c]", wrap).forEach(b=>b.addEventListener("click", ()=>{ S.ui.kbCat = b.dataset.c; render(); }));
  const draw = ()=>{
    const qq = (S.ui.kbQ||"").trim().toLowerCase();
    const list = KB.filter(a=>(!cat || a.cat===cat) && (!qq || [a.title,a.description,a.tags.join(" "),a.body.replace(/<[^>]+>/g," ")].join(" ").toLowerCase().includes(qq)));
    const box = $("#l", wrap); box.innerHTML = "";
    if (!list.length){ box.appendChild(el(`<div class="card">${emptyState("search","No articles match.")}</div>`)); return; }
    box.appendChild(listRows(list, a=>{
      const c = el(`<button type="button" class="lrow kbrow" style="--c:var(--info)"><span class="lic">${icon("book","sm")}</span><span class="ltx"><b>${esc(a.title)}</b><span>${esc(KB_CATS[a.cat])} · ${esc(a.description)}</span></span>${kbReviewed(a.id)?`<span class="pill ok">Reviewed</span>`:`<span class="pill warn kbdraft">${esc(KB_DRAFT)}</span>`}${icon("chev","sm")}</button>`);
      c.addEventListener("click", ()=>openArticle(a.id)); return c;
    }));
  };
  $("#q", wrap).addEventListener("input", e=>{ S.ui.kbQ = e.target.value; draw(); });
  draw(); return wrap;
}
function renderArticle(id){
  const a = kbById(id); if (!a){ S.view.articleId = null; return renderKnowledge(); }
  const rv = kbReviewed(id);
  const wrap = el(`<div style="max-width:780px">
    <button class="btn ghost sm" id="bk">${icon("back","sm")} All articles</button>
    <div class="row wrap mt"><span class="pill nodot info">${esc(KB_CATS[a.cat])}</span>${rv?`<span class="pill ok">Reviewed by ${esc(rv.by)} · ${esc(fmtDateOnly(rv.at))}</span>`:`<span class="pill warn kbdraft">${esc(KB_DRAFT)}</span>`}</div>
    <h1 style="margin-top:10px">${esc(a.title)}</h1>
    <p class="sub dim" style="margin-top:6px">${esc(a.description)}</p>
    <div class="callout warn mt">${icon("shield","sm")}<div>For licensed technicians. This is general information, not a substitute for the code, the regulations, the manufacturer's instructions or your training. Numbers marked “not verified” are not checked against the code yet and are not app rules.</div></div>
    <article class="card mt kb">${a.body}</article>
    ${a.sources.length?`<div class="card mt"><h4 style="margin-bottom:8px">Official sources</h4><div class="stack tight">${a.sources.map(([t,u])=>{ const s = safeUrl(u, "href"); return s ? `<a href="${esc(s)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : `<span>${esc(t)}</span>`; }).join("")}</div></div>`:""}
    <div class="card mt" id="rel"><h4 style="margin-bottom:4px">Related</h4></div>
    <div id="own"></div></div>`);
  $("#bk", wrap).addEventListener("click", ()=>{ S.view.articleId = null; render(); scrollMainTop(); });
  $("#rel", wrap).appendChild(kbLinks(KB.filter(x=>x.id!==id && (x.cat===a.cat || x.tags.some(t=>a.tags.includes(t)))).map(x=>x.id).concat(KB.filter(x=>x.id!==id).map(x=>x.id)).filter((v,i,arr)=>arr.indexOf(v)===i).slice(0,3)));
  if (can.manage()){
    const own = el(`<div class="card mt"><h4 style="margin-bottom:8px">Public web page (for search engines and AI)</h4>
      <div class="kv"><div><div class="k">Web address</div><div class="v mono">/learn/${esc(a.slug)}</div></div><div><div class="k">Search description</div><div class="v">${esc(a.description)}</div></div><div><div class="k">Keywords</div><div class="v">${esc(a.tags.join(", "))}</div></div></div>
      <div class="hint mt">Search engines can't see inside the app. Publishing this text on a public website waits for the legal check on the Launch readiness screen.</div>
      <div class="actionbar mt"><button class="btn ${rv?"":"go"}" id="rvb">${icon("check","sm")} ${rv?"Mark as draft again":"Mark reviewed"}</button></div></div>`);
    const rb = $("#rvb", own);
    rb.addEventListener("click", withBusy(rb, async ()=>{
      if (!roleGate(can.manage(), "Only an owner can mark articles reviewed.")) return;
      /* Re-read the settings first: marks made on another device since this page was drawn are kept (merged). The button
         does what it said when pressed (rv: it showed "Mark as draft again"). */
      let cur;
      try{ const snap = await db.doc("app/config").get(); cur = snap && snap.exists ? (snap.data()||{}).kbReviewed : S.config.kbReviewed; }
      catch(e){ console.error(e); toast("Couldn't check the latest settings. Check your connection and try again.", "bad"); return; }
      const m = Object.assign({}, (cur && typeof cur==="object") ? cur : {});
      const was = !!rv;
      if (was) delete m[id]; else m[id] = {by:me()?.name||"Owner", at:now()};
      if (!(await writeConfig({kbReviewed:m}))) return;
      S.config.kbReviewed = m; toast(was?"Marked as draft.":"Marked reviewed."); render();
    }));
    $("#own", wrap).appendChild(own);
  }
  return wrap;
}
