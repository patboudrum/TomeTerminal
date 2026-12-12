# STATE — état courant du projet

_Dernière mise à jour : 2026-12-12 (phase 1.2)_

## Où on en est
- Étape 0 terminée ; **phase 1.1 (coquille) validée** (2026-12-12), fusionnée en local dans `main` (non poussée).
- **Phase 1.2 (i18n) réalisée, en attente de validation**, sur la branche `feat/1-2-i18n` (non poussée, non fusionnée).
- Prochaine phase après le « go » : **1.3 design tokens + 2 skins**.

## Fait (1.1 et 1.2)
- Coquille : rail d'icônes, onglets de travail, barre d'état, 8 modules avec page d'attente, page 404.
- i18n (ADR-011) : ICU, `locales/fr-CA.json` (référence) et `en.json`, langue du système au démarrage, sélecteur dans la
  barre d'état, `<html lang>` à jour, `formatDate` / `formatNumber`. Ajouter une langue = ajouter un JSON.
- `src/lib/styles/tokens.css` : **un seul** jeu de tokens (fantasy).
- Tests de garde : ni couleur ni texte en dur dans les composants ; mêmes clés et variables dans toutes les langues.

## Vérifié (Fedora 44 KDE, 2026-12-12)
- `pnpm verify` vert (59 tests TS, 1 test Rust) ; `tauri build --debug` + `--smoke-test` : OK.
- Version compilée dans un WebKitGTK **hors écran** (900×600) : `fr_FR` → fr-CA, `en_US` et `de_DE` → anglais ; bascule
  fr/en sans rechargement, onglets conservés ; onglets, fermeture, 404 et tokens clairs forcés.

## Pas testé / limites
- Pas de clics ni de frappes réels dans la fenêtre Tauri (événements simulés en JavaScript) ; parcours au clavier et
  anneau de focus non vérifiés à l'œil ; liste déroulante de langue jamais ouverte ; détection de langue non essayée
  sous Windows (WebView2).
- La langue choisie et les onglets ne sont pas conservés au redémarrage (stockage : 1.4) ; 2e skin : 1.3.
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
3. Après validation de 1.2 : fusionner `feat/1-2-i18n`, créer `feat/1-3-tokens`, annoncer objectif / fichiers / critères / tests,
   coder, tester, mettre à jour STATE et ROADMAP, commit, attendre le « go ».
