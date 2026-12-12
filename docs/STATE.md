# STATE — état courant du projet

_Dernière mise à jour : 2026-12-11_

## Où on en est
- **Étape 0 (cadrage)** : 0.1 à 0.4 validées ; **0.5 (échafaudage) terminée, en attente de ta validation**.
- Branche de travail : `chore/0-5-scaffold` (base : `main`), poussée avec `main` (accord du 2026-12-11). **PR #1 ouverte, non fusionnée.**
- Prochaine phase après validation : **1.1 Coquille** (routage, rail d'icônes, onglets, barre d'état).

## Fait (0.5)
- Dépôt Git local + remote `origin` configuré (non poussé). Licence GPL-3.0 officielle, README, CONTRIBUTING, CODE_OF_CONDUCT.
- App Tauri 2 + SvelteKit 2 : fenêtre vide, CSP restrictive, capacité minimale (`core:default`), commande `app_ready`.
- Outils : ESLint, Prettier, svelte-check, Vitest (3 tests), clippy, rustfmt, `cargo test` (1 test) → `pnpm verify`.
- Test de fumée `--smoke-test` : **lancé et vérifié sur Fedora 44 KDE Wayland** (succès) et **testé en négatif** (échec attendu en 30 s).
- CI GitHub Actions (`.github/workflows/ci.yml`) : **premier run vert** (PR #1) : qualité (Linux) ; build + fenêtre sur Linux (xvfb) et sur **Windows** (`SMOKE_OK` dans les deux logs).

## Pas testé / limites
- **Windows 11** : la CI prouve que l'app compile, ouvre sa fenêtre (WebView2) et que l'IPC répond. **Spike testé sur PC réel le 2026-12-11 : OK** (pdf.js, zones AcroForm, export PDF incrusté, fenêtre détachée, CSP, trousseau Windows ; voir `spikes/README.md`).
- **Saisie clavier réelle** (accents, touches mortes) sous **WebView2 / Windows : OK** (2026-12-11). Aussi **OK dans WebKitGTK Wayland / Fedora KDE** (agencement `ca`, 2026-12-11).
- OpenRouter avec une vraie clé : non testé. Ollama non testé sous Windows. Flatpak/RPM/AppImage : non testés. Aucun job CI sur Fedora.

## Problèmes connus
- CI : avertissement GitHub « Node.js 20 is deprecated » sur `checkout@v4`, `setup-node@v4`, `pnpm/action-setup@v4` (tournent de force sur Node 24). À mettre à jour quand des versions plus récentes existent.
- `svelte-check` annonce « 200 FILES » : périmètre à vérifier (0 erreur).
- Icône d'application **provisoire** (`design/app-icon-placeholder.png`).

## Dette / idées (ne pas traiter hors phase)
- Réévaluer SvelteKit 3 / TypeScript 7.1 quand ils seront stables (ADR-002).
- Ajouter un job CI sur conteneur **Fedora** (cible principale) ; `rust-toolchain` épinglée plutôt que `stable`.
- Forcer `GTK_USE_PORTAL=1` au démarrage sous Linux hors Flatpak (ADR-008).
- Surveiller la maintenance de `@cantoo/pdf-lib` ; limiter la mémoire des gros PDF (16 Mo testé : ~740 Mo côté webview).
- Le fichier `PROMPT_TomeTerminal.md` reste **non suivi** par Git (exclu via `.git/info/exclude`).
- Choisir entre `GPL-3.0-or-later` et `GPL-3.0-only` (ADR-001) ; identifiant d'app lié au pseudo GitHub (ADR-009).
- Épurer `spikes/` (ou le garder comme archive) une fois l'étape 7 lancée.

## Comment reprendre
1. Lire `CLAUDE.md`, ce fichier, puis `docs/ROADMAP.md`.
2. `pnpm install` puis `pnpm verify` ; `pnpm tauri dev` pour voir l'app.
3. Créer la branche `feat/1-1-shell`, annoncer objectif / fichiers / critères / tests, coder, tester, mettre à jour STATE et ROADMAP, commit, attendre le « go ».
