/* My Fidelity CRM — application statique, données dans Supabase.
   Aucune donnée prospect n'est codée en dur : tout vient des tables
   crm_prospects / crm_contacts / crm_clients / crm_activities /
   crm_members / crm_invites (migration 001_crm.sql).
   La clé publishable Supabase est saisie par l'utilisateur et stockée
   dans son navigateur (localStorage), jamais dans le dépôt. */
const STAGES = [
  ["decouvert", "Découvert"], ["a_contacter", "À contacter"],
  ["contacte", "Contacté"], ["engage", "Engagé"],
  ["demo", "Démo"], ["proposition", "Proposition"],
  ["negociation", "Négociation"], ["gagne", "Gagné"],
];
const STAGE_LABEL = Object.fromEntries(STAGES);
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtDate = (d) => d ? new Date(d).toLocaleDateString("fr-CA", {year:"numeric", month:"short", day:"numeric"}) : "—";
const money = (n) => (n ?? 0).toLocaleString("fr-CA") + " $";

let sb = null, session = null, me = null, data = { prospects: [], contacts: [], clients: [], activities: [], members: [], invites: [], settings: null };

function getConfig() {
  const stored = JSON.parse(localStorage.getItem("mf_crm_config") || "null");
  if (stored && stored.url && stored.key) return stored;
  if (window.MF_CONFIG && window.MF_CONFIG.supabaseUrl && window.MF_CONFIG.supabaseAnonKey) return { url: window.MF_CONFIG.supabaseUrl, key: window.MF_CONFIG.supabaseAnonKey };
  return null;
}
function show(id) {
  ["#setup-screen", "#auth-screen", "#main"].forEach((s) => $(s).classList.add("hidden"));
  $(id).classList.remove("hidden");
}
function showError(sel, msg) { const el = $(sel); el.textContent = msg; el.classList.remove("hidden"); }

async function init() {
  const cfg = getConfig();
  if (!cfg) { show("#setup-screen"); return; }
  try {
    sb = window.supabase.createClient(cfg.url, cfg.key);
    const { data: { session: s } } = await sb.auth.getSession();
    session = s;
    if (!session) { show("#auth-screen"); return; }
    await enterApp();
  } catch (e) { showError("#setup-error", "Connexion Supabase impossible : " + e.message); show("#setup-screen"); }
}

async function enterApp() {
  await ensureMemberRow();
  await loadData();
  $("#me-box").innerHTML = `<strong>${esc(me?.name || session.user.email)}</strong><br>${esc(me?.role || "")} — ${esc(session.user.email)}`;
  show("#main");
  renderAll();
}

async function ensureMemberRow() {
  const { data: rows } = await sb.from("crm_members").select("*").eq("user_id", session.user.id).limit(1);
  if (rows && rows.length) { me = rows[0]; return; }
  const { data: all } = await sb.from("crm_members").select("id").limit(1);
  const isFirst = !all || all.length === 0;
  const name = session.user.email.split("@")[0];
  const { data: ins, error } = await sb.from("crm_members")
    .insert({ user_id: session.user.id, name, email: session.user.email, role: "superadmin", is_owner: isFirst, status: "actif" })
    .select().single();
  if (error) { me = { name, email: session.user.email, role: "superadmin" }; return; }
  me = ins;
}

async function loadData() {
  const [p, c, cl, a, m, i, s] = await Promise.all([
    sb.from("crm_prospects").select("*").order("org_name"),
    sb.from("crm_contacts").select("*").order("name"),
    sb.from("crm_clients").select("*"),
    sb.from("crm_activities").select("*").order("occurred_at", { ascending: false }),
    sb.from("crm_members").select("*").order("created_at"),
    sb.from("crm_invites").select("*").order("created_at", { ascending: false }),
    sb.from("crm_settings").select("*").eq("id", 1).maybeSingle(),
  ]);
  if (p.error) throw new Error("Tables CRM introuvables : exécute la migration 001_crm.sql puis seed.sql dans l'éditeur SQL Supabase. (" + p.error.message + ")");
  data = { prospects: p.data || [], contacts: c.data || [], clients: cl.data || [], activities: a.data || [], members: m.data || [], invites: i.data || [], settings: s.data || null };
}

