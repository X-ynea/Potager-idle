"use strict";
/* ---------------- Objectifs de la semaine ----------------
   Deux objectifs collaboratifs (jamais compétitifs), du lundi au dimanche (heure de Paris), docs/objectifs.sql :
   · entre amis : toi et tes amis (chacun voit le total de son cercle) ;
   · tous les joueurs : un seul grand compteur, en 3 paliers.
   Le jeu compte ses propres progrès (S.weekly) et les envoie au serveur, qui additionne les parts (plafonnées).
   Récompenses : la 1re réussite d'une saison donne la déco exclusive de la saison (amis / tous) + XP ;
   ensuite des graines (amis) ou des graines d'hybrides (tous). Un hybride pas encore découvert :
   ses graines sont mises de côté (« graines mystère ») jusqu'à sa découverte à la Serre. */
const GOAL_KINDS = {
  harvest: { text: n => `Récolter ${fmt(n)} plantes de saison`, base: 120, icon: () => QUEST_ICONS.harvest },
  deliver: { text: n => `Livrer ${fmt(n)} commandes`, base: 60, icon: () => QUEST_ICONS.deliver },
  cook: { text: n => `Cuisiner ${fmt(n)} plats`, base: 60, icon: () => QUEST_ICONS.cook },
  visitor: { text: n => `Attraper ${fmt(n)} visiteurs du jardin`, base: 50, icon: () => visitorArt(VISITOR().key) },
};
// base = part d'un joueur sur la semaine (environ 4 à 5 h de jeu actif ; 3.0.5 : ×2,5 à ×5, trop facile avant).
const GOAL_ORDER = ["harvest", "deliver", "cook", "visitor"];
const GOAL_TIERS = [.25, .6, 1]; // paliers de l'objectif de tous les joueurs
const GOAL_DECOS = {
  f_printemps: "Arche fleurie", f_ete: "Table de pique-nique", f_automne: "Hérisson et feuilles", f_hiver: "Bonhomme de neige",
  g_printemps: "Fontaine fleurie", g_ete: "Moulin à vent", g_automne: "Montgolfière", g_hiver: "Sapin illuminé",
};
const GOALS = { data: null, error: "", dirty: true, loading: false };

// Semaine de Paris : date du lundi (AAAA-MM-JJ), comme le serveur.
function weekId(t = Date.now()) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
  const d = new Date(p + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}
