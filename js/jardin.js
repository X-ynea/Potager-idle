"use strict";
/* ---------------- v4 · Jardin commun ----------------
   Un petit jardin partagé par 4 jardiniers au plus, tenu par le serveur (docs/jardin-commun.sql).
   6 bacs, graines gratuites (30 par jour et par joueur), plantes de base débloquées par tous, panier commun,
   2 commandes à la fois toute la journée (une commande livrée est remplacée 20 min plus tard). Récompense pour chaque membre qui a planté au moins 3 graines depuis la commande précédente.
   Tout passe par des fonctions serveur (heure du serveur) ; le jeu ne fait qu'afficher et récupérer ses récompenses. */
const SG = { data: null, error: "", loading: false, at: 0, off: 0, busy: false, pick: null, invite: false, confirm: null, name: "" };
const SG_PLANTS_DAY = 30, SG_ORDER_GAP = 1200000, SG_CONTRIB = 3, SG_BASKET = 60, SG_WATER = 600000, SG_DRY = .25;
const sgOn = () => typeof friendsReady === "function" && friendsReady();
const sgG = () => SG.data?.garden || null;
const sgNow = () => Date.now() + SG.off;
const SG_ERR = {
  deja_jardin: "Tu fais déjà partie d’un jardin commun.", pas_createur: "Seul le créateur du jardin peut faire ça.",
  jardin_plein: "Le jardin est complet : 4 jardiniers au plus.", trop_plante: `Tu as déjà planté ${SG_PLANTS_DAY} graines aujourd’hui ici. Reviens demain !`,
  graine_interdite: "Cette graine n’est pas disponible au jardin commun.", bac_occupe: "Ce bac est déjà planté.", pas_mur: "Ce n’est pas encore mûr.",
  panier_plein: "Le panier est plein : livrez une commande !", panier_incomplet: "Il manque des récoltes dans le panier.",
  commande_expiree: "Cette commande est terminée.", commande_introuvable: "Cette commande est déjà livrée.", invitation_introuvable: "Cette invitation n’existe plus.",
  "pas ami": "Vous n’êtes plus amis.", trop_vite: "Doucement, un message à la fois !", pas_de_bonus: "Cette commande n’a pas de bonus.",
};
function sgErr(e) {
  const m = String(e?.message || e);
  if (/function|does not exist|404/.test(m)) return "Le jardin commun n’est pas encore prêt sur le serveur (script docs/jardin-commun.sql).";
  // Message tout prêt que le serveur ne connaît pas encore (ancienne version de docs/jardin-commun.sql)
  if (/message_invalide|check constraint|23514/.test(m)) return "Ce message n’est pas encore prêt sur le serveur : relance la dernière version de docs/jardin-commun.sql.";
  for (const k in SG_ERR) if (m.includes(k)) return SG_ERR[k];
  return /fetch|network|réseau/i.test(m) ? "Pas de réseau : réessaie dans un instant." : "Le jardin commun ne répond pas, réessaie dans un instant.";
}

/* ---------- Chargement, récompenses ---------- */
async function loadSG(force) {
  if (!sgOn() || SG.loading || (!force && Date.now() - SG.at < 25e3)) return;
  SG.loading = true;
  try {
    const d = await CLOUD.rpc("sg_state");
    if (d && typeof d === "object") { SG.data = d; SG.off = (+d.now || Date.now()) - Date.now();
      if (S.sgHas !== !!d.garden) { S.sgHas = !!d.garden; save(); } } // gardé pour la prochaine ouverture du jeu
    SG.error = ""; SG.at = Date.now();
    await claimSG(); await takeSGNews(false);
  } catch (e) { SG.error = sgErr(e); SG.at = Date.now(); }
  SG.loading = false; render(true);
}
// Récompenses des commandes livrées : récupérées une seule fois (le serveur les efface en les donnant).
async function claimSG() {
  let rows; try { rows = await CLOUD.rpc("sg_claim"); } catch (e) { return; }
  if (!Array.isArray(rows) || !rows.length) return;
  for (const r of rows) {
    S.coins += Math.round((+r.coins || 0) * coinMult()); if (+r.xp) addXp(+r.xp); // bonus de pièces des succès, comme au village
    if (r.wild && WILD[r.wild]) S.wild[r.wild] = cnt(S.wild, r.wild) + 1;
    if (r.deco && DECOS[r.deco]) S.goalDecos = [...new Set([...(S.goalDecos || []), r.deco])];
    S.stats.sgOrders = (S.stats.sgOrders || 0) + 1;
  }
  // Le détail est dans les nouvelles : un seul petit bandeau (et rien si c'est moi qui viens de livrer).
  if (Date.now() - (SG.deliveredAt || 0) > 15000) toast(`🧺 Commande commune livrée`);
  SFX.play("success"); save();
}
// Nouvelles (quelqu'un a rejoint ton jardin, tu as été retiré, le jardin a été supprimé) : rangées dans la boîte aux lettres,
// et une notification sur l'appareil quand le jeu est en arrière-plan.
const SG_NEWS = {
  joined: n => [`🌻 <b>${esc(n.who)}</b> a rejoint ton jardin « ${esc(n.garden)} ».`, `${n.who} a rejoint ton jardin`, `Bienvenue au jardin « ${n.garden} » !`],
  kicked: n => [`🚪 <b>${esc(n.who)}</b> t’a retiré du jardin « ${esc(n.garden)} ».`, "Jardin commun", `${n.who} t’a retiré du jardin « ${n.garden} ».`],
  delivered: n => [`🧺 <b>${esc(n.who)}</b> a livré une commande${n.bonus ? " avec le bonus" : ""} au jardin « ${esc(n.garden)} ».${n.rewarded ? " Tu as reçu ta part de la récompense." : " Plante ou récolte les légumes d’une commande pour avoir ta part la prochaine fois."}`, "Jardin commun", `${n.who} a livré une commande${n.bonus ? " avec le bonus" : ""}.`],
  deleted: n => [`🍂 <b>${esc(n.who)}</b> a supprimé le jardin « ${esc(n.garden)} ».`, "Jardin commun", `${n.who} a supprimé le jardin « ${n.garden} ».`],
};
async function takeSGNews(notify) {
  let rows; try { rows = await CLOUD.rpc("sg_news"); } catch (e) { return; }
  if (!Array.isArray(rows) || !rows.length) return;
  const list = Array.isArray(S.news) ? S.news : (S.news = []);
  for (const n of rows) { const f = SG_NEWS[n.kind]; if (!f) continue;
    // Commandes livrées par un autre, sans part pour moi : regroupées en une seule nouvelle (tant qu'elle n'est pas lue).
    if (n.kind === "delivered" && !n.rewarded) {
      if (list.some(x => x.k === "g" + n.id || (x.ids || []).includes(n.id))) continue;
      const grp = `${n.who}|${n.garden}`;
      let g = list.find(x => x.grp === grp && !x.read);
      if (!g) { g = { k: "gd" + n.id, grp, ids: [], n: 0, kind: "g", read: false, at: 0 }; list.push(g); }
      g.ids = [...g.ids, n.id].slice(-50); g.n++; g.at = Math.max(g.at, Date.parse(n.at) || Date.now());
      const what = g.n > 1 ? `${g.n} commandes` : "une commande";
      g.html = `🧺 <b>${esc(n.who)}</b> a livré ${what} au jardin « ${esc(n.garden)} ». Pas de récompense cette fois : plante ou récolte les légumes d’une commande pour avoir ta part.`;
      if (notify) NOTIF.show("sggrp:" + grp, "Jardin commun", `${n.who} a livré ${what}.`, 0);
      continue;
    }
    const [html, title, body] = f(n);
    if (!list.some(x => x.k === "g" + n.id)) list.push({ k: "g" + n.id, at: Date.parse(n.at) || Date.now(), html, kind: "g", read: false });
    if (notify) NOTIF.show("sgnews:" + n.id, title, body, 0); }
  save(); render(true);
}
setInterval(() => { if (!document.hidden && sgOn()) loadSG(sgOpen()); }, 30e3);
// Au démarrage : le jardin commun est cherché tout de suite (dès que la connexion est prête).
addEventListener("load", () => { for (const ms of [300, 1200, 3000, 6000]) setTimeout(() => { if (!SG.data) loadSG(true); }, ms); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(() => loadSG(), 2500); });

