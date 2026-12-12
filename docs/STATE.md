# STATE — état courant du projet

_Dernière mise à jour : 2026-12-12 (essai des phases 1.1 à 1.4 sous Windows 11)_

## Où on en est
- Étape 0 terminée ; **phases 1.1 à 1.4 validées** (2026-12-12), fusionnées dans `main` et poussées.
- Phase en cours : **1.5 réglages**, branche `feat/1-5-settings`.

## Fait (étape 1)
- Coquille : rail d'icônes, onglets de travail, barre d'état, 8 modules avec page d'attente, page 404.
- i18n (ADR-011) : ICU, `locales/fr-CA.json` (référence) et `en.json`, langue du système au démarrage.
- Skins (ADR-012) : packs JSON validés, Fantasy médiéval et Parchemin, densité standard / table.
- Stockage (ADR-013) : `settings.json` (thème, densité, langue conservés), une base SQLite par campagne avec migrations
  (`src/lib/storage/`), dossier de données déplaçable par la clé `dataDir`. Aucune campagne n'est encore créée (étape 5).

## Vérifié (Fedora 44 KDE, 2026-12-12)
- `pnpm verify` vert (101 tests TS, 15 tests Rust) ; `tauri build --debug` + `--smoke-test` : OK.
- Le smoke test exerce maintenant le stockage, dans un dossier temporaire supprimé ensuite.
- App Tauri réelle, dossiers jetables : base créée et relue ; base plus récente refusée et intacte ; `dataDir` respecté ;
  dossier absent signalé sans être créé ; réglages appliqués au démarrage et réécrits (sonde temporaire + contre-test).
- WebKitGTK hors écran avec faux backend : sélecteurs, redémarrage, avertissements (illisible, non enregistré,
  inaccessible).

## Vérifié (Windows 11, PC réel, 2026-12-12, `main` à `7716bb1`)
- `pnpm check`, `lint`, `test` (101 tests TS) et `rust:fmt`, `rust:clippy`, `rust:test` (15 tests) verts ;
  `tauri build --debug --no-bundle` + `--smoke-test` : OK.
- `format:check` échouait à cause des fins de ligne CRLF (`core.autocrlf=true`) : corrigé par `.gitattributes` (LF partout).
- Fenêtre WebView2 pilotée par DevTools (événements souris et clavier simulés), réglages jetables : 8 modules,
  fermeture d'onglets, 2 skins, mode table, bascule FR/EN, réglages conservés au redémarrage, console sans erreur.

## Pas testé / limites
- Pas de clics ni de frappes à la main dans la fenêtre Tauri ; menus de la barre d'état essayés au clavier seulement ;
  focus visible non vérifié à l'œil.
- Phases 1.x sous Windows : avertissements de réglages (illisible, non enregistré) et `dataDir` non essayés dans l'app.
- Fedora : rien de revérifié depuis l'ajout de `.gitattributes`.
- La sauvegarde avant migration n'a jamais servi en vrai (une seule migration) ; elle est testée en Rust et en TS.
- Les onglets ouverts ne sont pas conservés au redémarrage.
- CI verte sur `main` à `7716bb1` (2026-12-12) ; sous Windows elle ne fait que compiler et ouvrir la fenêtre.
- **Windows 11** : la CI de l'étape 0 et le spike sur PC réel (2026-12-11) sont OK (voir `spikes/README.md`).
- **Saisie clavier réelle** (accents, touches mortes) : OK sous WebView2 et WebKitGTK Wayland (2026-12-11).
- OpenRouter avec une vraie clé : non testé. Ollama non testé sous Windows. Flatpak/RPM/AppImage : non testés. Aucun job CI sur Fedora.

## Problèmes connus
- CI : avertissement GitHub « Node.js 20 is deprecated » sur `checkout@v4`, `setup-node@v4`, `pnpm/action-setup@v4` (tournent de force sur Node 24). À mettre à jour quand des versions plus récentes existent.
- `svelte-check` annonce « 200 FILES » : périmètre à vérifier (0 erreur).
- Icône d'application **provisoire** (`design/app-icon-placeholder.png`).

## Dette / idées (ne pas traiter hors phase)
- 1.5 : si `settings.json` est illisible, les bases sont refusées jusqu'à la prochaine écriture des réglages (le dossier
  par défaut est alors repris ; l'ancien fichier reste en `settings.invalid.json`). L'écran Réglages devra proposer de
  rechoisir le dossier, et dire quoi faire des données lors d'un changement de dossier.
- 1.8 : deux fenêtres qui migrent la même base en même temps (la seconde échouerait).
- Skin par défaut selon le thème clair/sombre du système (aujourd'hui : Fantasy).
- Déplacer les sélecteurs de la barre d'état dans les Réglages (1.5).
- Onglets identifiés par module ; prévoir des onglets « document » (une fiche, une scène) aux étapes 6 et 7.
- Réévaluer SvelteKit 3 / TypeScript 7.1 quand ils seront stables (ADR-002).
- Ajouter un job CI sur conteneur **Fedora** (cible principale) ; `rust-toolchain` épinglée plutôt que `stable`.
- Forcer `GTK_USE_PORTAL=1` au démarrage sous Linux hors Flatpak (ADR-008).
- Surveiller la maintenance de `@cantoo/pdf-lib` ; limiter la mémoire des gros PDF (16 Mo testé : ~740 Mo côté webview).
- Le fichier `PROMPT_TomeTerminal.md` reste **non suivi** par Git (exclu via `.git/info/exclude`).
- Choisir entre `GPL-3.0-or-later` et `GPL-3.0-only` (ADR-001) ; identifiant d'app lié au pseudo GitHub (ADR-009).
- Épurer `spikes/` (ou le garder comme archive) une fois l'étape 7 lancée.

## Comment reprendre
1. Lire `CLAUDE.md`, ce fichier, puis `docs/ROADMAP.md`.
2. `pnpm install` puis `pnpm verify` ; `pnpm tauri dev` pour voir l'app
   (`TOMETERMINAL_HOME=/un/dossier` pour ne pas toucher à ses vrais réglages).
3. Après validation de 1.4 : fusionner `feat/1-4-storage`, créer `feat/1-5-settings`, annoncer objectif / fichiers / critères / tests,
   coder, tester, mettre à jour STATE et ROADMAP, commit, attendre le « go ».