const weekIndex = (wk = weekId()) => Math.round((Date.parse(wk + "T12:00:00Z") - Date.parse("2026-11-16T12:00:00Z")) / (7 * 864e5));
const goalKind = (which, wk) => GOAL_ORDER[(((weekIndex(wk) + (which === "g" ? 2 : 0)) % 4) + 4) % 4];
const weekSeason = wk => seasonAt(Date.parse(wk + "T12:00:00Z")); // saison d'une semaine passée
// Part maximale d'un joueur. Tous les joueurs : une part « normale » (3.0.25, avant ×2 : un ou deux joueurs suffisaient).
// Entre amis : 1,25 part (3.0.26, avant 1,5) : la cible (une part par personne) demande que tout le monde s'y mette,
// avec un peu de marge si quelqu'un joue moins.
// Une part = base ; chacun peut apporter sa part et un tiers en plus (4.0.99, les deux objectifs) :
// on peut aider le groupe, mais pas finir un objectif tout seul.
const goalCap = (which, wk) => Math.round(GOAL_KINDS[goalKind(which, wk)].base * 4 / 3);
// Entre amis (4.0.68) : une « part » = base ; chacun peut en apporter jusqu'à 2 (goalCap) pour compenser un ami qui joue peu.
// Ta part (barre, récompense de participation) reste d'une part.
const goalPart = (which, wk) => GOAL_KINDS[goalKind(which, wk)].base;
// Entre amis : seuls comptent dans la cible les amis qui ont fait au moins un quart de leur part cette semaine
// (se connecter ne suffit pas). Un ami absent ou presque ne rend plus l'objectif impossible.
// Toi, tu comptes toujours dans la cible ; mais tant que tu n'as pas fait ce quart, la carte reste grisée
// et tu ne reçois pas la récompense de l'objectif.
const goalQuarter = (wk, which = "f") => Math.ceil(goalPart(which, wk) / 4);
const memberActive = (m, wk) => !!m.me || (+m.n || 0) >= goalQuarter(wk);
// Même règle pour l'objectif de tous les joueurs : un quart de ta part pour participer et recevoir ses paliers.
const goalJoined = which => (+weekly()[which] || 0) >= goalQuarter(undefined, which);
const fJoined = () => goalJoined("f");
const goalActive = (d, wk) => (d?.members || []).filter(m => memberActive(m, wk));
// Cible entre amis (4.0.99), comme pour tous les joueurs : une part par jardinier qui a fait au moins un quart de sa part
// (toi compris), 2 au moins, 8 au plus.
const goalCountF = (d, wk) => Math.min(8, Math.max(2, (d?.members || []).filter(m => (m.me && !wk ? Math.max(+m.n || 0, +weekly().f || 0) : +m.n || 0) >= goalQuarter(wk)).length));
// Tous les joueurs (4.0.98) : une part par joueur qui participe vraiment cette semaine (au moins un quart de sa part),
// 2 au moins — comme entre amis. La cible monte quand quelqu'un se met à participer.
// (Serveur pas encore à jour : les joueurs qui ont fait au moins une action cette semaine.)
const goalTargetG = (base, d) => Math.max(50, Math.round(base * Math.max(2, d?.players_q ?? d?.players_now ?? 0) / 10) * 10);
function goalTarget(which) {
  const base = GOAL_KINDS[goalKind(which)].base, d = GOALS.data;
  // Entre amis : une fois atteint, l'objectif ne bouge plus (un ami ajouté le dimanche ne le « défait » pas).
  if (which === "f") return weekly().fReach || base * goalCountF(d);
  return goalTargetG(base, d);
}
function weekly() {
  const w = weekId();
  if (!S.weekly || S.weekly.week !== w) {
    if (S.weekly && S.weekly.week < w && (S.weekly.f || S.weekly.g)) S.weeklyDone = [...(S.weeklyDone || []).filter(x => x.week !== S.weekly.week), S.weekly].slice(-3);
    S.weekly = { week: w, f: 0, g: 0, cf: false, cg: [false, false, false] };
  }
  // 3.0.5 : semaine du 23 novembre, objectif entre amis fini avec les anciennes cibles (trop faciles) :
  // il redevient actif avec la nouvelle cible, sans nouvelle récompense (déjà reçue).
  if (S.weekly.week === "2026-11-23" && S.weekly.cf && !S.weekly.reopened) { S.weekly.cf = false; S.weekly.noRewardF = true; S.weekly.reopened = true; }
  return S.weekly;
}
const goalsOn = () => FRIENDS_ON && CLOUD.signedIn && !CLOUD.blocked;
// Objectif entre amis atteint (avec les vrais chiffres du serveur) : sa cible est gardée pour la semaine.
function goalLockF() { const W = weekly(); if (!W.fReach && GOALS.data && goalTotal("f") >= goalTarget("f")) { W.fReach = goalTarget("f"); save(); } }
const goalTotal = which => Math.max(+(which === "f" ? GOALS.data?.ftotal : GOALS.data?.gtotal) || 0, Math.min(+weekly()[which] || 0, goalCap(which)));

// Appelé à chaque progrès des objectifs du jour (récolte, commande, plat, visiteur).
function weeklyProgress(type, amount, k) {
  if (!goalsOn()) return;
  const kind = type === "harvestK" ? (k && PLANTS[k] && inSeason(k) ? "harvest" : null) : type === "deliver" ? "deliver" : type === "cook" ? "cook" : type === "butterfly" ? "visitor" : null;
  if (!kind) return;
  const W = weekly();
  for (const which of ["f", "g"]) if (goalKind(which) === kind) { W[which] += amount; GOALS.dirty = true; }
}

async function loadGoals() {
  if (!goalsOn() || GOALS.loading) return;
  GOALS.loading = true;
  const W = weekly();
  try {
    if (GOALS.dirty) { await CLOUD.rpc("report_progress", { p_week: W.week, p_f: W.f, p_g: W.g }); GOALS.dirty = false; }
    const d = await CLOUD.rpc("week_goals", { p_week: W.week, cap_f: goalCap("f"), cap_g: goalCap("g") });
    GOALS.data = d && typeof d === "object" && !Array.isArray(d) ? d : null;
    // Ma part déjà comptée par le serveur (ex. partie recommencée en cours de semaine) : on repart de là,
    // pour que chaque nouvelle livraison compte tout de suite (le serveur garde le plus grand des deux).
    const myF = GOALS.data?.members?.find(m => m.me)?.n, myG = GOALS.data?.my_g;
    if (+myF > W.f) { W.f = +myF; save(); }
    if (+myG > W.g) { W.g = +myG; save(); }
    GOALS.error = "";
    goalLockF();
  } catch (e) { GOALS.error = /function|does not exist|404/.test(String(e.message)) ? "Les objectifs de la semaine ne sont pas encore prêts sur le serveur (script docs/objectifs.sql)." : "Objectifs indisponibles pour le moment."; }
  GOALS.loading = false;
  render(true);
}
setInterval(() => { if (goalsOn() && !document.hidden) loadGoals(); }, 60e3);
addEventListener("load", () => setTimeout(loadGoals, 3500));
document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(loadGoals, 1800); });

