# STATE — état courant du projet

_Dernière mise à jour : 2026-12-12 (phase 1.1)_

## Où on en est
- Étape 0 (cadrage) terminée ; PR #1 fusionnée dans `main`.
- **Phase 1.1 (coquille) réalisée, en attente de validation**, sur la branche `feat/1-1-shell` (non poussée, non fusionnée).
- Prochaine phase après le « go » : **1.2 i18n**.

## Fait (1.1)
- Rail d'icônes, onglets de travail (tableau de bord non fermable), barre d'état, 8 modules avec page d'attente, page 404 traduite.
- Registre des modules et logique d'onglets en TypeScript pur (`src/lib/shell/`), testés.
- `src/lib/i18n/index.ts` : toutes les chaînes par clé, **fr-CA seulement** (remplacé en 1.2).
- `src/lib/styles/tokens.css` : **un seul** jeu de tokens (fantasy) ; un test interdit les couleurs en dur dans les composants.

## Vérifié (Fedora 44 KDE, 2026-12-12)
- `pnpm verify` vert (29 tests TS, 1 test Rust) ; `tauri build --debug` + `--smoke-test` : OK.
- Version compilée pilotée dans un WebKitGTK **hors écran**, à 1280×800 et 900×600 : ouverture, réactivation et fermeture
  d'onglets, retour d'historique, lien direct, 404, molette sur la barre d'onglets ; rendu avec des tokens clairs forcés.

## Pas testé / limites
- Phase 1.1 : pas de clics ni de frappes réels dans la fenêtre Tauri (clics simulés en JavaScript) ; parcours au clavier et
  anneau de focus non vérifiés à l'œil ; pas essayé sous Windows.
- Les onglets ouverts ne sont pas conservés au redémarrage (stockage : 1.4) ; anglais : 1.2 ; 2e skin : 1.3.
- **Windows 11** : la CI de l'étape 0 et le spike sur PC réel (2026-12-11) sont OK (voir `spikes/README.md`).
- **Saisie clavier réelle** (accents, touches mortes) : OK sous WebView2 et WebKitGTK Wayland (2026-12-11).
- OpenRouter avec une vraie clé : non testé. Ollama non testé sous Windows. Flatpak/RPM/AppImage : non testés. Aucun job CI sur Fedora.

## Problèmes connus
- CI : avertissement GitHub « Node.js 20 is deprecated » sur `checkout@v4`, `setup-node@v4`, `pnpm/action-setup@v4` (tournent de force sur Node 24). À mettre à jour quand des versions plus récentes existent.
- `svelte-check` annonce « 200 FILES » : périmètre à vérifier (0 erreur).
- Icône d'application **provisoire** (`design/app-icon-placeholder.png`).

## Dette / idées (ne pas traiter hors phase)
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
2. `pnpm install` puis `pnpm verify` ; `pnpm tauri dev` pour voir l'app.
3. Après validation de 1.1 : fusionner `feat/1-1-shell`, créer `feat/1-2-i18n`, annoncer objectif / fichiers / critères / tests,
   coder, tester, mettre à jour STATE et ROADMAP, commit, attendre le « go ».
