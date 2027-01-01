"use strict";
/* ---------------- Fêtes de l'année (4.4.0) ----------------
   Chaque fête a ses plantes et ses recettes (fete: "<clé>" dans js/data.js), en vente seulement pendant la fête :
   une semaine avant et une semaine après (Noël : du 25 décembre au 1er janvier). On les garde ensuite.
   Certaines fêtes ont aussi un thème (theme ci-dessous), pendant la même période : un visiteur et un « embêtement »
   à la place de ceux de la saison (ils comptent pour les mêmes succès et objectifs), un voisin de fête au village,
   une guirlande en haut, une icône pour l'onglet Jardin. Le thème de Noël reste dans js/noel.js.
   Deux thèmes en même temps (Nouvel An chinois et Saint-Valentin, Pâques et 1er avril…) : celui dont le jour est le plus proche.
   Un réglage « Décorations de fête » coupe le thème (les graines et les recettes restent en vente).
   La date vient de gameDate() (js/avent.js) : modifiable en version de test. */

// Nouvel An chinois : la date change chaque année (calendrier lunaire), avec l'animal et l'élément de l'année.
const CNY = { 2026: [2, 17, "du Cheval de feu"], 2027: [2, 6, "de la Chèvre de feu"], 2028: [1, 26, "du Singe de terre"], 2029: [2, 13, "du Coq de terre"],
  2030: [2, 3, "du Chien de métal"], 2031: [1, 23, "du Cochon de métal"], 2032: [2, 11, "du Rat d’eau"], 2033: [1, 31, "du Bœuf d’eau"],
  2034: [2, 19, "du Tigre de bois"], 2035: [2, 8, "du Lapin de bois"], 2036: [1, 28, "du Dragon de feu"] };
// Dimanche de Pâques (calcul grégorien de Meeus).
function easterDay(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
}
// Thanksgiving : 4ᵉ jeudi de novembre.
const thanksgivingDay = y => { const d = new Date(y, 10, 1); return new Date(y, 10, 1 + (4 - d.getDay() + 7) % 7 + 21); };

/* Fêtes, dans l'ordre de l'année. of : « de la Saint-Valentin » ; tag : sur les vignettes du marché hors période. */
const FETES = {
  rois:        { name: "Épiphanie", of: "de l’Épiphanie", tag: "Épiphanie", day: y => new Date(y, 0, 6) },
  nouvel_an:   { name: "Nouvel An chinois", of: "du Nouvel An chinois", tag: "Nouvel An", day: y => CNY[y] ? new Date(y, CNY[y][0] - 1, CNY[y][1]) : null, theme: true },
  chandeleur:  { name: "Chandeleur", of: "de la Chandeleur", tag: "Chandeleur", day: y => new Date(y, 1, 2) },
  valentin:    { name: "Saint-Valentin", of: "de la Saint-Valentin", tag: "St-Valentin", day: y => new Date(y, 1, 14), theme: true },
  patrick:     { name: "Saint-Patrick", of: "de la Saint-Patrick", tag: "St-Patrick", day: y => new Date(y, 2, 17), theme: true },
  paques:      { name: "Pâques", of: "de Pâques", tag: "Pâques", day: easterDay, theme: true },
  avril:       { name: "1er avril", of: "du 1er avril", tag: "1er avril", day: y => new Date(y, 3, 1), theme: true },
  halloween:   { name: "Halloween", of: "d’Halloween", tag: "Halloween", day: y => new Date(y, 9, 31), theme: true },
  thanksgiving:{ name: "Thanksgiving", of: "de Thanksgiving", tag: "Thanksgiving", day: thanksgivingDay },
  noel:        { name: "Noël", of: "de Noël", tag: "À Noël", day: y => new Date(y, 11, 25), from: 0, to: 7 },
};
const FETE_BEFORE = 7, FETE_AFTER = 7;
const feteSpan = k => [FETES[k].from ?? -FETE_BEFORE, FETES[k].to ?? FETE_AFTER];
// Période de la fête qui contient ce jour (ou null) : { day, start, end } (dates à minuit).
function feteWindowAt(k, d) {
  const F = FETES[k]; if (!F) return null;
  const [a, b] = feteSpan(k), n = dayNum(d);
  for (const y of [d.getFullYear() - 1, d.getFullYear(), d.getFullYear() + 1]) {
    const day = F.day(y); if (!day) continue;
    const diff = n - dayNum(day);
    if (diff >= a && diff <= b) return { day, start: new Date(day.getFullYear(), day.getMonth(), day.getDate() + a), end: new Date(day.getFullYear(), day.getMonth(), day.getDate() + b) };
  }
  return null;
}
// Prochaine période (celle en cours, sinon la suivante).
function feteNext(k, d = gameDate()) {
  const cur = feteWindowAt(k, d); if (cur) return cur;
  const F = FETES[k], [a, b] = feteSpan(k), n = dayNum(d);
  for (const y of [d.getFullYear(), d.getFullYear() + 1, d.getFullYear() + 2]) {
    const day = F.day(y); if (!day) continue;
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate() + a);
    if (dayNum(start) > n) return { day, start, end: new Date(day.getFullYear(), day.getMonth(), day.getDate() + b) };
  }
  return null;
}
// Graines et recettes de la fête en vente aujourd'hui.
const feteShop = k => !!feteWindowAt(k, gameDate());
// Fêtes déjà vécues (au moins une fois pendant leur période de vente) : débloquent leurs hybrides et leurs accessoires.
const feteSeen = k => (S.fetesSeen || []).includes(k) || feteShop(k);
function markFetesSeen() { S.fetesSeen = S.fetesSeen || []; for (const k in FETES) if (feteShop(k) && !S.fetesSeen.includes(k)) S.fetesSeen.push(k);
  if (!S.fetesSeen.includes("noel") && (typeof noelDate === "function" && noelDate() || S.advent || S.discovered.includes("cannelle") || S.discovered.includes("pomme") || (typeof profile === "function" && profile().hat))) S.fetesSeen.push("noel"); }