/* ---------- Récompenses ---------- */
const goalDecoKey = (which, sz = season()) => `${which}_${sz}`;
const goalDecoDone = (which, sz) => (S.goalDecos || []).includes(goalDecoKey(which, sz));
function seasonSeedPick(n) { // graines de plantes de la saison (débloquées à son niveau si possible)
  const sz = ORDER.filter(k => PLANTS[k].season === season() && !PLANTS[k].hybrid && !PLANTS[k].tuto);
  const ok = sz.filter(k => PLANTS[k].lvl <= S.level), pool = ok.length ? ok : sz;
  const out = {}; for (let i = 0; i < n; i++) { const k = pool[Math.floor(Math.random() * pool.length)]; out[k] = (out[k] || 0) + 1; } return out;
}
function hybridSeeds(n) { // graines d'hybrides ; celles d'un hybride inconnu sont mises de côté
  const hyb = ORDER.filter(k => PLANTS[k].hybrid), got = {};
  for (let i = 0; i < n; i++) { const h = hyb[Math.floor(Math.random() * hyb.length)]; got[h] = (got[h] || 0) + 1; }
  let known = 0, mystery = 0;
  for (const [h, q] of Object.entries(got)) {
    if (S.hybrids.includes(h)) { S.seeds[h] = cnt(S.seeds, h) + q; known += q; }
    else { S.hybSeeds = S.hybSeeds || {}; S.hybSeeds[h] = (S.hybSeeds[h] || 0) + q; mystery += q; }
  }
  return { known, mystery };
}
// Hybride découvert à la Serre : ses graines mystère arrivent dans l'inventaire.
function releaseMysterySeeds(h) {
  const q = S.hybSeeds?.[h]; if (!q) return;
  S.seeds[h] = cnt(S.seeds, h) + q; delete S.hybSeeds[h];
  return q; // affiché dans la fenêtre du croisement (plus de bandeau en plus)
}
const mysteryCount = () => Object.values(S.hybSeeds || {}).reduce((a, b) => a + b, 0);
// Ce que rapporte chaque récompense (pour l'affichage) ; xp en fonction du niveau.
const goalRewards = {
  // Entre amis : un palier à mi-chemin (4.0.74), puis l'objectif atteint.
  fHalf: () => ({ seeds: 4, xp: 15 + S.level }),
  f: sz => goalDecoDone("f", sz) ? { seeds: 6, xp: 20 + S.level * 2 } : { deco: goalDecoKey("f", sz), xp: 60 + S.level * 5 },
  g: (i, sz) => i < 2 ? { hyb: i ? 4 : 2, xp: (i ? 40 : 20) + S.level * 2 } : goalDecoDone("g", sz) ? { hyb: 6, xp: 60 + S.level * 3 } : { deco: goalDecoKey("g", sz), xp: 100 + S.level * 6 },
};
// Ta part faite en entier (le maximum qui compte pour toi) : un petit merci, même si l'objectif n'est pas atteint.
const partReward = () => ({ seeds: 3, xp: 10 + S.level });
const partKey = which => which === "f" ? "pf" : "pg";
const partDone = which => (+weekly()[which] || 0) >= goalPart(which);
const partReady = which => partDone(which) && !weekly()[partKey(which)];
const partBar = (which, big) => { const part = goalPart(which), cap = goalCap(which), raw = +weekly()[which] || 0, mine = Math.min(raw, part), got = weekly()[partKey(which)];
  return `<div class="wk-part${got ? " got" : ""}"><span class="wk-part-l">Ta part</span><div class="pbar wk-part-bar${big ? " big" : ""}"><i style="width:${(mine / part * 100).toFixed(1)}%"></i></div><span class="num">${fmt(mine)} / ${fmt(part)}${got ? " ✓" : ""}</span>${mine >= part ? `<span class="wk-part-star" title="Ta part est complète">★</span>` : ""}</div>
    <div class="wk-mine small"><span>Ton apport à l’objectif</span><b class="num">${fmt(Math.min(raw, cap))} / ${fmt(cap)}</b><span class="muted">max</span></div>`; };
