# Images des fêtes (4.4.0)

En attendant ces images, le jeu affiche les dessins vectoriels de secours (plantes, sachets, plats, embêtements, visiteurs, voisins).
Toutes les images : **320×320, webp, fond transparent**, dans le style des autres (aquarelle douce, contours nets, couleurs gaies).
Dépose les images brutes dans `assets/raw/` avec ces noms ; une fois traitées (tools/process_images.py), penser à `assets/img/manifest.js`.

## Plantes (assets/img/plantes/)

Pour chaque plante, 6 images, comme la cannelle et la pomme : `<clé>-seeds` (sachet de graines), `<clé>-grain` (graine en terre),
`<clé>-sprout` (pousse), `<clé>-young` (jeune plant), `<clé>-3` (plante mûre dans le bac), `<clé>-crop` (la récolte seule).

Tout est fait (planches dans assets/raw/fetes/) ; seuls les voisins de fête gardent leur dessin simple.

| Clé | Plante | Idée pour la plante mûre / la récolte |
|---|---|---|
| `rose` | Rose (Saint-Valentin) | rosier aux roses rouge velours / un bouquet de trois roses |
| `cacao` | Cacao (Saint-Valentin) | petit cacaoyer aux cabosses dorées et rouges / une cabosse ouverte avec ses fèves |
| `pak_choi` | Pak-choï (Nouvel An chinois) | touffe de pak-choï, côtes blanches et feuilles vert tendre / deux pak-choïs |
| `mandarine` | Mandarine (Nouvel An chinois) | petit mandarinier couvert de fruits / trois mandarines avec feuilles |
| `trefle` | Trèfle (Saint-Patrick) | tapis de trèfles avec un trèfle à quatre feuilles / un bouquet de trèfles |
| `houblon` | Houblon (Saint-Patrick) | liane de houblon sur un tuteur, cônes vert pâle / une grappe de cônes |
| `vanille` | Vanille (Pâques) | orchidée vanillier grimpante, fleurs crème / trois gousses de vanille brunes |
| `rhubarbe` | Rhubarbe (Pâques) | grandes feuilles et tiges roses / une botte de tiges roses |
| `ail` | Ail (Halloween) | touffe de tiges d'ail / deux têtes d'ail blanches |
| `physalis` | Physalis (Halloween) | plant aux lanternes de papier orange / trois physalis, lanternes ouvertes |
| `rose_minuit` | Rose de minuit (hybride) | rosier aux roses bleu nuit et reflets violets / bouquet bleu nuit |
| `mandarine_feu` | Mandarine de feu (hybride) | mandarinier aux fruits rouge flamme / trois mandarines rouge vif |
| `rhubarbe_pastel` | Rhubarbe pastel (hybride) | tiges rose tendre, lilas et jaune pâle / botte de tiges pastel |
| `potiron_fantome` | Potiron fantôme (hybride) | gros potiron tout blanc / un potiron blanc |

## Plats (assets/img/plats/)

| Fichier | Plat |
|---|---|
| `dish-galette.webp` | Galette des rois dorée, une couronne en papier posée à côté |
| `dish-crepes.webp` | Pile de crêpes fines nappées de miel |
| `dish-raviolis.webp` | Raviolis chinois (jiaozi) dans un panier vapeur en bambou |
| `dish-tangyuan.webp` | Bol de petites boules blanches dans un sirop orangé, quartiers de mandarine |
| `dish-coeur_fondant.webp` | Petit gâteau au chocolat en forme de cœur, cœur coulant |
| `dish-macarons_rose.webp` | Macarons roses garnis de chocolat, pétales de rose |
| `dish-colcannon.webp` | Bol de purée verte et jaune parsemée de trèfle |
| `dish-biere.webp` | Chope de bière ambrée mousseuse, un trèfle dessiné dessus |
| `dish-brioche_paques.webp` | Brioche tressée avec des œufs colorés nichés dedans |
| `dish-crumble_rhubarbe.webp` | Crumble doré, tiges de rhubarbe roses qui dépassent |
| `dish-poisson_avril.webp` | Feuilleté doré en forme de poisson |
| `dish-soupe_sorciere.webp` | Petit chaudron de soupe verte qui bouillonne |
| `dish-tartelettes_physalis.webp` | Tartelettes aux physalis orange, lanternes de papier |
| `dish-tarte_citrouille.webp` | Tarte à la citrouille orange, une part coupée |

## Embêtements et visiteurs (assets/img/interface/)

Une fois une image ajoutée, ajouter son nom dans `SEASON_IMG` (js/seasons.js) pour qu'elle remplace le dessin.

| Fichier | Fête | Sujet |
|---|---|---|
| `ui-hongbao.webp` / `ui-dragon.webp` | Nouvel An chinois | enveloppe rouge dorée / petit dragon de papier rouge et or qui vole |
| `ui-letter.webp` / `ui-cupid.webp` | Saint-Valentin | enveloppe d'amour avec un cœur / cœur rouge avec des ailes blanches |
| `ui-pot.webp` / `ui-leprechaun.webp` | Saint-Patrick | chaudron noir plein de pièces d'or / petit farfadet en chapeau vert |
| `ui-egg.webp` / `ui-bell.webp` | Pâques | œuf en chocolat décoré / cloche dorée avec des ailes et un ruban |
| `ui-fish.webp` / `ui-flyfish.webp` | 1er avril | poisson en papier orange avec un bout de scotch / poisson avec des ailes |
| `ui-web.webp` / `ui-bat.webp` | Halloween | toile d'araignée blanche avec une petite araignée / chauve-souris mignonne |

## Voisins de fête

Céleste la Colombe (Saint-Valentin), Mei la Panda (Nouvel An chinois), Paddy le Mouton (Saint-Patrick),
Pompon le Lapin de Pâques, Zébulon le Raton (1er avril), Minuit le Chat noir (Halloween) : dessin simple pour l'instant,
comme le renne et le père Noël.
