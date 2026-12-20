# ROADMAP — Tome & Terminal

> Document de suivi. Une case se coche **après ta validation**, jamais avant.
> Mis à jour à chaque fin de phase (en même temps que `docs/STATE.md`).

**Légende** : `[x]` fait et validé · `[~]` en cours ou partiel · `[ ]` à faire · ⛔ point d'arrêt : j'attends ton « go ».

## Décisions déjà prises

| Sujet | Décision |
|---|---|
| Système de jeu | Générique : tout le spécifique passe par des packs de données |
| Licence | GPL-3.0 (contenus livrés sous licences libres, listées dans `docs/CONTENT_LICENSES.md`) |
| Stack | Tauri 2 + SvelteKit 2 SPA + Svelte 5 + TypeScript 5.9 (SvelteKit 3 exige TS ≥ 7.1, encore en RC), Electron en repli si Windows/clavier posent problème |
| PDF | pdf.js (affichage) + pdf-lib fork `@cantoo` + `fontkit` 3 (export) ; export = incrustation puis suppression des widgets |
| Langues | fr-CA (référence) et EN dès la v1 ; contenus livrés dans les deux langues |
| Stockage | Un fichier SQLite par campagne + dossier de médias par campagne ; réglages globaux en JSON ; dossier de données configurable |
| IA | Chat contextuel + actions contextuelles (« interpréter », « développer »). Ollama + OpenRouter/compatibles OpenAI ; clés dans le trousseau |
| Templates PDF | Bibliothèque de templates **versionnés** ; une fiche pointe vers une version et la met à jour à ta demande |
| Interface | Direction B « Console » + rail d'icônes et mode table (densité) de C + ornements de A |
| Fenêtres | Fenêtre détachable (2e écran / écran large) |
| Annuler / corbeille | Corbeille et annulation à l'échelle de l'app ; pas de chronomètre de session |
| Mises à jour | Manuelles, via GitHub Releases |
| Export/import | Archive zip non chiffrée ; images et cartes intégrées ; mode « table » |

---

## Étape 0 — Cadrage

- [x] **0.1** Questions et réponses
- [x] **0.2** Proposition de stack → **choix : A (Tauri 2 + Svelte 5)**
- [~] **0.3** Spikes de risque (voir `spikes/README.md`)
  - [x] (a) PDF : affichage, zones, saisie, export incrusté (avec et sans AcroForm), sur 3 feuilles réelles
  - [x] (b) Fedora KDE Wayland : rendu, fenêtre détachable, portail de fichiers (`GTK_USE_PORTAL=1`)
  - [x] (c) Trousseau (Secret Service/KWallet), Ollama (détection, streaming, annulation), OpenRouter (accès, erreur 401)
  - [x] Windows 11 / WebView2 : fenêtre + IPC (CI 0.5) ; **spike complet OK sur PC réel (2026-12-11)** : pdf.js, zones, export PDF, trousseau, **saisie clavier réelle** (accents, touches mortes)
  - [x] Saisie clavier réelle dans WebKitGTK Wayland (Fedora KDE, agencement `ca`) : accents et touches mortes OK (2026-12-11)
  - [ ] Reste : appel OpenRouter avec une vraie clé (à tester en étape 8) ; **Ollama réel : essayé en 8.1 (Fedora)**