// Fête qui commence dans moins de 3 semaines : ses graines et recettes apparaissent au marché (verrouillées).
const feteSoon = k => { const w = feteNext(k); return !!w && dayNum(w.start) - dayNum(gameDate()) <= 21; };
// Objet de fête à montrer au marché : déjà eu, en vente, ou bientôt.
const feteShown = (k, own) => own || feteSoon(k);
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MOIS_C = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const dayTxt = d => `${d.getDate() === 1 ? "1er" : d.getDate()} ${MOIS[d.getMonth()]}`;
// « du 7 au 21 février », « du 30 janvier au 13 février ».
function feteRange(k) {
  const w = feteNext(k); if (!w) return "";
  const s = w.start, e = w.end;
  return s.getMonth() === e.getMonth() ? `du ${s.getDate() === 1 ? "1er" : s.getDate()} au ${dayTxt(e)}` : `du ${dayTxt(s)} au ${dayTxt(e)}`;
}
const feteStartShort = k => { const w = feteNext(k); return w ? `${w.start.getDate() === 1 ? "1er" : w.start.getDate()} ${MOIS_C[w.start.getMonth()]}` : FETES[k].tag; };
const feteName = k => k === "nouvel_an" ? `Nouvel An chinois${CNY[feteNext(k)?.day.getFullYear()] ? `, année ${CNY[feteNext(k).day.getFullYear()][2]}` : ""}` : FETES[k].name;

/* ---- Thème de fête ---- */
const feteThemeDate = () => {
  const d = gameDate(); let best = null, bd = 99;
  for (const k in FETES) { if (!FETES[k].theme) continue; const w = feteWindowAt(k, d); if (!w) continue;
    const dd = Math.abs(dayNum(d) - dayNum(w.day)); if (dd < bd || dd === bd) { best = k; bd = dd; } }
  return best;
};
const feteTheme = () => { const k = feteThemeDate(); return k && typeof S === "object" && S && S.settings?.fete !== false ? k : null; };