/* ---------- Bacs : même calcul que le serveur ---------- */
function sgPlot(p) {
  if (!p?.seed || !PLANTS[p.seed]) return { st: "empty" };
  const t = sgNow(), last = +p.last || t, w = +p.water || 0, s = PLANTS[p.seed].season === SG.data?.season ? SEASON_BONUS : 1;
  const wet = Math.max(0, Math.min(t, w) - last), dry = Math.max(0, t - Math.max(last, w));
  const grown = (+p.grown || 0) + (wet + dry * SG_DRY) * s, need = PLANTS[p.seed].time * 1000, f = Math.min(1, grown / need);
  const ripe = f >= 1, thirsty = !ripe && t >= w;
  const speed = (thirsty ? SG_DRY : 1) * s;
  return { st: ripe ? "ripe" : thirsty ? "dry" : "growing", f, stage: f >= 1 ? 3 : f >= .55 ? 2 : f >= .2 ? 1 : 0, left: ripe ? 0 : (need - grown) / speed, water: Math.max(0, w - t) };
}
const sgMember = id => (SG.data?.members || []).find(m => m.id === id);
const sgMe = () => (SG.data?.members || []).find(m => m.me);
const sgAv = m => m?.me ? myAvatarHTML() : friendAvatar(m?.avatar);
const sgBasketN = () => Object.values(sgG()?.basket || {}).reduce((a, b) => a + (+b || 0), 0);
const sgOrderOk = o => Object.entries(o.items || {}).every(([k, q]) => (+sgG()?.basket?.[k] || 0) >= q);

/* ---------- Petit tchat du jardin commun : messages tout prêts ---------- */
const SG_SAY = [["coucou", "Coucou ! 👋"], ["livrer1", "On livre la commande 1 ?"], ["livrer2", "On livre la commande 2 ?"], ["oui", "Oui ! 👍"], ["nan", "Non 🙅"], ["non", "Pas encore, j’attends"],
  ["merci", "Merci ! 💚"], ["arrose", "J’ai arrosé 💧"], ["bonne_nuit", "Bonne nuit ! 🌙"]];