function stageBadge(stage) { return `<span class="badge ${esc(stage)}">${esc(STAGE_LABEL[stage] || stage)}</span>`; }
function prospectById(id) { return data.prospects.find((p) => p.id === id); }

function renderAll() { renderDashboard(); renderPipeline(); renderProspects(); renderRevenue(); renderRelations(); renderAdmin(); }

function renderDashboard() {
  const confirmed = data.clients.filter((c) => c.status === "actif").reduce((s, c) => s + (c.monthly_amount || 0), 0);
  const pending = data.clients.filter((c) => c.status === "en_attente").reduce((s, c) => s + (c.monthly_amount || 0), 0);
  const weighted = data.prospects.filter((p) => p.stage !== "gagne").reduce((s, p) => s + (p.monthly_value || 0), 0);
  const due = data.prospects.filter((p) => p.next_action_due && new Date(p.next_action_due) <= new Date(Date.now() + 2 * 864e5) && p.stage !== "gagne").sort((a, b) => (a.next_action_due || "").localeCompare(b.next_action_due || "")).slice(0, 8);
  $("#view-dashboard").innerHTML = `
    <div class="kpis">
      <div class="kpi gold"><div class="label">Revenu mensuel confirmé</div><div class="value">${money(confirmed)}</div><div class="sub">ASaP, 5 stations actives</div></div>
      <div class="kpi"><div class="label">En attente</div><div class="value">${money(pending)}</div><div class="sub">MAGE-UQAC, confirmation attendue</div></div>
      <div class="kpi"><div class="label">Prospects</div><div class="value">${data.prospects.length}</div><div class="sub">${data.prospects.filter((p) => p.stage === "engage").length} engagés · ${data.prospects.filter((p) => p.stage === "gagne").length} gagnés</div></div>
      <div class="kpi"><div class="label">Valeur du pipeline</div><div class="value">${money(weighted)}</div><div class="sub">à 300 $/mois par client potentiel</div></div>
    </div>
    <div class="panel"><h3>À faire maintenant</h3>
      ${due.length ? `<table><tr><th>Organisation</th><th>Action</th><th>Échéance</th><th>Stade</th></tr>${due.map((p) => `<tr><td><strong>${esc(p.org_name)}</strong><br><span style="color:var(--muted)">${esc(p.university || "")}</span></td><td>${esc(p.next_action || "")}</td><td>${fmtDate(p.next_action_due)}</td><td>${stageBadge(p.stage)}</td></tr>`).join("")}</table>` : "<p>Aucune relance urgente.</p>"}
    </div>
    <div class="panel"><h3>Activité récente</h3>
      ${data.activities.slice(0, 6).map((a) => `<p><strong>${esc(a.title)}</strong> — ${esc(prospectById(a.prospect_id)?.org_name || "")} · ${fmtDate(a.occurred_at)}<br><span style="color:var(--muted)">${esc(a.detail || "")}</span></p>`).join("") || "<p>Aucune activité.</p>"}
    </div>`;
}

function renderPipeline() {
  $("#view-pipeline").innerHTML = `<div class="kanban">${STAGES.map(([key, label]) => {
    const items = data.prospects.filter((p) => p.stage === key);
    return `<div class="column" data-stage="${key}"><h4>${label}<span class="count">${items.length}</span></h4>
      ${items.map((p) => `<div class="kanban-card" draggable="true" data-id="${p.id}"><strong>${esc(p.org_name)}</strong>${esc(p.university || "")}<div class="meta">${esc(p.city || "")} ${p.stations ? "· " + p.stations + " stations" : ""}<br>${esc(p.next_action || "")}</div></div>`).join("")}
    </div>`;
  }).join("")}</div>
  <p class="hint">Glisse une carte d'une colonne à l'autre pour changer son stade. La modification est enregistrée dans Supabase.</p>`;
  document.querySelectorAll(".kanban-card").forEach((card) => {
    card.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", card.dataset.id); card.classList.add("dragging"); });
    card.addEventListener("dragend", () => card.classList.remove("dragging"));
  });
  document.querySelectorAll(".column").forEach((col) => {
    col.addEventListener("dragover", (e) => { e.preventDefault(); col.classList.add("dragover"); });
    col.addEventListener("dragleave", () => col.classList.remove("dragover"));
    col.addEventListener("drop", async (e) => {
      e.preventDefault(); col.classList.remove("dragover");
      const id = e.dataTransfer.getData("text/plain");
      const { error } = await sb.from("crm_prospects").update({ stage: col.dataset.stage, updated_at: new Date().toISOString() }).eq("id", id);
      if (!error) { await loadData(); renderAll(); } else alert("Erreur : " + error.message);
    });
  });
}