// Embêtements de fête : à la place de celui de la saison, ils se retirent pareil et comptent pour les mêmes succès.
const fetePest = (key, one, name, remove, act, quest, notif, tip) => ({ key, one, name, remove, act, quest, notif, tip });
const FETE_THEMES = {
  nouvel_an: {
    pest: fetePest("hongbao", "Une enveloppe rouge", "enveloppe rouge", "Ouvrir les enveloppes", "Enveloppe ouverte", n => `Ouvrir ${n} enveloppes rouges`,
      ["Une enveloppe rouge !", "Elle est tombée sur une plante. Viens l’ouvrir."], "Une enveloppe rouge porte-bonheur est tombée sur une de tes plantes ! Touche le bac pour l’ouvrir, sinon elle arrête de pousser."),
    visitor: { key: "dragon", name: "dragon de papier", plural: "dragons de papier", label: "Attraper le dragon de papier" },
  },
  valentin: {
    pest: fetePest("letter", "Une lettre d’amour", "lettre d’amour", "Ramasser les lettres", "Lettre ramassée", n => `Ramasser ${n} lettres d’amour`,
      ["Une lettre d’amour !", "Elle est tombée sur une plante. Viens la ramasser."], "Une lettre d’amour est tombée sur une de tes plantes ! Touche le bac pour la ramasser, sinon elle arrête de pousser."),
    visitor: { key: "cupid", name: "cœur ailé", plural: "cœurs ailés", label: "Attraper le cœur ailé" },
  },
  patrick: {
    pest: fetePest("pot", "Un pot d’or", "pot d’or", "Ramasser les pots d’or", "Pot d’or ramassé", n => `Ramasser ${n} pots d’or`,
      ["Un pot d’or !", "Un farfadet l’a oublié sur une plante. Viens le ramasser."], "Un farfadet a oublié son pot d’or sur une de tes plantes ! Touche le bac pour le ramasser, sinon elle arrête de pousser."),
    visitor: { key: "leprechaun", name: "farfadet", plural: "farfadets", label: "Attraper le farfadet" },
  },
  paques: {
    pest: fetePest("egg", "Un œuf en chocolat", "œuf en chocolat", "Ramasser les œufs", "Œuf trouvé", n => `Trouver ${n} œufs en chocolat`,
      ["Un œuf en chocolat !", "Les cloches en ont laissé un sur une plante. Viens le ramasser."], "Les cloches ont laissé un œuf en chocolat sur une de tes plantes ! Touche le bac pour le ramasser, sinon elle arrête de pousser."),
    visitor: { key: "bell", name: "cloche de Pâques", plural: "cloches de Pâques", label: "Attraper la cloche de Pâques", fem: true },
  },
  avril: {
    pest: fetePest("fish", "Un poisson d’avril", "poisson d’avril", "Décoller les poissons", "Poisson décollé", n => `Décoller ${n} poissons d’avril`,
      ["Un poisson d’avril !", "Quelqu’un en a collé un sur une plante. Viens le décoller."], "Un farceur a collé un poisson d’avril sur une de tes plantes ! Touche le bac pour le décoller, sinon elle arrête de pousser."),
    visitor: { key: "flyfish", name: "poisson volant", plural: "poissons volants", label: "Attraper le poisson volant" },
  },
  halloween: {
    pest: fetePest("web", "Une toile d’araignée", "toile d’araignée", "Balayer les toiles", "Toile balayée", n => `Balayer ${n} toiles d’araignée`,
      ["Une toile d’araignée !", "Elle recouvre une plante. Viens la balayer."], "Une araignée a tissé sa toile sur une de tes plantes ! Touche le bac pour la balayer, sinon elle arrête de pousser."),
    visitor: { key: "bat", name: "chauve-souris", plural: "chauves-souris", label: "Attraper la chauve-souris", fem: true },
  },
};
const fetePestNow = () => { const k = feteTheme(); return k ? FETE_THEMES[k].pest : null; };
// Attraper un visiteur de fête compte comme le visiteur de la saison (carnet d'observation).
const feteVisitorNow = () => { const k = feteTheme(); return k ? { ...FETE_THEMES[k].visitor, count: SEASONS[season()].visitor.key } : null; };