const SG_SAY_WHO = ["hey"]; // messages adressés à un autre jardinier (arg = son identifiant)
const SG_SAY_PLANT = ["jemoccupe", "quiplante", "recolte"]; // messages avec une plante (arg = la plante)
const sgWhoName = id => { const m = sgMember(id); return m ? (m.name || "Jardinier") : "…"; };
// Les plantes des bacs du jardin commun (celles qui sont mûres d'abord) : [plante, mûre ?]
const sgGrowing = () => { const m = new Map(); for (const p of sgG()?.plots || []) if (p?.seed && PLANTS[p.seed]) { const r = sgPlot(p).st === "ripe"; m.set(p.seed, m.get(p.seed) || r); } return [...m].sort((a, b) => b[1] - a[1]); };
const sgSayText = (c, arg) => c === "hey" ? `Hé ${sgWhoName(arg)} ! 👋` : c === "recolte" ? `Tu peux récolter : ${PLANTS[arg] ? PLANTS[arg].name.toLowerCase() : "…"} ?` : c === "jemoccupe" ? `Je m’occupe de planter : ${PLANTS[arg] ? PLANTS[arg].name.toLowerCase() : "…"}` : c === "quiplante" ? `Qui peut planter : ${PLANTS[arg] ? PLANTS[arg].name.toLowerCase() : "…"} ?` : (SG_SAY.find(x => x[0] === c) || [, "…"])[1];
const sgChat = () => SG.data?.chat || [];
const sgChatNew = () => { const seen = S.sgChatSeen || 0; return sgChat().filter(m => m.id > seen && !sgMember(m.by)?.me).length; };
const sgAgo = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? "à l’instant" : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`; };
const CHAT_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5z" fill="currentColor"/><circle cx="8.5" cy="9.5" r="1.3" fill="var(--panel)"/><circle cx="12" cy="9.5" r="1.3" fill="var(--panel)"/><circle cx="15.5" cy="9.5" r="1.3" fill="var(--panel)"/></svg>`;
// Bouton flottant en bas à droite ; il ouvre la discussion sur une demi-page.
function sgChatHTML() {
  const n = sgChatNew();
  if (!SG.chatOpen) return `<button class="sg-chat-fab" data-act="sgChatOpen" aria-label="Discussion${n ? ` : ${n} nouveau${n > 1 ? "x" : ""} message${n > 1 ? "s" : ""}` : ""}">${CHAT_ICON}${n ? `<span class="fr-badge">${n}</span>` : ""}</button>`;
  const list = sgChat().slice(-20), allowed = (SG.data?.allowed || []).filter(k => PLANTS[k]);
  // « Je m'occupe de… » et « Qui peut planter… ? » : toutes les graines, les légumes des bonus en premier.
  const bonusK = [...new Set((sgG()?.orders || []).filter(o => !o.done && o.bonus).flatMap(o => Object.keys(o.bonus)).filter(k => PLANTS[k]))];
  const mine = [...bonusK, ...allowed.filter(k => !bonusK.includes(k))];
  return `<div class="sg-chat-back" data-act="sgChatClose"></div><div class="sg-chat-panel${SG.chatAnim ? " anim" : ""}" role="dialog" aria-label="Discussion">
    <div class="sg-chat-head"><b>Discussion</b><button class="sheet-x" data-act="sgChatClose" aria-label="Fermer la discussion">${X_SVG}</button></div>
    <div class="sg-chat" id="chat-body">${list.length ? list.map(m => { const who = sgMember(m.by);
      return `<div class="sg-msg${who?.me ? " mine" : ""}${SG_SAY_WHO.includes(m.code) && sgMember(m.arg)?.me ? " to-me" : ""}"><span class="fr-av">${who ? sgAv(who) : friendAvatar(null)}</span><span class="sg-bubble"><b>${who?.me ? "Toi" : esc(who?.name || "Un ancien jardinier")}</b><span class="sg-txt">${esc(sgSayText(m.code, m.arg))}${SG_SAY_PLANT.includes(m.code) && PLANTS[m.arg] ? `<span class="sg-say-plant">${cropArt(m.arg)}</span>` : ""}</span><small>${sgAgo(m.at)}</small></span></div>`; }).join("")
      : `<p class="small muted" style="margin:0">Pas encore de message. Dis coucou à tes amis jardiniers !</p>`}</div>
    <div class="sg-cool-row"><span class="sg-cool" data-sgcool aria-label="Secondes avant le prochain message">${sgWait() ? `0:${String(sgWait()).padStart(2, "0")}` : ""}</span></div>
    <div class="sg-says-wrap${SG.fold ? " folded" : ""}"><button class="sg-fold${SG.fold ? " up" : ""}" data-act="sgFold" aria-label="${SG.fold ? "Afficher" : "Réduire"} les messages tout prêts" aria-expanded="${!SG.fold}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <div class="sg-says${sgWait() ? " cooling" : ""}">${SG_SAY.map(([c, t]) => `<button class="chip" data-act="sgSay" data-arg="${c}" ${sgWait() ? "disabled" : ""}>${t}</button>`).join("")}<button class="chip${SG.say === "jemoccupe" ? " on" : ""}" data-act="sgSayPlant" data-arg="jemoccupe" aria-expanded="${SG.say === "jemoccupe"}" ${sgWait() ? "disabled" : ""}>Je m’occupe de…</button><button class="chip${SG.say === "quiplante" ? " on" : ""}" data-act="sgSayPlant" data-arg="quiplante" aria-expanded="${SG.say === "quiplante"}" ${sgWait() ? "disabled" : ""}>Qui peut planter… ?</button>${[["hey", "Hé… !"], ["recolte", "Tu peux récolter : … ?"]].map(([c, l]) => `<button class="chip${SG.say === c ? " on" : ""}" data-act="sgSayPlant" data-arg="${c}" aria-expanded="${SG.say === c}" ${sgWait() ? "disabled" : ""}>${l}</button>`).join("")}</div>
    ${SG_SAY_WHO.includes(SG.say) ? `<div class="sg-says plants">${(SG.data?.members || []).filter(m => !m.me).map(m => `<button class="chip sg-say-who" data-act="sgSay" data-arg="${SG.say}:${esc(m.id)}" ${sgWait() ? "disabled" : ""}><span class="fr-av">${sgAv(m)}</span>${esc(m.name || "Jardinier")}</button>`).join("") || `<span class="small muted">Invite d’abord des amis dans le jardin.</span>`}</div>`
    : SG.say === "recolte" ? `<div class="sg-says plants">${sgGrowing().map(([k, ripe]) => `<button class="chip" data-act="sgSay" data-arg="recolte:${k}" ${sgWait() ? "disabled" : ""}>${cropArt(k)}${PLANTS[k].name}${ripe ? ` <small class="sg-say-bonus">mûr</small>` : ""}</button>`).join("") || `<span class="small muted">Rien ne pousse dans les bacs pour l’instant.</span>`}</div>`
    : SG.say ? `<div class="sg-says plants">${mine.map(k => `<button class="chip" data-act="sgSay" data-arg="${SG.say}:${k}" ${sgWait() ? "disabled" : ""}>${cropArt(k)}${PLANTS[k].name}${bonusK.includes(k) ? ` <small class="sg-say-bonus">bonus</small>` : ""}</button>`).join("")}</div>` : ""}</div></div>`;
}
const SG_SAY_GAP = 5000; // un message toutes les 5 s au plus
const sgWait = () => Math.max(0, Math.ceil(((SG.sayAt || 0) + SG_SAY_GAP - Date.now()) / 1000));
setInterval(() => { const el = document.querySelector("[data-sgcool]"); if (!el || !el.textContent) return; const w = sgWait(); if (w) el.textContent = `0:${String(w).padStart(2, "0")}`; else render(true); }, 250);
const sgChatSeen = () => { const top = sgChat().length ? sgChat()[sgChat().length - 1].id : 0; if (top > (S.sgChatSeen || 0)) { S.sgChatSeen = top; save(); } };

/* ---------- Carte de l'onglet Amis ---------- */
const SG_ICON = `<img class="sg-ico" src="assets/img/interface/ui-portal.webp" alt="">`;
const SG_LVL = 5; // le jardin commun ouvre au niveau 5 (invitations reçues gardées jusque-là)
function sgCardHTML() {
  if (!sgOn()) return "";
  if (S.level < SG_LVL && !sgG()) return ""; // pas encore ouvert : la carte n'apparaît qu'au niveau 5
  const g = sgG(), inv = SG.data?.invites || [];
  if (!SG.data) return `<div class="sg-card">${SG_ICON}<div class="sg-card-t"><b>Jardin commun</b><small class="muted">${SG.error ? esc(SG.error) : "Chargement…"}</small></div></div>`;
  if (g) {
    const ripe = g.plots.filter(p => sgPlot(p).st === "ripe").length, left = (g.orders || []).filter(o => !o.done).length;
    return `<button class="sg-card open" data-act="sgOpen">${SG_ICON}<div class="sg-card-t"><b>${esc(g.name)}</b>
      <small class="muted">${ripe ? `${ripe} bac${ripe > 1 ? "s" : ""} à récolter · ` : ""}${left ? `${left} commande${left > 1 ? "s" : ""} à livrer` : "Commandes du jour livrées"}</small></div>
      <span class="sg-avs">${(SG.data.members || []).map(m => `<span class="fr-av">${sgAv(m)}</span>`).join("")}</span>${sgChatNew() ? `<span class="fr-badge sg-card-badge">${sgChatNew()}</span>` : ""}</button>`;
  }
  return `<button class="sg-card open" data-act="sgNew">${SG_ICON}<div class="sg-card-t"><b>Jardin commun</b><small class="muted">Crée un petit jardin à cultiver avec 3 amis au plus, pour livrer ensemble des commandes.</small></div><span class="sg-go">+</span></button>
    ${inv.map(sgInviteHTML).join("")}`;
}
const CHECK_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CROSS_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;
// Invitation reçue : dans l'onglet Amis et dans la boîte aux lettres.
const sgInviteHTML = i => `<div class="sg-inv"><span class="fr-av">${friendAvatar(i.avatar)}</span><span class="fr-id"><b>${esc(i.by)} t’invite</b><small>au jardin « ${esc(i.name)} » · ${i.members} jardinier${i.members > 1 ? "s" : ""}</small></span>
  <span class="sg-inv-acts"><button class="sg-round no" data-act="sgAnswer" data-arg="${i.garden_id}:0" aria-label="Refuser" ${SG.busy ? "disabled" : ""}>${CROSS_ICON}</button>${S.level < SG_LVL ? `<small class="sg-inv-lock">Niveau ${SG_LVL} pour rejoindre</small>` : `<button class="sg-round yes" data-act="sgAnswer" data-arg="${i.garden_id}:1" aria-label="Rejoindre" ${SG.busy ? "disabled" : ""}>${CHECK_ICON}</button>`}</span></div>`;