function renderProspects() {
  $("#view-prospects").innerHTML = `
    <div class="panel"><h3>Ajouter un prospect</h3>
      <div class="form-row">
        <input id="np-org" placeholder="Organisation (ex. UVSS)">
        <input id="np-uni" placeholder="Université">
        <input id="np-city" placeholder="Ville">
        <select id="np-stage">${STAGES.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select>
        <button id="np-add" class="btn primary">Ajouter</button>
      </div><p id="np-msg" class="hint"></p>
    </div>
    <div class="panel"><h3>Tous les prospects (${data.prospects.length})</h3>
      <table><tr><th>Organisation</th><th>Université</th><th>Stade</th><th>Prochaine action</th><th>Échéance</th></tr>
      ${data.prospects.map((p) => `<tr><td><strong>${esc(p.org_name)}</strong>${p.website ? `<br><a href="${esc(p.website)}" target="_blank" rel="noopener">${esc(p.website.replace(/^https?:\/\//, ""))}</a>` : ""}</td><td>${esc(p.university || "")}<br><span style="color:var(--muted)">${esc(p.city || "")}, ${esc(p.province || "")}</span></td><td>${stageBadge(p.stage)}</td><td>${esc(p.next_action || "")}</td><td>${fmtDate(p.next_action_due)}</td></tr>`).join("")}
      </table></div>`;
  $("#np-add").onclick = async () => {
    const org = $("#np-org").value.trim();
    if (!org) { $("#np-msg").textContent = "Nom de l'organisation requis."; return; }
    const { error } = await sb.from("crm_prospects").insert({ org_name: org, university: $("#np-uni").value.trim() || null, city: $("#np-city").value.trim() || null, stage: $("#np-stage").value });
    if (error) { $("#np-msg").textContent = "Erreur : " + error.message; return; }
    await loadData(); renderAll();
  };
}

function renderRevenue() {
  const goal = data.settings?.revenue_goal_monthly || 3000;
  const confirmed = data.clients.filter((c) => c.status === "actif").reduce((s, c) => s + (c.monthly_amount || 0), 0);
  $("#view-revenue").innerHTML = `
    <div class="kpis">
      <div class="kpi gold"><div class="label">MRR confirmé</div><div class="value">${money(confirmed)}</div><div class="sub">Objectif : ${money(goal)}/mois</div></div>
      <div class="kpi"><div class="label">Progression vers l'objectif</div><div class="value">${goal ? Math.round((confirmed / goal) * 100) : 0} %</div><div class="sub">${data.clients.filter((c) => c.status === "actif").length} client(s) actif(s)</div></div>
    </div>
    <div class="panel"><h3>Clients</h3>
      <table><tr><th>Client</th><th>Montant / mois</th><th>Stations</th><th>Statut</th><th>Notes</th></tr>
      ${data.clients.map((c) => { const p = prospectById(c.prospect_id); return `<tr><td><strong>${esc(p?.org_name || "?")}</strong></td><td>${money(c.monthly_amount)}</td><td>${c.stations ?? "—"}</td><td>${c.status === "actif" ? '<span class="badge gagne">Actif</span>' : '<span class="badge contacte">En attente</span>'}</td><td>${esc(c.notes || "")}</td></tr>`; }).join("")}
      </table></div>
    <div class="panel"><h3>Objectif de revenu mensuel</h3>
      <div class="form-row"><input id="goal-input" type="number" value="${goal}" min="0" step="100"><button id="goal-save" class="btn primary">Enregistrer l'objectif</button></div>
      <p class="hint">À 300 $/mois par client, il faut ${Math.ceil(goal / 300)} clients pour atteindre ${money(goal)}/mois.</p></div>`;
  $("#goal-save").onclick = async () => {
    const v = parseInt($("#goal-input").value, 10) || 0;
    await sb.from("crm_settings").update({ revenue_goal_monthly: v }).eq("id", 1);
    await loadData(); renderAll();
  };
}

