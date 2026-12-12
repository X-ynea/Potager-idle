"use strict";
/* ---------------- Calendrier de l'avent (4.2.0) ----------------
   Une case par jour du 1er au 24 décembre. Les cases des jours passés restent à ouvrir tant qu'on ne les a pas
   récupérées (on peut toutes les ouvrir d'un coup dès 3 cases en retard). Le 6, le 13 et le 20 : une déco de Noël ;
   le 24 : le sapin de Noël. La version de test peut faire comme si on était un autre jour (réglages). */

// Date du jeu : la vraie, ou celle choisie dans les réglages de la version de test.
const testDate = () => { if (!IS_TEST) return null; try { const v = localStorage.getItem("potager-test-date"); return /^\d{4}-\d\d-\d\d$/.test(v || "") ? v : null; } catch (e) { return null; } };
function gameDate() {
  const t = testDate(), n = new Date(); if (!t) return n;
  const [y, m, d] = t.split("-").map(Number); return new Date(y, m - 1, d, n.getHours(), n.getMinutes(), n.getSeconds());
}
// Année du calendrier en cours (le 1er janvier appartient encore au Noël de l'année d'avant).
const avYear = () => { const d = gameDate(); return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(); };
// Dernière case ouvrable aujourd'hui (0 : pas de calendrier).
function avDay() {
  const d = gameDate();
  if (d.getMonth() === 11) return Math.min(24, d.getDate());
  if (d.getMonth() === 0 && d.getDate() === 1) return 24;
  return 0;
}
function avState() {
  const y = avYear();
  if (!S.advent || S.advent.y !== y) S.advent = { y, open: [], got: {}, intro: false };
  return S.advent;
}
const avOpened = n => avState().open.includes(n);
const avLeft = () => { const n = avDay(); if (!n) return []; const st = avState(); return Array.from({ length: n }, (_, i) => i + 1).filter(d => !st.open.includes(d)); };
// La carte reste sur le jardin jusqu'au 24 ; ensuite, seulement s'il reste des cases à ouvrir (jusqu'au 1er janvier).
const avShown = () => { const d = gameDate(); return !!avDay() && (d.getMonth() === 11 && d.getDate() <= 24 || avLeft().length > 0); };
const aventSig = () => avDay() ? `${avDay()}:${avState().open.length}` : "";

/* Ce que contient chaque case. Les quantités suivent le niveau. */
const AV_KIND = { 1: "coins", 2: "seeds", 3: "wild", 4: "xp", 5: "sz", 6: "deco", 7: "coins", 8: "hyb", 9: "wild", 10: "seeds", 11: "xp", 12: "coins",
  13: "deco", 14: "sz", 15: "wild", 16: "hyb", 17: "coins", 18: "seeds", 19: "xp", 20: "deco", 21: "wild", 22: "sz", 23: "coins", 24: "noel" };
const AV_DECO = { 6: "noel_couronne", 13: "noel_sucredorge", 20: "noel_traineau", 24: "noel_sapin" };
const AV_DECO_DAY = Object.fromEntries(Object.entries(AV_DECO).map(([d, k]) => [k, +d]));
function avGive(day) {
  const L = S.level, kind = AV_KIND[day];
  const seedPool = ORDER.filter(k => !PLANTS[k].hybrid && !PLANTS[k].only && !PLANTS[k].fete && seedAvailable(k));
  const sz = ORDER.filter(k => PLANTS[k].only && PLANTS[k].season === season() && PLANTS[k].lvl <= L);
  const addSeeds = (k, n) => { S.seeds[k] = cnt(S.seeds, k) + n; return { kind: "seeds", k, n }; };
  const addCoins = n => { S.coins += n; return { kind: "coins", n }; };
  let g;
  if (kind === "coins") g = addCoins(Math.round(120 + L * 25));
  else if (kind === "xp") { const n = Math.round(30 + L * 6); addXp(n); g = { kind: "xp", n }; }
  else if (kind === "seeds") g = seedPool.length ? addSeeds(pick(seedPool), 5) : addCoins(150 + L * 20);
  else if (kind === "sz") g = sz.length ? addSeeds(pick(sz), 3) : seedPool.length ? addSeeds(pick(seedPool), 6) : addCoins(150 + L * 20);
  else if (kind === "hyb") g = S.hybrids.length ? addSeeds(pick(S.hybrids), 2) : seedPool.length ? addSeeds(pick(seedPool), 6) : addCoins(150 + L * 20);
  else if (kind === "wild") { const k = pick(WORDER); S.wild[k] = cnt(S.wild, k) + 3; g = { kind: "wild", k, n: 3 }; }
  else { // déco (6, 13, 20) et sapin du 24 (+ pièces)
    const d = AV_DECO[day]; S.goalDecos = [...new Set([...(S.goalDecos || []), d])];
    g = { kind: "deco", d };
    if (kind === "noel") { const n = Math.round(400 + L * 40); S.coins += n; g.n = n; }
  }
  return g;
}
const avArt = g => g.kind === "coins" ? `<span class="coin av-coin"></span>` : g.kind === "xp" ? `<img src="assets/img/interface/xp-leaf.webp" alt="">`
  : g.kind === "seeds" ? seedArt(g.k) : g.kind === "wild" ? wildArt(g.k) : `<img src="assets/img/decos/deco-${g.d}.webp" alt="">`;