// Fenêtre de création : nom du jardin et amis à inviter (3 au plus).
function viewSGNew() {
  const friends = (typeof FR !== "undefined" ? FR.list : []).filter(f => f.direction === "friend"), pick = SG.newPick || [];
  return `<div class="sheet sg-sheet" role="dialog" aria-modal="true" aria-label="Créer un jardin commun">
    <div class="sheet-head"><div><h2>Nouveau jardin commun</h2><span class="small muted">6 bacs à cultiver ensemble, 4 jardiniers au plus</span></div>${SHEET_X}</div>
    ${SG.error ? `<p class="cloud-warn">${esc(SG.error)}</p>` : ""}
    <label class="sg-field"><b>Nom du jardin</b><input id="sg-name" maxlength="24" placeholder="Les Copains" value="${esc(SG.name)}" autocomplete="off"></label>
    <h3 class="cat-title">Amis à inviter <span class="muted num">${pick.length} / 3</span></h3>
    ${friends.length ? `<div class="fr-list">${friends.map(f => { const on = pick.includes(f.user_id);
      const low = (+f.level || 0) < SG_LVL;
      return `<button class="fr-row sg-friend${on ? " on" : ""}" data-act="sgNewPick" data-arg="${f.user_id}" aria-pressed="${on}" ${low || !on && pick.length >= 3 ? "disabled" : ""}><span class="fr-av">${friendAvatar(f.avatar)}</span><span class="fr-id"><b>${esc(f.name)}</b><small>Niv. ${f.level}${low ? ` · le jardin commun ouvre au niveau ${SG_LVL}` : ""}</small></span><span class="sg-check">${on ? "✓" : ""}</span></button>`; }).join("")}</div>`
      : `<p class="small muted" style="margin:0">Ajoute d’abord des amis. Tu pourras aussi les inviter plus tard, depuis le jardin.</p>`}
    <p class="small muted" style="margin:0">Ils recevront une invitation, et pourront accepter ou refuser.</p>
    <button class="btn big" data-act="sgCreate" ${SG.busy ? "disabled" : ""}>${SG.busy ? "Création…" : pick.length ? `Créer et inviter ${pick.length} ami${pick.length > 1 ? "s" : ""}` : "Créer le jardin"}</button>
  </div>`;
}
// Petit portail au bord de son jardin, pour y aller directement.
// Tant que le serveur n'a pas répondu, on se fie à la dernière ouverture (pas de portail qui surgit après coup).
const sgKnown = () => !!SG.data || !!SG.error || S.sgHas !== undefined;
const sgPortalHTML = () => sgOn() && (sgG() || (!SG.data && S.sgHas)) ? `<button class="sg-portal" data-act="sgOpen" aria-label="Aller au jardin commun"><img src="assets/img/interface/ui-portal.webp" alt="">${typeof tutoBusy === "function" && tutoBusy() ? "" : sgChatNew() ? `<span class="fr-badge sg-card-badge">${sgChatNew()}</span>` : sgG()?.plots.some(p => sgPlot(p).st === "ripe") ? `<span class="sg-dot"></span>` : ""}</button>` : "";

/* ---------- Page du jardin commun ---------- */
// Ouvert dans une fenêtre, ou sur ordinateur directement dans l'onglet Amis.
const sgOpen = () => (modalView === viewSG && !$("#modal").hidden) || !!document.querySelector(".sg-embed");
// Les bacs utilisent le dessin du jardin principal : on prête au jeu un petit état « jardin commun »
// (eau 10 min, pas d'arroseur automatique) le temps de dessiner.
UPG.water.values.sg = SG_WATER / 60000;
function asSG(fn) { const me = S; S = Object.assign(Object.create(me), { upg: { ...me.upg, auto: 0, water: "sg" } }); try { return fn(); } finally { S = me; } }
const sgFake = p => { const s = sgPlot(p); return p?.seed && PLANTS[p.seed] ? { seed: p.seed, grown: s.f * PLANTS[p.seed].time * 1000, waterUntil: +p.water || 0, weed: false, last: sgNow() } : { seed: null }; };
function sgPlotInner(p, i, t) {
  return asSG(() => { const f = sgFake(p), st = plotState(f, t), by = p?.by ? sgMember(p.by) : null;
    return { st, sig: st + (f.seed || "") + (f.seed ? plotStage(f) : "") + (by ? by.id : ""), html: plotHTML(f, i, t) + (by && st !== "empty" ? `<span class="sg-by fr-av" title="Planté par ${esc(by.me ? "toi" : by.name)}">${sgAv(by).replace(/<i class="av-hat[^>]*><\/i>/, "")}</span>` : "") }; });
}
// Chaque commande du jardin commun est passée par un voisin (illustré), le même pour tous les jardiniers.
function sgVillager(g, i) {
  const pool = VILLAGERS.map((v, k) => k).filter(k => k < VILLAGER_IMAGES && !VILLAGERS[k].season && !VILLAGERS[k].fete);
  // Chaque nouvelle commande a son voisin (tiré de son numéro).
  const seed = `${g.id}:${g.orders?.[i]?.id ?? parisDay() + ":" + i}`; let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return VILLAGERS[pool[h % pool.length]];
}
// « Tout récolter » et « Tout arroser » du jardin commun (comme au jardin, sans amélioration à acheter).
function sgToolsHTML(g) {
  const st = g.plots.map(p => sgPlot(p).st), ripe = st.filter(x => x === "ripe").length, dry = st.filter(x => x === "dry").length;
  return `<div class="garden-tools sg-tools"><button class="btn" data-act="sgAll" data-arg="ripe" ${ripe && !SG.busy ? "" : "disabled"}>Tout récolter${ripe ? ` (${ripe})` : ""}</button>
    <button class="btn water" data-act="sgAll" data-arg="dry" ${dry && !SG.busy ? "" : "disabled"}>Tout arroser${dry ? ` (${dry})` : ""}</button></div>`;
}
function sgGardenHTML(g) {
  const t = sgNow(), saison = SG.data.season || season();
  return `<div class="garden sg-garden" data-season="${saison}">${seasonFxHTML(saison)}<div class="plots">${g.plots.map((p, i) => { const r = sgPlotInner(p, i, t);
    return `<button class="plot ${r.st}${SG.pick === i ? " sel" : ""}" data-act="sgTap" data-arg="${i}" data-sgplot="${i}" data-sig="${r.sig}">${r.html}</button>`; }).join("")}</div></div>`;
}
function sgPopHTML(g) {
  const c = SG.confirm || "", m = c.startsWith("kick:") ? sgMember(c.slice(5)) : null;
  const pop = (title, text, act, arg, ok) => `<div class="sg-pop-back"><div class="sg-pop" role="alertdialog"><b>${title}</b><p class="small">${text}</p>
    <div class="row"><button class="btn ghost" data-act="sgConfirm" data-arg="">Annuler</button><button class="btn danger" data-act="${act}" data-arg="${arg}">${ok}</button></div></div></div>`;
  if (m) return pop(`Retirer ${esc(m.name)} ?`, `${esc(m.name)} quittera « ${esc(g.name)} ». Ses récoltes restent dans le panier commun.`, "sgKick", m.id, "Retirer");
  if (c === "leave") return pop("Quitter le jardin ?", `Tu quittes « ${esc(g.name)} ». Tes récoltes restent dans le panier commun.${(SG.data.members || []).length === 1 ? " Tu es le dernier jardinier : le jardin sera effacé." : ""}`, "sgLeave", "", "Quitter");
  if (c === "help") return `<div class="sg-pop-back" data-act="sgConfirm" data-arg=""><div class="sg-pop" role="dialog"><b>Les commandes du jardin commun</b>
    <ul class="sg-help"><li>2 commandes à la fois, toute la journée, à faire avec le panier commun. Une commande livrée est remplacée par une nouvelle 20 min plus tard.</li><li>Le bonus est facultatif : livré avec lui, la commande rapporte 50 % de plus.</li>
      <li>Chaque légume du panier se souvient de qui l’a planté et récolté : à la livraison, tous ceux qui ont fait pousser ou cueilli un légume de la commande reçoivent la récompense entière.</li>
      <li>À la 10ᵉ commande livrée ensemble (${g.delivered} / 10), chacun gagne la déco <b>${DECOS.friend_bench}</b>.</li></ul>
    <div class="row"><button class="btn" data-act="sgConfirm" data-arg="">Compris</button></div></div></div>`;
  if (c === "delete") return pop("Supprimer le jardin ?", `« ${esc(g.name)} » sera effacé pour tout le monde : bacs, panier et commandes. Tous les jardiniers en sortent.`, "sgDelete", "", "Supprimer");
  return "";
}
// Sur ordinateur : le jardin commun, déjà ouvert sous les amis (trois colonnes).
function sgEmbedHTML() {
  if (!sgOn()) return "";
  if (!sgG()) return S.level < SG_LVL ? "" : `<section class="panel"><h2>Jardin commun</h2>${sgCardHTML()}</section>`;
  return `<section class="panel sg-embed">${viewSG(true)}</section>`;
}
/* Qui recevra la récompense d'une commande : ceux qui ont planté ou récolté les légumes qu'elle prendra dans le panier
   (les plus anciens d'abord, comme le serveur). Les légumes récoltés avant ce suivi n'ont pas de nom :
   pour eux, l'ancienne règle (3 graines plantées depuis la dernière livraison). */