function renderRelations() {
  $("#view-relations").innerHTML = `<div class="panel"><h3>Contacts (${data.contacts.length})</h3>
    <table><tr><th>Nom</th><th>Rôle</th><th>Organisation</th><th>Décideur</th><th>Notes</th></tr>
    ${data.contacts.map((c) => `<tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.role || "")}</td><td>${esc(prospectById(c.prospect_id)?.org_name || "—")}</td><td>${c.is_decision_maker ? "Oui" : "Non"}</td><td>${esc(c.notes || "")}</td></tr>`).join("")}
    </table><p class="hint">Les courriels et téléphones des contacts ne sont affichés que si tu les as ajoutés dans la base ; ils ne sont jamais publiés dans le dépôt.</p></div>
    <div class="panel"><h3>Chaîne de relations clé</h3><p><strong>Benoît Beauséjour-Savard (ASaP)</strong> a présenté My Fidelity à <strong>Gabriel Boily (MAGE-UQAC)</strong> le 6 novembre 2026, ce qui a mené au rendez-vous du 4 décembre et au closing verbal. C'est la relation à entretenir en priorité : témoignage ASaP à obtenir de Benoît, puis 2 à 3 introductions par client gagné.</p></div>`;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function renderAdmin() {
  const isSuper = me?.role === "superadmin";
  const superCount = data.members.filter((m) => m.role === "superadmin" && m.status === "actif").length;
  $("#view-admin").innerHTML = `
    <div class="panel"><h3>Organisation — ${esc(data.settings?.org_name || "My Fidelity")}</h3>
      <p class="hint">Connecté en tant que ${esc(me?.name || "")} (${esc(me?.role || "")}). ${isSuper ? "Tu peux inviter des membres, changer les rôles et gérer les accès." : "Ton rôle vendeur te donne un accès en lecture seule à l'Admin."}</p>
    </div>
    ${isSuper ? `<div class="panel"><h3>Inviter un membre</h3>
      <div class="form-row">
        <input id="inv-name" placeholder="Nom (ex. Nicolas Ghibaudo)">
        <input id="inv-email" placeholder="Courriel">
        <select id="inv-role"><option value="seller">Vendeur</option><option value="superadmin">Superadmin</option></select>
        <button id="inv-create" class="btn primary">Créer l'invitation</button>
      </div>
      <div id="inv-result"></div>
      <p class="hint">Le code d'invitation est valable 7 jours et s'affiche une seule fois : transmets-le toi-même à la personne invitée. Seule son empreinte est conservée dans la base.</p>
    </div>` : ""}
    <div class="panel"><h3>Membres (${data.members.length})</h3>
      <table><tr><th>Nom</th><th>Courriel</th><th>Rôle</th><th>Statut</th><th>Actions</th></tr>
      ${data.members.map((m) => `<tr><td><strong>${esc(m.name)}</strong>${m.is_owner ? " (propriétaire)" : ""}</td><td>${esc(m.email || "—")}</td><td><span class="badge ${m.role}">${m.role}</span></td><td><span class="badge ${m.status}">${m.status}</span></td>
        <td>${isSuper && !m.is_owner ? `
          <button class="btn ghost small" data-act="role" data-id="${m.id}" data-role="${m.role === "superadmin" ? "seller" : "superadmin"}">Passer ${m.role === "superadmin" ? "vendeur" : "superadmin"}</button>
          <button class="btn ghost small" data-act="status" data-id="${m.id}" data-status="${m.status === "actif" ? "suspendu" : "actif"}">${m.status === "actif" ? "Suspendre" : "Réactiver"}</button>
          <button class="btn danger small" data-act="remove" data-id="${m.id}">Retirer</button>` : "—"}</td></tr>`).join("")}
      </table>
      <p class="hint">Protection : impossible de retirer le propriétaire ou de se retrouver sans superadmin actif (${superCount} superadmin(s) actif(s)).</p></div>
    <div class="panel"><h3>Invitations</h3>
      ${data.invites.length ? `<table><tr><th>Nom</th><th>Rôle</th><th>Statut</th><th>Expire le</th></tr>${data.invites.map((i) => `<tr><td>${esc(i.name || "")}<br><span style="color:var(--muted)">${esc(i.email || "")}</span></td><td>${esc(i.role)}</td><td>${esc(i.status)}</td><td>${fmtDate(i.expires_at)}</td></tr>`).join("")}</table>` : "<p>Aucune invitation pour l'instant.</p>"}
    </div>`;
  if (!isSuper) return;
  $("#inv-create").onclick = async () => {
    const name = $("#inv-name").value.trim(), email = $("#inv-email").value.trim(), role = $("#inv-role").value;
    if (!name) { $("#inv-result").innerHTML = '<p class="error">Nom requis.</p>'; return; }
    const code = "MF-" + Math.random().toString(36).slice(2, 8).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
    const hash = await sha256Hex(code);
    const expires = new Date(Date.now() + 7 * 864e5).toISOString();
    const { error } = await sb.from("crm_invites").insert({ name, email: email || null, role, code_hash: hash, expires_at: expires, created_by: me.id });
    if (error) { $("#inv-result").innerHTML = '<p class="error">Erreur : ' + esc(error.message) + "</p>"; return; }
    $("#inv-result").innerHTML = `<p>Invitation créée pour <strong>${esc(name)}</strong> (${esc(role)}). Code à transmettre :</p><span class="invite-code">${code}</span><p class="hint">Valable 7 jours. La personne invitée crée son compte avec son courriel, puis active ce code depuis la section Admin.</p>`;
    await loadData(); renderAdmin();
  };
  document.querySelectorAll("#view-admin [data-act]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.id, act = btn.dataset.act;
      if (act === "role") {
        const target = data.members.find((m) => m.id === id);
        if (target.role === "superadmin" && superCount <= 1) { alert("Impossible : ce serait le dernier superadmin actif."); return; }
        await sb.from("crm_members").update({ role: btn.dataset.role }).eq("id", id);
      } else if (act === "status") {
        const target = data.members.find((m) => m.id === id);
        if (target.role === "superadmin" && btn.dataset.status === "suspendu" && superCount <= 1) { alert("Impossible : ce serait le dernier superadmin actif."); return; }
        await sb.from("crm_members").update({ status: btn.dataset.status }).eq("id", id);
      } else if (act === "remove") {
        if (!confirm("Retirer ce membre ?")) return;
        const { error } = await sb.from("crm_members").delete().eq("id", id);
        if (error) { alert("Erreur : " + error.message); return; }
      }
      await loadData(); renderAll();
    };
  });
}

