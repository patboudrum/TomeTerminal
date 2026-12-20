# Décisions d'architecture (ADR courts)

Format : contexte → décision → conséquences. Une décision remplacée n'est pas effacée : on ajoute une nouvelle entrée.

## ADR-001 — Licence : GPL-3.0-or-later
- **Contexte** : projet open source ; le propriétaire a choisi la GPL-3.0.
- **Décision** : `GPL-3.0-or-later` (SPDX). Texte officiel de gnu.org dans `LICENSE`.
- **Conséquences** : dépendances permissives (MIT, Apache-2.0, BSD, MPL-2.0) compatibles. MuPDF (AGPL) écarté. Contenus de données
  (CC-BY, ORC…) distribués avec attribution. **À confirmer** : « or-later » (recommandation FSF) ou « only ».

## ADR-002 — Stack : Tauri 2 + SvelteKit 2 + Svelte 5 + TypeScript 5.9
- **Contexte** : rendu riche (skins CSS, éditeur Markdown, éditeur de zones PDF), poids léger, Fedora Wayland + Windows.
- **Décision** : Tauri 2 (Rust) ; frontend SvelteKit en SPA statique. Logique métier en TypeScript pur (sans Tauri) pour garder
  Electron comme repli. Validé par les spikes (`spikes/README.md`) sur Fedora KDE Wayland **et sur Windows 11 / WebView2 (2026-12-11, clavier inclus)**.
- **Pin** : SvelteKit **2.70** + adapter-static 3 + TypeScript **5.9**, car SvelteKit 3 exige TypeScript ≥ 7.1 (encore en version
  candidate) et `typescript-eslint` n'accepte pas TS ≥ 6.1. À réévaluer quand TS 7.1 sera stable.

## ADR-003 — PDF : pdf.js + pdf-lib (fork @cantoo) + fontkit 3
- **Décision** : affichage et lecture des champs AcroForm avec pdf.js (Apache-2.0) ; export avec `@cantoo/pdf-lib` (MIT) et
  `fontkit` **3.0** (la version liée à pdf-lib plante au sous-ensemble de police).
- **Export** : incruster les valeurs, puis **supprimer les widgets AcroForm** (`form.flatten()` échoue sur les champs texte enrichi).
  Le PDF source n'est jamais modifié. Le JavaScript des PDF n'est jamais exécuté (les calculs passent par nos formules).
- **Risque** : maintenance de pdf-lib ; mémoire sur gros PDF (libérer les pages hors écran).

## ADR-004 — Stockage : un SQLite par campagne
- **Décision** : un fichier SQLite par campagne (avec FTS5) + dossier de médias par campagne ; réglages globaux en JSON ; dossier de
  données configurable. Migrations versionnées.
- **Raison** : synchronisation externe (Syncthing) : limiter l'ampleur d'un conflit à une campagne ; export zip simple.

## ADR-005 — i18n : fr-CA (référence) et EN
- **Décision** : messages ICU (pluriels, dates, nombres), aucune chaîne en dur. Contenus livrés dans les deux langues. Choix de la
  bibliothèque à faire en phase 1.2 (Paraglide ou i18next), avec ADR.

