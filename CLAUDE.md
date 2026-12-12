# CLAUDE.md — Tome & Terminal

Compagnon desktop **local-first** pour le jeu de rôle **solo** : dés, oracles, tables aléatoires,
journal Markdown, campagnes, feuilles de personnage PDF (templates + superposition), skins, IA optionnelle.
Générique (aucun système de jeu codé en dur) · données = packs importables · 100 % utilisable hors ligne.
Dépôt : https://github.com/patboudrum/TomeTerminal · Licence : GPL-3.0-or-later.

## Stack
Tauri 2 (Rust) · SvelteKit 2 SPA (adapter-static, `ssr=false`) · Svelte 5 · TypeScript strict 5.9 · pnpm.
PDF : pdf.js (affichage) + `@cantoo/pdf-lib` + `fontkit` 3 (export). Stockage : un SQLite par campagne.
Logique métier en **TypeScript pur** (dés, tables, oracles, formules), sans dépendance à Tauri → repli Electron possible.
Cibles : Windows 11, Fedora KDE Wayland (aussi X11). Détails : `docs/DECISIONS.md`.

## Commandes
- `pnpm dev` : serveur Vite seul · `pnpm tauri dev` : app complète
- `pnpm check` (svelte-check) · `pnpm lint` · `pnpm format:check` (`pnpm format` pour corriger)
- `pnpm test` (Vitest) · `pnpm rust:fmt` · `pnpm rust:clippy` · `pnpm rust:test`
- `pnpm verify` : tout ce qui précède
- `pnpm tauri build --debug --no-bundle` puis `src-tauri/target/debug/tome-terminal --smoke-test` (exit 0 = OK)

## Conventions
- Réponses à l'utilisateur en **français** ; code, identifiants, commentaires, commits en **anglais**.
- Commits Conventional Commits. Branche `feat/<étape>-<phase>` (ex. `feat/1-2-i18n`). Fichiers petits, modules découplés.
- Aucune chaîne en dur dans l'UI : i18n fr-CA (référence) + EN. Tokens de skin, jamais de couleur en dur.
- Interface retenue : direction B « Console » + rail d'icônes et mode table de C + ornements de A (`design/mockups/`).
- Jamais de PDF protégé, de secret ni de clé API dans le dépôt (`.gitignore` bloque `*.pdf`).

## Règles de travail (extrait du prompt initial)
1. **Une seule phase à la fois.** Avant de coder : objectif, fichiers, critères d'acceptation, tests prévus.
2. Fin de phase : compte-rendu ≤ 15 lignes, `docs/STATE.md` + `docs/ROADMAP.md` à jour, commit, **attendre le « go »**.
3. **Pas de `git push` sans accord explicite.** Commits locaux encouragés.
4. Pas de refactor non demandé : noter dans « Dette / idées » de `docs/STATE.md`.
5. Pas de dépendance à la légère : licence, maintenance, poids, alternative native → ADR dans `docs/DECISIONS.md`.
6. Ne pas relire tout le dépôt : partir de ce fichier et de `docs/STATE.md`.
7. « Terminé » = compile, tests verts, lint propre, **app réellement lancée** et vérifiée (dire ce qui n'a pas pu être testé),
   i18n FR et EN, skins vérifiés sur ≥ 2 thèmes, STATE à jour.
8. Honnêteté : ne jamais affirmer qu'une fonction marche sans l'avoir exécutée.
9. Contenus livrés : originaux ou sous licence libre, listés dans `docs/CONTENT_LICENSES.md` (aucune table protégée type Mythic).

## Où lire
`docs/STATE.md` (état courant, comment reprendre) · `docs/ROADMAP.md` (étapes) · `docs/DECISIONS.md` (ADR)
· `docs/CONTENT_LICENSES.md` · `design/mockups/README.md` · `spikes/README.md` (résultats des essais techniques).