/* ---- Dessins ---- */
// Petites icônes de fête (badge des vignettes, onglet Jardin).
const FETE_ICON = {
  noel: `<svg viewBox="0 0 24 24"><path d="M12 2l5 6.5h-2.6l4.4 5.5h-2.8l4.5 5H3.5L8 14H5.2l4.4-5.5H7z" fill="#2f8a3e"/><rect x="10.6" y="19" width="2.8" height="3" rx=".6" fill="#8a5a2a"/><circle cx="12" cy="3" r="1.6" fill="#f4c03e"/></svg>`,
  rois: `<svg viewBox="0 0 24 24"><path d="M3 18l-1-11 5.5 4.5L12 4l4.5 7.5L22 7l-1 11z" fill="#f4c03e" stroke="#c9901a" stroke-width="1.2" stroke-linejoin="round"/><rect x="3" y="18" width="18" height="3" rx="1" fill="#e0a52a"/><circle cx="12" cy="14.5" r="1.6" fill="#e2473b"/></svg>`,
  chandeleur: `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="13" rx="10" ry="6.5" fill="#f2c46a"/><ellipse cx="12" cy="12.4" rx="8.4" ry="5.2" fill="#f7d98c"/><circle cx="8.5" cy="11.5" r="1.2" fill="#d99a3a" opacity=".6"/><circle cx="14.5" cy="13.5" r="1.5" fill="#d99a3a" opacity=".55"/><circle cx="13" cy="10" r=".9" fill="#d99a3a" opacity=".5"/></svg>`,
  nouvel_an: `<svg viewBox="0 0 24 24"><path d="M12 1.5v3" stroke="#c9901a" stroke-width="1.4"/><rect x="8.5" y="4" width="7" height="2" rx=".8" fill="#f4c03e"/><ellipse cx="12" cy="12" rx="8" ry="6.5" fill="#e2392f"/><path d="M12 5.5c-3 2-3 11 0 13M12 5.5c3 2 3 11 0 13" stroke="#b8241c" stroke-width="1" fill="none"/><rect x="8.5" y="18" width="7" height="2" rx=".8" fill="#f4c03e"/><path d="M12 20v3" stroke="#f4c03e" stroke-width="1.6"/></svg>`,
  valentin: `<svg viewBox="0 0 24 24"><path d="M12 21C5 16 2 12.5 2 8.6 2 5.6 4.3 3.5 7 3.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 2.7 0 5 2.1 5 5.1 0 3.9-3 7.4-10 12.4z" fill="#e8415f"/><ellipse cx="7" cy="8" rx="2" ry="1.4" fill="#fff" opacity=".45" transform="rotate(-30 7 8)"/></svg>`,
  patrick: `<svg viewBox="0 0 24 24"><g fill="#2f9e44"><circle cx="12" cy="7" r="4.2"/><circle cx="7" cy="12.5" r="4.2"/><circle cx="17" cy="12.5" r="4.2"/></g><path d="M12 12c.5 4 2 7 4 10" stroke="#24803a" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>`,
  paques: `<svg viewBox="0 0 24 24"><path d="M12 2c4.4 0 8 6.5 8 11.5S16.4 22 12 22s-8-3.5-8-8.5S7.6 2 12 2z" fill="#9fd6f0"/><path d="M4.6 11.5l2.5-1.8 2.5 1.8 2.4-1.8 2.5 1.8 2.5-1.8 2.4 1.8" stroke="#f28aa8" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M4.3 15.5h15.4" stroke="#f7d046" stroke-width="2"/></svg>`,
  avril: `<svg viewBox="0 0 24 24"><path d="M2 12c3-5 9-6.5 14-3l5-3.5v13L16 15c-5 3.5-11 2-14-3z" fill="#5aa7e6"/><circle cx="6.5" cy="11" r="1.3" fill="#1d3a5a"/><path d="M10 9.5c1 1.5 1 3.5 0 5" stroke="#3a86c8" stroke-width="1.2" fill="none"/></svg>`,
  halloween: `<svg viewBox="0 0 24 24"><path d="M12 6.5c-.3-2 .4-3.6 2-4.5" stroke="#5a7a2a" stroke-width="1.8" fill="none" stroke-linecap="round"/><ellipse cx="8" cy="14" rx="6" ry="7" fill="#f08a24"/><ellipse cx="16" cy="14" rx="6" ry="7" fill="#f08a24"/><ellipse cx="12" cy="14" rx="4.5" ry="7.4" fill="#f59a34"/><path d="M7.5 12l2 1.5-2 .5zM16.5 12l-2 1.5 2 .5zM8 17q4 2.5 8 0" stroke="#5a2a0a" stroke-width="1.3" fill="#5a2a0a" stroke-linejoin="round"/></svg>`,
  thanksgiving: `<svg viewBox="0 0 24 24"><path d="M12 2l1.8 4 3.4-1.4-.8 4.3 4.4-.6-2.6 3.6 3 1.6-4.4 1.8.8 2.6-4.1-1.2L12 22l-1.5-5.3-4.1 1.2.8-2.6-4.4-1.8 3-1.6-2.6-3.6 4.4.6-.8-4.3 3.4 1.4z" fill="#d9662a"/><path d="M12 9v13" stroke="#9a3f14" stroke-width="1.3"/></svg>`,
};
const feteIcon = (k, cls = "") => `<span class="sz-ico fete-ico ${cls}" title="${FETES[k].name} : en vente ${feteRange(k)}">${FETE_ICON[k] || ""}</span>`;
// Badge de fête sur une vignette : en couleur pendant la fête, grisé le reste de l'année.
const feteBadge = k => feteIcon(k, "sz-badge fete-badge" + (feteShop(k) ? "" : " off"));