const avQty = g => g.kind === "deco" ? "" : g.kind === "coins" ? fmt(g.n) : g.kind === "xp" ? `+${g.n}` : `×${g.n}`;
const avName = g => g.kind === "coins" ? `${fmt(g.n)} pièces` : g.kind === "xp" ? `+${g.n} XP`
  : g.kind === "seeds" ? `${g.n} graine${g.n > 1 ? "s" : ""} ${/^[aeéèêiîoôuh]/i.test(PLANTS[g.k].name) ? "d’" : "de "}${PLANTS[g.k].name.toLowerCase()}`
  : g.kind === "wild" ? `${g.n} × ${WILD[g.k].name}` : DECOS[g.d];
const avKind = g => g.kind === "deco" ? (g.n ? `Déco de Noël exclusive · et ${fmt(g.n)} pièces` : "Déco de Noël exclusive, à poser au jardin")
  : g.kind === "seeds" ? (PLANTS[g.k].hybrid ? "Graines d’hybride" : PLANTS[g.k].only ? "Graines de saison" : "Dans ton inventaire")
  : g.kind === "wild" ? "Trouvaille de balade" : g.kind === "xp" ? "Pour monter de niveau" : "Pour le marché";

function avOpen(day) {
  const st = avState();
  if (!day || day > avDay() || st.open.includes(day)) return null;
  const g = avGive(day); st.open.push(day); st.got[day] = g;
  return g;
}