function sgParts(o, withBonus) {
  const g = sgG(), ids = new Set(); let anon = false;
  const items = { ...(o.items || {}) }; if (withBonus && o.bonus) for (const k in o.bonus) items[k] = (items[k] || 0) + o.bonus[k];
  for (const [k, q] of Object.entries(items)) {
    const have = +g?.basket?.[k] || 0, lst = g?.basket_by?.[k] || [], old = Math.max(0, have - lst.length), n = Math.min(q, have);
    if (Math.min(n, old) > 0) anon = true;
    lst.slice(0, Math.max(0, n - old)).forEach(e => (e || []).forEach(id => id && ids.add(id)));
    // Pas encore assez dans le panier : ceux qui font pousser ce légume dans les bacs (les plus avancés d'abord) l'auront aussi.
    if (q > n) (g?.plots || []).filter(p => p?.seed === k && p.by).sort((a, b) => (+b.grown || 0) - (+a.grown || 0)).slice(0, q - n).forEach(p => ids.add(p.by));
  }
  return (SG.data?.members || []).filter(m => ids.has(m.id) || (anon && (+m.contrib || 0) >= SG_CONTRIB));
}
const sgPartLine = (o, withBonus) => { const ok = sgParts(o, withBonus);
  return `<div class="sg-part"><small class="muted">${ok.length ? "Pour :" : "Pour ceux qui plantent ou récoltent ses légumes"}</small>${ok.map(m => `<button class="fr-av" data-act="sgWho" data-arg="${esc(m.id)}" title="${esc(m.me ? "Toi" : m.name || "")}">${sgAv(m)}</button>`).join("")}</div>`; };