// Embêtements (64×64), posés sur les bacs.
const FETE_PEST_SVG = {
  hongbao: `<svg viewBox="0 0 64 64"><rect x="14" y="10" width="36" height="48" rx="4" fill="#e2392f" transform="rotate(-8 32 34)"/><path d="M15 18l17 12 17-14" fill="#c62a22" transform="rotate(-8 32 34)"/><circle cx="32" cy="34" r="7" fill="#f4c03e" transform="rotate(-8 32 34)"/><path d="M29 31h6M32 31v7M29 35h6" stroke="#c62a22" stroke-width="1.6" transform="rotate(-8 32 34)"/></svg>`,
  letter: `<svg viewBox="0 0 64 64"><g transform="rotate(-10 32 34)"><rect x="8" y="16" width="48" height="34" rx="3" fill="#fff6ee" stroke="#e8b8c4" stroke-width="1.5"/><path d="M8 18l24 18 24-18" fill="none" stroke="#e8b8c4" stroke-width="1.8"/><path d="M32 44c-5-3.5-7-6-7-8.6 0-2 1.6-3.4 3.4-3.4 1.5 0 2.7.8 3.6 2.1.9-1.3 2.1-2.1 3.6-2.1 1.8 0 3.4 1.4 3.4 3.4 0 2.6-2 5.1-7 8.6z" fill="#e2394f"/></g></svg>`,
  pot: `<svg viewBox="0 0 64 64"><g fill="#f7d046" stroke="#c9901a" stroke-width="1.2"><circle cx="22" cy="20" r="6"/><circle cx="33" cy="15" r="6"/><circle cx="43" cy="21" r="6"/></g><path d="M12 28h40l-3 6c3 4 4 9 2 14-3 7-10 10-19 10s-16-3-19-10c-2-5-1-10 2-14z" fill="#2b2b2b"/><rect x="10" y="25" width="44" height="6" rx="3" fill="#3d3d3d"/><path d="M18 40c2-3 4-4 6-4" stroke="#5a5a5a" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>`,
  egg: `<svg viewBox="0 0 64 64"><path d="M32 6c11 0 20 17 20 30S43 58 32 58 12 49 12 36 21 6 32 6z" fill="#7a4524"/><path d="M13 32l6-4 6 4 7-4 7 4 6-4 6 4" stroke="#f28aa8" stroke-width="3" fill="none" stroke-linejoin="round"/><path d="M12.5 40h39" stroke="#9fd6f0" stroke-width="3"/><path d="M32 40l-4 8h8z" fill="#f7d046"/><ellipse cx="24" cy="20" rx="4" ry="6" fill="#fff" opacity=".22" transform="rotate(20 24 20)"/></svg>`,
  fish: `<svg viewBox="0 0 64 64"><g transform="rotate(-12 32 32)"><path d="M6 32c8-12 26-15 38-6l12-8v28l-12-8C32 47 14 44 6 32z" fill="#ff9a4a" stroke="#e06a1a" stroke-width="1.5"/><circle cx="16" cy="30" r="2.6" fill="#3a2a22"/><path d="M26 24c3 5 3 11 0 16M33 25c2 4 2 10 0 14" stroke="#e06a1a" stroke-width="1.6" fill="none"/><rect x="38" y="14" width="10" height="5" rx="1" fill="#f7e9b0" opacity=".9" transform="rotate(30 43 16)"/></g></svg>`,
  web: `<svg viewBox="0 0 64 64"><g stroke="#f2f2f2" stroke-width="1.5" fill="none" opacity=".95">${[0, 45, 90, 135].map(a => `<line x1="32" y1="4" x2="32" y2="60" transform="rotate(${a} 32 32)"/>`).join("")}
    ${[8, 15, 22].map(r => `<path d="${[...Array(9)].map((_, i) => { const a = i * Math.PI / 4, x = (32 + r * Math.cos(a)).toFixed(1), y = (32 + r * Math.sin(a)).toFixed(1); return (i ? "L" : "M") + x + " " + y; }).join("")}"/>`).join("")}</g>
    <path d="M44 4v12" stroke="#ddd" stroke-width="1"/><circle cx="44" cy="19" r="4" fill="#2a2434"/><g stroke="#2a2434" stroke-width="1.3"><path d="M40 17l-4-2M40 20l-4 1M48 17l4-2M48 20l4 1"/></g></svg>`,
};
// Visiteurs (64×64), qui traversent l'écran.
const FETE_VISITOR_SVG = {
  dragon: `<svg viewBox="0 0 64 64"><path d="M50 30c4-6 10-6 12-2-3 0-5 2-6 5" fill="#f4c03e"/><path d="M10 34c6-8 10 2 16-6s10 2 16-6 10 4 10 10-6 6-10 2-10 6-16 0-10 6-16 0z" fill="#e2392f"/><path d="M10 34c6-8 10 2 16-6s10 2 16-6" stroke="#f4c03e" stroke-width="2" fill="none"/><circle cx="50" cy="26" r="7" fill="#e2392f"/><circle cx="52" cy="24.5" r="1.8" fill="#fff"/><circle cx="52.4" cy="24.5" r=".9" fill="#2b2b2b"/><path d="M46 20l-2-6 5 4M52 19l2-6 1 6" fill="#f4c03e"/><path d="M56 30c3 1 5 3 6 6" stroke="#f4c03e" stroke-width="1.5" fill="none"/></svg>`,
  cupid: `<svg viewBox="0 0 64 64"><path d="M24 30C12 24 4 26 2 32c6 0 12 2 18 6z" fill="#fff" stroke="#f2b8c6" stroke-width="1.4"/><path d="M40 30c12-6 20-4 22 2-6 0-12 2-18 6z" fill="#fff" stroke="#f2b8c6" stroke-width="1.4"/><path d="M32 56C20 48 14 41 14 33c0-5 4-9 9-9 3.6 0 6.6 2 9 5 2.4-3 5.4-5 9-5 5 0 9 4 9 9 0 8-6 15-18 23z" fill="#e8415f"/><ellipse cx="23" cy="32" rx="4" ry="2.6" fill="#fff" opacity=".45" transform="rotate(-30 23 32)"/></svg>`,
  leprechaun: `<svg viewBox="0 0 64 64"><rect x="18" y="4" width="28" height="18" rx="2" fill="#2f8a3e"/><rect x="10" y="20" width="44" height="5" rx="2.5" fill="#24703a"/><rect x="18" y="15" width="28" height="4" fill="#2b2b2b"/><rect x="29" y="14" width="6" height="6" rx="1" fill="#f4c03e"/><circle cx="32" cy="36" r="12" fill="#f6cfa8"/><path d="M20 38c2 12 22 12 24 0-4 4-20 4-24 0z" fill="#e86a2a"/><circle cx="27.5" cy="34" r="1.8" fill="#3a2a22"/><circle cx="36.5" cy="34" r="1.8" fill="#3a2a22"/><path d="M28 40q4 2.5 8 0" stroke="#3a2a22" stroke-width="1.6" fill="none" stroke-linecap="round"/><rect x="22" y="50" width="20" height="10" rx="4" fill="#2f8a3e"/></svg>`,
  bell: `<svg viewBox="0 0 64 64"><path d="M22 26C10 20 3 22 2 28c6 0 11 2 16 5z" fill="#fff" stroke="#cfd8e0" stroke-width="1.4"/><path d="M42 26c12-6 19-4 20 2-6 0-11 2-16 5z" fill="#fff" stroke="#cfd8e0" stroke-width="1.4"/><path d="M32 10c-9 0-12 8-12 16 0 9-3 14-7 17h38c-4-3-7-8-7-17 0-8-3-16-12-16z" fill="#f4c03e" stroke="#c9901a" stroke-width="1.4"/><circle cx="32" cy="47" r="4" fill="#c9901a"/><path d="M28 9q4-5 8 0" stroke="#e2473b" stroke-width="3" fill="none"/><path d="M14 43h36" stroke="#c9901a" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="26" cy="22" rx="2" ry="5" fill="#fff" opacity=".4"/></svg>`,
  flyfish: `<svg viewBox="0 0 64 64"><path d="M24 26c-4-10 6-18 14-16-4 4-6 10-4 14z" fill="#bfe6ff" stroke="#6bb6e6" stroke-width="1.2"/><path d="M4 34c8-11 26-14 38-6l12-8v26l-12-8C30 46 12 45 4 34z" fill="#ffb347" stroke="#e8842a" stroke-width="1.5"/><circle cx="13" cy="32" r="2.4" fill="#3a2a22"/><path d="M22 27c3 5 3 10 0 14M30 27c2 4 2 10 0 13" stroke="#e8842a" stroke-width="1.5" fill="none"/></svg>`,
  bat: `<svg viewBox="0 0 64 64"><path d="M32 26c-6-8-16-12-30-8 6 2 9 6 9 10 4-2 8-1 10 3 3-3 7-4 11-1z" fill="#3a3348"/><path d="M32 26c6-8 16-12 30-8-6 2-9 6-9 10-4-2-8-1-10 3-3-3-7-4-11-1z" fill="#3a3348"/><ellipse cx="32" cy="33" rx="8" ry="9" fill="#4a4458"/><path d="M26 26l-2-7 5 4M38 26l2-7-5 4" fill="#4a4458"/><circle cx="29" cy="31" r="1.8" fill="#ffd84a"/><circle cx="35" cy="31" r="1.8" fill="#ffd84a"/><path d="M30 37l1 2 1-2 1 2 1-2" stroke="#fff" stroke-width="1" fill="none"/></svg>`,
};