- [x] **0.4** Maquettes de l'interface (voir `design/mockups/`) → **choix : mélange recommandé** (base B « Console » + rail d'icônes et mode table de C + ornements de A)
- [x] **0.5** Échafaudage du dépôt — **validé le 2026-12-11** ; PR #1 fusionnée dans `main`
  - [x] Dépôt Git local, `.gitignore`, licence GPL-3.0 (texte officiel), README, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`
  - [x] `CLAUDE.md`, `docs/STATE.md`, `docs/DECISIONS.md`, `docs/CONTENT_LICENSES.md`
  - [x] Structure Tauri 2 + SvelteKit 2 + Svelte 5 ; lint / format / tests (ESLint, Prettier, svelte-check, Vitest, clippy, `cargo test`)
  - [x] Fenêtre vide lancée et vérifiée sur Fedora KDE Wayland (`--smoke-test`, testé dans les deux sens)
  - [x] CI GitHub Actions : **premier run vert** (PR #1) — qualité Linux ; build + fenêtre sur Linux et Windows
  - [ ] Validation du découpage final ci-dessous

---

## Étape 1 — Fondations

> Interface : direction B + emprunts (voir `docs/DECISIONS.md`, ADR-006).

- [x] 1.1 Coquille : routage, rail d'icônes, onglets de travail, barre d'état — **validée le 2026-12-12**
- [x] 1.2 i18n fr-CA / EN (ICU, pluriels, dates, bascule à chaud) + ADR du choix de bibliothèque — **validée le 2026-12-12**
- [x] 1.3 Design tokens (couleurs, typo, ornements, densité) + 2 skins, changement à chaud — **validée le 2026-12-12**
- [x] 1.4 Stockage : SQLite par campagne, migrations versionnées, réglages JSON, dossier de données configurable — **validée le 2026-12-12**
- [x] 1.5 Réglages (langue, skin, taille de police, densité, animations, dossier de données) — **validée le 2026-12-12**
- [x] 1.6 Corbeille et annulation à l'échelle de l'app — **validée le 2026-12-12**
- [x] 1.7 Palette de commandes (Ctrl+K) et raccourcis clavier — **validée le 2026-12-12**
- [x] 1.8 Multi-fenêtres : fenêtre détachable (état partagé entre fenêtres) — **validée le 2026-12-12**

## Étape 2 — Dés

- [x] 2.1 Parseur et moteur (CSPRNG) : `XdY±Z`, groupes, `kh/kl`, explosifs, avantage, réserves et succès, `dF`, `d66`, `d100`, relances — **100 % testé** — **validée le 2026-12-12**
- [x] 2.2 Interface de jet — **validée le 2026-12-12**
- [x] 2.3 Historique (horodatage, détail des dés) — **validée le 2026-12-12** ; contexte campagne/scène reporté en 5.2
- [x] 2.4 Macros, préréglages, favoris — **validée le 2026-12-12**
- [x] 2.5 Animation sobre, désactivable (`prefers-reduced-motion`) — **validée le 2026-12-12**

## Étape 3 — Tables aléatoires

- [x] 3.1 Modèle de données et tirage (pondéré, plages, `d66`, `d100`) — **validée le 2026-12-12**
- [x] 3.2 Éditeur (création, duplication, dossiers, tags, recherche, favoris) — **validée le 2026-12-12**, avec un filtre par étiquettes
- [x] 3.3 Sous-tables, renvois entre tables, détection de boucles, lancers multiples — **validée le 2026-12-12**
- [x] 3.4 Import / export (JSON, CSV, Markdown), packs par langue — **validée le 2026-12-12**

## Étape 4 — Oracles

- [x] 4.1 Moteur d'oracle Oui/Non (probabilités, « oui, mais… », doubles/événements aléatoires) — **validée le 2026-12-12**
- [x] 4.2 Interface d'oracle + oracles de signification — **validée le 2026-12-12**
- [x] 4.3 Tension / chaos, listes de fils narratifs et de personnages de la scène — **validée le 2026-12-12**
- [x] 4.4 Générateurs (PNJ, lieux, accroches, rebondissements) et packs d'oracles validés par schéma — **validée le 2026-12-12**

## Étape 5 — Campagnes

- [x] 5.1 Campagnes et scénarios/chapitres (genre, skin associé, langue, prompt IA) — **validée le 2026-12-13**
- [x] 5.2 Sessions et scènes — dont le contexte campagne/scène des jets (reporté de 2.3) — **validée le 2026-12-13**
- [x] 5.3 Éléments : personnages, lieux, factions, objets, fils, notes — **validée le 2026-12-13**
- [x] 5.4 Horloges et jauges de progression — **validée le 2026-12-16**
- [x] 5.5 Médias : images et cartes, dossier par campagne — **validée le 2026-12-16**
- [x] 5.6 Tableau de bord de campagne — **validée le 2026-12-16**
- [x] 5.7 Archivage, duplication (modèle), export / import zip — **validée le 2026-12-16** ; étape 5 terminée

## Étape 6 — Journal

- [x] 6.1 Éditeur Markdown (CodeMirror 6), aperçu, sauvegarde automatique — **validée le 2026-12-17**
- [x] 6.2 Rattachement campagne / scénario / session / scène, chronologie, tags — **validée le 2026-12-17**
- [x] 6.3 Liens internes `[[ ]]` — **validée le 2026-12-17**
- [x] 6.4 Insertion de jets, résultats d'oracle et de tables (avec trace) — **validée le 2026-12-17**
- [x] 6.5 Recherche plein texte (FTS5) et modèles d'entrée — **validée le 2026-12-17**
- [x] 6.6 Export Markdown / HTML / PDF — **validée le 2026-12-17**

## Étape 7 — Feuilles de personnage PDF (templates)

> Risque réduit par le spike 0.3 : l'étape reste à sa place. Le test Windows a réussi (2026-12-11) : pas de reconsidération nécessaire.

- [x] 7.1 Import et affichage du PDF (multi-pages, zoom, libération mémoire, empreinte et nombre de pages) — **validée le 2026-12-18**
- [x] 7.2 Modèle de données : templates versionnés, zones, variables, bibliothèque de templates — **validée le 2026-12-18**
- [x] 7.3 Éditeur de template : placement, redimensionnement, magnétisme, annuler/rétablir, verrouillage, copie entre pages — **validée le 2026-12-18**
- [x] 7.4 Import automatique des champs AcroForm comme zones de départ — **validée le 2026-12-18**
- [x] 7.5 Mode jeu : saisie sur la feuille, valeurs séparées du PDF, fiche liée à une version de template — **validée le 2026-12-18**
- [x] 7.6 Variables, formules déclaratives sûres, widgets rapides (PV, jauges, compteurs) — **validée le 2026-12-18**
- [x] 7.7 Jets de dés depuis une zone → journal — **validée le 2026-12-18**
- [x] 7.8 Mise à jour d'une fiche vers une nouvelle version de template (avec signalement des variables supprimées ou renommées) — **validée le 2026-12-18**
- [x] 7.9 Export PDF aplati (imprimable), historique de versions des valeurs — **validée le 2026-12-18**
- [x] 7.10 Packs de templates (JSON + référence PDF vérifiée par empreinte) — **validée le 2026-12-18**

## Étape 8 — IA

- [x] 8.1 Abstraction des fournisseurs + Ollama (détection, modèles, état) — **validée le 2026-12-20**
- [x] 8.2 API compatibles OpenAI / OpenRouter (streaming, annulation, erreurs) — **validée le 2026-12-20**
- [x] 8.3 Clés dans le trousseau système — **validée le 2026-12-20**
- [x] 8.4 Chat contextuel (contexte visible et contrôlable avant envoi) — **validée le 2026-12-20**
- [x] 8.5 Actions contextuelles (interpréter un oracle, développer une scène, générer PNJ/lieux/tables, résumer) — **validée le 2026-12-20**
- [x] 8.6 Marquage du contenu généré par IA — **validée le 2026-12-20**

## Étape 9 — Skins complets et finition

- [ ] 9.1 Skins livrés : fantasy, contemporain, science-fiction, horreur/enquête, cyberpunk, western/pulp, parchemin (clair)
- [ ] 9.2 Éditeur de skin avec aperçu en direct
- [ ] 9.3 Skin lié à une campagne (bascule automatique)
- [ ] 9.4 Mode « table » (plein écran, grandes cibles)
- [ ] 9.5 Audit contraste WCAG AA automatisé et accessibilité clavier

## Étape 10 — Livraison

- [ ] 10.1 Windows : installateur (NSIS/MSI) + version portable
- [ ] 10.2 Linux : RPM, Flatpak, AppImage (portail de fichiers activé)
- [ ] 10.3 CI de release et publication sur GitHub Releases
- [ ] 10.4 Documentation utilisateur
- [ ] 10.5 Packs de contenu (tables, oracles, modèles FR/EN) et `docs/CONTENT_LICENSES.md` complet

---

## Journal des validations

| Date | Point | Décision |
|---|---|---|
| 2026-12-11 | 0.1 | Réponses reçues (IA b, fr-CA, GPL-3.0, etc.) |
| 2026-12-11 | 0.2 | Stack A (Tauri 2 + Svelte 5) ; versions de template acceptées |
| 2026-12-11 | 0.3 | Spikes lancés ; résultats présentés (Linux OK, Windows et clavier à valider) |
| 2026-12-11 | 0.3 | Spike Windows 11 / WebView2 : suite automatique verte et test clavier OK |
| 2026-12-11 | 0.3 | Test clavier WebKitGTK Wayland (Fedora) : accents et touches mortes OK ; spike 0.3 entièrement validé |
| 2026-12-11 | 0.4 | Mélange recommandé choisi (B + emprunts C et A) |
| 2026-12-11 | 0.5 | Échafaudage réalisé ; licence `GPL-3.0-or-later` et identifiant d'app confirmés ; push et PR #1 autorisés ; CI verte |
| 2026-12-11 | 0.5 | **Validée** ; push du dernier commit et fusion de la PR #1 autorisés ; étape 0 terminée |
| 2026-12-12 | 1.1 | **Validée** ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 1.2 | **Validée** (dont le repli en anglais) ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 1.3 | **Validée** (skins Fantasy et Parchemin) ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 1.4 | **Validée** ; fusion dans `main` et push de `main` autorisés |
| 2026-12-12 | 1.x | Essai des phases 1.1 à 1.4 sous Windows 11 sur PC réel : OK (fins de ligne CRLF corrigées) |
| 2026-12-12 | 1.5 | **Validée** ; fusionnée en local dans `main` |
| 2026-12-12 | 1.6 | **Validée** ; fusion dans `main` et push de `main` autorisés |
| 2026-12-12 | 1.7 | **Validée** ; fusion dans `main` et push de `main` autorisés |
| 2026-12-12 | 1.8 | **Validée** ; fusion dans `main` et push de `main` autorisés ; étape 1 terminée |
| 2026-12-12 | 2.1 | **Validée** ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 2.2 | **Validée** ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 2.3 | **Validée** (report du contexte campagne/scène en 5.2) ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 2.4 | **Validée** ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 2.5 | **Validée** ; fusion dans `main` et push de `main` autorisés ; étape 2 terminée |
| 2026-12-12 | 3.1 | **Validée** ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 3.2 | **Validée** après ajout du filtre par étiquettes ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 3.3 | **Validée** ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 3.4 | **Validée** ; fusion locale dans `main` autorisée (sans push) ; étape 3 terminée |
| 2026-12-12 | 4.1 | **Validée** (événement lu sur le même d100) ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 4.2 | **Validée** ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 4.3 | **Validée** ; fusion locale dans `main` autorisée (sans push) |
| 2026-12-12 | 4.4 | **Validée** ; fusion locale dans `main` autorisée (sans push) ; étape 4 terminée |
| 2026-12-13 | 5.1 | **Validée** (« go » pour la 5.2) ; fusion locale dans `main` (sans push) |
| 2026-12-13 | 5.2 | **Validée** (« go » pour la 5.3) ; fusion locale dans `main` (sans push) |
| 2026-12-13 | 5.3 | **Validée** (« go » pour la 5.4) ; fusion locale dans `main` (sans push) |
| 2026-12-16 | 5.4 | **Validée** (« go » pour la 5.5) ; fusion locale dans `main` (sans push) |
| 2026-12-16 | 5.5 | **Validée** (« go » pour la 5.6) ; fusion locale dans `main` (sans push) |
| 2026-12-16 | 5.6 | **Validée** (« go » pour la 5.7) ; fusion locale dans `main` (sans push) |
| 2026-12-16 | 5.7 | **Validée** ; fusion dans `main` et push de `main` autorisés ; étape 5 terminée |
| 2026-12-17 | 6.1 | **Validée** (« go » pour la 6.2) ; fusion locale dans `main` (sans push) |
| 2026-12-17 | 6.2 | **Validée** (« go » pour la 6.3) ; fusion locale dans `main` (sans push) |
| 2026-12-17 | 6.3 | **Validée** (« go » pour la 6.4) ; fusion locale dans `main` (sans push) |
| 2026-12-17 | 6.4 | **Validée** (fusion demandée) ; fusion locale dans `main` (sans push) |
| 2026-12-17 | 6.5 | **Validée** (« go » pour la 6.6) ; fusion locale dans `main` (sans push) |
| 2026-12-17 | 6.6 | **Validée** ; fusion dans `main` et push demandé. Étape 6 terminée |
| 2026-12-20 | 8.1 | **Validée** (« go » pour la 8.2) ; fusion locale dans `main` (sans push) |
| 2026-12-20 | 8.2 | **Validée** (« go » pour la 8.3) ; fusion locale dans `main` (sans push) |
| 2026-12-20 | 8.3 | **Validée** (« go » pour la 8.4) ; fusion locale dans `main` (sans push) |
| 2026-12-20 | 8.4 | **Validée** (« go » pour la 8.5) ; fusion locale dans `main` (sans push) |
| 2026-12-20 | 8.5 | **Validée** (« go » pour la 8.6) ; fusion locale dans `main` (sans push) |
| 2026-12-20 | 8.6 | **Validée** ; fusion dans `main` et push de `main` demandés. Étape 8 terminée |