function viewSG(embed) {
  const g = sgG();
  if (SG.chatOpen) sgChatSeen();
  if (!g) return `<div class="sheet tall visit-sheet sg-sheet" role="dialog" aria-modal="true" aria-label="Jardin commun"><div class="sheet-head"><h2>Jardin commun</h2>${SHEET_X}</div>
    <p class="small muted" style="margin:0">${SG.error ? esc(SG.error) : "Tu ne fais plus partie de ce jardin."}</p></div>`;
  const me = sgMe(), members = SG.data.members || [], owner = me?.owner, planted = me?.planted || 0, leftSeeds = Math.max(0, SG_PLANTS_DAY - planted);
  // Graines à planter : par ordre alphabétique.
  const allowed = (SG.data.allowed || []).filter(k => PLANTS[k]).sort((a, b) => PLANTS[a].name.localeCompare(PLANTS[b].name, "fr"));
  const basket = Object.entries(g.basket || {}).filter(([k, q]) => PLANTS[k] && +q > 0);
  const picker = SG.pick != null ? `<div class="sg-pick"><div class="row spread"><b>Planter dans le bac ${SG.pick + 1}</b><button class="btn ghost sm" data-act="sgPick" data-arg="">Annuler</button></div>
      <p class="small muted" style="margin:0">${leftSeeds ? `Encore ${leftSeeds} graine${leftSeeds > 1 ? "s" : ""} gratuite${leftSeeds > 1 ? "s" : ""} aujourd’hui` : "Plus de graine aujourd’hui, reviens demain !"}</p>
      <div class="sg-seeds">${allowed.map(k => `<button class="sg-seed" data-act="sgPlant" data-arg="${k}" ${leftSeeds && !SG.busy ? "" : "disabled"}>${seedArt(k)}<b>${PLANTS[k].name}</b><small>${growDur(PLANTS[k].time * 1000 / (PLANTS[k].season === SG.data.season ? SEASON_BONUS : 1))}</small></button>`).join("")}</div></div>` : "";
  const chips = (items, done) => Object.entries(items || {}).filter(([k]) => PLANTS[k]).map(([k, q]) => { const h = Math.min(q, +g.basket?.[k] || 0);
    return `<span class="chip need-chip${h < q && !done ? " miss" : ""}">${cropArt(k)}${done ? q : `${h}/${q}`}</span>`; }).join("");
  const orders = (g.orders || []).map((o, i) => {
    const ok = sgOrderOk(o), bonus = o.bonus && Object.keys(o.bonus).some(k => PLANTS[k]) ? o.bonus : null, bonusOk = bonus && ok && sgOrderOk({ items: bonus });
    const growing = bonus ? g.plots.filter(p => p?.seed && bonus[p.seed] && sgPlot(p).st !== "ripe").length : 0;
    const bk = bonus ? Object.keys(bonus)[0] : null;
    const wait = o.done ? Math.max(1, Math.ceil(((+o.done_at || 0) + SG_ORDER_GAP - sgNow()) / 60000)) : 0;
    const btns = o.done ? `<span class="sg-done">✓ Livrée${o.with_bonus ? " avec le bonus" : ""}${o.done_at ? ` · nouvelle dans ${wait} min` : ""}</span>`
      : bonusOk ? `<span class="sg-btns"><button class="btn sm" data-act="sgDeliver" data-arg="${i}:1" ${SG.busy ? "disabled" : ""}>Livrer avec le bonus</button><button class="btn ghost sm" data-act="sgDeliver" data-arg="${i}:0" ${SG.busy ? "disabled" : ""}>Sans le bonus</button></span>`
      : SG.confirm === "deliver:" + i ? `<span class="sg-btns"><button class="btn sm" data-act="sgDeliver" data-arg="${i}:0:ok">Livrer quand même</button><button class="btn ghost sm" data-act="sgConfirm" data-arg="">Attendre</button></span>`
      : `<button class="btn sm" data-act="sgDeliver" data-arg="${i}:0" ${ok && !SG.busy ? "" : "disabled"}>Livrer</button>`;
    const v = sgVillager(g, i);
    return `<div class="sg-order${o.done ? " done" : ""}"><div class="sg-who"><span class="avatar">${avatar(v)}</span><b>${v.name}</b></div><div class="sg-need">${chips(o.items, o.done)}</div>
      ${bonus ? `<div class="sg-bonus"><span class="sg-bonus-t">Bonus +50 %</span>${chips(bonus, o.done && o.with_bonus)}${!o.done && growing ? `<small class="muted">${growing} ${PLANTS[bk].name.toLowerCase()} en train de pousser</small>` : !o.done ? `<small class="muted">facultatif</small>` : ""}</div>` : ""}
      ${SG.confirm === "deliver:" + i ? `<p class="small sg-warn">${growing} ${PLANTS[bk].name.toLowerCase()} pousse${growing > 1 ? "nt" : ""} pour le bonus. Livrer sans attendre ?</p>` : ""}
      <div class="sg-reward"><small class="muted">Récompense :</small> ${coin}${fmt(Math.round(o.coins * coinMult()))} <span class="muted">+${o.xp} XP</span>${o.wild && WILD[o.wild] ? ` <span class="g-give">+ ${wildArt(o.wild)}${WILD[o.wild].name}</span>` : ""}</div>
      ${o.done ? "" : sgPartLine(o, bonusOk)}${btns}</div>`; }).join("");
  const friends = (typeof FR !== "undefined" ? FR.list : []).filter(f => f.direction === "friend" && !members.some(m => m.id === f.user_id) && !(SG.data.pending || []).some(p => p.id === f.user_id));
  const room = members.length + (SG.data.pending || []).length < 4;
  return `<div class="${embed ? "sg-sheet sg-in" : "sheet tall visit-sheet sg-sheet"}"${embed ? ` aria-label="Jardin commun"` : ` role="dialog" aria-modal="true" aria-label="Jardin commun"`}>
    <div class="sheet-head"><div><h2>${esc(g.name)}</h2><span class="small muted">Jardin commun · ${SEASONS[SG.data.season]?.name || ""}</span></div>${embed ? "" : SHEET_X}</div>
    ${SG.error ? `<p class="cloud-warn">${esc(SG.error)}</p>` : ""}
    <div class="sg-cols"><div class="sg-col">
    <h3 class="cat-title sg-col-t">Les bacs</h3>
    ${sgToolsHTML(g)}
    ${sgGardenHTML(g)}
    ${picker}
    <p class="small muted" style="margin:0">Graines gratuites, ${SG_PLANTS_DAY} par jour chacun.<br>Tu en as planté <b>${planted}</b> aujourd’hui.</p>
    <h3 class="cat-title">Panier commun <span class="muted num">${sgBasketN()} / ${SG_BASKET}</span></h3>
    ${basket.length ? `<div class="sg-basket">${basket.map(([k, q]) => `<span class="chip">${cropArt(k)}<b class="num">${q}</b></span>`).join("")}</div>` : `<p class="small muted" style="margin:0">Le panier est vide. Les récoltes du jardin commun arrivent ici, et ne servent qu’aux commandes.</p>`}
    </div><div class="sg-col">
    <h3 class="cat-title sg-title">Commandes <span class="muted num">${fmt(g.delivered || 0)} livrée${(g.delivered || 0) > 1 ? "s" : ""}</span><button class="g-help" data-act="sgConfirm" data-arg="help" aria-label="Comment ça marche">?</button></h3>
    <div class="sg-orders">${orders}</div>
    </div><div class="sg-col">
    <h3 class="cat-title">Jardiniers <span class="muted num">${members.length} / 4</span></h3>
    <div class="fr-list">${members.map(m => `<div class="fr-row"><span class="fr-av">${sgAv(m)}</span><span class="fr-id"><b>${m.me ? "Toi" : esc(m.name)}${m.owner ? ` <span class="tr-tag">Créateur</span>` : ""}</b><small>Niv. ${m.level} · ${m.planted || 0} / ${SG_PLANTS_DAY} graines aujourd’hui</small></span>
      ${owner && !m.me ? `<span class="fr-acts"><button class="sg-round no" data-act="sgConfirm" data-arg="kick:${m.id}" aria-label="Retirer ${esc(m.name)} du jardin">${CROSS_ICON}</button></span>` : ""}</div>`).join("")}
      ${(SG.data.pending || []).map(p => `<div class="fr-row pending"><span class="fr-av">${friendAvatar(p.avatar)}</span><span class="fr-id"><b>${esc(p.name)}</b><small>Invitation envoyée</small></span>${owner ? `<span class="fr-acts"><button class="btn ghost sm" data-act="sgUninvite" data-arg="${p.id}">Annuler</button></span>` : ""}</div>`).join("")}</div>
    ${owner && room ? (SG.invite ? `<div class="sg-invite"><b>Inviter un ami</b>${friends.length ? `<div class="fr-list">${friends.map(f => `<div class="fr-row"><span class="fr-av">${friendAvatar(f.avatar)}</span><span class="fr-id"><b>${esc(f.name)}</b>${(+f.level || 0) < SG_LVL ? `<small>Niv. ${f.level} · pourra être invité au niveau ${SG_LVL}</small>` : ""}</span><span class="fr-acts"><button class="btn sm" data-act="sgInvite" data-arg="${f.user_id}" ${SG.busy || (+f.level || 0) < SG_LVL ? "disabled" : ""}>Inviter</button></span></div>`).join("")}</div>` : `<p class="small muted" style="margin:0">Tous tes amis sont déjà là, ou invités.</p>`}</div>`
      : `<button class="btn ghost" data-act="sgInviteOpen">Inviter un ami</button>`) : ""}
    <div class="sg-end"><button class="btn ghost sg-leave" data-act="sgConfirm" data-arg="leave">Quitter le jardin</button>${owner ? `<button class="btn ghost sg-leave" data-act="sgConfirm" data-arg="delete">Supprimer le jardin</button>` : ""}</div>
    ${sgChatHTML()}</div></div>${sgPopHTML(g)}
  </div>`;
}
// Chaque seconde : la pousse avance ; seuls les bacs qui changent sont redessinés, les anneaux glissent.
setInterval(() => {
  if (!sgOpen() || !sgG()) return;
  const t = sgNow();
  sgG().plots.forEach((p, i) => {
    const el = document.querySelector(`[data-sgplot="${i}"]`); if (!el) return;
    const r = sgPlotInner(p, i, t);
    if (el.dataset.sig !== r.sig) { el.dataset.sig = r.sig; el.className = `plot ${r.st}${SG.pick === i ? " sel" : ""}`; el.innerHTML = r.html;
      document.querySelectorAll(".sg-tools").forEach(b => { b.outerHTML = sgToolsHTML(sgG()); }); return; }
    if (p?.seed) { const v = asSG(() => { const f = sgFake(p); return ringValues(f, plotState(f, t), t); });
      const rg = el.querySelector("[data-rg]"); if (rg) rg.style.strokeDashoffset = v.g; const rw = el.querySelector("[data-rw]"); if (rw) rw.style.strokeDashoffset = v.w; }
  });
}, 1000);