// Motif de la guirlande (un par feston), centré en (x, 14).
const FETE_GARLAND = {
  nouvel_an: { wire: "#c9901a", bead: (x, i) => `<g class="gl-b fl-swing" style="--d:${(i % 3) * .5}s"><path d="M${x} 6v2" stroke="#c9901a" stroke-width="1.2"/><rect x="${x - 3}" y="7.5" width="6" height="1.6" rx=".6" fill="#f4c03e"/><ellipse cx="${x}" cy="13.5" rx="5.4" ry="4.6" fill="#e2392f"/><rect x="${x - 3}" y="17.6" width="6" height="1.6" rx=".6" fill="#f4c03e"/><path d="M${x} 19v3" stroke="#f4c03e" stroke-width="1.4"/></g>` },
  valentin: { wire: "#f28aa8", bead: (x, i) => `<path class="gl-b" style="--d:${(i % 4) * .4}s;color:${["#e8415f", "#f28aa8", "#d92b4b", "#ff9fc0"][i % 4]}" d="M${x} 20c-4.2-3-6.2-5.2-6.2-7.6 0-1.8 1.4-3.1 3.1-3.1 1.3 0 2.3.7 3.1 1.8.8-1.1 1.8-1.8 3.1-1.8 1.7 0 3.1 1.3 3.1 3.1 0 2.4-2 4.6-6.2 7.6z" fill="currentColor"/>` },
  patrick: { wire: "#24803a", bead: (x, i) => i % 2 ? `<g class="gl-b" style="--d:${(i % 4) * .4}s;color:#f4c03e"><circle cx="${x}" cy="14" r="4.2" fill="currentColor" stroke="#c9901a" stroke-width="1"/><path d="M${x - 1.4} 14h2.8" stroke="#c9901a" stroke-width="1"/></g>`
    : `<g fill="#2f9e44"><circle cx="${x}" cy="10.6" r="2.8"/><circle cx="${x - 3}" cy="14.4" r="2.8"/><circle cx="${x + 3}" cy="14.4" r="2.8"/><path d="M${x} 15c.4 2.4 1.2 4 2.4 5.4" stroke="#24803a" stroke-width="1.2" fill="none"/></g>` },
  paques: { wire: "#9be36a", bead: (x, i) => { const c = [["#9fd6f0", "#f28aa8"], ["#f7d046", "#9be36a"], ["#f2b8c6", "#9fd6f0"], ["#c9a5ff", "#f7d046"]][i % 4];
    return `<g><path d="M${x} 8c2.8 0 5 4 5 7.2S${x + 2.8} 21 ${x} 21s-5-2.6-5-5.8S${x - 2.8} 8 ${x} 8z" fill="${c[0]}"/><path d="M${x - 4.8} 14.4h9.6" stroke="${c[1]}" stroke-width="1.8"/></g>`; } },
  avril: { wire: "#7fbde8", bead: (x, i) => `<g class="fl-swing" style="--d:${(i % 3) * .5}s"><path d="M${x - 6} 14c2-3.4 6.4-4.2 9.4-1.8l3-2.2v8l-3-2.2c-3 2.4-7.4 1.6-9.4-1.8z" fill="${["#ff9a4a", "#5aa7e6", "#f7d046", "#f28aa8"][i % 4]}"/><circle cx="${x - 3.4}" cy="13.4" r=".9" fill="#3a2a22"/></g>` },
  halloween: { wire: "#5a4a6a", bead: (x, i) => i % 2 ? `<path d="M${x} 12c-1.8-2.4-4.6-3.6-8.6-2.4 1.8.6 2.6 1.8 2.6 3 1.2-.6 2.4-.3 3 .9.9-.9 2-1.2 3-.3zM${x} 12c1.8-2.4 4.6-3.6 8.6-2.4-1.8.6-2.6 1.8-2.6 3-1.2-.6-2.4-.3-3 .9-.9-.9-2-1.2-3-.3z" fill="#3a3348"/>`
    : `<g class="gl-b" style="--d:${(i % 4) * .4}s;color:#ffb347"><ellipse cx="${x - 2}" cy="15" rx="3.4" ry="4" fill="#f08a24"/><ellipse cx="${x + 2}" cy="15" rx="3.4" ry="4" fill="#f08a24"/><ellipse cx="${x}" cy="15" rx="2.4" ry="4.2" fill="#f59a34"/><path d="M${x - 2} 14l1 .8-1 .3zM${x + 2} 14l-1 .8 1 .3zM${x - 1.6} 16.8q1.6 1 3.2 0" stroke="#5a2a0a" stroke-width=".8" fill="#5a2a0a"/><path d="M${x} 11c0-1 .3-1.8 1-2.3" stroke="#5a7a2a" stroke-width="1.2"/></g>` },
};
function drawFeteGarlands() {
  for (const el of document.querySelectorAll(".fete-garland")) {
    const k = el.dataset.fete, G = FETE_GARLAND[k]; if (!G) continue;
    const W = Math.round(el.clientWidth); if (!W || el.dataset.w === W + k) continue;
    el.dataset.w = W + k;
    const n = Math.max(3, Math.round(W / 38)), w = W / n;
    let wire = "", beads = "";
    for (let i = 0; i < n; i++) {
      const x0 = i * w, x1 = (i + 1) * w, xm = (i + .5) * w;
      wire += `M${x0.toFixed(1)} 2Q${xm.toFixed(1)} 16 ${x1.toFixed(1)} 2`;
      beads += G.bead(+xm.toFixed(1), i);
    }
    el.innerHTML = `<svg width="${W}" height="22" viewBox="0 0 ${W} 22"><path d="${wire}" fill="none" stroke="${G.wire}" stroke-width="2.2" stroke-linecap="round"/>${beads}</svg>`;
  }
}

