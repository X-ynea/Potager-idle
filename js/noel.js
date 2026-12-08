"use strict";
/* ---------------- Thème de Noël (4.2.1) : du 20 décembre au 1er janvier ----------------
   Sans toucher aux saisons (bonus, plantes, voisins de saison restent ceux de la saison en cours) :
   des cadeaux à la place des nuisibles, des lutins ailés à la place des visiteurs (ils comptent pour les mêmes succès),
   le renne et le père Noël au village, un bonnet sur la photo de profil, un sapin pour l'onglet Jardin et une guirlande
   en haut. Un réglage permet de couper le thème. La date vient de gameDate() (js/avent.js) : modifiable en version de test. */
const noelDate = () => { const d = gameDate(); return d.getMonth() === 11 && d.getDate() >= 20 || d.getMonth() === 0 && d.getDate() === 1; };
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