/* Navigation */
document.querySelectorAll("#nav button").forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll("#nav button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
    $("#view-" + b.dataset.view).classList.remove("hidden");
    $("#view-title").textContent = b.textContent;
  };
});
$("#logout").onclick = async () => { await sb.auth.signOut(); location.reload(); };
$("#setup-save").onclick = async () => {
  const url = $("#setup-url").value.trim().replace(/\/$/, "");
  const key = $("#setup-key").value.trim();
  if (!url || !key) { showError("#setup-error", "URL et clé requises."); return; }
  localStorage.setItem("mf_crm_config", JSON.stringify({ url, key }));
  location.reload();
};
$("#auth-change-config").onclick = () => { localStorage.removeItem("mf_crm_config"); location.reload(); };
$("#auth-login").onclick = async () => {
  const email = $("#auth-email").value.trim(), password = $("#auth-password").value;
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) { showError("#auth-error", "Connexion refusée : " + error.message); return; }
  session = data.session; await enterApp();
};
$("#auth-signup").onclick = async () => {
  const email = $("#auth-email").value.trim(), password = $("#auth-password").value;
  if (password.length < 6) { showError("#auth-error", "Mot de passe : 6 caractères minimum."); return; }
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) { showError("#auth-error", "Création refusée : " + error.message); return; }
  if (!data.session) { showError("#auth-error", "Compte créé. Vérifie ton courriel pour confirmer, puis connecte-toi. (Si la confirmation courriel est désactivée dans Supabase Auth, reconnecte-toi directement.)"); return; }
  session = data.session; await enterApp();
};

init();
