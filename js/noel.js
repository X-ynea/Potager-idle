"use strict";
/* ---------------- Thème de Noël (4.2.1) : du 1er décembre au 1er janvier ----------------
   Sans toucher aux saisons (bonus, plantes, voisins de saison restent ceux de la saison en cours) :
   des cadeaux à la place des nuisibles, des lutins ailés à la place des visiteurs (ils comptent pour les mêmes succès),
   le renne et le père Noël au village, un bonnet sur la photo de profil, un sapin pour l'onglet Jardin et une guirlande
   en haut. Un réglage permet de couper le thème. La date vient de gameDate() (js/avent.js) : modifiable en version de test. */
const noelDate = () => { const d = gameDate(); return d.getMonth() === 11 || d.getMonth() === 0 && d.getDate() === 1; };
// Plantes et recettes de Noël : en vente du 25 décembre au 1er janvier (même si le thème est coupé).
const xmasShop = () => feteShop("noel"); // (js/fetes.js)
const noelOn = () => noelDate() && typeof S === "object" && S && S.settings?.noel !== false;

// Remplace le nuisible de la saison : il se retire pareil et compte pour les mêmes succès et objectifs.
const NOEL_PEST = { key: "gift", one: "Un cadeau", name: "cadeau", remove: "Déballer les cadeaux", act: "Cadeau déballé",
  quest: n => `Déballer ${n} cadeaux`, notif: ["Un cadeau !", "Un paquet est tombé sur une plante. Viens le déballer."],
  tip: "Un paquet cadeau est tombé sur une de tes plantes ! Touche le bac pour le déballer, sinon elle arrête de pousser." };
// Remplace le visiteur de la saison ; attraper un lutin compte comme le visiteur de la saison (carnet d'observation).
const NOEL_VISITOR = () => ({ key: "elf", name: "lutin", plural: "lutins", label: "Attraper le lutin", count: SEASONS[season()].visitor.key });

// Appelé à chaque rendu : classe « noel » sur la page et guirlande en haut (le sapin de l'onglet Jardin : feteApply, js/fetes.js).
function noelApply() {
  const on = noelOn();
  if (typeof updateBrand === "function") updateBrand(); // accessoire sur la photo (il change aussi tous les 3 jours en aléatoire)
  if (document.body.classList.contains("noel") === on) return;
  document.body.classList.toggle("noel", on);
  const top = document.querySelector(".top"), g = top?.querySelector(".noel-garland");
  if (on && top && !g) top.insertAdjacentHTML("afterbegin", `<div class="noel-garland" aria-hidden="true"></div>`); else if (!on) g?.remove();
}
const noelSettingHTML = () => noelDate() ? `<div class="set-row"><span>Décorations de Noël</span><button class="switch" role="switch" data-act="toggleNoel" aria-checked="${S.settings.noel !== false}" aria-label="Décorations de Noël"></button></div>` : "";
const NOEL_ACTS = {
  toggleNoel() { S.settings.noel = S.settings.noel === false; save(); render(true); },
};

/* ---------------- Accessoires de tête (4.2.2, gardés toute l'année depuis 4.4.4) ----------------
   Un accessoire sur la photo de profil, visible aussi par les amis. Chaque accessoire appartient à une fête :
   il se débloque la première fois que cette fête passe, puis reste disponible toute l'année.
   profile().hat : absent = rien (sauf pendant Noël : un accessoire de Noël tiré au hasard, tant qu'on n'a pas choisi),
   "rnd" = aléatoire parmi les accessoires débloqués, qui change tous les 3 jours, "none" = rien, sinon la clé choisie.
   Il voyage avec la photo publique, ajouté en fin d'adresse (#h=<clé>) : les anciennes versions l'ignorent.
   Pour ajouter un accessoire : une ligne ici, l'image assets/img/interface/hat-<clé>.webp et sa place dans le CSS (.hat-<clé>). */
