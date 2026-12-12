"use strict";
/* ---------------- Thème de Noël (4.2.1) : du 1er décembre au 1er janvier ----------------
   Sans toucher aux saisons (bonus, plantes, voisins de saison restent ceux de la saison en cours) :
   des cadeaux à la place des nuisibles, des lutins ailés à la place des visiteurs (ils comptent pour les mêmes succès),
   le renne et le père Noël au village, un bonnet sur la photo de profil, un sapin pour l'onglet Jardin et une guirlande
   en haut. Un réglage permet de couper le thème. La date vient de gameDate() (js/avent.js) : modifiable en version de test. */
const noelDate = () => { const d = gameDate(); return d.getMonth() === 11 || d.getMonth() === 0 && d.getDate() === 1; };
// Plantes et recettes de Noël : en vente du 25 décembre au 1er janvier (même si le thème est coupé).
const xmasShop = () => { const d = gameDate(); return d.getMonth() === 11 && d.getDate() >= 25 || d.getMonth() === 0 && d.getDate() === 1; };
const noelOn = () => noelDate() && typeof S === "object" && S && S.settings?.noel !== false;

// Remplace le nuisible de la saison : il se retire pareil et compte pour les mêmes succès et objectifs.
const NOEL_PEST = { key: "gift", one: "Un cadeau", name: "cadeau", remove: "Déballer les cadeaux", act: "Cadeau déballé",
  quest: n => `Déballer ${n} cadeaux`, notif: ["Un cadeau !", "Un paquet est tombé sur une plante. Viens le déballer."],
  tip: "Un paquet cadeau est tombé sur une de tes plantes ! Touche le bac pour le déballer, sinon elle arrête de pousser." };
// Remplace le visiteur de la saison ; attraper un lutin compte comme le visiteur de la saison (carnet d'observation).
const NOEL_VISITOR = () => ({ key: "elf", name: "lutin", plural: "lutins", label: "Attraper le lutin", count: SEASONS[season()].visitor.key });

const SAPIN_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l5 6.5h-2.6l4.4 5.5h-2.8l4.5 5H3.5L8 14H5.2l4.4-5.5H7z" fill="currentColor"/><rect x="10.6" y="19" width="2.8" height="3" rx=".6" fill="currentColor"/></svg>`;
let noelTabSvg = null;
// Appelé à chaque rendu : classe « noel » sur la page, et sapin à la place de la pousse dans l'onglet Jardin.
function noelApply() {
  const on = noelOn();
  if (typeof updateBrand === "function") updateBrand(); // accessoire sur la photo (il change aussi tous les 3 jours en aléatoire)
  if (document.body.classList.contains("noel") === on && (noelTabSvg !== null) === on) return;
  document.body.classList.toggle("noel", on);
  const top = document.querySelector(".top"), g = top?.querySelector(".noel-garland");
  if (on && top && !g) top.insertAdjacentHTML("afterbegin", `<div class="noel-garland" aria-hidden="true"></div>`); else if (!on) g?.remove();
  const svg = document.querySelector('.tabs [data-arg="garden"] svg'); if (!svg) return;
  if (on && noelTabSvg === null) { noelTabSvg = svg.outerHTML; svg.outerHTML = SAPIN_SVG; }
  else if (!on && noelTabSvg !== null) { svg.outerHTML = noelTabSvg; noelTabSvg = null; }
}
const noelSettingHTML = () => noelDate() ? `<div class="set-row"><span>Décorations de Noël</span><button class="switch" role="switch" data-act="toggleNoel" aria-checked="${S.settings.noel !== false}" aria-label="Décorations de Noël"></button></div>` : "";
const NOEL_ACTS = {
  toggleNoel() { S.settings.noel = S.settings.noel === false; save(); render(true); },
};