// Objectif entre amis : le repère du palier à mi-chemin (50 %).
const partTick = (target, total) => `<span class="wk-tick${total >= target * .5 ? " on" : ""}" style="left:50%" title="Palier 50 %"></span>`;
const rewardText = r => r.none ? "Récompense déjà reçue cette semaine" : [r.deco ? `Déco « ${GOAL_DECOS[r.deco]} »` : "", r.seeds ? `${r.seeds} graines de saison` : "", r.hyb ? `${r.hyb} graines d’hybrides` : "", `+${r.xp} XP`].filter(Boolean).join(" · ");

/* ---------- Écran d'accueil ---------- */
const goalDone = which => which === "f" ? weekly().cf : weekly().cg.every(Boolean);
// Avant la réponse du serveur : la carte sans chiffres (sinon on voit d'abord sa seule part, puis le total).
function goalCardWait(which) {
  const K = GOAL_KINDS[goalKind(which)];
  return `<div class="quest wk loading" aria-busy="true"><div class="q-ico">${K.icon()}</div>
    <div class="q-txt"><small class="wk-who">${which === "f" ? "Entre amis" : "Tous les joueurs"}</small><b>…</b><div class="pbar wk-bar"><i style="width:0"></i></div><span class="small muted">Chargement…</span></div>
    <span class="wk-more" aria-hidden="true">›</span></div>`;
}
function goalCard(which) {
  if (!GOALS.data) return goalCardWait(which);
  const kind = goalKind(which), K = GOAL_KINDS[kind], target = goalTarget(which), total = Math.min(goalTotal(which), target), W = weekly();
  const pct = total / target * 100, done = goalDone(which);
  const locked = !goalJoined(which);
  const ready = (!locked && (which === "f" ? (!W.ch && total >= target * .5) || (!W.cf && total >= target) : GOAL_TIERS.some((p, i) => !W.cg[i] && total >= target * p))) || partReady(which);
  const nAct = goalActive(GOALS.data).length;
  const sub = which === "f" ? `${nAct > 1 ? `Toi et ${nAct - 1} ami${nAct > 2 ? "s" : ""} actif${nAct > 2 ? "s" : ""}` : "Toi et tes amis"}` : GOALS.data?.players_now ? `${fmt(GOALS.data.players_now)} participant${GOALS.data.players_now > 1 ? "s" : ""}` : "Tout le monde ensemble";
  const ticks = which === "g" ? GOAL_TIERS.slice(0, 2).map(p => `<span class="wk-tick${total >= target * p ? " on" : ""}" style="left:${p * 100}%"></span>`).join("") : partTick(target, total);
  return `<div class="quest wk ${locked ? "locked" : done && !partReady(which) ? "claimed" : total >= target ? "ready" : ""}" data-act="openGoal" data-arg="${which}" role="button" tabindex="0" aria-label="Voir l’objectif et ses récompenses">
    <div class="q-ico">${K.icon()}</div>
    <div class="q-txt"><small class="wk-who">${which === "f" ? "Entre amis" : "Tous les joueurs"} · ${sub}</small><b>${K.text(target)}</b><div class="pbar wk-bar"><i style="width:${pct.toFixed(1)}%"></i>${ticks}</div>
      <span class="small muted num">${fmt(total)} / ${fmt(target)}${which === "g" ? ` · palier ${GOAL_TIERS.filter(p => total >= target * p).length}/3` : ` · palier ${[.5, 1].filter(p => total >= target * p).length}/2`}</span>${locked ? `<span class="wk-cond">Pour participer : fais au moins ${fmt(goalQuarter(undefined, which))} (un quart de ta part)</span>` : ""}${partBar(which)}</div>
    ${done && !partReady(which) ? `<span class="q-done">✓</span>` : `<span class="wk-more" aria-hidden="true">›</span>`}
  </div>`;
}
function weeklyHTML() {
  if (!goalsOn()) return "";
  const order = ["f", "g"].sort((a, b) => goalDone(a) - goalDone(b)); // objectif fini : grisé, en second
  const left = seasonDaysLeft();
  return `<section class="panel quests weekly"><div class="row spread"><h2>Objectifs de la semaine</h2><span class="small muted">encore ${left} jour${left > 1 ? "s" : ""}</span></div>
    ${GOALS.error ? `<p class="small muted" style="margin:0">${esc(GOALS.error)}</p>` : ""}${order.map(goalCard).join("")}</section>`;
}
const weeklySig = () => goalsOn() ? JSON.stringify([weekly(), GOALS.data, GOALS.error, season()]) : "";

