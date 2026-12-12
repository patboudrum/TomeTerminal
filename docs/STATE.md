# STATE — état courant du projet

_Dernière mise à jour : 2026-12-12 (phase 1.5)_

## Où on en est
- Étape 0 terminée ; **phases 1.1 à 1.4 validées** (2026-12-12), fusionnées dans `main` et poussées.
- **Phase 1.5 (réglages) réalisée, en attente de validation**, sur la branche `feat/1-5-settings` (non fusionnée).
- Prochaine phase après le « go » : **1.6 corbeille et annulation** à l'échelle de l'app.

## Fait (étape 1)
- Coquille : rail d'icônes, onglets de travail, barre d'état, modules avec page d'attente, page 404.
- i18n (ADR-011) : ICU, `locales/fr-CA.json` (référence) et `en.json`.
- Skins (ADR-012) : packs JSON validés, Fantasy médiéval et Parchemin, densité standard / table.
- Stockage (ADR-013) : `settings.json`, une base SQLite par campagne avec migrations (`src/lib/storage/`). Aucune
  campagne n'est encore créée (étape 5).
- Écran Réglages (ADR-014) : thème, taille du texte (90 à 150 %), densité, animations, langue (dont « système »),
  dossier de données. La barre d'état n'a plus de sélecteurs.

## Vérifié (Fedora 44 KDE, 2026-12-12)
- `pnpm verify` vert (111 tests TS, 17 tests Rust) ; `tauri build --debug` + `--smoke-test` (stockage inclus) : OK.
- Écran Réglages dans un WebKitGTK **hors écran** à 900×600 avec faux backend : chaque contrôle, redémarrage, retour à
  la langue système, dossier choisi / annulé / refusé / introuvable, réglages illisibles, 150 % en mode table.

## Vérifié (Windows 11, PC réel, 2026-12-12, `main` à `7716bb1`)
- `pnpm check`, `lint`, `test` (101 tests TS) et `rust:fmt`, `rust:clippy`, `rust:test` (15 tests) verts ;
  `tauri build --debug --no-bundle` + `--smoke-test` : OK.
- `format:check` échouait à cause des fins de ligne CRLF (`core.autocrlf=true`) : corrigé par `.gitattributes` (LF partout).
- Fenêtre WebView2 pilotée par DevTools (événements souris et clavier simulés), réglages jetables : 8 modules,
  fermeture d'onglets, 2 skins, mode table, bascule FR/EN, réglages conservés au redémarrage, console sans erreur.

## Pas testé / limites
- **La boîte de sélection de dossier** : aucun essai consigné à ce jour (KDE ni Windows).
- **La 1.5 (écran Réglages) n'a pas été essayée sous Windows.**
- Pas de clics ni de frappes à la main dans la fenêtre Tauri lors des essais automatisés ; focus visible non vérifié à l'œil.
- Phases 1.x sous Windows : avertissements de réglages (illisible, non enregistré) et `dataDir` non essayés dans l'app.
- Animations : le réglage existe, mais l'application n'a encore aucune animation à couper (dés : 2.5).
- À 150 % en mode table sur une fenêtre 900×600, le bas du rail d'icônes ne s'atteint qu'en le faisant défiler.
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
- Étape 5 : proposer de copier les campagnes lors d'un changement de dossier de données.
- 1.8 : deux fenêtres qui migrent la même base en même temps (la seconde échouerait).
- Skin par défaut selon le thème clair/sombre du système (aujourd'hui : Fantasy).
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
3. Après validation de 1.5 : fusionner `feat/1-5-settings`, créer `feat/1-6-trash`, annoncer objectif / fichiers / critères / tests,
   coder, tester, mettre à jour STATE et ROADMAP, commit, attendre le « go ».