async function sgCall(fn, args, after) {
  if (SG.busy) return; SG.busy = true; SG.error = ""; render(true);
  try { const r = await CLOUD.rpc(fn, args); if (after) after(r); SG.at = 0; SG.busy = false; await loadSG(true); }
  catch (e) { SG.busy = false; SG.error = sgErr(e); toast(esc(SG.error)); render(true); }
}
const SG_ACTS = {
  // Un appel au serveur par bac, l'un après l'autre (le panier plein arrête la récolte).
  async sgAll(kind) {
    const g = sgG(); if (!g || SG.busy) return;
    const slots = g.plots.map((p, i) => [i, sgPlot(p).st]).filter(([, st]) => st === kind).map(([i]) => i); if (!slots.length) return;
    SG.busy = true; SG.error = ""; render(true); let n = 0;
    try { for (const i of slots) { await CLOUD.rpc(kind === "ripe" ? "sg_harvest" : "sg_water", { slot: i }); n++; } }
    catch (e) { SG.error = sgErr(e); toast(esc(SG.error)); }
    if (n) { SFX.play(kind === "ripe" ? "harvest" : "water"); if (kind === "ripe") buzz(8); }
    SG.busy = false; SG.at = 0; await loadSG(true);
  },
  async sgSay(arg) {
    if (sgWait() || SG.busy) return;
    const [c, k] = String(arg).split(":"); SG.say = false; SG.sayAt = Date.now(); SG.chatAnim = false;
    // Le message s'affiche tout de suite ; le serveur confirme ensuite (pas de fenêtre qui saute).
    const me = sgMe(); if (SG.data && me) SG.data.chat = [...sgChat(), { id: (sgChat().at(-1)?.id || 0) + .5, by: me.id, code: c, arg: k || null, at: new Date().toISOString(), local: true }];
    render(true); const el = document.getElementById("chat-body"); if (el) el.scrollTop = el.scrollHeight;
    try { await CLOUD.rpc("sg_say", { p_code: c, p_arg: k || null }); SFX.play("click"); SG.at = 0; loadSG(true); }
    catch (e) { SG.data.chat = sgChat().filter(m => !m.local); toast(esc(sgErr(e))); render(true); }
  },
  sgFold() { SG.fold = !SG.fold; SG.say = false; SG.chatAnim = false; render(true); const c = document.getElementById("chat-body"); if (c) c.scrollTop = c.scrollHeight; },
  sgSayPlant(c) { if (sgWait()) return; c = [...SG_SAY_PLANT, ...SG_SAY_WHO].includes(c) ? c : "jemoccupe"; SG.say = SG.say === c ? false : c; SG.chatAnim = false; render(true); },
  sgOpen() { if (!sgOn()) return; if (typeof tutoFlag === "function") tutoFlag("sg_opened");
    // Ordinateur : le jardin commun est déjà ouvert dans l'onglet Amis.
    if (wide() && FRIENDS_ON) { closeModal(); SG.chatOpen = false; if (tab !== "friends") A.tab("friends"); else render(true); loadSG(true); return; }
    SG.pick = null; SG.invite = false; SG.confirm = null; SG.chatOpen = false; modalView = viewSG; $("#modal").innerHTML = modalView(); openModal(); SFX.play("click"); loadSG(true); },
  sgTap(i) {
    i = +i; const p = sgG()?.plots[i], s = sgPlot(p);
    if (s.st === "empty") { SG.pick = SG.pick === i ? null : i; render(true); return; }
    if (s.st === "ripe") return sgCall("sg_harvest", { slot: i }, () => { SFX.play("harvest"); buzz(8); });
    sgCall("sg_water", { slot: i }, () => { SFX.play("water"); });
  },
  // Touche une photo « Pour : » : le pseudo et le nombre de graines plantées
  sgWho(id) { const m = sgMember(id); if (m) toast(`🌱 <b>${m.me ? "Toi" : esc(m.name || "Un ami")}</b> a planté ou récolté des légumes de cette commande`); },
  sgPick(i) { SG.pick = i === "" ? null : +i; render(true); },
  // Comme au jardin : après une plantation, le choix des graines reste ouvert sur le bac vide suivant
  // (il se ferme s'il n'y a plus de bac vide ou plus de graine du jour).
  sgPlant(k) { const i = SG.pick, g = sgG(); if (i == null || !g) return;
    const n = g.plots.length, next = [...Array(n - 1)].map((_, j) => (i + 1 + j) % n).find(j => sgPlot(g.plots[j]).st === "empty");
    const left = SG_PLANTS_DAY - (sgMe()?.planted || 0) - 1;
    sgCall("sg_plant", { slot: i, p_seed: k }, () => { SFX.play("plant"); buzz(8); SG.pick = next != null && left > 0 ? next : null; }); },
  sgDeliver(arg) {
    const [i, b, ok] = String(arg).split(":"), o = sgG()?.orders?.[+i]; if (!o) return;
    // Sans le bonus alors qu'il pousse : on demande d'abord confirmation.
    const growing = b !== "1" && o.bonus ? sgG().plots.some(p => p?.seed && o.bonus[p.seed] && sgPlot(p).st !== "ripe") : false;
    if (growing && !ok) { SG.confirm = "deliver:" + i; render(true); return; }
    SG.confirm = null;
    sgCall("sg_deliver", { idx: +i, with_bonus: b === "1" }, n => { SG.deliveredAt = Date.now(); SFX.play("success"); toast("🧺 Commande commune livrée"); }); },
  sgInviteOpen() { SG.invite = true; if (typeof loadFriends === "function") loadFriends(); render(true); },
  sgInvite(id) { const f = (FR.list || []).find(x => x.user_id === id); if (f && (+f.level || 0) < SG_LVL) return; sgCall("sg_invite", { target: id }, () => { SFX.play("click"); toast("Invitation envoyée 🌱"); }); },
  sgUninvite(id) { sgCall("sg_uninvite", { target: id }); },
  sgConfirm(v) { SG.confirm = v || null; render(true); },
  sgKick(id) { SG.confirm = null; sgCall("sg_leave", { target: id }, () => toast("Jardinier retiré du jardin.")); },
  sgDelete() { SG.confirm = null; const name = sgG()?.name || ""; sgCall("sg_delete", {}, () => { closeModal(); toast(`Le jardin « ${esc(name)} » a été supprimé.`); }); },
  sgChatOpen() { SG.chatOpen = true; SG.chatAnim = true; SG.say = false; sgChatSeen(); render(true); SG.chatAnim = false; const c = document.getElementById("chat-body"); if (c) c.scrollTop = c.scrollHeight; },
  sgChatClose() { SG.chatOpen = false; SG.say = false; render(true); },
  sgLeave() { SG.confirm = null; sgCall("sg_leave", {}, () => { closeModal(); toast("Tu as quitté le jardin commun."); }); },
  sgNew() { if (!sgOn() || S.level < SG_LVL) return; SG.name = ""; SG.newPick = []; SG.error = ""; if (typeof loadFriends === "function") loadFriends(); modalView = viewSGNew; $("#modal").innerHTML = modalView(); openModal(); SFX.play("click"); },
  sgNewPick(id) { const f = (FR.list || []).find(x => x.user_id === id); if (f && (+f.level || 0) < SG_LVL) return; const p = SG.newPick || []; SG.newPick = p.includes(id) ? p.filter(x => x !== id) : p.length < 3 ? [...p, id] : p; render(true); },
  async sgCreate() {
    if (SG.busy) return;
    const name = (SG.name || "").trim().slice(0, 24) || "Jardin commun", pick = [...(SG.newPick || [])];
    SG.busy = true; SG.error = ""; render(true);
    try {
      await CLOUD.rpc("sg_create", { p_name: name });
      let n = 0; for (const id of pick) { try { await CLOUD.rpc("sg_invite", { target: id }); n++; } catch (e) {} }
      SG.busy = false; SG.name = ""; SG.newPick = []; SFX.play("success");
      toast(`🌻 Jardin « ${esc(name)} » créé${n ? ` · ${n} invitation${n > 1 ? "s" : ""} envoyée${n > 1 ? "s" : ""}` : ""}`);
      await loadSG(true); SG_ACTS.sgOpen();
    } catch (e) { SG.busy = false; SG.error = sgErr(e); render(true); }
  },
  sgAnswer(arg) { const [gid, yes] = arg.split(":"); if (yes === "1" && S.level < SG_LVL) return; sgCall("sg_answer", { p_garden: +gid, accept: yes === "1" }, () => { if (yes === "1") { SFX.play("success"); toast("Bienvenue au jardin commun ! 🌻"); } }); },
};
document.addEventListener("input", ev => { if (ev.target.id === "sg-name") SG.name = ev.target.value; });