/* ---------- Fiche d'un objectif ---------- */
function viewGoal(which) {
  const kind = goalKind(which), K = GOAL_KINDS[kind], target = goalTarget(which), total = Math.min(goalTotal(which), target), W = weekly(), cap = goalCap(which);
  const tiers = which === "f" ? [{ p: .5, r: goalRewards.fHalf(), got: W.ch, half: true }, { p: 1, r: W.noRewardF ? { xp: 0, none: true } : goalRewards.f(), got: W.cf }] : GOAL_TIERS.map((p, i) => ({ p, r: goalRewards.g(i), got: W.cg[i] }));
  // Tous les joueurs : la part de toi et de tes amis (le serveur la renvoie depuis 4.0.70 ; sinon, pas de liste).
  const members = which === "f" ? (GOALS.data?.members || []) : (GOALS.data?.members || []).filter(m => m.g != null).map(m => ({ ...m, n: m.me ? Math.max(+m.g || 0, +W.g || 0) : +m.g || 0 })).sort((a, b) => b.n - a.n);
  const left = seasonDaysLeft();
  return `<div class="sheet tall goal-sheet" role="dialog" aria-modal="true" aria-label="Objectif de la semaine">
    <div class="sheet-head"><div><h2>${which === "f" ? "Objectif entre amis" : "Objectif de tous les joueurs"}</h2><span class="small muted">Encore ${left} jour${left > 1 ? "s" : ""} · ${SEASONS[season()].name}</span></div>${SHEET_X}</div>
    <div class="goal-head"><div class="q-ico">${K.icon()}</div><div><b>${K.text(target)}</b><div class="pbar wk-bar big"><i style="width:${(total / target * 100).toFixed(1)}%"></i>${which === "g" ? GOAL_TIERS.slice(0, 2).map(p => `<span class="wk-tick${total >= target * p ? " on" : ""}" style="left:${p * 100}%"></span>`).join("") : partTick(target, total)}</div>
      <span class="small muted num">${fmt(total)} / ${fmt(target)}</span>${partBar(which, true)}</div></div>
    <ul class="goal-rules small">${(which === "f" ? [
        `Toi et tes amis avancez ensemble vers la cible.`,
        `La cible compte <b>une part (${fmt(goalPart("f"))})</b> par jardinier qui participe (2 au moins).`,
        `<b>Ta part</b> (${fmt(goalPart("f"))}) te donne sa propre récompense, même si l’objectif n’est pas atteint.`,
        `Tu peux apporter jusqu’à <b>${fmt(cap)}</b> (ta part et un tiers en plus) pour aider le groupe si un ami joue moins.`,
        `<b>Pour participer</b> et recevoir les récompenses, fais au moins <b>${fmt(goalQuarter())}</b> (un quart de ta part).`,
      ] : [
        `Tous les jardiniers avancent ensemble vers la cible.`,
        `La cible compte <b>une part (${fmt(goalPart("g"))})</b> par jardinier qui participe cette semaine (2 au moins).`,
        `<b>Ta part</b> (${fmt(goalPart("g"))}) te donne sa propre récompense, même si les paliers ne sont pas atteints.`,
        `Tu peux apporter jusqu’à <b>${fmt(cap)}</b> (ta part et un tiers en plus) pour aider tout le monde.`,
        `<b>Pour participer</b> et recevoir les paliers, fais au moins <b>${fmt(goalQuarter(undefined, "g"))}</b> (un quart de ta part).`,
      ]).concat(kind === "harvest" ? [`Seules les plantes de la saison (${SEASONS[season()].name.toLowerCase()}) comptent.`] : []).map(t => `<li>${t}</li>`).join("")}</ul>
    <h3 class="cat-title">Récompenses</h3>
    <div class="goal-rewards"><div class="goal-rw${W[partKey(which)] ? " got" : partDone(which) ? " ready" : ""}"><span class="goal-rw-p">Ta part complète · ${fmt(goalPart(which))}</span>
        <span class="goal-rw-r">${rewardText(partReward())}<small>Pour toi, même si l’objectif n’est pas atteint</small></span>
        ${W[partKey(which)] ? `<span class="q-done">✓</span>` : partDone(which) ? `<button class="btn sm" data-act="claimGoal" data-arg="${which}:part">Récupérer</button>` : `<span class="small muted num">${Math.round(Math.min(1, (+W[which] || 0) / goalPart(which)) * 100)} %</span>`}</div>${tiers.map((t, i) => { const reached = total >= target * t.p, ok = reached && !t.got && goalJoined(which);
      return `<div class="goal-rw${t.got ? " got" : ok ? " ready" : ""}"><span class="goal-rw-p">${which === "g" ? `Palier ${i + 1} · ${Math.round(t.p * 100)} %` : t.half ? "Palier · 50 %" : "Objectif atteint"}</span>
        <span class="goal-rw-r">${t.r.deco ? `<img src="assets/img/decos/deco-${t.r.deco}.webp" alt="">` : ""}${rewardText(t.r)}${t.r.deco ? `<small>Première réussite de la saison</small>` : ""}</span>
        ${t.got ? `<span class="q-done">✓</span>` : ok ? `<button class="btn sm" data-act="claimGoal" data-arg="${which}:${i}">Récupérer</button>` : `<span class="small muted num">${Math.round(Math.min(1, total / (target * t.p)) * 100)} %</span>`}</div>`; }).join("")}</div>
    ${which === "g" ? `<p class="small muted" style="margin:0">Graines d’hybrides : si tu n’as pas encore découvert l’hybride, elles sont mises de côté et t’attendent jusqu’à sa découverte à la Serre${mysteryCount() ? ` (${mysteryCount()} graine${mysteryCount() > 1 ? "s" : ""} mystère en attente)` : ""}.` : `<p class="small muted" style="margin:0">La première réussite de chaque saison donne sa déco exclusive. Ensuite, des graines de saison.</p>`}
    ${members.length ? `<h3 class="cat-title">${which === "f" ? "Participants" : "Toi et tes amis"}</h3><div class="goal-members">${members.map(m => { const on = which === "f" ? memberActive(m) : m.me || m.n >= goalQuarter(undefined, "g");
        return `<div class="goal-m${m.me ? " me" : ""}${on ? "" : " away"}"${on ? "" : ` title="Moins d’un quart de sa part${which === "f" ? " : ne compte pas dans l’objectif" : ""}"`}><span class="fr-av">${m.me ? `<img src="${esc(CLOUD.user?.avatar || "assets/img/interface/xp-leaf.webp")}" alt="">` : friendAvatar(m.avatar)}</span><b>${m.me ? "Toi" : esc(m.name)}</b><span class="num">${fmt(Math.min(m.n, cap))}</span></div>`; }).join("")}</div>
      <p class="small muted" style="margin:0">${which === "f" ? `Un ami compte dans l’objectif dès qu’il a fait un quart de sa part (${fmt(goalQuarter())}). Chacun peut apporter jusqu’à 2 parts pour aider le groupe.` : `La part de chacun pour l’objectif de tous les joueurs (${fmt(cap)} au plus).`}</p>` : ""}
  </div>`;
}
/* ---------- Bilan du lundi ----------
   Plus de bouton à toucher : à la fin de la semaine, tout ce qui a été atteint est donné d'office
   (objectifs, paliers, et « ta part »), avec une fenêtre qui résume la semaine. */
