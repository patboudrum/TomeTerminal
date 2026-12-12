# STATE — état courant du projet

_Dernière mise à jour : 2026-12-12 (phase 1.3)_

## Où on en est
- Étape 0 terminée ; **phases 1.1 et 1.2 validées** (2026-12-12), fusionnées en local dans `main` (non poussé).
- **Phase 1.3 (tokens et skins) réalisée, en attente de validation**, sur la branche `feat/1-3-tokens` (non fusionnée).
- Prochaine phase après le « go » : **1.4 stockage** (SQLite par campagne, migrations, réglages JSON, dossier de données).

## Fait (étape 1)
- Coquille : rail d'icônes, onglets de travail, barre d'état, 8 modules avec page d'attente, page 404.
- i18n (ADR-011) : ICU, `locales/fr-CA.json` (référence) et `en.json`, langue du système au démarrage.
- Skins (ADR-012) : packs JSON validés, **Fantasy médiéval** et **Parchemin**, densité standard / table ; thème, densité
  et langue se choisissent dans la barre d'état. Ajouter un skin ou une langue = ajouter un JSON.
- Tests de garde : ni couleur ni texte en dur ; parité des langues ; contraste WCAG AA de chaque skin.

## Vérifié (Fedora 44 KDE, 2026-12-12)
- `pnpm verify` vert (84 tests TS, 1 test Rust) ; `tauri build --debug` + `--smoke-test` : OK.
- App Tauri réelle : sonde temporaire prouvant que le skin s'applique sous la CSP (avec contre-test en échec).
- Version compilée dans un WebKitGTK **hors écran** (900×600 et 1280×800) : 2 skins × 2 densités sans rechargement,
  onglets conservés, ornements affichés, rien ne déborde.

## Pas testé / limites
- Pas de clics ni de frappes réels dans la fenêtre Tauri (événements simulés en JavaScript) ; parcours au clavier et
  anneau de focus non vérifiés à l'œil ; listes déroulantes jamais ouvertes ; skins et langue non essayés sous Windows.
- Thème, densité, langue et onglets ne sont pas conservés au redémarrage (stockage : 1.4).
- **Windows 11** : la CI de l'étape 0 et le spike sur PC réel (2026-12-11) sont OK (voir `spikes/README.md`).
- **Saisie clavier réelle** (accents, touches mortes) : OK sous WebView2 et WebKitGTK Wayland (2026-12-11).
- OpenRouter avec une vraie clé : non testé. Ollama non testé sous Windows. Flatpak/RPM/AppImage : non testés. Aucun job CI sur Fedora.

## Problèmes connus
- CI : avertissement GitHub « Node.js 20 is deprecated » sur `checkout@v4`, `setup-node@v4`, `pnpm/action-setup@v4` (tournent de force sur Node 24). À mettre à jour quand des versions plus récentes existent.
- `svelte-check` annonce « 200 FILES » : périmètre à vérifier (0 erreur).
- Icône d'application **provisoire** (`design/app-icon-placeholder.png`).

## Dette / idées (ne pas traiter hors phase)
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
2. `pnpm install` puis `pnpm verify` ; `pnpm tauri dev` pour voir l'app.
3. Après validation de 1.3 : fusionner `feat/1-3-tokens`, créer `feat/1-4-storage`, annoncer objectif / fichiers / critères / tests,
   coder, tester, mettre à jour STATE et ROADMAP, commit, attendre le « go ».