// Appelé à chaque rendu (après noelApply) : classes sur la page, guirlande, icône de l'onglet Jardin.
let feteTabSvg = null, feteTabKey = null;
function feteApply() {
  const k = feteTheme();
  for (const c of [...document.body.classList]) if (c.startsWith("fete-") && c !== "fete-" + k) document.body.classList.remove(c);
  document.body.classList.toggle("fete", !!k); if (k) document.body.classList.add("fete-" + k);
  const top = document.querySelector(".top"), g = top?.querySelector(".fete-garland");
  if (k && top && (!g || g.dataset.fete !== k)) { g?.remove(); top.insertAdjacentHTML("afterbegin", `<div class="fete-garland" data-fete="${k}" aria-hidden="true"></div>`); drawFeteGarlands(); }
  else if (!k) g?.remove();
  // Onglet Jardin : sapin à Noël, icône de la fête sinon (l'icône d'origine est gardée pour la remettre ensuite).
  const want = typeof noelOn === "function" && noelOn() ? "noel" : k;
  if (want === feteTabKey) return;
  const svg = document.querySelector('.tabs [data-arg="garden"] svg'); if (!svg) return;
  if (feteTabSvg === null) feteTabSvg = svg.outerHTML;
  svg.outerHTML = want ? FETE_ICON[want].replace("<svg ", `<svg aria-hidden="true" class="fete-tab" `) : feteTabSvg;
  feteTabKey = want;
}
const feteSettingHTML = () => { const k = feteThemeDate(); return k ? `<div class="set-row"><span>Décorations ${FETES[k].of}</span><button class="switch" role="switch" data-act="toggleFete" aria-checked="${S.settings.fete !== false}" aria-label="Décorations ${FETES[k].of}"></button></div>` : ""; };
const FETE_ACTS = {
  toggleFete() { S.settings.fete = S.settings.fete === false; save(); render(true); },
};