function giveGoalReward(r) {
  const out = [];
  if (r.deco) { S.goalDecos = [...new Set([...(S.goalDecos || []), r.deco])]; out.push({ art: `<img src="assets/img/decos/deco-${r.deco}.webp" alt="">`, name: `Déco « ${GOAL_DECOS[r.deco]} »`, kind: "Première réussite de la saison" }); }
  if (r.seeds) { const got = seasonSeedPick(r.seeds); for (const [k, q] of Object.entries(got)) { S.seeds[k] = cnt(S.seeds, k) + q; out.push({ art: seedArt(k), name: `${q} graine${q > 1 ? "s" : ""} ${/^[aeéèêiîoôuh]/i.test(PLANTS[k].name) ? "d’" : "de "}${PLANTS[k].name.toLowerCase()}`, kind: "Graines de saison" }); } }
  if (r.hyb) { const h = hybridSeeds(r.hyb); out.push({ art: seedArt(S.hybrids[0] || "azur"), name: `${r.hyb} graines d’hybrides`, kind: h.mystery ? `dont ${h.mystery} mystère, en attente de découverte à la Serre` : "Dans ton inventaire" }); }
  if (r.xp) addXp(r.xp);
  return { items: out, xp: r.xp || 0 };
}
let GOAL_SETTLING = false;
async function settleWeeks() {
  const list = S.weeklyDone || []; if (!list.length || GOAL_SETTLING || !goalsOn()) return;
  GOAL_SETTLING = true;
  try {
    const recap = [];
    for (const W of list) {
      const wk = W.week, sz = weekSeason(wk), capF = goalCap("f", wk), capG = goalCap("g", wk);
      const d = await CLOUD.rpc("week_goals", { p_week: wk, cap_f: capF, cap_g: capG });
      if (!d || typeof d !== "object") continue;
      const tF = W.fReach || GOAL_KINDS[goalKind("f", wk)].base * goalCountF(d, wk);
      const tG = goalTargetG(GOAL_KINDS[goalKind("g", wk)].base, d);
      const totF = Math.max(+d.ftotal || 0, Math.min(+W.f || 0, capF)), totG = Math.max(+d.gtotal || 0, Math.min(+W.g || 0, capG));
      const goals = [];
      for (const which of ["f", "g"]) {
        const target = which === "f" ? tF : tG, total = which === "f" ? totF : totG, cap = which === "f" ? capF : capG, mine = Math.min(+W[which] || 0, cap);
        // Récompenses déjà récupérées pendant la semaine (dans la fiche) : le bilan le dit au lieu de « rien à gagner ».
        const claimed = which === "f" ? !!(W.cf || W.ch || W.pf) : !!(W.cg.some(Boolean) || W.pg), quarter = goalQuarter(wk, which);
        if (!mine && total < target * (which === "f" ? 1 : GOAL_TIERS[0])) { goals.push({ which, kind: goalKind(which, wk), target, total, mine, cap, items: [], xp: 0, claimed, quarter }); continue; }
        let items = [], xp = 0; const add = g => { items.push(...g.items); xp += g.xp; };
        if (which === "f" && !W.ch && total >= target * .5 && (+W.f || 0) >= goalQuarter(wk)) { W.ch = true; add(giveGoalReward(goalRewards.fHalf())); }
        if (which === "f") { if (!W.cf && total >= target && (+W.f || 0) >= goalQuarter(wk)) { W.cf = true; S.stats.weeklyGoals = (S.stats.weeklyGoals || 0) + 1; add(giveGoalReward(goalRewards.f(sz))); } }
        else if (mine >= goalQuarter(wk, "g")) GOAL_TIERS.forEach((p, i) => { if (!W.cg[i] && total >= target * p) { W.cg[i] = true; if (i === 2) S.stats.weeklyGoals = (S.stats.weeklyGoals || 0) + 1; add(giveGoalReward(goalRewards.g(i, sz))); } });
        const pk = which === "f" ? "pf" : "pg"; let part = false;
        if (!W[pk] && mine >= goalPart(which, wk)) { W[pk] = true; part = true; add(giveGoalReward(partReward())); }
        goals.push({ which, kind: goalKind(which, wk), target, total, mine, cap, items, xp, part, claimed, quarter, tiers: which === "g" ? GOAL_TIERS.filter(p => total >= target * p).length : 0 });
      }
      recap.push({ week: wk, goals });
    }
    S.weeklyDone = []; save();
    if (recap.length) { GOAL_RECAP = recap; showGoalRecap(); }
  } catch (e) { /* hors ligne : on réessaiera plus tard */ }
  GOAL_SETTLING = false;
}
let GOAL_RECAP = null;
function showGoalRecap() {
  if (!GOAL_RECAP || !$("#modal").hidden || LEVEL_QUEUE.length || (typeof tutoBusy === "function" && tutoBusy())) return;
  const recap = GOAL_RECAP; GOAL_RECAP = null;
  const goalHTML = g => { const K = GOAL_KINDS[g.kind], ok = g.which === "f" ? g.total >= g.target : g.tiers > 0;
    const status = g.which === "f" ? (ok ? "Objectif atteint 🎉" : "Pas atteint cette fois") : g.tiers === 3 ? "Les 3 paliers atteints 🎉" : g.tiers ? `Palier ${g.tiers}/3 atteint` : "Aucun palier atteint";
    return `<div class="recap-goal${ok ? " ok" : ""}"><div class="recap-head"><b>${g.which === "f" ? "Entre amis" : "Tous les joueurs"} · ${K.text(g.target)}</b>
      <span class="small muted num">${fmt(Math.min(g.total, g.target))} / ${fmt(g.target)} · ${status} · ta part : ${fmt(g.mine)} / ${fmt(g.cap)}${g.part ? " ✓" : ""}</span></div>
      ${g.items.length || g.xp ? `<div class="lv-list">${g.items.map(it => `<div class="lv-item"><div class="lv-art">${it.art}</div><div><b>${it.name}</b><span>${it.kind}</span></div></div>`).join("")}
        ${g.xp ? `<div class="lv-item"><div class="lv-art"><img src="assets/img/interface/xp-leaf.webp" alt=""></div><div><b class="num">+${g.xp} XP</b><span>${g.part && !ok ? "Merci d’avoir fait toute ta part !" : "Pour monter de niveau"}</span></div></div>` : ""}</div>`
        : g.claimed ? `<p class="small muted" style="margin:0">✓ Récompenses déjà récupérées pendant la semaine.</p>`
        : ok && g.quarter && g.mine < g.quarter ? `<p class="small muted" style="margin:0">Il te manquait ton quart de part (${fmt(g.quarter)}) pour recevoir les récompenses.</p>`
        : `<p class="small muted" style="margin:0">Rien à gagner cette fois. On se rattrape cette semaine !</p>`}</div>`; };
  modalView = () => `<div class="sheet levelup goal-recap" role="dialog" aria-modal="true" aria-label="Bilan de la semaine">
    <h2>Bilan de la semaine</h2>
    <p class="muted" style="margin:0">Voici ce que vous avez accompli. Tout ce qui a été gagné est déjà dans ton inventaire.</p>
    ${recap.map(r => r.goals.map(goalHTML).join("")).join("")}
    <button class="btn big" data-act="close">Merci !</button></div>`;
  $("#modal").innerHTML = modalView(); openModal(); SFX.play("level");
}
setInterval(() => { if (S.weeklyDone?.length && !document.hidden) settleWeeks(); if (GOAL_RECAP) showGoalRecap(); }, 5000);
addEventListener("load", () => setTimeout(() => { weekly(); settleWeeks(); }, 4500));