/* ---------------- Fenêtres ---------------- */
// Ordre des cases dans la grille (mélangé, toujours le même).
const AV_ORDER = [7, 15, 2, 20, 11, 5, 18, 1, 13, 9, 22, 4, 16, 8, 24, 3, 12, 19, 6, 14, 10, 21, 17, 23];
// Guirlande lumineuse : dessinée à la largeur exacte de son cadre (un nombre entier de festons, jamais coupée).
const AV_GARLAND = `<div class="av-garland" aria-hidden="true"></div>`;
const GARLAND_COLORS = ["#ffd84a", "#ff6b5a", "#7fd0ff", "#9be36a"];
function drawGarlands() {
  for (const el of document.querySelectorAll(".av-garland, .noel-garland")) {
    const W = Math.round(el.clientWidth); if (!W || +el.dataset.w === W) continue;
    el.dataset.w = W;
    const n = Math.max(3, Math.round(W / 38)), w = W / n, H = 22;
    let wire = "", bulbs = "";
    for (let i = 0; i < n; i++) {
      const x0 = (i * w).toFixed(1), x1 = ((i + 1) * w).toFixed(1), xm = ((i + .5) * w).toFixed(1);
      wire += `M${x0} 2Q${xm} 16 ${x1} 2`;
      bulbs += `<g class="gl-b" style="--d:${(i % 4) * .4}s;color:${GARLAND_COLORS[i % 4]}"><rect x="${(+xm - 2.2).toFixed(1)}" y="7.4" width="4.4" height="3" rx=".8" fill="#2f5a34"/><ellipse cx="${xm}" cy="14.6" rx="3.6" ry="4.8" fill="currentColor"/></g>`;
    }
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path d="${wire}" fill="none" stroke="#2f7a3a" stroke-width="2.6" stroke-linecap="round"/>${bulbs}</svg>`;
  }
  if (typeof drawFeteGarlands === "function") drawFeteGarlands();
}
{ let q = 0; const kick = () => { if (!q) q = requestAnimationFrame(() => { q = 0; drawGarlands(); }); };
  new MutationObserver(kick).observe(document.documentElement, { childList: true, subtree: true }); addEventListener("resize", kick); }
const AV_LOCK = `<svg class="av-lock" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.8" fill="currentColor"/><path d="M5.2 7V5.3a2.8 2.8 0 0 1 5.6 0V7" stroke="currentColor" stroke-width="1.7" fill="none"/></svg>`;
function avDaysToXmas() { const d = gameDate(), x = new Date(d.getFullYear(), 11, 25); return Math.round((x - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); }
function viewAvent() {
  const st = avState(), today = avDay(), left = avLeft(), dx = avDaysToXmas();
  const door = n => {
    const g = st.got[n];
    if (st.open.includes(n)) return `<div class="av-door open"><span class="av-n">${n}</span>${g ? avArt(g) : ""}${g && avQty(g) ? `<span class="av-q num">${avQty(g)}</span>` : ""}</div>`;
    const ok = n <= today, gift = n === 24;
    return `<button class="av-door${gift ? " gift" : ""}${ok ? " ready" : " locked"}" ${ok ? `data-act="avOpen" data-arg="${n}"` : "disabled"} aria-label="Case ${n}${ok ? "" : " (pas encore)"}">${gift ? `<span class="av-rib"></span><span class="av-bow">🎀</span>` : ""}<b>${n}</b>${ok ? "" : AV_LOCK}</button>`;
  };
  const head = dx > 1 ? `Plus que ${dx} jours avant Noël !` : dx === 1 ? "Noël, c’est demain !" : dx === 0 ? "Joyeux Noël !" : "Joyeuses fêtes !";
  return `<div class="sheet tall av-sheet" role="dialog" aria-modal="true" aria-label="Calendrier de l’avent">
    <div class="sheet-head"><div><h2>Calendrier de l’avent</h2><span class="small muted">Une case par jour jusqu’à Noël</span></div>${SHEET_X}</div>
    <div class="av-hero">${AV_GARLAND}<h3>${head}</h3>${left.length >= 3 ? `<button class="btn av-all" data-act="avAll">Tout ouvrir (${left.length})</button>` : ""}</div>
    <div class="av-grid">${AV_ORDER.map(door).join("")}</div>
    <p class="av-foot">Le 6, le 13 et le 20 : une déco de Noël. Le 24 : la grande surprise !</p></div>`;
}
function viewAvReveal(day) {
  const g = avState().got[day]; if (!g) return viewAvent();
  return `<div class="sheet levelup av-reveal" role="dialog" aria-modal="true" aria-label="Case ${day}">
    <div class="av-stage"><div class="gp-rays"></div><div class="av-big">${avArt(g)}</div></div>
    <h2>Case n° ${day}</h2>
    <p class="av-got"><b>${avName(g)}</b><span class="muted">${avKind(g)}</span></p>
    <div class="av-acts">${g.kind === "deco" ? `<button class="btn big ghost" data-act="avShow">Plus tard</button><button class="btn big" data-act="avPlace" data-arg="${g.d}">La poser au jardin</button>`
      : `<button class="btn big" data-act="avShow">Super !</button>`}</div></div>`;
}
function viewAvRecap(days) {
  const st = avState(), gs = days.map(d => [d, st.got[d]]).filter(([, g]) => g);
  const deco = gs.find(([, g]) => g.kind === "deco");
  return `<div class="sheet levelup av-recap" role="dialog" aria-modal="true" aria-label="Cases ouvertes">
    <div class="lv-badge daily-gift">${GIFT}</div>
    <h2>${gs.length} cases ouvertes !</h2>
    <div class="lv-list">${gs.map(([d, g]) => `<div class="lv-item"><div class="lv-art">${avArt(g)}</div><div><b>${avName(g)}</b><span>Case ${d} · ${avKind(g)}</span></div></div>`).join("")}</div>
    <div class="av-acts">${deco ? `<button class="btn big ghost" data-act="avShow">Le calendrier</button><button class="btn big" data-act="avPlace" data-arg="${deco[1].d}">Poser la déco</button>`
      : `<button class="btn big" data-act="avShow">Retour au calendrier</button>`}</div></div>`;
}
// Première fois à l'ouverture du jeu : comment marche le calendrier.
function viewAvIntro() {
  return `<div class="sheet levelup av-intro" role="dialog" aria-modal="true" aria-label="Calendrier de l’avent">
    <div class="av-hero av-hero-intro">${AV_GARLAND}<h3>Le calendrier de l’avent est là !</h3></div>
    <ul class="av-rules">
      <li>Une case à ouvrir chaque jour, du 1<sup>er</sup> au 24 décembre.</li>
      <li>Les cases des jours passés t’attendent : rien n’est perdu si tu rates un jour.</li>
      <li>Le 6, le 13 et le 20 : une déco de Noël à poser au jardin. Le 24 : une grande surprise !</li>
    </ul>
    <button class="btn big" data-act="avShow">Ouvrir le calendrier</button></div>`;
}
function showAvIntro() {
  if (!avDay() || avState().intro || !$("#modal").hidden || LEVEL_QUEUE.length || tutoBasicsPending()) return;
  avState().intro = true; save();
  modalView = viewAvIntro; $("#modal").innerHTML = modalView(); openModal(); SFX.play("success");
}
function aventCardHTML() {
  if (!avShown()) return "";
  const left = avLeft().length, today = avDay();
  return `<button class="av-card${left ? " has" : ""}" data-act="avShow">${AV_GARLAND}<span class="av-door ${left ? "ready" : "open"}"><b>${today}</b></span>
    <span class="av-card-t"><b>Calendrier de l’avent</b><small>${left ? `${left} case${left > 1 ? "s" : ""} à ouvrir` : today >= 24 ? "Toutes les cases sont ouvertes" : "Prochaine case demain"}</small></span>${left ? `<span class="fr-badge">${left}</span>` : ""}</button>`;
}

const AVENT_ACTS = {
  avShow() { if (!avDay()) return closeModal(); modalView = viewAvent; $("#modal").innerHTML = modalView(); if ($("#modal").hidden) openModal(); },
  avOpen(a) {
    const day = +a, g = avOpen(day); if (!g) return;
    save(); SFX.play(g.kind === "deco" ? "levelup" : "success"); checkAch();
    modalView = () => viewAvReveal(day); $("#modal").innerHTML = modalView(); render(true);
  },
  avAll() {
    const days = avLeft(); if (days.length < 3) return;
    for (const d of days) avOpen(d);
    save(); SFX.play("levelup"); checkAch();
    modalView = () => viewAvRecap(days); $("#modal").innerHTML = modalView(); render(true);
  },
  avPlace(d) { closeModal(); A.tab("garden"); A.decoSlots(d); },
  // Version de test : faire comme si on était un autre jour, et remettre le calendrier à zéro.
  setTestDate(v) { try { v ? localStorage.setItem("potager-test-date", v) : localStorage.removeItem("potager-test-date"); } catch (e) {} render(true); },
  avReset() { delete S.advent; save(); render(true); toast("Calendrier remis à zéro."); },
};
const avTestHTML = () => {
  const y = new Date().getFullYear(), cur = testDate() || "";
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const opts = [["", "Auto"], [`${y}-12-08`, "8 déc."], [`${y}-12-20`, "20 déc."], [`${y}-12-24`, "24 déc."], [`${y}-12-26`, "26 déc."], [`${y + 1}-01-01`, "1er janv."]];
  // 4.4 : le jour de chaque fête (sa prochaine date à partir d'aujourd'hui, la vraie date).
  const now = new Date(), fetes = Object.keys(FETES).filter(k => k !== "noel").map(k => {
    const w = feteNext(k, now); return w && [iso(w.day), FETES[k].tag]; }).filter(Boolean);
  return `<span class="small muted">Date (calendrier de l’avent, Noël)</span>
    <div class="seg seg6 test-season">${opts.map(([k, l]) => `<button data-act="setTestDate" data-arg="${k}" aria-pressed="${cur === k}">${l}</button>`).join("")}</div>
    <span class="small muted">Jour des fêtes (le thème et la boutique durent une semaine avant et après)</span>
    <div class="seg test-fetes">${fetes.map(([k, l]) => `<button data-act="setTestDate" data-arg="${k}" aria-pressed="${cur === k}">${l}</button>`).join("")}</div>
    <div class="set-row"><span>Autre date</span><input type="date" value="${cur}" data-input="setTestDate" aria-label="Date de test"></div>
    <div class="set-row"><span>Calendrier de l’avent</span><button class="btn ghost sm" data-act="avReset">Remettre à zéro</button></div>`;
};