const HATS = [
  ["bonnet", "Bonnet", "noel"], ["renne", "Bois de renne", "noel"], ["sapin", "Serre-tête sapin", "noel"], ["lutin", "Bonnet de lutin", "noel"],
  ["houx", "Couronne de houx", "noel"], ["etoile", "Étoile", "noel"],
  // 4.4.6 : les autres fêtes
  ["couronne", "Couronne des rois", "rois"], ["toque", "Toque à crêpe", "chandeleur"], ["lanternes", "Serre-tête lanternes", "nouvel_an"],
  ["dragon", "Cornes de dragon", "nouvel_an"], ["coeurs", "Serre-tête cœurs", "valentin"], ["roses", "Couronne de roses", "valentin"],
  ["farfadet", "Chapeau de farfadet", "patrick"], ["trefles", "Serre-tête trèfles", "patrick"], ["lapin", "Oreilles de lapin", "paques"],
  ["coquille", "Poussin dans sa coquille", "paques"], ["poisson", "Poisson d’avril", "avril"], ["helice", "Casquette à hélice", "avril"],
  ["sorciere", "Chapeau de sorcière", "halloween"], ["citrouille", "Chapeau citrouille", "halloween"], ["feuilles", "Couronne de feuilles", "thanksgiving"],
];
const NOEL_HATS = HATS.filter(h => h[2] === "noel");
const HAT_KEYS = HATS.map(h => h[0]);
const hatSrc = k => `assets/img/interface/hat-${k}.webp`;
const hatsOpen = () => HATS.filter(h => typeof feteSeen === "function" ? feteSeen(h[2]) : h[2] === "noel" && noelDate()).map(h => h[0]);
function myHat() {
  const P = profile(), open = hatsOpen();
  if (P.hat === "none" || !open.length) return null;
  if (open.includes(P.hat)) return P.hat;
  if (typeof P.hatSeed !== "number") P.hatSeed = Math.floor(Math.random() * 1e6);
  if (P.hat === "rnd") return open[(Math.floor(dayNum(gameDate()) / 3) * 7919 + P.hatSeed) % open.length];
  if (!noelOn()) return null; // pas encore choisi : un accessoire de Noël au hasard, seulement pendant Noël
  const nk = NOEL_HATS.map(h => h[0]); return nk[(P.hatSeed + avYear()) % nk.length];
}
// Accessoire posé sur un avatar (le parent doit le laisser dépasser : voir .has-hat dans le CSS).
const hatHTML = k => k && HAT_KEYS.includes(k) ? `<i class="av-hat hat-${k}" style="background-image:url('${hatSrc(k)}')" aria-hidden="true"></i>` : "";
// Ami sans accessoire (ancienne version, ou profil pas encore mis à jour) : pendant Noël seulement, un accessoire de Noël
// au hasard, fixe pour sa photo et qui change tous les 3 jours.
const friendHat = a => { if (!noelOn()) return null; let h = 7; for (const c of String(a || "leaf").slice(-40)) h = (h * 31 + c.charCodeAt(0)) % 1e6; return NOEL_HATS[(h + Math.floor(dayNum(gameDate()) / 3)) % NOEL_HATS.length][0]; };
const hatOf = a => { const m = /#h=([a-z_]+)$/.exec(a || ""); return m ? m[1] : null; };
const myAvatarHTML = () => `<img src="${esc(avatarSrc())}" alt="">${hatHTML(myHat())}`;
function noelHatPickerHTML() {
  const open = hatsOpen(); if (!open.length) return "";
  const P = profile(), cur = P.hat === "none" || P.hat === "rnd" || open.includes(P.hat) ? P.hat : null;
  const opt = (k, label, inner) => `<button class="pf-opt hat-opt${cur === k ? " sel" : ""}" data-act="setHat" data-arg="${k}">${inner}<small>${label}</small></button>`;
  return `<div class="set-group"><h3>Accessoire</h3><p class="muted small" style="margin:0 0 8px">Tes amis le voient aussi. Chaque fête qui passe en débloque de nouveaux.</p>
    <div class="pf-grid">${opt("rnd", "Aléatoire", `<span class="hat-ico rnd">?</span>`)}
      ${HATS.filter(h => open.includes(h[0])).map(([k, n]) => opt(k, n, `<span class="hat-ico"><img src="${hatSrc(k)}" alt=""></span>`)).join("")}
      ${opt("none", "Aucun", `<span class="hat-ico none">–</span>`)}</div>
    ${cur === "rnd" ? `<p class="muted small" style="margin:8px 0 0">Un accessoire différent tous les 3 jours.</p>` : !cur && noelOn() ? `<p class="muted small" style="margin:8px 0 0">Pour l’instant, un accessoire de Noël tiré au hasard. Choisis-en un pour le garder toute l’année.</p>` : ""}</div>`;
}
Object.assign(NOEL_ACTS, {
  setHat(k) { profile().hat = k; SFX.play("click"); commit(); updateBrand(); profileChanged(); },
});