const GOAL_ACTS = {
  openGoal(which) { if (!goalsOn() || !GOALS.data) return; modalView = () => viewGoal(which); $("#modal").innerHTML = modalView(); openModal(); loadGoals(); },
  claimGoal(which, ev) {
    ev?.stopPropagation?.();
    if (!GOALS.data) return; // pas avant les vrais chiffres du serveur
    let tier = null; const m = /^([gf]):(\d)$/.exec(which); if (m) { which = m[1]; tier = m[2] != null ? +m[2] : null; }
    if (!/:part$/.test(which) && tier == null && !(which === "f" ? (!weekly().ch && goalTotal("f") >= goalTarget("f") * .5) || (!weekly().cf && goalTotal("f") >= goalTarget("f")) : GOAL_TIERS.some((p, j) => !weekly().cg[j] && goalTotal("g") >= goalTarget("g") * p)) && partReady(which)) which += ":part";
    if (/:part$/.test(which)) {
      const w = which.slice(0, 1), W = weekly(); if (!partReady(w)) return;
      W[partKey(w)] = true; const r = partReward(), got = seasonSeedPick(r.seeds); for (const [k, q] of Object.entries(got)) S.seeds[k] = cnt(S.seeds, k) + q;
      addXp(r.xp); SFX.play("success"); toast(`🌱 Tu as fait toute ta part : ${r.seeds} graines de saison · +${r.xp} XP`, 4500); commit(); return;
    }
    if (!goalJoined(which)) { toast(`Pour recevoir la récompense, fais d’abord au moins ${fmt(goalQuarter(undefined, which))} (un quart de ta part).`); return; }
    const W = weekly(), target = goalTarget(which), total = goalTotal(which);
    let r;
    if (which === "f" && W.noRewardF) { if (W.cf || total < target) return; W.cf = true; SFX.play("success"); toast("🎉 Objectif entre amis terminé ! (récompense déjà reçue cette semaine)"); commit(); return; }
    // Entre amis : palier 0 = mi-chemin, palier 1 = objectif atteint (sans précision : le premier disponible).
    if (which === "f" && tier !== 1 && !W.ch && total >= target * .5) { r = goalRewards.fHalf(); W.ch = true; }
    else if (which === "f" && tier === 0) return;
    else if (which === "f") { if (W.cf || total < target) return; r = goalRewards.f(); W.cf = true; W.fReach = W.fReach || target; S.stats.weeklyGoals = (S.stats.weeklyGoals || 0) + 1; }
    else { const i = tier != null ? (!W.cg[tier] && total >= target * GOAL_TIERS[tier] ? tier : -1) : GOAL_TIERS.findIndex((p, j) => !W.cg[j] && total >= target * p); if (i < 0) return; r = goalRewards.g(i); W.cg[i] = true; if (i === 2) S.stats.weeklyGoals = (S.stats.weeklyGoals || 0) + 1; }
    let msg = "";
    if (r.deco) { S.goalDecos = [...new Set([...(S.goalDecos || []), r.deco])]; msg = `Nouvelle déco : <b>${GOAL_DECOS[r.deco]}</b> !`; }
    if (r.seeds) { const got = seasonSeedPick(r.seeds); for (const [k, q] of Object.entries(got)) S.seeds[k] = cnt(S.seeds, k) + q; msg = `${r.seeds} graines de saison`; }
    if (r.hyb) { const h = hybridSeeds(r.hyb); msg = `${r.hyb} graines d’hybrides${h.mystery ? ` (dont ${h.mystery} mystère, en attente de découverte)` : ""}`; }
    addXp(r.xp); SFX.play("success"); toast(`🎉 ${msg} · +${r.xp} XP`, 4500); commit();
  },
};