/* ---------------- Notifications entre amis ----------------
   Pendant que le jeu tourne en arrière-plan (notifications activées dans les Paramètres), on regarde chaque minute :
   les messages privés, les échanges reçus et le tchat du jardin commun. Ce qui était déjà là en partant ne sonne pas. */
const SOC = { base: null };
function socSnapshot() {
  return { unread: { ...(FR.unread || {}) }, trades: new Set(trIn().map(r => r.id)), chat: sgChat().length ? sgChat()[sgChat().length - 1].id : 0, invites: new Set((SG.data?.invites || []).map(i => i.garden_id)) };
}
document.addEventListener("visibilitychange", () => { SOC.base = document.hidden && friendsReady() ? socSnapshot() : null; });
async function socialNotifs() {
  if (!document.hidden || !SOC.base || !friendsReady() || !S.settings.notif) return;
  const nameOf = uid => FR.list.find(f => f.user_id === uid)?.name || "Un ami";
  // Messages privés
  try {
    const rows = await CLOUD.rpc("unread_counts") || [];
    for (const r of rows) if (r.n > (SOC.base.unread[r.user_id] || 0)) NOTIF.show("msg:" + r.user_id, `Message de ${nameOf(r.user_id)}`, r.n > 1 ? `${r.n} messages non lus.` : "Tu as un nouveau message.", 2 * 60000);
    const u = {}; rows.forEach(r => { u[r.user_id] = r.n; }); FR.unread = u; SOC.base.unread = { ...u };
  } catch (e) {}
  // Échanges reçus
  try {
    TR.list = await CLOUD.rpc("my_trades") || TR.list;
    for (const r of trIn()) if (!SOC.base.trades.has(r.id)) { SOC.base.trades.add(r.id); NOTIF.show("trade:" + r.id, `${r.name} te propose un échange`, r.counter_of ? "Une contre-proposition t’attend dans la boîte aux lettres." : "Il t’attend dans la boîte aux lettres.", 0); }
  } catch (e) {}
  // Tchat du jardin commun
  try {
    const d = await CLOUD.rpc("sg_state");
    if (d && typeof d === "object") { SG.data = d; SG.off = (+d.now || Date.now()) - Date.now(); }
    const fresh = sgChat().filter(m => m.id > SOC.base.chat && !sgMember(m.by)?.me);
    if (fresh.length) { const m = fresh[fresh.length - 1], who = sgMember(m.by);
      NOTIF.show("sgchat", `Jardin « ${sgG()?.name || "commun"} »`, `${who?.name || "Un jardinier"} : ${sgSayText(m.code, m.arg)}`, 60000); }
    if (sgChat().length) SOC.base.chat = sgChat()[sgChat().length - 1].id;
    for (const i of SG.data?.invites || []) if (!SOC.base.invites.has(i.garden_id)) { SOC.base.invites.add(i.garden_id);
      NOTIF.show("sginv:" + i.garden_id, `${i.by} t’invite au jardin commun`, `Rejoins « ${i.name} » depuis ta boîte aux lettres.`, 0); }
  } catch (e) {}
  await takeSGNews(true);
  await loadFriends(true); // demandes d'ami reçues ou acceptées
}
setInterval(socialNotifs, 60e3);