## ADR-006 — Interface : direction B « Console » + emprunts
- **Décision** : base B (onglets, palette Ctrl+K, ligne de commande dans le journal, barre d'état, inspecteur) ; rail d'icônes et
  « mode table » de C (le mode table = un réglage de **densité** via tokens, pas une seconde interface) ; ornements et polices à
  empattement par skin de A. Voir `design/mockups/README.md`.

## ADR-007 — Templates de feuille PDF versionnés
- **Décision** : bibliothèque globale de templates ; une fiche référence une **version** de template et ne passe à une version
  plus récente que sur demande (avec signalement des variables supprimées ou renommées). Valeurs stockées par identifiant de
  variable, séparées du PDF.

## ADR-008 — Portail de fichiers sous Linux
- **Constat** : le sélecteur de fichiers de Tauri utilise GTK par défaut ; il passe par le portail XDG seulement avec
  `GTK_USE_PORTAL=1` (automatique dans Flatpak).
- **Décision** : forcer cette variable au démarrage sous Linux (hors Flatpak) lors de la phase qui introduit les fichiers.

## ADR-009 — Identifiant d'application
- **Décision** : `io.github.patboudrum.TomeTerminal` (convention Flathub pour un dépôt GitHub). Nom de produit `TomeTerminal`
  (le « & » du titre de fenêtre pose problème dans certains installateurs). Modifiable tant qu'il n'y a pas de version publiée.

## ADR-010 — Outillage
- **Décision** : pnpm 12 ; ESLint (flat config) + Prettier + `svelte-check` ; Vitest ; `cargo fmt` / `clippy -D warnings` / `cargo test` ;
  CI GitHub Actions (qualité sur Linux, test de fumée fenêtre sur Linux et Windows). `--smoke-test` : l'app démarre, attend que le
  frontend appelle `app_ready` (preuve que page, CSP et IPC fonctionnent), puis quitte avec le code 0 (1 après 30 s sans réponse).

## ADR-011 — Bibliothèque i18n : `intl-messageformat` + couche maison (précise ADR-005)
- **Contexte** : ADR-005 envisageait Paraglide ou i18next. Il faut de l'ICU, une bascule à chaud sans rechargement et l'ajout
  d'une langue sans toucher au code.
- **Décision** : `intl-messageformat` 12 (FormatJS) pour l'ICU ; un fichier JSON par langue (`src/lib/i18n/locales/`),
  découvert automatiquement ; état réactif en runes Svelte ; dates et nombres via `Intl` (natif).
- **Écartés** : Paraglide (étape de compilation, recharge la page par défaut au changement de langue) ; i18next (l'ICU
  demande `i18next-icu`, qui repose lui-même sur `intl-messageformat`) ; `svelte-i18n` (dernière version en 2024) ;
  `Intl` seul (pas de syntaxe de message, pluriels à gérer à la main).
- **Dépendance** : BSD-3-Clause (paquets `@formatjs/*` : MIT), publications régulières (nov. 2026), environ +38 Ko sur le
  code livré (non compressé).
- **Conséquences** : les clés sont typées d'après `fr-CA.json` ; la complétude et les variables des autres langues sont
  garanties par les tests, pas par le compilateur. Langue au démarrage : celle du système (`navigator.languages`),
  anglais si elle n'est pas livrée. fr-CA sert de repli pour un message manquant.

## ADR-012 — Format des skins et densité
- **Décision** : un skin est un fichier JSON (`src/lib/skins/packs/`), `format: 1` : `id`, `name` par langue, `scheme`
  (clair/sombre), 8 couleurs `#rrggbb`, 2 listes de polices, `radius`, `ornament`. Il est validé strictement avant d'atteindre
  le CSS (les packs seront importables en 9.2), puis écrit en variables CSS sur la racine.
- **Validation** : maison, sans dépendance de schéma. Aucune valeur ne peut contenir `url()`, `;` ou de guillemet échappant
  la chaîne CSS. Le contraste WCAG AA des skins livrés est vérifié par un test.
- **Densité** (standard / table) : séparée du skin (ADR-006), portée par des tokens CSS et la taille de police racine.
- **Conséquences** : ombres, textures et couleur secondaire s'ajouteront au format quand un composant s'en servira.

## ADR-013 — Stockage : passerelle SQL, migrations en TypeScript, réglages JSON (précise ADR-004)
- **Décision** : `rusqlite` 0.44 (MIT, SQLite intégré, domaine public) derrière trois commandes (`db_query`, `db_batch`,
  `db_backup`) confinées à la base d'une campagne. Le schéma et les migrations (`PRAGMA user_version`) restent en TypeScript
  pur, derrière l'interface `Database` (repli Electron), testés sur le SQLite intégré à Node.
- **Écartés** : `tauri-plugin-sql` (migrations figées à la compilation par base, chemins mal adaptés à un fichier par
  campagne) ; commandes métier en Rust (contraire à « logique métier en TypeScript »).
- **Garde-fous** : `ATTACH` et `VACUUM INTO` impossibles ; identifiant de campagne restreint ; `db_query` en lecture seule ;
  lot atomique ; sauvegarde avant migration ; base plus récente que l'application refusée.
- **Fichiers** : `<données>/campaigns/<id>/campaign.sqlite` ; journal SQLite par défaut (pas de WAL, pour la
  synchronisation externe) ; `settings.json` dans le dossier de configuration, écrit de façon atomique, clés inconnues
  conservées, fichier illisible gardé en `settings.invalid.json`.
- **Dossier de données** : clé `dataDir` de `settings.json` ; il doit exister (jamais recréé en silence).
- `TOMETERMINAL_HOME` remplace les deux dossiers (essais, future version portable).
- **Conséquences** : Rust ≥ 1.89 (exigé par `rusqlite`) ; compilation C de SQLite à la première construction.
  `@types/node` (MIT) ajouté pour typer les tests.

## ADR-014 — Sélecteur de dossier : `tauri-plugin-dialog`, ouvert côté Rust
- **Décision** : `tauri-plugin-dialog` 2 (MIT/Apache-2.0, plugin officiel Tauri), appelé uniquement par la commande
  `choose_data_folder`. Aucune permission de dialogue ni de système de fichiers n'est donnée à la webview.
- **Linux** : `GTK_USE_PORTAL=1` est posé au démarrage s'il n'est pas défini (applique ADR-008).
- **Changement de dossier** : aucun fichier n'est déplacé ; l'écran le dit. La copie assistée est reportée à l'étape 5,
  quand il y aura des campagnes à déplacer.

## ADR-015 — Annulation et corbeille (complète ADR-004 et ADR-013)
- **Contexte** : l'annulation et la corbeille valent pour toute l'app, mais certains contenus (tables, modèles de fiche,
  macros) n'appartiennent à aucune campagne.
- **Décision** : `<données>/library.sqlite` pour ces contenus ; la passerelle SQL l'adresse avec `campaign: null`. Chaque
  base porte sa table `trash` : mettre à la corbeille ou restaurer se fait dans la **même transaction** que le retrait ou la
  recréation de l'élément.
- Chaque module déclare un type d'élément (`remove` et `restore` à partir d'une charge utile qu'il valide). Un type inconnu
  (écrit par une version plus récente) reste dans la corbeille.
- **Annulation** : deux piles en mémoire (100 actions), exécutées une à la fois, non conservées au redémarrage. Une action
  qui échoue est abandonnée. La suppression définitive retire les actions qui visaient l'élément.
- Ctrl+Z / Ctrl+Maj+Z / Ctrl+Y n'interceptent rien dans les champs de saisie (annulation native).
- **Conséquences** : la table `trash` des bases de campagne sera ajoutée avec leur premier contenu supprimable (étape 5).

## ADR-016 — Commandes et raccourcis clavier
- **Décision** : une seule source de commandes (`src/lib/commands/app-commands.ts`) alimente la palette et les
  raccourcis ; la table des touches est dans `keymap.ts`. Palette maison (`<dialog>` natif, motif combobox), sans
  dépendance.
- Tout raccourci exige Ctrl (ou Cmd) et jamais Alt : AltGr, vu comme Ctrl+Alt sous Windows, sert à écrire.
- Chiffres et Tab sont reconnus par la touche physique (`KeyboardEvent.code`) : les chiffres exigent Maj en AZERTY, et
  WebKitGTK annonce Maj+Tab comme `Unidentified`. Les lettres suivent le caractère tapé.
- Annuler / rétablir restent au champ de saisie quand il a le focus.
- **Conséquences** : raccourcis non personnalisables pour l'instant ; Ctrl+1 à 8 suivent l'ordre du rail et changent
  donc si le rail change.

## ADR-017 — Fenêtres détachées : un seul détenteur de l'état
- **Contexte** : la corbeille, l'annulation et les réglages valent pour toute l'app ; chaque fenêtre est une webview
  séparée, et les actions annulables sont des fonctions qui ne se transmettent pas.
- **Décision** : une fenêtre détachée montre **un module** (`detached-<module>`). La fenêtre principale détient l'état
  partagé et écrit seule : les autres lui envoient des demandes (`app:request`) et reflètent ce qu'elle publie
  (`app:state`). Un module vit dans une seule fenêtre : y naviguer mène à sa fenêtre.
- Les fenêtres sont créées et fermées par des commandes Rust ; la webview ne reçoit que `core:default`.
- Fermer la fenêtre principale quitte l'application.
- **Écarté** : un historique par fenêtre (l'annulation ne serait plus commune) ; la réplication de l'état entre fenêtres
  (conflits d'écriture, actions à sérialiser).
- **Conséquences** : toute écriture d'un futur module passe par une opération de `protocol.ts` ; pas de disposition
  restaurée au démarrage.


## ADR-018 — Notation des dés, moteur et mesure de couverture
- **Décision** : moteur maison en TypeScript pur (`src/lib/dice/`), sans dépendance. L'analyse donne une expression en
  données, réécrite sous une forme canonique ; le résultat (chaque dé, gardé, écarté, relancé, issu d'une explosion,
  réussite) est sérialisable en JSON. Les erreurs sont des codes avec position ; l'interface les traduit.
- **Notation** (insensible à la casse, espaces libres) :

  | Écriture | Sens |
  |---|---|
  | `2d6+1d4-3` | groupes et constantes |
  | `d%`, `d100` / `4dF` / `d66` | centile / Fudge (-1, 0, +1) / dizaine et unité, seul et sans modificateur |
  | `kh3` `kl1` `dl1` `dh1` (`k3` = `kh3`) | garder ou défausser les meilleurs ou les pires |
  | `d20adv`, `d20dis` | avantage, désavantage (`2d20kh1`, `2d20kl1`) |
  | `!`, `!5`, `!>=5` | explose sur le maximum, ou sur la condition |
  | `r`, `r<3` / `ro<3` | relance les 1, ou tant que la condition tient / une seule fois |
  | `6d10>=8` (`>`, `<`, `<=`, `=`) | réserve : le total est le nombre de réussites |

- **Règles** : une comparaison juste après `!` ou `r` est leur condition (réussites et explosion sur le maximum :
  `10d10>=8!`) ; la sélection porte sur tous les dés, ceux des explosions compris ; une réserve n'admet que d'autres
  réserves et des constantes (réussites automatiques) ; `dF` n'admet que la sélection.
- **Aléa** : `crypto.getRandomValues`, avec rejet des valeurs qui biaiseraient les basses faces. Source injectable.
- **Bornes** : 200 caractères, 20 termes, 1000 dés demandés, 1000 faces, 10 000 tirages par jet (relances et explosions
  comprises ; au-delà le résultat est marqué `truncated`). Les conditions impossibles ou sans fin sont refusées.
- **Couverture** : `@vitest/coverage-v8` (MIT, équipe Vitest, développement seulement, rien dans l'application livrée ;
  alternative écartée : couverture native de Node, mal reliée aux sources transformées par Vite). `pnpm test` exige
  100 % sur `src/lib/dice/` seulement.

## ADR-019 — Interface de jet : dernier jet partagé, jet tapé dans la palette
- **Décision** : le dernier jet (saisie + résultat) fait partie de l'état partagé de l'ADR-017. La fenêtre qui lance tire
  elle-même les dés, puis le transmet à la fenêtre principale (`dice.roll`), qui le republie. Il suit ainsi un module
  détaché ou rattaché. Il n'est pas écrit sur disque (historique : 2.3).
- **Palette** : une saisie qui est une notation valide ajoute en tête « Lancer … » (maquette B) ; le résultat s'affiche
  dans le module Dés, ouvert au besoin.
- **Lecture sans la couleur** : écarté, relancé, explosion et réussite diffèrent par le trait, le barré ou le fond, avec
  une légende et un texte pour les lecteurs d'écran.

## ADR-020 — Historique des jets
- **Décision** : table `rolls` dans `library.sqlite` (migration 2) : horodatage ISO, saisie, résultat complet en JSON.
  Chaque jet est enregistré par la fenêtre principale (ADR-017). Rien n'est purgé ; l'écran en montre 50 de plus à la fois.
- **Effacement** : tout l'historique part à la corbeille en une entrée qui contient les lignes (ADR-015) : annulable,
  restaurable, et supprimé pour de bon seulement depuis la corbeille. Les autres fenêtres ne reçoivent pas ce contenu.
- **Ligne illisible** (abîmée, ou écrite par une autre version) : non affichée, mais conservée.
- **Contexte campagne / scène** : reporté à l'étape 5, faute de campagne et de scène à rattacher. Les jets d'une campagne
  pourront aller dans sa propre base (ADR-004), ce qui décidera des colonnes.

## ADR-021 — Macros et favoris
- **Décision** : « macro » et « préréglage » sont une seule chose : un nom et une notation (table `macros`, migration 3 de
  la bibliothèque). Un **favori** est une macro épinglée, affichée en bouton près des dés rapides. La notation est
  vérifiée à l'enregistrement et gardée telle que saisie.
- **Palette** : chaque macro est une commande, trouvée par son nom ou sa notation.
- **Annulation** : création et modification sont annulables ; la suppression passe par la corbeille (ADR-015) ;
  l'épingle ne l'est pas (le même bouton la retire).
- **Écartés** : des macros à plusieurs jets successifs (la notation a déjà les groupes) ; le nom de la macro dans
  l'historique (à ajouter si le besoin se confirme).

## ADR-022 — Animation des dés
- **Décision** : animation CSS seule, sans dépendance : les dés pivotent et se posent, le total apparaît (moins d'une
  demi-seconde). Elle suit le réglage « Animations » et la préférence du système (règle globale de `base.css`) ; pas de
  réglage propre aux dés.
- **Seulement un jet qui vient d'être fait** (moins d'une seconde) : ni au retour sur l'écran, ni dans l'historique. Au-delà
  de 40 dés par terme, les suivants apparaissent sans bouger.
- **Écarté** : des dés en 3D (poids, dépendance, contraire à « sobre »).

## ADR-023 — Tables aléatoires : modèle et tirage
- **Décision** : TypeScript pur dans `src/lib/tables/`, sans dépendance. Une table est une donnée JSON versionnée
  (`format`, `id` stable, `name`, `mode`, `entries`), validée par `parseTable` qui rend une copie neuve ; les erreurs sont
  des codes avec l'entrée et la valeur fautives.
- **Deux modes** : `weighted` (poids entier par entrée, 1 par défaut ; dé virtuel de la somme des poids) et `range` (dé
  écrit dans la notation de l'ADR-018, plages `from`–`to`).
- **Plages** : chaque résultat possible du dé appartient à **exactement une** entrée. Ni trou ni chevauchement : un tirage
  donne toujours un résultat (une entrée « relancer » s'écrit explicitement).
- **Dés admis** : sommes de dés et de constantes, sélection (`kh`, `dl`, avantage) et `dF` compris ; `d66` seul, ses 36
  valeurs. Refusés : explosion, relance, réserve (résultats sans fin ou troués).
- **Résultat** : sérialisable, avec sa copie du nom et du texte et le détail du jet, pour survivre à la table.
- **Bornes** : 1000 entrées, poids de 1000 au plus, 1000 résultats possibles pour un dé, nom de 100 caractères, texte de
  2000.
- **Reporté** : enregistrement (table SQLite), dossiers, tags, favoris en 3.2 ; renvois et lancers multiples en 3.3 ;
  import / export en 3.4. La couverture à 100 % s'étend à `src/lib/tables/`.

## ADR-024 — Bibliothèque de tables et éditeur
- **Décision** : table `random_tables` de `library.sqlite` (migration 4). La définition partageable (ADR-023) y est gardée
  en JSON ; dossier, étiquettes, favori et dates sont des colonnes à part : c'est le rangement du joueur, pas la table.
  Une ligne illisible est masquée mais conservée.
- **Dossiers** à un seul niveau : un nom porté par les tables. Un dossier existe tant qu'une table y est ; le renommer vers
  un nom existant les fusionne, vers un nom vide les sort du dossier.
- **Éditeur** : un brouillon garde chaque champ tel que tapé et n'est validé qu'à l'enregistrement. Il survit à un passage
  par un autre module (pas à la fermeture de l'application). En cas d'échec d'enregistrement, il reste affiché. Pas de
  raccourci Échap ; abandonner des modifications demande une confirmation.
- **Annulation** : création, duplication, modification et renommage de dossier sont annulables ; la suppression passe par la
  corbeille ; le favori ne l'est pas (le même bouton le retire).
- **Tirage** : la fenêtre qui tire le fait elle-même, puis le dernier tirage devient un état partagé (ADR-017), comme le
  dernier jet. Chaque table est aussi une commande de la palette. Les tirages ne sont pas enregistrés.
- **Recherche** : sans accents ni casse, sur le nom, le dossier, les étiquettes et le texte des entrées.
- **Filtre par étiquettes** : une case par étiquette utilisée, plus « Sans étiquette ». Aucune case cochée : tout est
  affiché ; sinon, les tables portant au moins une des étiquettes cochées (pour jouer en fantasy : « Général » et
  « Fantasy »). Le choix est un réglage (`tableTags`), donc conservé et commun aux fenêtres ; une étiquette cochée que plus
  aucune table ne porte est ignorée. La palette ne propose que les tables retenues. Une table que les filtres retirent de
  la liste n'est plus montrée à côté.

## ADR-025 — Renvois entre tables et lancers multiples
- **Décision** (choisie par l'utilisateur) : un renvoi est une donnée de l'entrée, `links: [{ table, times }]`, choisie
  dans une liste ; les résultats s'affichent sous le texte. La table est désignée par son `id`, donc la renommer ne casse
  rien. Une « sous-table » est une table ordinaire vers laquelle on renvoie.
- **Écarté** : un renvoi écrit dans la phrase (`{Monstres}`) : noms à taper juste, homonymes à distinguer.
- **Texte** : facultatif pour une entrée qui a un renvoi.
- **Boucles** : entre tables, refusées à l'enregistrement avec leur chemin ; au tirage, une table déjà dans la chaîne n'est
  pas retirée (cas d'une restauration depuis la corbeille). Un renvoi vers **sa propre table** est une relance : elle ignore
  les entrées qui relancent, et une table doit garder au moins une entrée sans relance.
- **Table absente** : le renvoi est gardé et annoncé « introuvable » ; restaurer la table le répare.
- **Bornes** : 10 renvois par entrée, 1 à 20 tirages par renvoi et depuis l'écran (indépendants, avec remise), 10 niveaux
  et 100 tirages induits par tirage.
- **Format** : `links` est ajouté au format 1, aucune version n'ayant été publiée. Une version d'avant la 3.3 l'ignorerait
  et le perdrait en réenregistrant la table.


## ADR-026 — Import, export et packs de tables
- **JSON** (format complet) : `{ "format": 1, "kind": "tome-terminal/tables", "locale": "fr-CA", "tables": [...] }` ; chaque
  table est celle du format 1, avec `folder` et `tags`. Les favoris ne sont pas exportés. Une table seule est aussi lue ;
  `id` et `format` sont facultatifs.
- **Pack par langue** : la langue est celle de l'interface à l'export ; elle est montrée à l'import, pas conservée par table.
- **CSV** : une table par fichier, nommée d'après lui. Première ligne : `Poids`/`Weight` ou le dé (`d6`, `d100`), puis le
  résultat ; une seule colonne = liste. Séparateur `,` `;` ou tabulation. UTF-8, sinon Windows-1252 (Excel).
- **Markdown** : un titre par table, puis un tableau à la même première ligne, ou une liste (`- 3× Or`).
- **Renvois** en CSV et Markdown : par nom, `[[Monstres]] ×2` à la fin du résultat. Un nom sans table unique reste dans le
  texte et il est signalé.
- **Formules** : à l'export CSV, une cellule qui commencerait une formule reçoit une apostrophe, retirée à l'import.
- **Import** : aperçu avant écriture ; une table invalide est écartée et expliquée, les autres passent. Table déjà présente
  (même `id`, ou même nom sans `id`) : **garder les deux** par défaut, ou remplacer. Une table identique est laissée ; une
  table qui renvoie à une copie est copiée aussi, pour que les copies forment un tout. Une boucle bloque tout l'import.
  L'écriture est un seul lot, annulable en une action. L'`id` d'une table à la corbeille n'est jamais réutilisé.
- **Fichiers** : commandes Rust `import_file` et `export_file` (boîtes natives, 5 Mo au plus à la lecture) ; la page ne
  donne ni ne reçoit de chemin. Aucune dépendance ajoutée : lecteurs CSV et Markdown écrits sur place.

## ADR-027 — Oracle Oui/Non : un d100, six réponses, événement sur un double
- **Décision** : TypeScript pur dans `src/lib/oracles/` (`askOracle`, `answerBands`), mécanique **originale**, aucune
  table reprise d'un jeu publié. Le moteur ne rend que des identifiants et des nombres ; l'interface traduit.
- **Probabilités** : 7 niveaux, de « presque impossible » à « quasi certain » : 5, 15, 30, 50, 70, 85 et 95 % de
  « oui », symétriques autour de 50.
- **Réponses** : un seul d100, « oui » en bas, « non » en haut. Dans chaque camp, un cinquième des résultats est
  appuyé (« oui, et… », « non, et… ») et un cinquième mitigé (« … mais… »), du côté de la frontière. Les pourcentages
  multiples de 5 donnent des bandes entières.
- **Événement aléatoire** : sur un double (11 à 99, et 100 lu « 00 »), soit 10 %, lu sur le même dé. Conséquence : aux
  niveaux extrêmes, la réponse rare ne s'accompagne jamais d'un événement (aucun double entre 1 et 5). Un second dé
  l'éviterait, au prix d'un jet de plus à lire.
- **Résultat** : sérialisable, avec le niveau, la probabilité au moment de la question et le dé.
- **Reporté** : écran et historique (4.2), influence de la tension (4.3), oracles en données validées par schéma (4.4) ;
  l'échelle est d'ici là dans le code. La couverture à 100 % s'étend à `src/lib/oracles/`.

## ADR-028 — Écran d'oracle, mots d'inspiration et historique (complète ADR-027)
- **Une consultation** (`OracleEntry`) : question facultative (500 caractères), réponse oui/non, paire de mots, ou
  réponse dont l'événement apporte ses mots (« action et thème », tirés d'office).
- **Mots d'inspiration** : deux oracles, « action et thème » et « qualité et sujet », deux colonnes de 100 mots chacun,
  un d100 par colonne. Listes originales dans `src/lib/oracles/words/<langue>.json`, alignées mot à mot entre le
  français et l'anglais ; qualités françaises épicènes, pour s'accorder avec tout sujet. Ajouter une langue = ajouter
  un fichier. Le résultat garde les mots tirés : changer de langue ne traduit pas l'historique.
- **Écran** : le bouton « Demander » (ou Entrée) pose la question avec la probabilité choisie, 1 chance sur 2 par
  défaut. La palette offre les 7 probabilités (1 sur 2 en tête) et les deux paires de mots.
- **Historique** : table `oracle_entries` (migration 5), entrée en JSON, effacement par la corbeille. Écriture par la
  fenêtre principale seule (ADR-017).
- **Reporté** : tension, fils et personnages (4.3) ; listes importables et validées par schéma (4.4) ; envoi au journal
  (étape 6).

## ADR-029 — Tension, fils narratifs et personnages (complète ADR-027 et ADR-028)
- **Tension** : compteur facultatif de 1 à 5, réglé à la main, coupé par défaut. Activé, un **d20** inférieur ou égal
  à la tension apporte un événement (5 à 25 %), **à la place** des doubles ; les chances de « oui » ne changent pas.
  Mécanique originale, aucune reprise d'un jeu publié. Elle évite aussi le défaut des doubles aux niveaux extrêmes.
- **Où est la tension** : dans les réglages (`tension`, absent quand elle est coupée), donc partagée entre fenêtres
  sans rien de plus. La réponse garde le niveau et le d20.
- **Listes** : fils narratifs et personnages, table `scene_items` (migration 6). Un nom (100 caractères), actif ou non
  (« résolu », « absent ») : les inactifs restent affichés mais ne sont plus tirés. Ajout et renommage annulables,
  suppression par la corbeille. Un même nom ajouté deux fois pèse double au tirage.
- **Tirage** : à la demande (écran et palette), et d'office avec un événement, parmi tous les éléments actifs des deux
  listes. La consultation garde sa copie du nom.
- **Portée** : une seule paire de listes et une seule tension pour toute l'application, les campagnes n'arrivant qu'à
  l'étape 5 ; il faudra alors les leur rattacher.

## ADR-030 — Générateurs et packs d'oracles
- **Pack** : un fichier **JSON** (`format: 1`, `id`, `name`, `language`, `author` et `license` facultatifs,
  `generators`). Un générateur a un `id`, un nom et 1 à 8 colonnes ; une colonne, un nom et une liste de textes, tous
  aussi probables. Un dé par colonne, à la taille de la liste. Pour des poids ou des plages, il y a les tables.
- **Schéma** : validé par `parsePack` (TypeScript, comme les tables), sans dépendance ; le refus nomme le champ fautif.
  YAML écarté (dépendance). Aucun fichier JSON Schema publié : le validateur fait foi.
- **Bornes** : 50 générateurs, 1000 textes par colonne de 500 caractères au plus, fichier de 5 Mo (ADR-026).
- **Intégrés** : PNJ, lieu, accroche, rebondissement, un fichier par langue (`src/lib/oracles/builtin/`), contenu
  original. Ils ne sont pas dans la base. Leur `id` (`tome-generators`) est réservé ; les exporter donne une copie sous
  `my-tome-generators`, modèle à modifier puis à importer.
- **Importés** : table `oracle_packs` (migration 7). Le même `id` **remplace** (annulable) ; suppression par la
  corbeille. Une restauration échoue, sans rien écraser, si le même `id` a été réimporté depuis.
- **Attribution** : nom, langue, auteur et licence (« non précisée » sinon) affichés avec chaque pack.
- **Résultat** : gardé dans l'historique avec sa copie des textes, pour survivre au pack.
- **Reporté** : éditeur de générateurs ; mots d'inspiration au format pack ; poids.

## ADR-031 — Campagnes : un dossier autonome, masqué puis effacé (complète ADR-004 et ADR-015)
- **Où est une campagne** : tout est dans `campaigns/<id>/campaign.sqlite`, y compris sa définition (clé `campaign` de
  `meta`), ses scénarios et sa corbeille. L'identifiant est le nom du dossier. La liste vient des dossiers (commande
  Rust `list_campaigns`). **Écarté** : un registre dans la bibliothèque (la campagne n'aurait pas été transportable).
- **Suppression** : la bibliothèque note l'identifiant (`deleted_campaigns`, migration 8) dans la même transaction que
  l'entrée de corbeille ; le dossier reste intact et la restauration rend tout. La suppression définitive efface le
  dossier (commande `delete_campaign`, confinée à `campaigns/<id>`), seule écriture de fichiers hors base ajoutée ici.
- **Jamais recréée** : lire ou modifier une campagne disparue échoue au lieu de recréer un dossier vide ; ses actions
  annulables sont oubliées (`scope` de l'historique).
- **Corbeille** : l'écran réunit celle de la bibliothèque et celles de toutes les campagnes non supprimées.
- **Campagne en cours** : réglage `campaignId`, partagé entre fenêtres. Une campagne créée le devient.
- **Annuler une création** met la campagne à la corbeille plutôt que de l'effacer.
- **Champs** : genre et système en texte libre (suggestions pour le genre), langue du contenu, skin associé (appliqué
  en 9.3), consignes IA (étape 8). Un scénario a un titre, un résumé et un rang.
- **Reporté** : copie des campagnes au changement de dossier de données, duplication, archivage, export (5.7).

## ADR-032 — Sessions, scènes et contexte des jets (complète ADR-020 et ADR-031)
- **Hiérarchie stricte** : scénario → session → scène. Tables `sessions` et `scenes` (migration 3 des campagnes), avec
  clés étrangères **sans cascade** : rien ne disparaît sans avoir été copié dans la corbeille.
- **Corbeille** : un élément part avec tout ce qu'il contient, dans une seule entrée, et revient entier. Un élément
  supprimé séparément ne se restaure qu'après ce qui le contenait (l'écran le dit). Supprimer définitivement un parent
  retire aussi les entrées devenues impossibles à restaurer.
- **Scène en cours** : mémorisée dans chaque campagne (`meta`, clé `currentScene`) ; une scène créée le devient. La
  session et le scénario en découlent. Non annulable.
- **Contexte d'un jet** : la fenêtre principale note la campagne et la scène, **noms copiés**, dans la colonne `context`
  de `rolls` (migration 9 de la bibliothèque). Il survit à un renommage ou à une suppression.
- **Reporté** : contexte des consultations d'oracle et des tirages de table ; filtre de l'historique ; date de partie
  d'une session distincte de sa date de création.

## ADR-033 — Éléments de campagne ; listes et tension par campagne (complète ADR-029 et ADR-031)
- **Une seule table** `elements` par campagne (migration 4) : six sortes (personnage, lieu, faction, objet, fil, note),
  un nom, un texte, un état (en jeu ou non) et, pour un personnage, « joueur ». Une sorte inconnue est ignorée à la
  lecture.
- **L'oracle suit la campagne en cours** : ses fils et ses personnages non joueurs, et sa tension (`meta`, clé
  `tension`). Sans campagne, les listes de la bibliothèque et la tension des réglages restent.
- **Personnages joueurs** : jamais tirés au sort.
- **Reprise explicite** : les listes hors campagne ne bougent pas seules (on ne sait pas à quelle campagne elles
  appartiennent) ; un bouton les déplace toutes, annulable. La destination est écrite avant d'effacer la source : une
  panne laisse un doublon plutôt qu'une perte.
- **Corbeille** : celle de la campagne ; la sorte de l'entrée est celle de l'élément.
- **Reporté** : liens entre éléments, réordonnancement, recherche, reprise élément par élément, affichage en tableau de
  bord (5.6), tension hors campagne reprise par une campagne.

## ADR-034 — Horloges et jauges : deux sortes d'éléments (complète ADR-033)
- **Des éléments comme les autres** : sortes `clock` et `gauge` de la table `elements`, avec deux nombres, `value` et
  `size` (migration 5 des campagnes, 0 pour les autres sortes). Même corbeille, même vue, même palette.
- **Bornes** : une horloge a de 2 à 12 segments, une jauge un maximum de 1 à 999 ; la valeur va de 0 au maximum. Pas de
  valeur négative.
- **Un pas à la fois** (− / +), exécutés l'un après l'autre pour que deux clics rapides comptent tous deux. Chaque pas
  est **annulable** : l'annulation reste ainsi dans l'ordre avec les modifications faites au formulaire.
- **Dessin** : SVG calculé ici, aux couleurs du skin, sans dépendance ; le nombre est toujours écrit à côté, le dessin
  est donc masqué aux lecteurs d'écran.
- **Reporté** : saisir un écart (−5), raccourcis et commandes de palette pour avancer, déclencher quelque chose à la fin,
  affichage au tableau de bord (5.6), liaison avec les champs des feuilles (7.x).

## ADR-035 — Médias : copiés dans la campagne, servis par `media://` (complète ADR-004, ADR-013 et ADR-015)
- **Fichiers** : `campaigns/<id>/media/`, à côté de la base ; table `media` (migration 6 des campagnes) : sorte (image ou
  carte), nom, description, nom du fichier. L'identifiant du média est le nom du fichier sans extension.
- **Import** : boîte native (`pick_media`) ouverte par la fenêtre qui demande ; Rust copie, la page ne nomme aucun chemin.
  PNG, JPEG, GIF et WebP **reconnus à leur contenu**, 50 Mo au plus ; les refusés sont nommés, les autres passent.
  L'enregistrement en base passe par la fenêtre principale (ADR-017) et efface les copies s'il échoue.
- **Affichage** : protocole `media://<campagne>/<fichier>` enregistré par l'application, limité à ce dossier ; CSP
  `img-src` l'autorise. **Écartés** : le protocole `asset` de Tauri (portée à ouvrir à l'exécution, chemins connus de la
  page) ; des octets passés par l'IPC puis des URL `blob:` (tout en mémoire, à libérer à la main). Aucune dépendance.
- **Suppression** : à la corbeille de la campagne, le fichier reste en place ; la suppression définitive l'efface. Les
  actions annulables qui le visaient sont alors oubliées. Annuler un ajout met le média à la corbeille, pour qu'aucun
  fichier ne reste sans entrée.
- **Pas de SVG** (contenu actif, à traiter à part) ni de miniatures générées : l'écran réduit l'image d'origine.
- **Reporté** : lien avec les scènes et les éléments, annotations et brouillard sur les cartes, glisser-déposer, coller.

## ADR-036 — Tableau de bord : une vue de la campagne en cours (complète ADR-017 et ADR-031)
- **Aucune donnée propre** ni migration : `src/lib/dashboard/summary.ts` déduit de la campagne en cours la scène (à
  défaut, la dernière session), les fils ouverts, les horloges et jauges et les personnages présents.
- **Reprendre** ouvre l'histoire et donne le focus à la scène ; « Nouvelle scène » ouvre le formulaire dans la session.
  Les fils et personnages se modifient sur l'écran des campagnes ; seules les horloges et jauges s'avancent sur place.
- **Ouvrir un endroit précis** : `campaigns/ui/{target,navigate}.ts`, aussi utilisé par la palette. Si les campagnes sont
  détachées, la fenêtre principale leur envoie la destination (`app:show`, des valeurs seulement, aucune écriture).
- **Accès rapides** : dés, oracles, tables et macros favorites (le jet s'affiche dans les Dés, comme depuis la palette).
- **Reporté** : journal récent (étape 6), disposition personnalisable, derniers jets et résultats.

## ADR-037 — Archiver, dupliquer, exporter et importer une campagne (complète ADR-031 et ADR-035)
- **Archivage** : clé `archived` de la base de la campagne (aucune migration), donc transporté avec elle. Une campagne
  archivée est listée à part, ne peut pas être la campagne en cours et n'est proposée ni par la palette ni par le tableau
  de bord. Le bouton inverse suffit : pas d'annulation enregistrée.
- **Une seule mécanique de copie** (`src-tauri/src/archive.rs`) : copie cohérente de la base (API de sauvegarde SQLite),
  instructions SQL fournies par le frontend (le schéma reste en TypeScript), `VACUUM` pour que rien de supprimé ne reste
  dans les pages libres, puis les seuls fichiers de média nommés par la base. La copie se prépare dans `.staging/` puis
  prend sa place d'un seul déplacement ; la source n'est que lue.
- **Copie complète** : tout sauf la corbeille. **Modèle** : fiche, scénarios, éléments et médias ; sans sessions, scènes
  ni tension, horloges et jauges à 0, éléments résolus ou partis de nouveau actifs.
- **Archive** : zip non chiffré avec `manifest.json` (format `tome-terminal.campaign`, version 1), `campaign.sqlite` (sans
  corbeille) et `media/`. SQLite est un format ouvert : pas de second export en JSON.
- **Import** : toujours une **nouvelle** campagne (nouvel identifiant), désarchivée ; annulable comme une création.
- **Une archive est une donnée étrangère** : seuls les trois noms attendus sont extraits (aucun chemin venu du zip),
  tailles bornées à la lecture (manifeste 64 Ko, base 512 Mo, média 50 Mo, total 4 Go, 10 000 entrées), images vérifiées
  à leur contenu, base contrôlée (`quick_check`) et **refusée si elle contient déclencheur, vue ou table virtuelle** (rien
  ne doit s'exécuter de lui-même). Au moindre refus, rien ne reste sur le disque.
- **À revoir à l'étape 6** : la recherche FTS5 ajoutera une table virtuelle et des déclencheurs ; le contrôle devra les
  reconnaître (ou l'export les retirer et l'import les reconstruire).
- **Dépendance** : `zip` 9 (MIT, dépôt zip-rs/zip2, actif), réduite à deflate par `zlib-rs` (ni chiffrement, ni bzip2, ni
  zstd). **Écartés** : écrire et surtout lire le format zip à la main (risque sur des fichiers étrangers) ; une
  bibliothèque JavaScript (les médias traverseraient l'IPC).
- **Reporté** : historique des jets (il est dans la bibliothèque, pas dans la campagne), fusion d'une archive dans une
  campagne existante, copie assistée des campagnes au changement de dossier de données (annoncée par l'ADR-014).


## ADR-038 — Journal : entrées de campagne en Markdown, enregistrées seules (complète ADR-017 et ADR-031)
- **Où** : table `journal` de la base de la campagne (migration 7) : titre facultatif (150 caractères), texte Markdown,
  dates. Module « Jeu », campagne en cours seulement. Sans campagne, pas de journal.
- **Éditeur** : CodeMirror 6 (`view`, `state`, `commands`, `language`, `lang-markdown`, `@lezer/highlight` ; MIT, même
  auteur, actifs). Sans le méta-paquet `codemirror` (numéros de ligne, complétion et lint inutiles ici). **Écartés** : un
  `textarea` (ni coloration, ni listes continuées, annulation liée au champ) ; les éditeurs « texte riche » (ils
  réécrivent le Markdown).
- **Aperçu** : `markdown-it` 15 (MIT, actif). Une campagne importée est une donnée étrangère : **HTML brut échappé**,
  liens **non suivables** (l'adresse en infobulle), **aucune image** chargée (le texte de remplacement seul). Un retour à
  la ligne est conservé. **Écartés** : `marked` (laisse passer le HTML, imposerait un assainisseur) ; écrire un rendu sur
  l'arbre de CodeMirror (beaucoup de code pour CommonMark).
- **Poids** : environ 700 Ko de JavaScript (240 Ko compressés), chargés avec l'écran du journal.
- **Sauvegarde automatique** (`journal/autosave.ts`) : 0,8 s après la dernière frappe, au plus tard toutes les 5 s, et
  en quittant le champ ou l'écran. Une écriture à la fois ; ce qui n'a pas pu être écrit reste à l'écran, avec
  « Réessayer » et « Abandonner » (confirmé). Ni le changement d'entrée ni de campagne ne passe outre.
- **Annulation** : celle de CodeMirror pour le texte. La création et la suppression d'une entrée vont dans l'historique
  de l'application ; annuler une création met l'entrée à la corbeille, avec ce qui y a été écrit.
- **Fenêtres** : la principale écrit seule ; la détachée **lit la base directement** (sans migrer) : les textes ne sont
  pas rediffusés à chaque frappe, seul un numéro de révision l'est (corbeille, annulation).
- **Fermeture** : chaque fenêtre enregistre avant de se fermer (`windows/closing.ts`) ; fermer la principale ferme
  d'abord le journal détaché. Si l'écriture échoue, la première fermeture est refusée, la suivante passe. Nouvelle
  permission : `core:window:allow-destroy`.
- **Copies** : la copie complète et l'export gardent le journal ; le **modèle** ne l'emporte pas.
- **Reporté** : rattachement, chronologie et étiquettes (6.2), liens `[[ ]]` (6.3), insertion de résultats (6.4),
  recherche et modèles (6.5), export (6.6), images dans le texte, liens ouverts dans le navigateur, affichage choisi
  conservé au redémarrage.

## ADR-039 — Journal : place dans l'histoire, chronologie et étiquettes (complète ADR-038)
- **Une seule référence** : `story_id` désigne un scénario, une session ou une scène ; vide, l'entrée est à la campagne.
  Le niveau se déduit de l'histoire. **Sans clé étrangère** : supprimer une scène ne touche aucune entrée (elle
  s'affiche « Élément supprimé »), la rétablir rétablit le lien. **Écarté** : trois colonnes, ou détacher à la
  suppression (le lien serait perdu à l'annulation).
- **Par défaut** : une nouvelle entrée prend la scène en cours, lue par la fenêtre principale.
- **Chronologie** : ordre d'écriture (le plus ancien d'abord), avec un intertitre à chaque changement de place. Revenir
  à une scène antérieure ouvre un nouvel intertitre. **Écarté** : ranger selon l'arbre de l'histoire (l'ordre du jeu
  serait perdu) ; une date de jeu saisie à la main (non demandée).
- **Étiquettes** : saisies avec des virgules, enregistrées en JSON, filtrées par cases à cocher comme les tables ; les
  fonctions communes sont dans `src/lib/tags.ts`. L'ordre et le filtre sont gardés dans les réglages. Une entrée en
  cours d'écriture reste listée même si ses étiquettes ne passent plus le filtre.
- **Base** : migration 8 des campagnes (deux colonnes). Les entrées supprimées avant elle se restaurent toujours.

## ADR-040 — Liens internes `[[ ]]` du journal vers les éléments (complète ADR-033 et ADR-038)
- **Syntaxe** : `[[Nom]]` ou `[[Nom|texte affiché]]`, sur une ligne. Le lien se fait **par le nom** (casse, accents et
  espaces mis à part) : le texte reste lisible et exportable. **Écarté** : un identifiant dans le texte.
- **Homonymes** : un nom porté aujourd'hui passe avant un ancien nom ; puis ce qui est en jeu, puis l'ordre des sortes
  (personnage, lieu, faction…).
- **Renommage** : l'élément garde ses 20 derniers noms (`former_names`, migration 9 des campagnes) et les anciens liens
  mènent toujours à lui. **Écarté** : réécrire les entrées au renommage (modifie ce que le joueur a écrit, et entre en
  concurrence avec l'entrée ouverte, parfois dans une autre fenêtre).
- **Aperçu** : règle `markdown-it` propre (`journal/wiki.ts`), ignorée dans le code ; un lien trouvé est un bouton, un
  nom inconnu est signalé. Aucune adresse, tout est échappé.
- **Éditeur** : propositions après `[[` (`@codemirror/autocomplete`, MIT, déjà tiré par `lang-markdown`), liens colorés,
  bouton « Lien [[ ]] ». On suit un lien depuis l'aperçu seulement.
- **Navigation** : une fenêtre détachée demande à la principale d'afficher l'élément (`campaigns.show`).

## ADR-041 — Journal : jets, oracles et tirages insérés avec leur trace (complète ADR-038)
- **Forme** : une citation Markdown ordinaire (`journal/results.ts`) : ce qui a été obtenu, puis comment (chaque dé, d100
  et chances, chemin des sous-tables). Figée dans la langue du moment : c'est le texte du joueur, lisible hors de l'app.
  Les noms et textes sont échappés ; les liens `[[ ]]` d'une table restent des liens. **Écarté** : une référence à
  l'historique (perdue si on l'efface, illisible à l'export) ; un bloc spécial propre à l'app.
- **Deux chemins** : « Insérer un résultat » dans le journal (au curseur, 8 derniers jets, 8 dernières consultations,
  dernier tirage) ; « Ajouter au journal » sous le résultat des écrans Dés, Oracles et Tables (à la fin).
- **Où va un ajout** : l'entrée ouverte du journal de la campagne en cours, sinon la plus récente, sinon une nouvelle ;
  le message la nomme. **Écarté** : demander à chaque fois (un clic de plus à chaque jet).
- **Fenêtres** : seule la fenêtre du journal écrit dans son éditeur ; les autres passent par la principale
  (`journal.append`), qui le lui transmet.
- **Annulation** : celle de l'éditeur, pas l'historique de l'application.

## ADR-042 — Recherche dans le journal et modèles d'entrée (complète ADR-037 et ADR-038)
- **Index** : table virtuelle FTS5 `journal_search` sur le titre, le texte et les étiquettes de `journal` (contenu
  externe, sans copie du texte), tenue à jour par trois déclencheurs (migration 10). `unicode61 remove_diacritics 2` :
  ni la casse ni les accents ne comptent. FTS5 vient avec le SQLite embarqué de `rusqlite` : aucune dépendance.
- **L'index ne voyage pas** : toute copie (duplication, modèle, archive) le retire avant le `VACUUM`, qui peut renuméroter
  les lignes qu'il désigne ; il est reconstruit à l'ouverture de la campagne. Le contrôle des archives reste donc
  inchangé : ni déclencheur ni table virtuelle venus d'ailleurs. **Écartés** : reconnaître nos déclencheurs à l'import
  (il faudrait aussi croire un index étranger) ; un index qui recopie le texte (base deux fois plus grosse) ; chercher en
  TypeScript (tous les textes relus à chaque frappe).
- **Requête** : chaque mot saisi est cité et cherché comme début de mot, tous exigés ; rien de ce qui est tapé n'est lu
  comme un opérateur. La liste garde son ordre (récentes ou chronologie) et le filtre d'étiquettes ; un extrait marque
  les mots trouvés dans le texte. Les résultats ne bougent pas pendant qu'on écrit.
- **Modèles** : début de session, scène (nommée d'après la scène en cours) et résumé, faits de titres Markdown rangés dans
  les catalogues de langue (une langue de plus ne touche pas au code). Ils créent une entrée ; les modèles personnels ne
  sont pas prévus par cette phase.

## ADR-043 — Exporter le journal en Markdown, HTML et PDF (complète ADR-038)
- **Contenu** : les entrées listées (filtre et recherche compris) ou l'entrée ouverte, de la plus ancienne à la plus
  récente, sous les places de l'histoire, avec date et étiquettes (`journal/export/`). Les titres d'une entrée descendent
  de trois niveaux et un bloc de code laissé ouvert est fermé : rien ne déborde sur l'entrée suivante.
- **Markdown** : le texte des entrées tel qu'écrit, liens `[[ ]]` compris (d'autres outils les lisent). Du HTML écrit dans
  un texte y reste : c'est le lecteur choisi qui l'interprète ou non. Les noms et les titres sont échappés.
- **HTML** : un seul fichier, styles compris, avec une CSP qui interdit tout chargement et tout script ; HTML des textes
  affiché comme texte, liens `http`, `https` et `mailto` suivables, liens `[[ ]]` en texte simple.
- **PDF** : la fenêtre d'impression du système (`window.print()`) sur une page qui ne contient que le journal. Ni
  dépendance ni police à embarquer, mise en page et Unicode du moteur d'affichage. **Écartés** : composer le PDF avec
  `pdf-lib` (un moteur de mise en page à écrire, des polices à livrer) ; les API d'impression propres à WebKitGTK et à
  WebView2 (du code natif par plateforme pour éviter un clic). macOS, hors cible, demanderait l'API de Tauri.
- **Fichiers** : la commande `export_file` déjà utilisée par les packs ; la page ne nomme jamais de chemin.


## ADR-044 — Importer et afficher une feuille PDF (phase 7.1)
- **Moteur** : `pdfjs-dist` 6.5 (Apache-2.0, Mozilla, très maintenu), chargé à la première ouverture d'une feuille (`import()`),
  worker servi par l'application (`worker-src 'self'`, CSP inchangée). Ses polices standard, CMaps, décodeurs wasm et profils ICC
  sont **copiés depuis le paquet** vers `static/pdfjs/` (4 Mo, non versionné) par un plugin de `vite.config.ts`, une fois par
  version : rien n'est chargé depuis le réseau. `useSystemFonts: false` : une feuille a le même aspect partout. **Écartés** : le
  lecteur PDF de la webview (absent ou différent selon WebKitGTK et WebView2, aucune superposition possible) ; le build
  « legacy » de pdf.js (18 Mo, pour des moteurs que Tauri 2 n'utilise pas). Jeux de test : `pdf.js legacy` ne sert qu'aux tests Node.
- **Import** : la commande `pick_pdf` ouvre la boîte native et renvoie **un seul message binaire** (longueur du nom, nom, octets),
  sans chemin ni JSON d'octets. Refus nommés : `tooLarge` (> 64 Mo ; 16 Mo occupent déjà ~740 Mo dans la webview, spike 0.3),
  `notPdf` (pas de `%PDF-` dans le premier Ko, le nom ne prouve rien), `unreadable`. Un PDF protégé par mot de passe est refusé
  (`encrypted`, mot de passe non demandé). **Le fichier n'est ni copié ni mémorisé** : il est lu et montré ; où les garder
  (bibliothèque de templates, empreinte pour retrouver le bon PDF) se décide en 7.2.
- **Empreinte** : SHA-256 du fichier entier (`crypto.subtle`, aucune dépendance Rust), affichée en entier et abrégée. C'est la
  clé que 7.2 et 7.10 utiliseront pour vérifier qu'un PDF est bien celui d'un template.
- **Affichage** : colonne défilante, un cadre par page à sa taille (rotation comprise, 100 % = 96 ppp), **canvas seulement pour
  les pages à moins d'un écran de la vue** ; une page qui s'éloigne rend son canvas (taille 0) et ce que pdf.js gardait d'elle.
  Dessin hors champ puis copie : pas de page blanche à un changement de zoom. Canvas plafonné à 16 Mpx (au-delà, mis à l'échelle
  par le CSS), papier blanc quelle que soit la peau. Pas de couche d'annotations : les zones viendront de la 7.3 à la 7.5.
- **Zoom** : 25 % à 400 % par paliers, « Largeur » (défaut) et « Page entière », Ctrl + molette, `+` et `-` dans la vue ; le
  milieu de l'écran reste au milieu. Numéro de page éditable.
- **Mémoire** : un seul document à la fois ; en ouvrir un autre ou quitter l'écran détruit le document **et son worker**
  (vérifié : 1 worker ouvert, 0 après). Le contrôleur (`viewer.svelte.ts`) est couvert à 100 %, courses comprises.
- **Smoke test** : une feuille de notre fabrication (`sheets/testing/make-pdf.ts`, jamais de vraie feuille) passe par le vrai
  message binaire, pdf.js et son worker sous la vraie CSP, un canvas dont on lit les pixels, puis la libération. Chaque étape du
  test rapporte sa durée (`SMOKE_STEP`) et le délai passe de 60 à 120 s (dette notée à la fin de l'étape 6).

## ADR-045 — Templates de feuille : modèle, versions et bibliothèque (phase 7.2 ; précise ADR-007)
- **Modèle** (`src/lib/sheets/template/`, TypeScript pur, `format: 1`) : un **template** (id, nom) a des **versions** numérotées
  1, 2, 3… sans trou. Une version est un instantané : PDF (`file`, empreinte SHA-256, taille, nom d'origine, taille de chaque page),
  **zones** et **variables**, plus une note. `parseVersion` / `parseTemplate` ne font confiance à rien (base, packs de 7.10,
  autres versions de l'app) : objet neuf, champs connus, bornes (`TEMPLATE_LIMITS`), erreurs nommées (`TemplateError`).
- **Zone** : page (dès 0), rectangle **en points (1/72 po) sur la page telle qu'affichée** (rotation appliquée, origine en haut
  à gauche, y vers le bas : indépendant du zoom et des coordonnées internes du PDF ; la taille des pages est dans la version, donc
  l'export de 7.9 n'a pas besoin du PDF pour convertir), sorte (`text`, `multiline`, `number`, `checkbox`), variable liée ou
  aucune, étiquette, alignement, corps (`null` = ajusté), verrou. Doit tenir dans sa page à 1 pt près (les champs AcroForm
  débordent souvent) et le type de la variable doit être celui de la sorte (`checkbox` → booléen, etc.).
- **Variable** : `id` **stable** (les valeurs d'une fiche seront rangées sous lui, ADR-007) et `name` (minuscules, chiffres, `_` :
  ce que les formules de 7.6 appelleront) uniques dans la version. Même `id` avec un autre `name` = renommée ; `id` absent d'une
  version plus récente = supprimée : c'est ce que 7.8 signalera. Pas de champ `formula` encore : 7.6 l'ajoutera, facultatif.
- **Une version n'est pas modifiée une fois une fiche liée** (7.5) : éditer fera une nouvelle version. Rien ne l'impose en 7.2
  (aucune fiche n'existe ; l'éditeur de 7.3 écrira dans la dernière version tant qu'elle est libre). `nextVersion` copie les
  variables et les zones qui **tiennent encore** sur le nouveau PDF et en compte les abandonnées.
- **Stockage** : migration 10 de la bibliothèque, tables `sheet_templates` et `sheet_template_versions` (une ligne JSON par
  version, clé `(template_id, number)`). Le PDF est copié dans `<données>/sheets/<file>.pdf` : **une copie par PDF nouveau,
  jamais partagée entre templates** (identifiant fait par la page, sans majuscule ni point ; Rust n'accepte rien
  d'autre), donc supprimer un template n'a jamais à compter qui d'autre utilise un fichier. Deux versions sur le même PDF
  (même empreinte) partagent la copie. **Écarté** : un fichier nommé par son empreinte, partagé (pas de doublon, mais
  comptage de références entre corbeille, bibliothèque et packs).
- **Native** (`sheet_files.rs`, aucune dépendance) : `keep_sheet` (octets en corps brut de l'appel, nom dans l'en-tête `file` ;
  PDF reconnu à son contenu, 64 Mo, **jamais par-dessus une copie**, rien ne reste d'une écriture ratée), `read_sheet` (même
  message binaire que `pick_pdf`, `missing` si absent), `erase_sheets` (absent = pas une erreur). La page ne nomme jamais un
  chemin. Rust ne calcule pas l'empreinte : **la page la revérifie à chaque lecture** (`SheetFileError` `corrupted` si le
  fichier a changé, `missing` s'il a disparu) et refuse alors d'ouvrir.
- **Ordre des écritures** (`library.ts`) : la copie avant la ligne qui la nomme, et la copie repart si la ligne échoue ; un crash
  entre les deux laisse au pire un fichier orphelin (inoffensif, voir « Dette »). Le viewer garde désormais les octets du PDF
  affiché (`bytes`, libérés avec le document) pour pouvoir le copier sans le relire.
- **Corbeille** : le type `sheetTemplate` (payload = le template entier). Supprimer ne touche pas aux fichiers ; la suppression
  définitive les efface (`purge`) et l'historique du template est oublié. Renommer est annulable ; créer et ajouter une version ne
  le sont pas (supprimer le template est annulable, mais pas une version : pas de suppression de version en 7.2).
- **Écran** : sous le titre de « Feuilles de personnage », un volet « Bibliothèque de templates » : enregistrer le PDF affiché
  (nom proposé = nom du fichier), lister, ouvrir une version, nouvelle version avec le PDF affiché, renommer, supprimer. Rien
  n'édite encore les zones (7.3). Fenêtre principale seulement : le module n'est pas détachable.
- **Smoke test** : la vraie base et les vrais fichiers : créer, relire, refuser d'écraser, refuser un non-PDF et un nom hors
  dossier, corbeille, restauration, suppression définitive qui efface la copie.

## ADR-046 — Éditeur de zones d'un template (phase 7.3 ; applique ADR-045)
- **Où** : `src/lib/sheets/editor/`, TypeScript pur sauf `editor.svelte.ts` (l'état réactif) et `ui/`. Tout est en **points sur la
  page telle qu'affichée** (ADR-045) : l'écran ne fait que convertir des pixels (`k` = largeur affichée / largeur de la page en
  points), donc le zoom ne change rien aux données. `geometry` (rectangles, poignées, bornes), `snap` (magnétisme), `drag`
  (aperçu d'un glisser), `doc` (changements du document : zones et variables), `history` (annuler/rétablir), `keys`
  (clavier), `pending` (enregistrement à la fermeture).
- **Document immuable, historique par instantanés** : chaque changement renvoie un nouveau `EditorDoc` (le même objet quand rien
  ne change : pas d'étape vide) ; l'historique est une pile d'instantanés (200 au plus). Un glisser n'est **qu'un aperçu** jusqu'au
  relâchement : une étape. Une suite de flèches sur la même sélection est une seule étape (`key`). **Écarté** : l'historique
  global de l'application (`$lib/history`), conçu pour des actions persistées une à une ; ici rien n'est écrit avant « Enregistrer ».
  Ctrl+Z / Ctrl+Y dans l'éditeur sont ceux de l'éditeur (l'événement est arrêté) ; ailleurs ils restent ceux de l'application.
- **Dessiner, déplacer, redimensionner** : tirer sur le papier dessine une zone du type choisi (un simple clic n'en fait pas, il
  désélectionne) ; tirer une zone la déplace avec le reste de la sélection (ensemble, pour garder leurs positions relatives) ;
  huit poignées pour une zone seule. Toute zone reste **dans sa page** et ≥ 6 pt de côté (`MIN_SIZE`) ; les zones verrouillées ne
  bougent, ne changent de taille ni ne se suppriment (on déverrouille d'abord). Champs X / Y / largeur / hauteur pour la
  précision et pour le clavier seul.
- **Magnétisme** : bords et milieu de la page et des **autres** zones de la page, à 6 px d'écran (donc `6 / k` points) ; seuls les
  côtés tenus sont attirés (déplacement : côtés et milieu ; redimensionnement : côtés de la poignée ; dessin : les deux coins).
  Les repères s'affichent pendant le geste ; **Alt** maintenu le coupe, une case le coupe pour de bon. Pas de grille (à noter en
  dette si on la réclame).
- **Sélection** : sur **une seule page** à la fois (cliquer sur une autre page repart d'une sélection neuve), Maj/Ctrl+clic ajoute ou
  retire, Ctrl+A prend toute la page.
- **Copie entre pages** : Ctrl+C mémorise les zones choisies ; Ctrl+V (ou le bouton « Coller sur la page N », N = page lue) les
  pose sur la page où l'on est, **au même endroit**, décalées de 12 pt tant qu'une zone y est déjà exactement là, et ramenées
  dans la page si elle est plus petite. Les copies sont **déverrouillées** et gardent la **variable** de l'original : le même nom
  répété sur deux pages montre la même valeur (une variable peut avoir plusieurs zones).
- **Variables** : « Nouvelle variable » en crée une pour la zone, du type de sa sorte, nommée d'après l'étiquette (`slug` : sans
  accent, minuscules, `_`, 30 caractères au plus, `_2`, `_3`… si pris). Changer la sorte d'une zone la délie si le type ne
  convient plus. Un nom déjà pris n'est pas accepté (c'est la clef des formules de 7.6) ; supprimer une variable délie ses zones.
  Les variables sans zone restent (7.6 en aura besoin pour des valeurs calculées).
- **Enregistrer** : `store.updateVersion` + `library.saveContent` écrivent **dans la dernière version** (seule éditable : ADR-045),
  après `parseVersion` ; l'écran « Éditer les zones » d'un template ouvre son PDF puis l'éditeur. Un enregistrement en cours est
  attendu, pas répété ; en cas d'échec le document reste « non enregistré ». Quitter l'écran enregistre sans demander ;
  **fermer l'éditeur** avec des changements demande (enregistrer et fermer / fermer sans enregistrer / continuer) ; **quitter
  l'application** enregistre d'abord (`flushEditor`, comme le journal).
- **Pendant l'édition**, la bibliothèque est masquée et « Ouvrir un autre PDF » désactivé : le PDF affiché ne peut pas changer sous
  l'éditeur. Pas de nouvelle version créée par l'éditeur (la bibliothèque le fait déjà avec « Nouvelle version »).
- **Aucune dépendance, aucune migration.** Couverture 100 % étendue à `editor/*.ts` (dont `editor.svelte.ts`) ; les composants sont
  vérifiés dans l'application et dans Chromium.

## ADR-047 — Import des champs AcroForm comme zones de départ (phase 7.4 ; applique ADR-003 et ADR-046)
- **Où** : `src/lib/sheets/acroform/` (TypeScript pur : `read` traduit une annotation pdf.js en `FormField`, `import` fait les zones
  et les variables), `PdfDocument.fields()` (`pdf.ts`, seul endroit qui touche pdf.js), `editor.importFields()` et un bouton
  « Importer les champs du PDF » dans le panneau de l'éditeur. Aucune dépendance, aucune migration.
- **Lecture** : `getAnnotations()` de chaque page (ADR-003 : les champs sont lus, **le JavaScript du PDF n'est
  jamais exécuté**). Le rectangle PDF (origine en bas à gauche) passe par `convertToViewportPoint` du viewport à l'échelle 1,
  **rotation de la page comprise**, pour tomber dans le repère des zones (ADR-045) ; arrondi au centième. Au plus 10 000 widgets
  lus par PDF (`MAX_FIELDS`) : au-delà ce n'est pas une feuille, et le modèle n'en garde que 2 000.
- **Correspondance** : texte → `text`, texte multiligne → `multiline`, case à cocher → `checkbox`, liste ou menu déroulant →
  `text` (la valeur choisie est du texte ; la liste des choix n'est pas gardée). Alignement (`Q`) et corps (`DA`, 0 = ajusté →
  `null`) repris ; une case à cocher est toujours centrée. Étiquette de la zone et de la variable = l'infobulle (`TU`) du champ,
  sinon la dernière partie de son nom sans indice (`Page1[0].Name[0]` → `Name`). Nom de la variable = cette étiquette passée
  par `slug` (`name`, `name_2`… si pris, même contre des variables déjà là).
- **Un champ, une variable** : des widgets de même nom complet sont **un seul champ** pour AcroForm (même valeur partout) : ils
  partagent la variable, quelle que soit leur page ; une zone par widget. Deux champs de même nom mais de types différents
  (texte et case) ont chacun la leur. Un champ sans nom reçoit une zone sans variable.
- **Ce qui est laissé de côté, et compté** (`ImportReport`, affiché sous le bouton) : boutons radio, boutons-poussoirs et
  signatures (une zone n'en tient pas : un groupe radio demanderait une valeur à choix), champs cachés (drapeaux Hidden/NoView),
  champs hors page (aucune partie sur la page ; un champ qui déborde est ramené dans la page, un champ minuscule est porté à
  6 pt), champs de trop pour les limites du template, champs déjà couverts. Les champs en lecture seule **sont importés** : ce sont
  souvent des valeurs calculées, que 7.6 saura calculer ; on les supprime à la main sinon.
- **Ajout seul, jamais un remplacement** : une zone déjà à cet endroit de cette page (dessinée à la main, ou importée) fait
  laisser le champ, donc importer deux fois n'ajoute rien et ne touche pas à ce qui a été retouché. Les zones sont ajoutées dans
  l'ordre de lecture (page, haut en bas, gauche à droite). L'import est **une seule étape** de l'historique (Ctrl+Z l'annule
  d'un coup) et **sélectionne** les zones ajoutées ; il s'applique au document tel qu'il est quand la lecture finit (ce que
  le joueur a fait pendant ce temps est gardé).
- **Écarté** : deviner le type « nombre » d'après le nom ou l'action de format du champ (trop de faux positifs : une zone
  « nombre » refuserait ensuite du texte) ; remplacer les zones existantes ; importer en créant une nouvelle version.
- **Vérifié** : pdf.js réel sur un PDF de notre fabrication (`makePdf` sait faire des champs, des liens, des pages tournées) ;
  smoke test (lecture par le vrai worker, import, version acceptée par `parseVersion`) ; trois feuilles réelles dans
  Chromium : 5e 2014 → 332 zones et 4 boutons radio laissés (336 widgets, comme au spike), CPR → 486 zones et 412 variables, 2024 → aucun champ.

## ADR-048 — Fiches de personnage : saisie sur la feuille, valeurs séparées du PDF (phase 7.5 ; applique ADR-007, ADR-045 et ADR-046)
- **Où vivent les fiches** : dans la **base de la campagne** (migration 11 des campagnes, table `sheets` : `id`, `name`, `template_id`,
  `template_version`, `data` = JSON `{ <id de variable>: valeur }`, dates). Une fiche suit donc sa campagne (corbeille, archive, export zip,
  copie) ; sans clé étrangère (le template est dans la bibliothèque, une autre base). Une copie « modèle » de campagne **vide** les fiches
  (`DELETE FROM sheets` dans `FRESH_START` : ce sont des valeurs jouées, comme le journal). Il faut une campagne en cours pour avoir des fiches ;
  sans elle l'écran l'explique. **Écarté** : les ranger dans la bibliothèque avec un `campaign_id` (aucune sortie avec la campagne, orphelines
  à sa suppression).
- **Valeurs** (`src/lib/sheets/play/`, TypeScript pur) : texte, nombre ou case cochée, rangés sous l'`id` de la variable (ADR-007), **jamais
  dans le PDF**. Seul ce qui a une valeur est gardé : texte vide, case décochée et nombre effacé retirent la clé. Bornes : 5 000 caractères,
  |nombre| ≤ 10¹², 2 000 valeurs par fiche. `cleanValue` décide d'après le **type de la variable** ; `parseValues` (lecture de la base ou de la
  corbeille) ne garde que des primitives valides mais **conserve les clés qu'aucune variable du template ne porte** (7.8 en décidera : lire
  ne perd rien). Un `__proto__` est une clé comme une autre (`Object.fromEntries`, jamais d'affectation). Une valeur d'un autre type que
  celui de sa variable n'est pas affichée (mais gardée).
- **Nombres** : saisis en texte (`parseNumber` : virgule ou point, espaces, `−` typographique), le **dernier nombre valide est gardé** tant que
  la saisie n'en est pas un (la zone est marquée `aria-invalid`, avec une infobulle) ; quitter la zone remet l'affichage de la valeur gardée.
  Effacer la zone retire la valeur. Aucun minimum, maximum ni pas : ils viendront avec les formules (7.6) s'ils sont voulus.
- **Une fiche est liée à une version** (`template_id` + `template_version`) et n'en change pas (7.8). **Une version utilisée n'est plus
  modifiable** : créer la fiche **marque** la version dans la bibliothèque (migration 11 : `sheet_version_locks`, sans clé étrangère, car les
  fiches sont dans d'autres bases ; la marque est posée **avant** la fiche : une marque sans fiche est inoffensive, une fiche sans marque
  ne doit jamais exister). `saveContent` refuse alors (`VersionLockedError`). « Éditer les zones » appelle `editable` : si la dernière version
  est marquée, **une nouvelle version est faite sur le même PDF** (même copie, zones et variables reprises, `nextVersion`) et c'est elle qui
  s'édite ; l'éditeur affiche son numéro. Les marques ne disparaissent qu'avec la suppression **définitive** du template (`purge`) : la
  corbeille et la restauration les gardent.
- **Écran** (`sheets/play/ui/`) : `SheetList` (fiches de la campagne en cours : créer à partir de la dernière version d'un template, ouvrir,
  renommer, supprimer ; masquée pendant l'édition ou la saisie), `PlayBar` (nom, template, état de l'enregistrement, fermer), `PlayLayer`
  (une zone = un champ natif **par-dessus la page** : `input` pour le texte et le nombre, `textarea` pour le multiligne, case à cocher centrée
  de la taille du petit côté ; position et corps en points × échelle, donc le zoom ne change rien aux données). Les zones **sans variable**
  n'ont pas de champ. Plusieurs zones d'une même variable montrent la même valeur. Corps : celui de la zone, sinon 70 % de sa hauteur
  entre 6 et 12 pt, 10 pt pour un paragraphe. L'encre est **sombre quel que soit le skin** (`INK`, comme le papier blanc de `pdf.ts`) et
  `color-scheme: light` : le papier ne change pas avec la peau ; le reste (fond des champs, bord, focus) vient des jetons de skin.
- **Enregistrement** : `createAutosave` du journal (800 ms de pause, 5 s au plus, un à la fois, une valeur non enregistrée est gardée),
  par `play.svelte.ts`. Fermer la fiche enregistre d'abord ; en cas d'échec la barre propose de réessayer ou de fermer sans enregistrer.
  Quitter l'écran enregistre ; quitter l'application enregistre aussi (`setPendingSave` / `flushEditor`, la même fente que l'éditeur de zones :
  les deux modes ne sont jamais ouverts ensemble). Ouvrir une fiche relit ses valeurs dans la base (ce que la liste affichait peut être ancien).
- **Corbeille et historique** : type `characterSheet` dans la base de la campagne ; supprimer, créer et renommer sont annulables
  (`history.sheetAdd`, `history.sheetRename`) ; les valeurs saisies ne le sont pas (pas d'annulation de frappe : Ctrl+Z reste celui du champ).
- **Pas détachable** : comme le reste du module (ADR-045), seule la fenêtre principale lit et écrit.
- **Aucune dépendance.** Couverture 100 % étendue à `play/*.ts` (sauf `service.svelte.ts`, que le smoke test exécute par ses éléments).
- **Vérifié** : smoke test (vraies bases SQLite : fiche créée, valeurs relues à l'identique, version marquée, `saveContent` refusé, nouvelle
  version sur la même copie, fiche à la corbeille de la campagne et rétablie) ; Chromium sur la feuille réelle 5e 2014 (332 zones importées).

## ADR-049 — Variables calculées, formules déclaratives et widgets rapides (phase 7.6 ; applique ADR-003, ADR-045 et ADR-048)
- **Un langage de formules écrit à la main, jamais exécuté comme du code** (`src/lib/sheets/formula/`, TypeScript pur, **aucune dépendance**).
  `parse` (lexeur + descente récursive → arbre), `evaluate` (arbre + `lookup` → nombre), `compile` (vérification d'une version, ordre de calcul,
  `computeValues`). Ni `eval`, ni `Function`, ni accès à autre chose que les nombres fournis. **Écarté** : une bibliothèque d'expressions
  (surface d'attaque et poids pour un besoin de dix lignes de grammaire), le JavaScript des PDF (ADR-003 : jamais exécuté).
- **Grammaire** : nombres (`12`, `2.5`, `.5`), noms de variables (`VARIABLE_NAME` : minuscules, chiffres, `_`), `+ - * / %`, signe unaire,
  comparaisons `< <= > >= == !=` (donnent 1 ou 0), parenthèses, et les fonctions `abs ceil floor trunc round(x[, décimales]) min max clamp(x, bas, haut)
  if(cond, a, b)` (`if` n'évalue que la branche prise : `if(d, 10 / d, 0)` ne divise pas par zéro). Un nom suivi de `(` est une fonction, jamais
  une variable. Bornes (`FORMULA_LIMITS`) : 500 caractères, imbrication 32, 200 nœuds, |nombre| ≤ 10¹² ; les dépassements sont des erreurs
  nommées (`FormulaErrorCode`) avec la **position**, pas des exceptions. `round` arrondit au plus proche, les moitiés vers le haut.
- **Valeurs** : un nombre non saisi vaut **0**, une case cochée **1**, décochée 0 ; un texte ne peut pas être lu (`notNumber`). Un résultat
  arrondi à 9 décimales (`0.1 + 0.2` = `0.3`). **Pas de valeur** (`undefined`, zone vide, jamais une erreur affichée) pour une division ou un modulo
  par zéro, un résultat hors bornes, et tout ce qui en dépend.
- **Variable calculée** : `Variable.formula?` (facultatif : les templates déjà enregistrés restent valides ; `format` reste 1), **nombre seulement**.
  Sa valeur **n'est jamais rangée dans la fiche** (ADR-048) : elle est refaite à chaque lecture (`play.valueOf`), donc une valeur restée sous
  son `id` d'avant la formule est ignorée, et changer la formule change toutes les fiches de la version suivante sans migration.
  `parseVersion` fait `compile` : formule illisible, nom inconnu, variable texte lue, **cycle** (directement ou par d'autres formules) →
  `TemplateError('invalidFormula')`. Les noms sont la clef des formules : **renommer une variable réécrit** les formules qui l'appellent
  (au niveau des jetons, le reste du texte est conservé) ; une renomination que les formules ne pourraient pas suivre est refusée ;
  **supprimer une variable lue par une formule est refusé** (le bouton dit par qui elle est lue).
- **Widgets** : deux sortes de zone de plus, `counter` et `gauge`, **nombre saisi** (une zone de ces sortes ne peut pas montrer une variable
  calculée, `mismatch`). `Zone.step?` (> 0, ≤ 10⁶, 1 si absent) pour les deux ; `Zone.max?` (id d'une variable nombre, **pas la sienne**,
  calculée ou saisie) pour la jauge seule. Champs absents quand ils valent leur défaut (relecture identique, `parseZone` les refuse sur une autre sorte).
  Compteur : boutons − et +, flèches haut et bas dans le champ, aucune borne. Jauge : tenue entre **0 et son maximum** par les boutons **et** par la
  saisie (`play.set`) ; sans maximum (aucune variable, ou valeur absente, nulle ou négative) elle n'a pas de plafond et ne se remplit pas. Le remplissage
  suit le maximum du moment (une valeur gardée au-dessus d'un maximum redescendu montre une jauge pleine, sans être modifiée). Les PV temporaires
  ne sont pas modélisés : un compteur à côté. Un pas décimal reste juste (`tidy`, 9 décimales).
- **Écran de jeu** : une zone nombre liée à une variable calculée est en **lecture seule** (`readonly`, `aria-readonly`, infobulle), sans fond de champ.
  Compteur et jauge : un groupe nommé par la zone (`role="group"`), boutons `tabindex="-1"` (le clavier a les flèches : pas trois arrêts de Tab par
  compteur), remplissage derrière le nombre en `color-mix` du jeton d'accent, encre sombre comme le reste de la feuille.
- **Éditeur** : les sortes « Compteur » et « Jauge » ; pas et maximum de la zone choisie ; **champ « Formule » sur chaque variable nombre** (vide = saisie
  sur la feuille). Une formule fausse **n'est pas appliquée** : le texte reste dans le champ avec le message de l'erreur (position comprise), le document
  reste enregistrable. « Nouvelle variable calculée » crée une variable sans zone (`formule` = `0`), pour les valeurs intermédiaires. Changer de sorte
  retire pas et maximum de l'ancienne ; donner une formule à une variable qu'un compteur ou une jauge montrait délie ces zones.
- **Pas fait ici** : les valeurs calculées ne vont ni dans les jets (7.7) ni dans l'export (7.9) — `computeValues` est la source qu'ils liront ;
  pas de variables texte calculées ; pas de PV temporaires ; pas de minimum d'un compteur.
- **Vérifié** : voir `docs/STATE.md` (smoke test : formules et jauge dans la vraie base, cycle refusé, calcul dans la vraie page).

## ADR-050 — Jets de dés depuis une zone de la feuille (phase 7.7 ; applique ADR-041, ADR-045 et ADR-049)
- **Une sorte de zone de plus : `roll`**, un bouton posé sur la feuille. `Zone.roll?` (obligatoire sur cette sorte, refusé sur les autres) est une
  **notation de dés où `{formule}` vaut un nombre de la fiche** : `1d20 + {mod_force}`, `{niveau}d6`, `2d6 + {mod_force * 2}`. Le nom de la zone
  (son étiquette) dit ce que l'on lance. Une zone `roll` ne montre **aucune variable** (`variable` reste `null`, sinon `mismatch` ; `VARIABLE_TYPE_OF.roll`
  vaut `null`) : elle lit les variables dans sa notation. Aucune migration, `format` reste 1, les templates déjà enregistrés restent valides.
  **Écarté** : un jet porté par n'importe quelle zone (bouton dans un coin d'une zone nombre) — plus de cas à l'écran et à l'éditeur pour un gain
  faible : on dessine la zone de jet par-dessus le modificateur imprimé ; des noms de variables dans la notation sans accolades (ambigus avec les
  modificateurs de dés : `d`, `k`, `r`, `!`).
- **Les accolades contiennent les formules d'ADR-049**, rien de plus (`src/lib/sheets/roll/template.ts`, pur, **aucune dépendance**) : mêmes valeurs
  (nombre non saisi = 0, case cochée = 1), même évaluation, donc **aucun accès à autre chose que les nombres de la fiche**, aucun `eval`. Bornes
  (`ROLL_LIMITS`) : 200 caractères, 10 formules. Le résultat de chaque formule est **arrondi à l'entier** ; un nombre négatif est **plié dans le signe
  qui le précède** (`+ -2` s'écrit `- 2`, `- -2` `+ 2`) pour que le parseur de dés le lise ; `{x}` négatif en tête s'écrit `-2`. **Pas de valeur** (division
  par zéro…) → **pas de jet** : « ne peut pas être lancé », jamais un 0 silencieux.
- **Validation** (`checkRoll`, appelée par `parseVersion` et par l'éditeur) : accolade non fermée ou vide, formule illisible (position dans la notation),
  nom inconnu, variable texte, trop de formules, et **notation de dés invalide une fois les nombres remplacés par 1** (on ne peut pas connaître les vrais
  nombres à l'édition ; une formule sans valeur pour 1, par exemple `1 / (x - 1)`, n'est pas contrôlée plus loin). Erreur de version : `TemplateError('invalidRoll')`.
  Ce que les nombres de la fiche donneront (0 dé, trop de dés…) est dit **au moment du jet** (le message du moteur de dés).
- **Éditeur** : sorte « Jet de dés » (zone dessinée avec `1d20` par défaut, centrée) ; champ « Jet » (le texte reste dans le champ avec le message
  de l'erreur si la notation est fausse, comme les formules) ; pas de liste de variable pour cette sorte. **Renommer une variable réécrit les accolades**
  des jets qui l'appellent (`renameInRoll`, au niveau des jetons) ; **supprimer une variable lue par un jet est refusé** (« Lue par : … » nomme les
  formules **et** les zones de jet). Changer de sorte retire `roll` (et ajoute `1d20` quand on devient un jet).
- **Jouer** : un clic (ou Entrée) sur la zone lance **avec le même moteur et le même historique que l'écran Dés** (`roller.svelte.ts` : le jet est dans
  l'historique avec la campagne et la scène, et c'est le dernier jet de l'application). L'infobulle de la zone donne **la notation telle qu'elle serait
  lancée** (`Attaque : 1d20 + 3`) ; la notation gardée dans l'historique est la notation **résolue**, donc relançable depuis l'historique. Les valeurs
  calculées (ADR-049) servent enfin : `play.notationOf` lit `computeValues`. **Rien n'est écrit dans la fiche** (ni résultat, ni variable).
- **Résultat et journal** : une carte dans la barre de la fiche (nom du jet, notation, total, détail des dés repliable avec `RollDetail`, annonce
  `role="status"`), un échec dans une alerte. **« Ajouter au journal »** réutilise `SendToJournal` et `rollBlock` (ADR-041) : le bloc est le jet **précédé
  du nom de la zone** dans la citation (`> **Attaque**`, une ligne vide, puis le jet et son détail), figé tel qu'il est dit à l'insertion. Pas d'ajout
  automatique : le joueur choisit (un jet de dés n'est pas toujours un événement du récit).
- **Pas fait ici** : le résultat du jet n'est pas gardé dans la fiche ; pas de jet avec avantage/désavantage choisi au clic (la notation peut les contenir :
  `2d20kh1 + {mod}`) ; pas de dés avec une étiquette dans l'historique des jets (le nom reste dans la carte et le journal) ; les nombres décimaux sont arrondis.
- **Vérifié** : voir `docs/STATE.md`.

## ADR-051 — Mettre une fiche sur une nouvelle version de son template (phase 7.8 ; applique ADR-045 et ADR-048)
- **Les valeurs d'une fiche sont rangées sous l'id des variables, stable d'une version à l'autre** (ADR-045) : changer de version n'est donc **pas** une
  conversion de formats mais un calcul sur les ids (`src/lib/sheets/upgrade/plan.ts`, pur, **aucune dépendance**, aucune migration). `planUpgrade(valeurs,
  ancienne, nouvelle)` donne les nouvelles valeurs et un compte rendu : **variables ajoutées** (vides), **renommées** (même id, autre nom ou autre
  étiquette : la valeur suit), **supprimées** (avec ce qu'elles contenaient : la valeur est perdue), et **valeurs écartées** pour une variable qui existe
  encore : `retyped` (le type a changé et la valeur n'y va plus : aucune conversion, un texte n'est jamais deviné en nombre), `calculated` (la variable
  est maintenant calculée, ADR-049, elle ne se saisit plus) et `unknown` (une clé que **aucune** version n'a : une base venue d'ailleurs ; ADR-048 la
  gardait « jusqu'à 7.8 » : elle est écartée ici et dite).
- **Toujours vers la dernière version**, depuis n'importe quelle version plus ancienne (le calcul va direct d'une version à l'autre, sans passer par les
  intermédiaires : les ids sont stables). **Écarté** : choisir une version intermédiaire (plus d'états à tester pour un cas qui ne sert qu'à qui s'est
  trompé ; les versions anciennes restent dans la bibliothèque) ; une mise à jour automatique à l'ouverture (le joueur ne doit pas voir ses valeurs
  changer sans l'avoir demandé).
- **Le joueur voit avant d'accepter** : dans la liste des fiches, « Mettre à jour… » apparaît quand le template a une version plus récente ; il ouvre un
  panneau (`upgrade/ui/UpgradePanel.svelte`) avec la note de la version, le nombre de valeurs qui suivent, les ajouts et renommages, et **en alerte les
  valeurs qui ne suivront pas** (étiquette et valeur raccourcie). Rien n'est écrit tant qu'il n'a pas confirmé. Le plan est **recalculé depuis la base** à
  l'ouverture du panneau et à la confirmation (ce qui a été saisi depuis est dans la base, pas dans la liste).
- **Écriture en une fois** (`sheetLibrary.move`, `store.moveSheet`) : la version visée est **verrouillée avant** que la fiche s'y pose (ADR-045), puis la
  version et les valeurs changent dans **une seule transaction**. Le déplacement est **refusé** si la fiche a disparu ou n'est plus sur la version de départ
  (un autre changement est passé entre-temps) : rien n'est écrit.
- **Annulable** (historique d'annulation de l'application) : annuler remet la version d'avant et **les valeurs écartées**, mais garde ce qui a été saisi
  depuis pour les variables qui avaient suivi (`undoValues` : ce qui est resté derrière vient d'avant, ce qui a suivi vient de maintenant, donc une valeur
  vidée depuis ne revient pas). N'agit que si la fiche est encore sur la version visée. Refaire recalcule le plan sur les valeurs du moment.
- **Pas fait ici** : les verrous de version ne sont jamais relâchés (une version qu'aucune fiche n'utilise plus reste verrouillée : l'éditeur en fait une
  nouvelle, sans autre mal) ; pas de mise à jour de plusieurs fiches à la fois ; pas de conversion de type ; pas de lien de renommage entre variables
  d'ids différents (une variable supprimée puis recréée a un autre id : ses valeurs sont perdues, et dites).
- **Vérifié** : voir `docs/STATE.md`.

## ADR-052 — Export PDF aplati et historique des valeurs d'une fiche (phase 7.9 ; applique ADR-003, ADR-045, ADR-048 et ADR-051)
- **Nouvelles dépendances directes** (déjà décidées par ADR-003, validées par le spike 0.3) : `@cantoo/pdf-lib` **2.11.1** (MIT) et `fontkit` **3.0.0** (MIT ;
  la version liée à pdf-lib plante au sous-ensemble de police). Elles ne sont **chargées qu'à l'export** (`import()` dans `export/flatten.ts`) : elles ne pèsent
  pas sur le démarrage. **Police** : *Noto Sans Regular* (SIL OFL 1.1, 620 Ko) dans `static/fonts/` avec son texte de licence, servie par l'application (aucun
  accès réseau), **embarquée en sous-ensemble** dans le PDF (quelques Ko par export). Listée dans `docs/CONTENT_LICENSES.md`.
- **Aplati** : les valeurs sont **dessinées** sur les pages (texte, trait pour une case cochée), les **widgets AcroForm sont retirés** de chaque page et
  `AcroForm` du catalogue aussi (ADR-003 : `form.flatten()` échoue sur les champs texte enrichi) ; les liens restent. **Le PDF d'origine n'est jamais modifié** :
  on charge ses octets, on écrit un autre fichier. Le JavaScript du PDF n'est jamais exécuté. Un PDF dont les pages ne sont **plus celles de la version**
  (nombre ou taille à 1,5 pt près) est refusé (`ExportError('mismatch')`), un PDF protégé ou illisible aussi.
- **Ce qui s'écrit** (`export/content.ts`, `marksOf`) : les zones **qui ont une valeur**, dans l'ordre des zones — texte, nombre, compteur, jauge (le nombre), case
  cochée (un trait en « v », jamais un glyphe : il ne dépend pas de la police), et **les variables calculées** (`computeValues`, ADR-049 le disait). Une zone sans
  variable, sans valeur, une case non cochée et **un bouton de jet** n'écrivent rien. Mêmes valeurs que l'écran : `String(nombre)`, sans mise en forme de langue.
- **Où** (`export/geometry.ts`, pur) : les zones sont en points **sur la page telle qu'affichée** (ADR-045) ; le calcul les ramène à l'espace de l'utilisateur du PDF
  avec la **boîte de rognage** (bornée par la boîte de média, comme pdf.js) et la **rotation** de la page (0, 90, 180, 270 ; un multiple négatif ou > 360 est
  ramené), et écrit le texte **à l'angle de la page** pour qu'il se lise à l'endroit. Vérifié contre pdf.js lui-même : le texte relu retombe au bon endroit
  sur les quatre rotations et avec une boîte de rognage.
- **Mise en page** (`export/layout.ts`, pur, reçoit la mesure d'un texte) : une ligne est centrée sur la hauteur de la zone, **réduite pour tenir** (jusqu'à 5 pt) puis
  **coupée** ; un paragraphe est **coupé aux mots** (un mot plus large que la zone est cassé), garde les retours à la ligne saisis, s'arrête au bas de la zone.
  Ce qui est coupé est **compté et dit** (« n textes trop longs ont été coupés »). Un caractère que la police n'a pas (hors latin, grec, cyrillique) s'écrit `?` et est
  **compté et dit** : jamais un carré vide en silence. Encre `#1b1b1b` (comme l'écran : ADR-048), jamais une couleur de skin.
- **Enregistrer un PDF** : commande `export_pdf` (Rust, `files.rs`), les octets en **corps brut** (comme `keep_sheet`), le titre de la boîte et le nom proposé en
  en-têtes **encodés en pour-cent** (un en-tête est en ASCII ; décodé à la main, testé). Elle **vérifie que c'est un PDF** et n'écrit que là où le joueur a
  choisi : la page ne nomme jamais un chemin. Boutons « Exporter en PDF » dans la liste des fiches et dans la barre d'une fiche ouverte (ce qui a été saisi est
  enregistré d'abord : l'export lit la base).
- **Historique** (`src/lib/sheets/history/`, migration 12 des campagnes, table `sheet_snapshots`) : un **point** est une copie des valeurs de la fiche et de sa version
  de template, avec une étiquette facultative et son **origine** : `manual` (le joueur : « Enregistrer un point », dans la liste ou la barre de la fiche),
  `upgrade` (l'application, **dans la même écriture** que la mise à jour de version d'ADR-051) ou `restore` (avant de remettre un point). Les points du joueur sont
  **au plus 100 par fiche** (le 101ᵉ est refusé, jamais un ancien supprimé à sa place) ; ceux de l'application **20** : les plus anciens partent (`pruneAutomatic`).
  **Restaurer** remet les valeurs d'un point **après avoir gardé ce que la fiche contenait** : on ne perd rien en revenant, et on peut revenir sur le retour. Un point
  fait sur une **autre version** du template est porté sur celle de la fiche **comme une mise à jour** (`planUpgrade`, dans un sens ou dans l'autre) et le nombre de valeurs
  qui n'ont pas suivi est dit. Annuler la mise à jour (ADR-051) ne garde pas de point : c'est un retour exact. **Corbeille** : une fiche supprimée emporte son
  historique (la charge utile de la corbeille le contient) et le rend à la restauration ; aucun point ne reste orphelin.
- **Écarté** : un point pris à chaque frappe ou à intervalle (du bruit, et des données sans que le joueur l'ait voulu) ; comparer deux points valeur par valeur
  (reste à faire si le besoin vient) ; exporter plusieurs fiches à la fois ; une police au choix ou plusieurs graisses ; les modes de fusion des PDF d'origine.
- **Pas fait ici** : les images de zone (pas de sorte `image`) ; l'écriture droite-gauche et les scripts complexes (la police est un latin / grec / cyrillique) ; un
  choix de la mise en page d'un texte coupé (taille minimale, ellipse) ; le PDF exporté ne garde ni signet ni étiquettes d'accessibilité que le PDF d'origine
  n'aurait pas.
- **Vérifié** : voir `docs/STATE.md`.

## ADR-053 — Packs de templates de feuille (phase 7.10 ; applique ADR-007, ADR-045 et ADR-044)
- **Un pack est un fichier JSON sans PDF** (`src/lib/sheets/pack/pack.ts`, TypeScript pur, **aucune dépendance**, aucune migration) : `kind: "tome-terminal/sheet-template"`,
  `format: 1`, le nom, la note, **la référence du PDF** (empreinte SHA-256, taille, nom d'origine, taille des pages) et les **zones et variables** de la dernière version
  d'un template. Il ne contient **ni le PDF, ni une page, ni le nom de la copie gardée** (un identifiant interne) : seule la géométrie et les noms que le joueur a donnés.
  Il se partage donc sans partager une feuille protégée (CLAUDE.md : jamais de PDF protégé dans le dépôt) ; **qui l'importe doit avoir le fichier**.
- **Une version, la dernière** : les versions plus anciennes sont ce sur quoi des fiches ont été faites chez leur auteur ; un pack est ce qu'on partage, pas un historique.
  Importé, il donne un **nouveau template de version 1**. **Écarté** : un pack à plusieurs versions (il faudrait le PDF de chacune) ; l'importer comme **nouvelle version
  d'un template existant** (il faudrait relier les ids de variables entre deux bibliothèques ; reste à faire si le besoin vient, et 7.8 sait déjà passer une fiche d'une
  version à l'autre) ; auteur et licence dans le pack (champs sans usage tant qu'aucun écran ne les montre).
- **Rien n'est cru** : `readPack` borne le fichier (3 millions de caractères), vérifie `kind` et `format`, puis passe le contenu par **`parseVersion`**, exactement comme une
  version lue de la base (formes, bornes, doublons, formules, jets, zones dans leur page) : les erreurs sont `PackError` (`tooLarge`, `notJson`, `notPack`,
  `unsupportedFormat`, `invalidName`, `invalid` + la raison de `TemplateError`, `hash`). Le résultat est **un objet neuf** avec les seuls champs connus : un champ en
  trop, un nom de copie ou un chemin glissé dans le fichier ne va nulle part.
- **Importer** : « Importer un pack… » lit le fichier (boîte système, le joueur ne nomme jamais un chemin) et **attend le PDF** : le panneau dit lequel (nom d'origine,
  pages, **empreinte courte**) ; le joueur l'ouvre comme n'importe quel PDF de l'écran Feuilles et le panneau **compare les empreintes** : « c'est bien celui du pack »
  ou « empreinte ouverte x, attendue y ». **Le bouton « Créer le template » n'est actif que si elles sont égales**, et la bibliothèque **refuse encore** (`hash`) si
  on la contourne : l'empreinte est le seul lien entre des zones et le fichier qu'elles décrivent. Les zones sont revérifiées contre les pages **mesurées sur le fichier
  ouvert** (même fichier, mêmes pages ; une mesure d'une autre version de pdf.js ne rend pas le pack invalide). Le PDF est copié dans le dossier de données comme
  pour tout template (ADR-045) ; rien n'est gardé si le pack est refusé.
- **Exporter** : « Exporter le pack » sur chaque template écrit `<nom>.template.json` par la boîte « Enregistrer sous » ; le message rappelle qu'il ne contient pas le PDF.
  Ce que le joueur écrit dans les étiquettes peut reprendre les mots d'une feuille protégée : c'est à lui de juger ce qu'il partage (rien n'est publié par l'application).
- **Pas fait ici** : aucun pack livré avec l'application (aucun contenu de jeu ni feuille : `docs/CONTENT_LICENSES.md` n'a rien à ajouter) ; pas de dépôt ou de
  catalogue de packs ; pas de signature ; pas d'import par glisser-déposer ; l'import ne propose pas de **chercher** le PDF dans la bibliothèque (le joueur l'ouvre lui-même).
- **Vérifié** : voir `docs/STATE.md`.

## ADR-054 — Fournisseurs d'IA : le réseau part du côté natif, Ollama d'abord (phase 8.1 ; applique ADR-014 et ADR-017)
- **L'IA est facultative et éteinte par défaut** : réglage `aiEnabled` (absent = éteint). Éteinte, l'application **n'ouvre aucune connexion et ne demande rien** (`createRefresh`
  rend `off` avant tout appel ; le smoke test et l'essai à l'écran le vérifient). Les autres réglages : `aiUrl` (absent = `http://localhost:11434`) et `aiModel`.
- **Les requêtes partent de Rust, jamais de la page** : une commande `ai_get(url, timeout_ms)` (`src-tauri/src/ai.rs`), un GET borné. Le CSP garde `connect-src` fermé (le smoke
  test vérifie que la page ne peut pas joindre un serveur elle-même), le CORS ne se pose plus, et les clés de 8.3 seront **ajoutées côté natif** : elles ne traverseront
  jamais la page. Bornes : `http` seulement (`https` refusé tant que la pile TLS n'est pas là : **levé en 8.2, ADR-055**), ni identifiants, ni paramètres, ni fragment dans l'adresse ; **aucune
  redirection suivie** (elle enverrait la requête vers une adresse que personne n'a vérifiée) ; **aucun proxy système** (il emporterait un appel local ailleurs) ; délai
  entre 0,2 et 60 s ; réponse de 8 Mio au plus (annoncée ou non) et en UTF-8. Un statut autre que 2xx **n'est pas une erreur** pour la commande : c'est une réponse, et c'est
  le fournisseur qui la lit. Erreurs : des codes (`invalidUrl`, `offline`, `timeout`, `tooLarge`, `badResponse`, `failed`) que la page traduit.
- **Dépendance : `reqwest` 0.13 (MIT OU Apache-2.0), sans aucune fonctionnalité** (`default-features = false` : ni TLS, ni JSON, ni flux). Elle était déjà dans `Cargo.lock`
  (pour d'autres cibles de Tauri) : **aucun paquet nouveau, une ligne de plus dans le verrou**. Le spike 0.3 l'avait déjà éprouvée (détection, liste, flux et annulation face
  à Ollama, trousseau). **Écartés** : `tauri-plugin-http` (réexpose reqwest à la page avec une liste d'adresses permises : c'est la page qui déciderait) ; `ureq` (bloquant,
  un fil par flux de 8.2 qu'il faudrait annuler) ; `fetch` depuis la page (CSP ouvert à des adresses que le joueur choisit, CORS d'Ollama, clés de 8.3 dans la page). Le poids
  du binaire n'a pas été mesuré ; 8.2 ajoutera `stream` et un TLS (`rustls`) et refera la mesure.
- **Abstraction (TypeScript pur, `src/lib/ai/`)** : `AiProvider { kind, baseUrl, detect(), listModels() }` bâtie sur un `HttpGet` injecté (le seul accès au réseau). 8.2 y
  ajoutera le chat et un second fournisseur sans toucher aux écrans. `parseVersion` et `parseModels` **ne croient rien** de la réponse (entrées sans nom écartées, champs de
  mauvais type omis, 2 000 modèles au plus, noms uniques, 200 caractères au plus) ; un service qui répond 404, ou autre chose qu'un JSON d'Ollama, est `notOllama`.
  Un modèle dont les `capabilities` ne contiennent pas `completion` (indexation) est `canChat: false` ; sans `capabilities` (Ollama ancien), on suppose qu'il écrit.
- **Un seul contrôle à la fois compte** : `createRefresh` numérote les vérifications, et **seule la dernière commencée publie** (un clic pendant la vérification du démarrage,
  ou l'IA éteinte entre-temps, ne laisse pas une vieille réponse écraser une plus récente ; les tests échouent sans cette garde, essai fait). La vérification se refait à
  l'allumage, au changement d'adresse, au démarrage si l'IA est allumée, à l'ouverture des Réglages et au bouton « Vérifier » — **dans chaque fenêtre** (un écran détaché
  a son propre rapport), jamais à chaque touche tapée (l'adresse s'applique par « Appliquer » ou Entrée).
- **Le modèle choisi est gardé même quand il disparaît** : `chosenModel` distingue `none`, `chosen`, `missing` (supprimé, ou autre serveur) et `cannotChat`. L'écran le dit et
  laisse choisir ; rien n'est choisi à la place du joueur (un modèle de 24 Go ne se prend pas par défaut). 8.4 s'appuiera sur ce choix.
- **Écran** : section « Intelligence artificielle » des Réglages (interrupteur, adresse, « Vérifier », état, modèles avec taille et quantification, choix du modèle) et un
  lien d'état dans la barre d'état **seulement quand l'IA est allumée** (l'état se lit au texte : `●` / `○` / `◌` avec des mots, jamais à la couleur seule).
- **Pas fait ici** : chat, flux et annulation (8.2) ; clés (8.3) ; `https` ; LM Studio et OpenRouter (8.2) ; veille périodique d'Ollama (l'état est celui du dernier contrôle) ;
  démarrage d'Ollama par l'application (elle ne lance aucun programme) ; estimation des jetons et du coût.
- **Vérifié** : voir `docs/STATE.md`.

## ADR-055 — Chat en flux, annulation et API compatibles OpenAI (phase 8.2 ; applique ADR-054)
- **Deux portes natives, une seule frontière** (`src-tauri/src/ai.rs`) : `ai_get` (inchangé) et **`ai_stream`**, un POST JSON dont la réponse revient par morceaux dans un `Channel`
  (`head` une fois, `text` autant que nécessaire, **`end`** à la fin normale : la commande peut répondre avant les derniers messages du canal, seul `end` dit qu'ils sont tous là).
  Mêmes bornes qu'en 8.1 (aucune redirection, adresse sans identifiant ni paramètre, 8 Mio au plus par flux) ; `https` accepté ; le **délai** d'un flux est celui d'**inactivité**
  (`read_timeout`, 120 s au plus : un modèle qui charge ou qui réfléchit n'est pas un serveur arrêté), la connexion a 10 s. Le **proxy système** n'est écarté que pour `http`
  (une adresse locale ne doit pas sortir) ; un service en ligne passe par celui que le système donne. Un refus (statut hors 2xx) est dit par `head` puis ce que le serveur écrit,
  **coupé à 16 Kio** : c'est la page qui décide ce que cela signifie. Le texte est **recollé entre les morceaux** (un caractère coupé en deux reste en attente ; un octet qui ne
  sera jamais du texte est `badResponse`).
- **Annuler** : `ai_cancel(id)` arrête le flux (`futures_util::future::Abortable` : la connexion se ferme, le serveur le voit), au bout de quelques millisecondes ; le flux d'une fenêtre
  porte `fenêtre:numéro`, deux fenêtres comptent chacune depuis 1. **Un arrêt peut dépasser son flux** (deux messages, deux tâches) : il est alors **retenu** (au plus 64) et le flux
  ne démarre pas. Cette course a été **trouvée par le smoke test** (un flux de 20 s allait jusqu'au bout) ; elle est couverte par un test Rust et un cas du smoke test. Côté page,
  un signal déjà annulé ne demande rien, et l'écouteur est retiré à la fin du flux (un arrêt tardif ne doit pas attendre un flux qui ne viendra pas).
- **Dépendances** : `reqwest` reçoit la fonctionnalité **`rustls`** (MIT OU Apache-2.0 ; TLS sans bibliothèque du système, certificats **du système** via `rustls-platform-verifier`, ce qui
  sert derrière un proxy d'entreprise), et **`futures-util`** (MIT OU Apache-2.0 ; déjà dans le verrou, ajouté en direct pour `Abortable`, sans fonctionnalité). **Le verrou gagne
  ~40 paquets** (`rustls`, `aws-lc-rs` / `aws-lc-sys`, `rustls-webpki`, `hyper-rustls`, `rustls-platform-verifier`, `quinn`, etc.). **Poids mesuré** (`cargo build --release`, sans
  embarquer le front, même profil LTO) : **8,40 Mo → 11,94 Mo (+3,5 Mo, +42 %)**. **Écartés** : `native-tls` (OpenSSL à installer sur Fedora et dans Flatpak) ; `rustls-no-provider`
  + `ring` (plus léger, mais un fournisseur de chiffrement à installer à la main et un autre pilote à suivre) ; un TLS écrit à la main (non). **Compile sous Fedora ; Windows non essayé**
  (`aws-lc-sys` demandait NASM sur certaines versions : la CI dira). Les **certificats refusés** (expiré, émetteur inconnu, autre nom) ont été vus **contre badssl.com** à la main ;
  l'échec « serveur sans TLS derrière https » est testé. Les deux sont `tls` pour le joueur.
- **TypeScript pur** (`src/lib/ai/`) : le fournisseur a maintenant `inspect()` (qui il est, ce qu'il a : une seule requête de plus pour les compatibles OpenAI) et **`chat(request, signal)`**,
  un générateur de `text` puis `done` (avec les jetons quand le serveur les compte). Le transport est `{ get, stream }`, injecté : tout est testé sans réseau (100 %). Lecteurs
  **NDJSON** (Ollama) et **SSE** (OpenAI, OpenRouter, LM Studio : commentaires `:`, lignes coupées n'importe où, CRLF, `[DONE]`, un serveur qui ne l'envoie jamais mais finit son
  choix), une erreur **au milieu** d'une réponse, un flux qui s'arrête avant sa fin (`interrupted`). `collectChat` ne lève jamais et rend `done`, `cancelled` ou `error`, avec **les mots
  déjà arrivés**. Les `thinking` d'un modèle qui réfléchit ne sont pas montrés.
- **Erreurs claires** (`errors.ts`) : `offline`, `timeout`, `tls`, `unauthorized` (401, 403), `quota` (402, 429 ; ou un message qui parle de crédit, de limite), `modelMissing` (404 qui parle
  d'un modèle), `wrongService`, `interrupted`, `http` (+ statut). **Les mots du serveur sont montrés** (une ligne, sans caractère de contrôle, 300 caractères au plus), **jamais crus** :
  ils ne décident d'aucun code, sauf pour les erreurs au milieu d'un flux, qui n'ont pas de statut.
- **Fournisseurs** : `ollama`, `openai` (adresse libre jusqu'à la version : LM Studio `http://localhost:1234/v1`, llama.cpp, vLLM…) et `openrouter` (adresse fixe `https://openrouter.ai/api/v1`,
  **prix par million de jetons et contexte** lus dans sa liste ; coût estimé **quand le serveur compte les jetons et que le modèle a un prix**). Réglages : `aiProvider`, `aiOpenAiUrl`
  (`aiUrl` reste celle d'Ollama). **Changer de fournisseur efface `aiModel`** (un modèle de l'un ne veut rien dire pour l'autre ; on ne le retrouve pas en revenant).
- **« Essayer le modèle »** (Réglages) : la seule surface qui exerce le flux avant le chat de 8.4 — une courte question, les mots qui arrivent, « Annuler », les jetons, le coût, l'erreur.
  Le texte n'est pas annoncé mot à mot au lecteur d'écran (`aria-live="off"`) : l'état l'est au début et à la fin.
- **Pas de clé en 8.2** : OpenRouter **ne peut pas discuter** (401 clair : « demande une clé d'accès », avec les mots du serveur) mais sa liste de modèles marche. Les clés sont le sujet de **8.3** ;
  elles seront ajoutées **côté natif**, et **n'iront jamais en `http` vers une machine qui n'est pas locale**. **Aucun essai avec une vraie clé** n'est possible avant.
- **Pas fait ici** : le chat de l'interface et son contexte (8.4), les actions (8.5), le marquage du contenu généré (8.6), les clés (8.3), le choix d'un modèle par fournisseur, la température et la longueur
  réglables, les outils et la vision, la reprise d'un flux coupé.
- **Vérifié** : voir `docs/STATE.md`.

## ADR-056 — Clés d'API dans le trousseau du système (phase 8.3 ; applique ADR-054 et ADR-055)
- **Principe** : une clé d'API n'est **jamais** dans un fichier de l'application, ni dans les réglages, ni dans une exportation, ni dans un journal, ni **renvoyée à la page**. Le joueur la tape
  une fois (champ « mot de passe », `autocomplete="off"`) ; elle part vers la commande `ai_key_save` et la page l'oublie aussitôt. Ensuite la page **nomme seulement le fournisseur**
  (`ai_get` et `ai_stream` ont un paramètre `provider` facultatif) et **c'est Rust qui signe** la requête (`Authorization: Bearer …`). La page ne peut donc ni lire ni envoyer une clé.
  Une injection dans la page (une table importée, un texte du journal) ne trouve **aucune clé à voler** ; au pire, elle peut demander une requête aux adresses déjà choisies.
- **Où** : le trousseau du système, via **`keyring-core` 1** (MIT OU Apache-2.0) et un magasin par plate-forme, ceux que l'écosystème `keyring` recommande aux applications qui choisissent
  elles-mêmes : **`zbus-secret-service-keyring-store`** (Linux : Secret Service, donc KWallet / `ksecretd` ou GNOME Keyring ; fonctionnalité `crypto-rust`, pas de `libdbus` ni d'OpenSSL à installer)
  et **`windows-native-keyring-store`** (Windows : Gestionnaire d'informations d'identification). macOS n'est pas une cible (rien n'y est compilé). Service `io.github.patboudrum.TomeTerminal`,
  compte `ai:<fournisseur>`. **Pas de repli en clair** : sans trousseau (service absent ou verrouillé), l'écran le **dit** (« Le trousseau du système ne répond pas… rien n'est écrit en clair
  à la place »), le champ est désactivé, et **les serveurs qui ne demandent aucune clé continuent de marcher** (une erreur de lecture du trousseau veut dire « pas de clé », pas « échec »).
- **Une clé est liée à l'adresse pour laquelle elle a été saisie** : on garde `{origin, key}` (JSON, dans le secret du trousseau). Une requête vers une **autre origine** (schéma, hôte ou port
  différents) **n'emporte pas la clé** et n'est **pas faite** (`keyOrigin`, plutôt qu'un 401 que le joueur ne comprendrait pas). Cela couvre l'adresse changée dans les réglages (le joueur est
  invité à ressaisir la clé), et une page qui irait mal tourner. Un trousseau écrit à la main avec une origine `http` publique est aussi refusé à l'envoi.
- **Une clé ne voyage pas en clair hors du réseau privé** : à l'enregistrement **et** à l'envoi, `http` n'est permis que vers `localhost` / `*.localhost`, les adresses de bouclage, privées
  (RFC 1918), locales de lien, ULA IPv6 (`fc00::/7`), `fe80::/10` et IPv4 « mappée » correspondante ; sinon `insecureKey`. `https` n'a pas cette limite. Un nom comme `lmstudio.local`
  **n'est pas** reconnu comme privé (on ne résout rien : on ne se fie pas à ce qu'un DNS répondrait) : le joueur écrit l'adresse IP ou utilise `https`.
- **Forme d'une clé** : une ligne, **ASCII visible** (0x21–0x7e), 2 048 octets au plus (`invalidKey`) : rien qui puisse terminer une ligne d'en-tête ; l'en-tête est de plus marqué
  **sensible** (`HeaderValue::set_sensitive`), donc absent de tout affichage de la requête (testé). La structure qui porte la clé n'a **pas** `Debug` : elle ne finit pas dans un `{:?}`.
- **Ce que la page apprend** : `none`, `saved`, `otherAddress` ou `unavailable` (`ai_key_status`), jamais un fragment de la clé. Ollama n'a pas de clé (rien dans l'interface, et `failed` côté natif).
- **Dépendances** (voir le tableau) : **52 paquets de plus au verrou** (zbus, zvariant, `secret-service`, `async-io`, `rustix`, `aes`, `cbc`, `hkdf`, `num-*`…), tous **MIT** ou **MIT OU Apache-2.0**
  (aucune licence copyleft : vérifié sur `cargo metadata`). **Poids mesuré** (`cargo build --release`, sans le front, même profil LTO) : **11,94 Mo → 13,79 Mo (+1,85 Mo, +15 %)**.
  **Écartés** : la crate **`keyring`** v1 en mode par défaut (une pile de magasins pour des plates-formes qui ne sont pas des cibles, et les mêmes paquets) ; `libsecret` / `secret-tool` en
  processus (un programme à installer, et la clé dans la ligne de commande) ; **chiffrer un fichier avec un mot de passe maître** (un secret de plus à demander, et il faudrait garder la clé de
  ce chiffrement… dans le trousseau) ; un **fichier en clair** (non : c'est ce que 8.3 interdit).
- **Smoke test** : le trousseau du système **n'est pas touché** (un trousseau en mémoire sert sous `--smoke-test`, pour ne rien écrire chez celui qui lance le test) ; un faux serveur qui répond
  401 tant que la requête n'est pas signée vérifie la chaîne entière (sans clé → `unauthorized`, avec clé → liste et chat, **autre fournisseur et autre adresse → pas de clé**, `http` public refusé, clé
  invalide refusée, effacée → 401 de nouveau). Le **vrai** trousseau a une sonde à part, **facultative** (`TOME_SMOKE_KEYCHAIN=1` : elle peut ouvrir une fenêtre de déverrouillage) qui écrit, lit et
  efface une entrée jetable et **n'échoue jamais** (une machine de compilation n'a pas forcément de trousseau).
- **Pas fait ici** : une clé par adresse (une seule par fournisseur : en changer demande de la ressaisir), la lecture d'une clé déjà enregistrée par un autre programme, l'export ou la
  sauvegarde des clés (elles **ne sortent pas**, c'est voulu), une clé pour Ollama derrière un proxy inverse, la vérification de la clé à l'enregistrement (la vérification suit : « Vérifier »
  et le changement d'état relancent la détection).
- **Vérifié** : voir `docs/STATE.md`.

## ADR-057 — Chat contextuel : le contexte est une liste de pièces que le joueur coche (phase 8.4 ; applique ADR-054 à ADR-056)
- **Principe** : rien ne part vers un modèle que le joueur n'ait **vu et coché**. Le contexte est une liste de **pièces** (`src/lib/ai/context/pieces.ts`), chacune avec son titre, son texte tel qu'il
  partira et son poids estimé en jetons : consignes de la campagne (`aiPrompt`), la campagne (nom, genre, système, langue), scénario / session / scène en cours, éléments **actifs** (par type, horloges et
  jauges avec leur niveau), derniers jets (10, **de cette campagne**), dernières consultations de l'oracle (10), et jusqu'à 4 entrées du journal (celles de la scène en cours d'abord, puis les plus récentes).
  **Cochées au départ** : les consignes, la campagne et la scène (ce que le joueur a lui-même écrit pour le modèle ou ce qui décrit l'histoire en cours) ; **décochées** : éléments, jets, oracle, journal
  (ce qui peut être privé ou long). Les coches sont gardées **par identifiant** (une pièce qui part et revient garde sa coche) et **réinitialisées quand la campagne change**.
- **Aperçu exact** : un volet « Voir exactement ce qui est envoyé » montre **les messages réels** (`buildMessages`, la même fonction que l'envoi) : message système, conversation, question en cours de
  frappe. Le **destinataire** (fournisseur et hôte) est écrit au-dessus de la liste. Le **message système** est refait à chaque envoi à partir des coches **du moment** : changer une coche
  vaut pour la question suivante, pas pour les précédentes (l'historique ne garde que les questions et les réponses).
- **Fenêtre du modèle** : poids estimé (`estimateTokens`, ≈ 3,5 caractères par jeton, arrondi **vers le haut** : aucun tokenizer n'est livré, chaque modèle a le sien ; l'écran dit « environ ») contre
  `ModelInfo.contextLength` quand le fournisseur le dit (**OpenRouter oui ; Ollama non encore** : « fenêtre inconnue »). Trois états : confortable, **qui se remplit** (> 60 %), **trop** (> 75 %, un
  quart est gardé pour la réponse). **Avertit, ne bloque pas** : l'estimation peut se tromper, et le joueur peut vouloir essayer.
- **Conversation** (`chat/conversation.ts`, TypeScript pur, sans Svelte) : tours, flux, **arrêt** (les mots arrivés restent), erreur claire (`errorText`, les mots du serveur), « Redemander » (reprend
  la dernière question dans la zone de saisie : le joueur peut la changer et choisir d'autres pièces), « Nouvelle conversation », coût estimé quand le modèle a un prix. Une question **sans aucun mot de
  réponse** n'est pas renvoyée au tour suivant. **Un arrêt ou un effacement qui précède la fin du flux ne laisse rien de la réponse tardive** (un fournisseur qui n'entend pas l'arrêt est testé).
  L'état vit dans `chat/service.svelte.ts` : **aller au journal et revenir ne perd pas la conversation** ; elle ne survit pas à la fermeture de l'application (voir « Pas fait »).
- **Module « Assistant »** (rail, onglet, fenêtre détachable ; Ctrl+1 à 9 suivent le rail, **Ctrl+9 = Réglages** depuis ce module). Éteint, il dit que l'IA est désactivée et mène aux réglages ;
  même chose sans modèle choisi ; une erreur du fournisseur est dite avec les mots de 8.2 / 8.3. **Aucune nouvelle dépendance.** Les textes **envoyés** au modèle (la règle de base : répondre dans la
  langue du joueur, ne pas inventer de règles, proposer sans décider) sont traduits comme le reste (`ai.chat.rules`) et **visibles dans l'aperçu**.
- **Le texte d'aide du champ « Consignes pour l'IA »** d'une campagne disait « rien n'est envoyé » : il dit maintenant qu'il sert de consigne à l'assistant, avec le contexte coché.
- **Pas fait ici** : conserver la conversation (disque, par campagne), l'envoyer au journal (**8.6** : le contenu généré doit y être marqué), les actions (« interpréter », « développer » : **8.5**), lire la
  fenêtre de contexte d'Ollama (`/api/show`), couper l'historique quand la fenêtre est pleine, température et longueur réglables, une pièce de contexte pour les fiches de personnage et les tables.
- **Vérifié** : voir `docs/STATE.md`.

## ADR-058 — Actions contextuelles : une question écrite et un contexte coché, jamais un envoi (phase 8.5 ; applique ADR-057)
- **Principe** : une action **ne parle pas au modèle**. Elle écrit la question dans la zone de saisie et **coche** les pièces de contexte dont elle a besoin ; le joueur lit, change ce qu'il veut,
  et clique « Envoyer ». Tout ce qui garantit l'ADR-057 (aperçu exact, destinataire, poids, rien d'envoyé sans clic) vaut donc tel quel, sans chemin parallèle.
- **Six actions** (`src/lib/ai/actions/actions.ts`, données et fonctions pures) : **interpréter l'oracle** (consignes, campagne, scène ; la consultation est **écrite dans la question**, donc visible et
  modifiable), **développer la scène** (+ éléments, journal), **un personnage** et **un lieu** (+ éléments), **une table** (consignes, campagne ; la question finit par « sur le thème suivant : » et le curseur
  est à la fin), **résumer** (+ journal). Les consignes de la campagne sont **toujours** demandées : ce sont les mots du joueur au modèle. Les questions sont traduites (`ai.action.*.prompt`) et
  celles qui produisent du contenu ne décident pas à la place du joueur (« sans décider de ce qui arrive »).
- **Coches par type** : `Ticks` devient `{ ids, kinds }`. Une action coche **par type de pièce** (les entrées du journal se chargent après : leurs identifiants ne sont pas encore connus) ; une coche faite
  **à la main sur une pièce l'emporte** sur l'action ; une nouvelle action repart de zéro (elle remet les coches à la main à vide). La conversation en cours est **gardée** : une action peut en suivre une autre.
- **Où on les lance** : une rangée « Actions rapides » dans l'écran de l'assistant (« Interpréter l'oracle » est grisé tant que l'historique de l'oracle est vide, avec la raison en infobulle), et un
  bouton **« Interpréter avec l'IA »** sous le résultat de la page Oracles, qui prépare l'action et ouvre l'assistant, le focus dans la zone de saisie (`takeFocus` : une seule fois, même si l'écran
  n'était pas encore monté). Le bouton n'existe que si l'IA est allumée **et** que l'assistant est dans la même fenêtre : l'état préparé vit dans la fenêtre de l'assistant, il se perdrait en route
  depuis une fenêtre détachée ou si l'assistant a la sienne.
- **Aucune dépendance, aucune commande native.** `ai/actions/*.ts` est dans le périmètre de la couverture à 100 %.
- **Pas fait ici** : lancer « Développer » / « Résumer » depuis la scène ou le journal (seulement depuis l'assistant et l'oracle), insérer la réponse (un élément, une entrée de journal, une table importée) :
  c'est **8.6**, avec le marquage du contenu généré ; une action « interpréter » pour un jet de dés ou un tirage de table ; des actions définies par le joueur.
- **Vérifié** : voir `docs/STATE.md`.

## ADR-059 — Marquage du contenu généré par IA : un bloc qui le dit, dans le journal (phase 8.6 ; applique ADR-041, ADR-043 et ADR-057)
- **Principe** : ce qu'un modèle écrit n'entre dans les données du joueur que **sur un geste** (« Ajouter au journal » sous chaque réponse de l'assistant) et **toujours marqué**. Le marquage n'est pas
  une option : on ne peut pas l'éteindre, et rien n'entre sans lui. Aucune dépendance, aucune migration, aucune commande native.
- **Forme** (`src/lib/journal/ai-block.ts`, pure) : une **citation** Markdown dont la première ligne est `**✦ Généré par IA** · <modèle>`, suivie de la réponse telle qu'elle est venue (c'est du Markdown :
  le joueur a demandé une réponse, il l'a comme elle est), chaque ligne citée. Les mots sont **figés dans la langue de l'insertion** (comme en ADR-041) ; le **signe `✦` est le marqueur**, indépendant de la
  langue : un journal écrit en français et relu dans une application en anglais se reconnaît encore. Le nom du modèle est celui **qui a écrit la réponse** (gardé sur le tour, `Turn.model`), pas celui
  qui est choisi aujourd'hui ; ses caractères de mise en forme sont neutralisés (`plain`).
- **Reconnaissance et affichage** : une règle de `markdown-it` (`render.ts`) donne la classe `ai-generated` à une citation dont la première ligne **commence par un passage en gras qui commence par `✦`**
  (rien d'autre : une citation du joueur, ou qui cite le signe plus loin, reste ordinaire). L'aperçu la montre avec une **bordure pointillée** à la couleur d'accent et un fond de panneau — **plus qu'une couleur**
  (pointillé + le mot) — et l'**export** (HTML, impression) garde le pointillé et le mot, sans les couleurs de la peau (ADR-043). Le texte du bloc reste cherchable (recherche plein texte du journal).
- **Sûr** : le rendu ne change pas ses garanties (ADR-041/043) : HTML brut montré comme du texte, liens jamais suivis, images jamais chargées (testé sur un bloc marqué). Une réponse de modèle ne peut donc
  ni exécuter ni faire charger quoi que ce soit en entrant dans le journal.
- **Où** : le bloc passe par `sendToJournal`, comme un jet ou un résultat d'oracle (entrée de la scène en cours, autre fenêtre si le journal en a une). Le même bouton et ses messages (`SendToJournal`) servent ;
  il n'apparaît que **sous une réponse qui a des mots** (terminée, arrêtée ou interrompue : ce qui est venu est ce qui entre) et **seulement avec une campagne** (le journal en est une partie). L'assistant
  nomme maintenant le modèle sur chaque réponse (« Assistant · mistral:7b »).
- **Pas fait ici** : créer un **élément** (personnage, lieu) ou **importer une table** depuis une réponse (le marquage devrait y suivre : un préfixe dans la description, et une table à part) ; un **filtre** ou une
  **pastille** « IA » dans la liste du journal, et un export « sans le contenu IA » ; un bouton **Copier** (le presse-papiers n'est pas encore utilisé dans l'application : rien d'essayé sous WebKitGTK ni WebView2) ;
  le marquage d'un texte **modifié** par le joueur après coup (le bloc reste marqué tant que son en-tête est là : c'est au joueur de l'enlever s'il a tout réécrit) ; un réglage pour le texte du marquage.
- **Vérifié** : voir `docs/STATE.md`.
