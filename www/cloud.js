// Connexion de l'app à Supabase : comptes, ventes partagées, classement en direct.
// Chargé seulement dans l'APK (pas dans la démo en ligne). Hors connexion, les opérations
// sont gardées dans une file d'attente et envoyées dès que le réseau revient.
(function () {
  const SB_URL = "https://qgmutzddetgapbpelpqj.supabase.co";
  const SB_KEY = "sb_publishable_jSpq9natfaII04KcV1GQWg_sQYDBy_Z"; // clé publique (publishable)
  if (!window.supabase) return;
  const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  window.sbClient = sb;
  let me = null, profile = null, pdvByName = {}, pdvById = {}, flushing = false;
  S.queue = S.queue || [];

  // ---------- Écran de connexion ----------
  const css = document.createElement("style");
  css.textContent = `
  .auth{position:fixed;inset:0;z-index:50;background:var(--bg);overflow:auto;padding-top:calc(env(safe-area-inset-top,0px) + 24px);padding-bottom:24px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
  .auth .box{max-width:420px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
  .auth h2{font-family:var(--f-display);font-size:26px;margin:8px 0 0}
  .auth p{margin:0;color:var(--muted);font-size:14px}
  .auth .err{color:var(--warn);font-size:14px}
  .auth .ok{color:var(--good);font-size:14px}
  .auth .link{background:none;border:0;color:var(--accent);font:inherit;font-weight:600;cursor:pointer;padding:6px 0;text-align:left}
  .sync{font-size:11px;font-weight:600;color:var(--muted)}`;
  document.head.appendChild(css);
  const box = document.createElement("div");
  box.className = "auth"; box.hidden = true;
  box.innerHTML = `<div class="box">
    <h2 id="aTitle">Connexion</h2><p id="aSub">Connecte-toi avec ton compte Sales Expert.</p>
    <input id="aNom" placeholder="Nom et prénom" autocomplete="name" hidden>
    <select id="aPdv" aria-label="Point de vente" hidden></select>
    <input id="aEmail" type="email" placeholder="E-mail" autocomplete="email" inputmode="email">
    <input id="aCode" placeholder="Code reçu par e-mail" inputmode="numeric" autocomplete="one-time-code" hidden>
    <input id="aPass" type="password" placeholder="Mot de passe (6 caractères min.)" autocomplete="current-password">
    <input id="aPass2" type="password" placeholder="Répète le nouveau mot de passe" autocomplete="new-password" hidden>
    <button class="btn primary" id="aGo">Se connecter</button>
    <p id="aMsg"></p>
    <button class="link" id="aSwitch">Pas encore de compte ? Créer un compte</button>
    <button class="link" id="aReset">Mot de passe oublié</button>
    <button class="link" id="aDemo">Continuer sans compte (données sur ce téléphone uniquement)</button>
  </div>`;
  document.body.appendChild(box);
  const $a = id => document.getElementById(id);
  let mode = "login";
  function setMode(m) {
    mode = m; const up = m === "signup", rs = m === "reset";
    $a("aTitle").textContent = up ? "Créer un compte" : rs ? "Nouveau mot de passe" : "Connexion";
    $a("aSub").textContent = up ? "Un compte par Sales Expert. Tes clients restent privés, seuls tes totaux apparaissent dans le classement."
      : rs ? "Écris le code reçu par e-mail, puis choisis ton nouveau mot de passe. Pas d'e-mail ? Demande à ton admin un mot de passe provisoire."
      : "Connecte-toi avec ton compte Sales Expert.";
    $a("aNom").hidden = $a("aPdv").hidden = !up;
    $a("aCode").hidden = $a("aPass2").hidden = !rs; $a("aReset").hidden = rs;
    $a("aPass").placeholder = rs ? "Nouveau mot de passe (8 caractères min.)" : "Mot de passe (6 caractères min.)";
    $a("aGo").textContent = up ? "Créer mon compte" : rs ? "Changer mon mot de passe" : "Se connecter";
    $a("aSwitch").textContent = up || rs ? "J'ai déjà un compte : me connecter" : "Pas encore de compte ? Créer un compte";
    $a("aPass").autocomplete = up || rs ? "new-password" : "current-password";
    msg("");
  }
  function msg(t, ok) { $a("aMsg").className = ok ? "ok" : "err"; $a("aMsg").textContent = t; }
  $a("aSwitch").onclick = () => setMode(mode === "login" ? "signup" : "login");
  let resetEmail = "";
  $a("aDemo").onclick = () => { box.hidden = true; try { localStorage.setItem("se-offline-mode", "1"); } catch (e) {} };
  // Mot de passe oublié : un code arrive par e-mail, on le saisit dans l'app avec le nouveau mot de passe.
  // Sans e-mail (ou s'il n'arrive pas), l'admin donne un mot de passe provisoire depuis l'onglet Équipe.
  const fp = document.createElement("div");
  fp.className = "modal"; fp.hidden = true; fp.style.zIndex = 70; fp.setAttribute("role", "dialog"); fp.setAttribute("aria-modal", "true"); fp.setAttribute("aria-labelledby", "fpT");
  fp.innerHTML = `<div class="mbox"><b id="fpT">Mot de passe oublié</b>
    <p>Écris l'e-mail de ton compte : tu vas recevoir un code pour choisir un nouveau mot de passe.</p>
    <input id="fpEmail" type="email" placeholder="E-mail" autocomplete="email" inputmode="email">
    <p id="fpMsg" style="color:var(--warn)"></p>
    <div class="row"><button class="btn ghost" id="fpNo">Annuler</button><button class="btn primary" id="fpGo">Envoyer le code</button></div></div>`;
  document.body.appendChild(fp);
  const fpClose = () => { fp.hidden = true; };
  $a("aReset").onclick = () => { $a("fpEmail").value = $a("aEmail").value.trim(); $a("fpMsg").textContent = ""; fp.hidden = false; $a("fpEmail").focus(); };
  $a("fpNo").onclick = fpClose;
  fp.onclick = e => { if (e.target === fp) fpClose(); };
  fp.addEventListener("keydown", e => { if (e.key === "Escape") fpClose(); if (e.key === "Enter") $a("fpGo").click(); });
  $a("fpGo").onclick = async () => {
    const email = $a("fpEmail").value.trim(), out = t => { $a("fpMsg").textContent = t; };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return out("Écris une adresse e-mail valide.");
    $a("fpGo").disabled = true; $a("fpGo").textContent = "Envoi…";
    const { error } = await sb.auth.resetPasswordForEmail(email);
    $a("fpGo").disabled = false; $a("fpGo").textContent = "Envoyer le code";
    if (error) return out(/authori|not allowed|rate|limit/i.test(error.message || "") ? "L'e-mail n'a pas pu partir pour l'instant. Réessaie dans quelques minutes, ou demande à ton admin un mot de passe provisoire." : frErr(error));
    fpClose(); resetEmail = email; $a("aEmail").value = email; setMode("reset"); $a("aPass").value = "";
    msg("Code envoyé à " + email + ". Regarde aussi dans les spams.", true); $a("aCode").focus();
  };
  $a("aGo").onclick = async () => {
    const email = $a("aEmail").value.trim(), password = $a("aPass").value;
    if (mode === "reset") {
      const code = $a("aCode").value.replace(/\s/g, "");
      if (!code) return msg("Écris le code reçu par e-mail.");
      if (password.length < 8) return msg("Choisis un mot de passe d'au moins 8 caractères.");
      if (password !== $a("aPass2").value) return msg("Les deux mots de passe ne sont pas identiques.");
      $a("aGo").disabled = true;
      try {
        const { data, error } = await sb.auth.verifyOtp({ email: email || resetEmail, token: code, type: "recovery" });
        if (error) return msg(/expired|invalid/i.test(error.message || "") ? "Code incorrect ou expiré. Redemande un code." : frErr(error));
        const { error: e2 } = await sb.auth.updateUser({ password });
        if (e2) return msg(frErr(e2));
        $a("aCode").value = $a("aPass2").value = ""; setMode("login"); toast("Mot de passe changé");
        await afterLogin(data.user);
      } finally { $a("aGo").disabled = false; }
      return;
    }
    if (!email || password.length < 6) return msg("Saisis ton e-mail et un mot de passe d'au moins 6 caractères.");
    $a("aGo").disabled = true;
    try {
      if (mode === "signup") {
        const nom = $a("aNom").value.trim(); if (!nom) { msg("Saisis ton nom."); return; }
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { nom, pdv: $a("aPdv").value } } });
        if (error) return msg(frErr(error));
        if (!data.session) { setMode("login"); msg("Compte créé. Ouvre l'e-mail de confirmation, puis connecte-toi.", true); return; }
        await afterLogin(data.session.user);
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) return msg(frErr(error));
        await afterLogin(data.user);
      }
    } finally { $a("aGo").disabled = false; }
  };
  function frErr(e) {
    const m = (e && e.message || "").toLowerCase();
    if (m.includes("invalid login")) return "E-mail ou mot de passe incorrect.";
    if (m.includes("not confirmed")) return "Confirme d'abord ton e-mail (lien reçu par e-mail).";
    if (m.includes("already registered")) return "Un compte existe déjà avec cet e-mail : connecte-toi.";
    if (m.includes("should be different") || m.includes("same")) return "Choisis un mot de passe différent de l'ancien.";
    if (m.includes("weak") || m.includes("at least")) return "Mot de passe trop faible : au moins 8 caractères.";
    if (m.includes("fetch") || m.includes("network")) return "Pas de connexion internet. Réessaie dès que tu as du réseau.";
    return "Erreur : " + (e.message || e);
  }

  // ---------- Après connexion : profil, points de vente, données ----------
  async function loadPdvs() {
    const { data, error } = await sb.from("points_de_vente").select("id,nom").order("nom");
    if (error) throw error;
    pdvByName = {}; pdvById = {};
    for (const p of data) { pdvByName[p.nom] = p.id; pdvById[p.id] = p.nom; }
    PDVS.length = 0; PDVS.push(...data.map(p => p.nom));
    const sel = document.getElementById("pdv"); sel.innerHTML = PDVS.map(p => `<option>${esc(p)}</option>`).join("");
    $a("aPdv").innerHTML = PDVS.map(p => `<option>${esc(p)}</option>`).join("");
  }
  async function afterLogin(user) {
    me = user; box.hidden = true;
    try { localStorage.removeItem("se-offline-mode"); } catch (e) {}
    try {
      await loadPdvs();
      let { data: prof } = await sb.from("profiles").select("*").eq("id", me.id).maybeSingle();
      const wanted = me.user_metadata && me.user_metadata.pdv;
      if (prof && !prof.pdv_id && wanted && pdvByName[wanted]) {
        await sb.from("profiles").update({ pdv_id: pdvByName[wanted] }).eq("id", me.id);
        prof.pdv_id = pdvByName[wanted];
      }
      profile = prof;
      if (profile) { S.monthGoal = profile.objectif_las_mois || 60; if (profile.pdv_id && pdvById[profile.pdv_id]) S.pdv = pdvById[profile.pdv_id]; }
      document.getElementById("pdv").value = S.pdv;
      if (!S.cloudUser || S.cloudUser !== me.id) {
        // Première connexion sur ce téléphone : on retire les données d'exemple
        S.sales = S.sales.filter(x => !x.example); S.gtd = {}; S.cloudUser = me.id;
      }
      applyRole();
      await flush();
      await pull();
    } catch (e) { toast("Synchronisation impossible pour l'instant"); }
    showAccount(); save(); renderAll(); pushStock().catch(() => {});
  }
  async function pull() {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("sales").select("*,customers(nom,prenom,telephone,email)").eq("user_id", me.id).order("vendu_le").range(from, from + 999);
      if (error) throw error; rows.push(...data); if (data.length < 1000) break;
    }
    const pending = new Set(S.queue.filter(q => q.op === "sale" || q.op === "sales").flatMap(q => q.op === "sale" ? [q.sale.id] : q.sales.map(x => x.id)));
    const local = S.sales.filter(x => pending.has(x.id));
    const createdLocal = {}; for (const x of S.sales) if (x.created) createdLocal[x.id] = x.created;
    S.sales = rows.map(r => ({
      id: r.id, pdv: pdvById[r.pdv_id] || "?", model: r.model_id, color: r.color_id, cat: r.categorie, ut: r.user_type,
      vouchers: r.bons_referral, parrain: r.parrain || "", phone: r.customers && r.customers.telephone || "", email: r.customers && r.customers.email || "", serial: r.code_unique || "", customer_id: r.customer_id || null, prenom: r.customers ? r.customers.prenom || "" : "", nom: r.customers ? r.customers.nom || "" : "", ts: Date.parse(r.vendu_le), created: createdLocal[r.id] || Date.parse(r.cree_le), imported: r.importe,
      client: r.customers ? [r.customers.prenom, r.customers.nom].filter(Boolean).join(" ") || "Client sans fiche" : (r.importe ? "Import" : "Client sans fiche")
    })).concat(local);
    const { data: gts } = await sb.from("get_try_logs").select("pdv_id,jour,nombre").eq("user_id", me.id);
    if (gts) { for (const g of gts) S.gtd[(pdvById[g.pdv_id] || "?") + "|" + g.jour] = g.nombre; }
    const { data: codes } = await sb.from("product_codes").select("gtin,model_id,color_id");
    if (codes) { S.codes = S.codes || {}; for (const c of codes) S.codes["GTIN:" + c.gtin] = { model: c.model_id, color: c.color_id }; }
  }
  function showAccount() {
    const el = document.getElementById("acct"); if (!el) return;
    if (!me) { el.textContent = "Hors ligne · données sur ce téléphone"; return; }
    const n = S.queue.length;
    el.innerHTML = `${esc(profile ? profile.nom : me.email)}${profile && profile.role === "admin" ? " · admin" : profile && profile.role === "superviseur" ? " · superviseur" : ""} · <span class="sync">${n ? n + " en attente d'envoi" : "synchronisé"}</span> · <a href="#" id="chpw" style="color:var(--accent)">Mot de passe</a> · <a href="#" id="logout" style="color:var(--accent)">Déconnexion</a>`;
    document.getElementById("chpw").onclick = e => { e.preventDefault(); openPw(); };
    document.getElementById("logout").onclick = async e => { e.preventDefault(); await sb.auth.signOut(); me = null; profile = null; window.cloudBoardCache = {}; applyRole(); renderAll(); setMode("login"); box.hidden = false; showAccount(); };
  }

  // ---------- Changer mon mot de passe (connecté) ----------
  const pw = document.createElement("div");
  pw.className = "modal"; pw.hidden = true; pw.setAttribute("role", "dialog"); pw.setAttribute("aria-modal", "true"); pw.setAttribute("aria-labelledby", "pwT");
  pw.innerHTML = `<div class="mbox"><b id="pwT">Changer mon mot de passe</b>
    <input id="pw1" type="password" placeholder="Nouveau mot de passe (8 caractères min.)" autocomplete="new-password">
    <input id="pw2" type="password" placeholder="Répète le nouveau mot de passe" autocomplete="new-password">
    <p id="pwMsg"></p><div class="row"><button class="btn ghost" id="pwNo">Annuler</button><button class="btn primary" id="pwOk">Enregistrer</button></div></div>`;
  document.body.appendChild(pw);
  function openPw() { $a("pw1").value = $a("pw2").value = ""; $a("pwMsg").textContent = ""; pw.hidden = false; $a("pw1").focus(); }
  $a("pwNo").onclick = () => { pw.hidden = true; };
  pw.onclick = e => { if (e.target === pw) pw.hidden = true; };
  $a("pwOk").onclick = async () => {
    const a = $a("pw1").value, b = $a("pw2").value, out = t => { $a("pwMsg").textContent = t; };
    if (a.length < 8) return out("Au moins 8 caractères.");
    if (a !== b) return out("Les deux mots de passe ne sont pas identiques.");
    $a("pwOk").disabled = true;
    const { error } = await sb.auth.updateUser({ password: a });
    $a("pwOk").disabled = false;
    if (error) return out(frErr(error));
    pw.hidden = true; toast("Mot de passe changé");
  };

  // ---------- File d'attente et envoi ----------
  const saleRow = x => ({
    id: x.id, pdv_id: pdvByName[x.pdv], model_id: x.model, color_id: x.color, categorie: x.cat, user_type: x.ut,
    bons_referral: x.cat === "ref" ? (x.vouchers || 1) : 0, parrain: x.parrain || null, code_unique: x.serial || null,
    importe: !!x.imported, vendu_le: new Date(x.ts).toISOString(), customer_id: x.customer_id || null
  });
  async function runOp(q) {
    if (q.op === "sale") {
      if (q.cust) { const { error } = await sb.from("customers").upsert(q.cust); if (error) throw error; q.sale.customer_id = q.cust.id; }
      const { error } = await sb.from("sales").upsert(saleRow(q.sale)); if (error) throw error;
    } else if (q.op === "sales") {
      const custs = q.sales.filter(x => x._cust).map(x => { x.customer_id = x._cust.id; return x._cust; });
      for (let i = 0; i < custs.length; i += 500) { const { error } = await sb.from("customers").upsert(custs.slice(i, i + 500)); if (error) throw error; }
      for (let i = 0; i < q.sales.length; i += 500) { const { error } = await sb.from("sales").upsert(q.sales.slice(i, i + 500).map(saleRow)); if (error) throw error; }
    } else if (q.op === "edit") {
      if (q.cust) { const { error } = await sb.from("customers").upsert(q.cust); if (error) throw error; }
      const row = saleRow(q.sale); delete row.id; delete row.importe;
      const { data, error } = await sb.from("sales").update(row).eq("id", q.sale.id).select("id");
      if (error) throw error;
      if (!data || !data.length) throw new Error("modification refusée");
    } else if (q.op === "del") {
      const { error } = await sb.from("sales").delete().eq("id", q.id); if (error) throw error;
    } else if (q.op === "gt") {
      if (!pdvByName[q.pdv]) return;
      const { error } = await sb.from("get_try_logs").upsert({ user_id: me.id, pdv_id: pdvByName[q.pdv], jour: q.jour, nombre: q.nombre }, { onConflict: "user_id,pdv_id,jour" }); if (error) throw error;
    } else if (q.op === "code") {
      const { error } = await sb.from("product_codes").upsert({ gtin: q.gtin, model_id: q.model, color_id: q.color, ref_dk: q.ref || null }, { onConflict: "gtin", ignoreDuplicates: true }); if (error) throw error;
    }
  }
  async function flush() {
    if (!me || flushing || !S.queue.length) { showAccount(); return; }
    flushing = true;
    try {
      while (S.queue.length) {
        const q = S.queue[0];
        try { await runOp(q); S.queue.shift(); save(); }
        catch (e) {
          const m = (e && (e.message || e.code) || "") + "";
          if (/fetch|network|Failed/i.test(m)) break;            // hors ligne : on réessaiera
          if (/duplicate|unique/i.test(m) && q.op === "sale") { toast("Cet appareil (code unique) est déjà enregistré"); S.queue.shift(); continue; }
          console.warn("Envoi refusé", q, e); S.queue.shift(); toast("Une opération a été refusée par le serveur");
        }
      }
    } finally { flushing = false; save(); showAccount(); }
  }
  window.cloudHook = (op, ...a) => {
    if (op === "sale") S.queue.push({ op, sale: a[0], cust: a[1] });
    else if (op === "sales") { if (a[0].length) S.queue.push({ op, sales: a[0] }); }
    else if (op === "edit") {
      const p = S.queue.find(q => q.op === "sale" && q.sale.id === a[0].id);
      if (p) { p.sale = a[0]; p.cust = a[1]; }
      else { S.queue = S.queue.filter(q => !(q.op === "edit" && q.sale.id === a[0].id)); S.queue.push({ op, sale: a[0], cust: a[1] }); }
    }
    else if (op === "del") { S.queue = S.queue.filter(q => !(q.op === "edit" && q.sale.id === a[0])); const i = S.queue.findIndex(q => q.op === "sale" && q.sale.id === a[0]); if (i >= 0) S.queue.splice(i, 1); else S.queue.push({ op, id: a[0] }); }
    else if (op === "gt") { S.queue = S.queue.filter(q => !(q.op === "gt" && q.pdv === a[0] && q.jour === a[1])); S.queue.push({ op, pdv: a[0], jour: a[1], nombre: a[2] }); }
    else if (op === "code") S.queue.push({ op, gtin: a[0], model: a[1], color: a[2], ref: a[3] });
    save(); setTimeout(flush, 50);
  };
  addEventListener("online", flush);
  setInterval(flush, 60000);

  // ---------- Classement en direct ----------
  window.cloudBoardCache = {};
  window.cloudBoard = R => {
    if (!me) return null;
    const key = +R.a + "-" + +R.b, c = window.cloudBoardCache[key];
    if (!c || Date.now() - c.t > 60000) {
      if (!c || !c.loading) {
        window.cloudBoardCache[key] = Object.assign(c || {}, { loading: true });
        sb.rpc("classement", { debut: R.a.toISOString(), fin: R.b.toISOString() }).then(({ data, error }) => {
          window.cloudBoardCache[key] = { t: Date.now(), rows: error ? null : data };
          if (!error) renderStats();
        });
      }
      if (!c || !c.rows) return null;
    }
    return c.rows.map(r => ({ n: r.user_id === me.id ? `Toi · ${r.pdv || "?"}` : `${r.nom}${r.pdv ? " · " + r.pdv : ""}`, v: Number(r.las), me: r.user_id === me.id })).sort((a, b) => b.v - a.v);
  };

  // ---------- Rôles : l'admin supprime à tout moment, le superviseur voit son équipe ----------
  function applyRole() {
    const r = profile && me ? profile.role : null;
    window.canDelAll = r === "admin";
    const team = r === "admin" || r === "superviseur";
    if (window.showTeamTab) window.showTeamTab(team);
    if (team) startTeam(); else stopTeam();
  }

  // ---------- Stock actuel envoyé à la base (pour le superviseur) ----------
  let lastStockSig = "", stockTimer = null;
  async function pushStock() {
    if (!me || !navigator.onLine) return;
    const pid = pdvByName[S.pdv]; if (!pid || !S.base || !S.base[S.pdv]) return;
    const st = stockOf(S.pdv), qo = window.qoOutAt ? qoOutAt(S.pdv) : {}, rows = [];
    for (const m of MODELS) for (const c of m.colors)
      rows.push({ user_id: me.id, pdv_id: pid, model_id: m.id, color_id: c, quantite: (st[m.id] && st[m.id][c]) || 0, qo_dehors: qo[m.id + "." + c] || 0 });
    const sig = JSON.stringify(rows); if (sig === lastStockSig) return;
    const at = new Date().toISOString();
    const { error } = await sb.from("stock_actuel").upsert(rows.map(r => Object.assign({ maj_le: at }, r)), { onConflict: "user_id,pdv_id,model_id,color_id" });
    if (!error) lastStockSig = sig; else console.warn("Stock non envoyé", error);
  }
  window.onSaved = () => { if (!me) return; clearTimeout(stockTimer); stockTimer = setTimeout(() => pushStock().catch(() => {}), 1500); };
  addEventListener("online", () => pushStock().catch(() => {}));

  // ---------- Vue équipe en direct ----------
  let teamCh = null, teamLive = false, teamTimer = null, teamPoll = null, teamLoading = false;
  async function loadTeam() {
    if (!me || !profile || teamLoading) return; teamLoading = true;
    try {
      const { data: users, error } = await sb.from("profiles").select("id,nom,role,pdv_id,superviseur_id,objectif_las_mois,dans_classement").order("nom");
      if (error) throw error;
      const U = users.map(u => ({ id: u.id, nom: u.nom || "?", role: u.role, pdv: pdvById[u.pdv_id] || "", sup: u.superviseur_id || null, obj: u.objectif_las_mois || 60, inBoard: u.dans_classement !== false }));
      const role = profile.role;
      // Hiérarchie : tous les experts sous ce superviseur, à tous les niveaux.
      const under = []; { const seen = new Set([me.id]); let lvl = [me.id];
        while (lvl.length) { const nx = U.filter(u => lvl.includes(u.sup) && !seen.has(u.id)); nx.forEach(u => { seen.add(u.id); under.push(u); }); lvl = nx.map(u => u.id); } }
      const ids = (role === "admin" ? U.filter(u => u.role !== "superviseur") : under.filter(u => u.role !== "superviseur")).map(u => u.id);
      const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
      const sales = [], stock = {}, gt = {};
      if (ids.length) {
        for (let from = 0; ; from += 1000) {
          const { data, error } = await sb.from("sales").select("id,user_id,pdv_id,model_id,color_id,categorie,user_type,vendu_le").in("user_id", ids).gte("vendu_le", m0.toISOString()).order("vendu_le").range(from, from + 999);
          if (error) throw error;
          for (const r of data) sales.push({ id: r.id, uid: r.user_id, pdv: pdvById[r.pdv_id] || "?", model: r.model_id, color: r.color_id, cat: r.categorie, ut: r.user_type, ts: Date.parse(r.vendu_le) });
          if (data.length < 1000) break;
        }
        const { data: st } = await sb.from("stock_actuel").select("*").in("user_id", ids);
        for (const r of st || []) {
          const L = stock[r.user_id] = stock[r.user_id] || [], pdv = pdvById[r.pdv_id] || "?";
          let g = L.find(x => x.pdv === pdv); if (!g) { g = { pdv, at: 0, st: {}, qo: 0 }; L.push(g); }
          (g.st[r.model_id] = g.st[r.model_id] || {})[r.color_id] = r.quantite; g.qo += r.qo_dehors || 0; g.at = Math.max(g.at, Date.parse(r.maj_le));
        }
        for (const k in stock) stock[k].sort((a, b) => b.at - a.at);
        const { data: g } = await sb.from("get_try_logs").select("user_id,nombre").in("user_id", ids).eq("jour", dkey(new Date()));
        for (const r of g || []) gt[r.user_id] = (gt[r.user_id] || 0) + r.nombre;
      }
      window.TEAM = { me: me.id, role, users: U, sales, stock, gt, at: Date.now(), live: teamLive };
      if (window.renderTeam) renderTeam();
    } catch (e) { console.warn("Équipe", e); if (window.TEAM) { window.TEAM.live = false; renderTeam(); } }
    finally { teamLoading = false; }
  }
  const queueTeam = () => { clearTimeout(teamTimer); teamTimer = setTimeout(loadTeam, 800); };
  function startTeam() {
    loadTeam();
    if (!teamCh) {
      teamCh = sb.channel("equipe-" + me.id)
        .on("postgres_changes", { event: "*", schema: "public", table: "sales" }, queueTeam)
        .on("postgres_changes", { event: "*", schema: "public", table: "stock_actuel" }, queueTeam)
        .subscribe(status => { teamLive = status === "SUBSCRIBED"; if (window.TEAM) { window.TEAM.live = teamLive; renderTeam(); } });
    }
    if (!teamPoll) teamPoll = setInterval(() => { if (!document.hidden) loadTeam(); }, 120000);
  }
  function stopTeam() {
    if (teamCh) { sb.removeChannel(teamCh); teamCh = null; }
    clearInterval(teamPoll); teamPoll = null; teamLive = false; window.TEAM = null;
  }
  window.teamRefresh = () => { if (me && profile && (profile.role === "admin" || profile.role === "superviseur")) loadTeam(); };
  window.teamDelete = async id => {
    if (!me) return false;
    const { data, error } = await sb.from("sales").delete().eq("id", id).select("id");
    if (error || !data || !data.length) return false;
    const before = S.sales.length; S.sales = S.sales.filter(x => x.id !== id);
    if (S.sales.length !== before) { save(); renderAll(); }
    await loadTeam(); return true;
  };
  window.teamAddPdv = async nom => {
    if (!me || !profile || profile.role !== "admin") return false;
    const { error } = await sb.from("points_de_vente").insert({ nom });
    if (error) { console.warn("Point de vente", error); return false; }
    await loadPdvs(); document.getElementById("pdv").value = S.pdv; renderAll(); return true;
  };
  // Admin : mot de passe provisoire pour un expert qui a oublié le sien
  window.teamResetPw = async id => {
    if (!me || !profile || profile.role !== "admin") return null;
    const abc = "abcdefghjkmnpqrstuvwxyz23456789", r = new Uint32Array(10); crypto.getRandomValues(r);
    const pass = Array.from(r, n => abc[n % abc.length]).join("");
    const { data, error } = await sb.rpc("reinit_mot_de_passe", { cible: id, nouveau: pass });
    if (error || !data) { console.warn("Mot de passe", error); return null; }
    return pass;
  };
  window.teamUpdate = async (id, patch) => {
    if (!me) return false;
    const { data, error } = await sb.from("profiles").update(patch).eq("id", id).select("id");
    await loadTeam(); window.cloudBoardCache = {};
    return !error && data && data.length > 0;
  };

  // ---------- Démarrage ----------
  sb.auth.getSession().then(async ({ data }) => {
    let offline = false; try { offline = localStorage.getItem("se-offline-mode") === "1"; } catch (e) {}
    try { await loadPdvs(); } catch (e) {}
    if (data.session) await afterLogin(data.session.user);
    else if (!offline) { setMode("login"); box.hidden = false; }
    showAccount();
  });
})();