/* ---------------- Accessoires de tête (4.2.2) ----------------
   Pendant la période de Noël, un accessoire sur la photo de profil, visible aussi par les amis.
   profile().hat : absent = un accessoire tiré au hasard pour la période (tant qu'on n'a pas choisi),
   "rnd" = aléatoire qui change tous les 3 jours, "none" = rien, sinon la clé choisie.
   Il voyage avec la photo publique, ajouté en fin d'adresse (#h=<clé>) : les anciennes versions l'ignorent. */
const NOEL_HATS = [
  ["bonnet", "Bonnet"], ["renne", "Bois de renne"], ["sapin", "Serre-tête sapin"], ["lutin", "Bonnet de lutin"],
  ["houx", "Couronne de houx"], ["etoile", "Étoile"],
];
const HAT_KEYS = NOEL_HATS.map(h => h[0]);
const hatSrc = k => `assets/img/interface/hat-${k}.webp`;
function myHat() {
  if (!noelOn()) return null;
  const P = profile(), y = avYear();
  if (P.hat === "none") return null;
  if (HAT_KEYS.includes(P.hat)) return P.hat;
  if (typeof P.hatSeed !== "number") P.hatSeed = Math.floor(Math.random() * 1e6);
  if (P.hat === "rnd") return HAT_KEYS[(Math.floor(dayNum(gameDate()) / 3) * 7919 + P.hatSeed) % HAT_KEYS.length];
  return HAT_KEYS[(P.hatSeed + y) % HAT_KEYS.length];
}
// Accessoire posé sur un avatar (le parent doit le laisser dépasser : voir .has-hat dans le CSS).
const hatHTML = k => k && HAT_KEYS.includes(k) && noelOn() ? `<i class="av-hat hat-${k}" style="background-image:url('${hatSrc(k)}')" aria-hidden="true"></i>` : "";
// Ami sans accessoire (ancienne version, ou profil pas encore mis à jour) : un accessoire au hasard, fixe pour sa photo
// et qui change tous les 3 jours. Ceux qui ont choisi « Aucun » ne l'envoient pas : ils en ont un aussi, tant pis, c'est Noël.
const friendHat = a => { let h = 7; for (const c of String(a || "leaf").slice(-40)) h = (h * 31 + c.charCodeAt(0)) % 1e6; return HAT_KEYS[(h + Math.floor(dayNum(gameDate()) / 3)) % HAT_KEYS.length]; };
const hatOf = a => { const m = /#h=([a-z]+)$/.exec(a || ""); return m ? m[1] : null; };
const myAvatarHTML = () => `<img src="${esc(avatarSrc())}" alt="">${hatHTML(myHat())}`;
function noelHatPickerHTML() {
  if (!noelOn()) return "";
  const P = profile(), cur = P.hat === "none" || P.hat === "rnd" || HAT_KEYS.includes(P.hat) ? P.hat : null;
  const opt = (k, label, inner) => `<button class="pf-opt hat-opt${cur === k ? " sel" : ""}" data-act="setHat" data-arg="${k}">${inner}<small>${label}</small></button>`;
  return `<div class="set-group"><h3>Accessoire de Noël</h3><p class="muted small" style="margin:0 0 8px">Tes amis le voient aussi, jusqu’au 1<sup>er</sup> janvier.</p>
    <div class="pf-grid">${opt("rnd", "Aléatoire", `<span class="hat-ico rnd">?</span>`)}
      ${NOEL_HATS.map(([k, n]) => opt(k, n, `<span class="hat-ico"><img src="${hatSrc(k)}" alt=""></span>`)).join("")}
      ${opt("none", "Aucun", `<span class="hat-ico none">–</span>`)}</div>
    ${cur === "rnd" ? `<p class="muted small" style="margin:8px 0 0">Un accessoire différent tous les 3 jours.</p>` : !cur ? `<p class="muted small" style="margin:8px 0 0">Pour l’instant, un accessoire tiré au hasard pour toute la période. Choisis-en un, ou « Aléatoire » pour en changer tous les 3 jours.</p>` : ""}</div>`;
}
Object.assign(NOEL_ACTS, {
  setHat(k) { profile().hat = k; SFX.play("click"); commit(); updateBrand(); profileChanged(); },
});
