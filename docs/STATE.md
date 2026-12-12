# STATE — état courant du projet

_Dernière mise à jour : 2026-12-12 (phase 2.1 à valider)_

## Où on en est
- Étapes 0 et 1 terminées ; **phases 1.1 à 1.8 validées** (2026-12-12), fusionnées dans `main` et poussées.
- **Phase 2.1 (moteur de dés) codée, à valider**, sur la branche `feat/2-1-dice` (ni fusionnée ni poussée).
- Prochaine phase : **2.2 interface de jet**, à commencer au « go ».

## Fait (étape 1)
- Coquille : rail d'icônes, onglets de travail, barre d'état, modules avec page d'attente, page 404.
- i18n (ADR-011) : ICU, `locales/fr-CA.json` (référence) et `en.json`.
- Skins (ADR-012) : packs JSON validés, Fantasy médiéval et Parchemin, densité standard / table.
- Stockage (ADR-013) : `settings.json`, une base SQLite par campagne avec migrations (`src/lib/storage/`). Aucune
  campagne n'est encore créée (étape 5).
- Écran Réglages (ADR-014) : thème, taille du texte, densité, animations, langue, dossier de données.
- Annulation et corbeille (ADR-015) : `library.sqlite`, `src/lib/history/`, `src/lib/trash/`, écran Corbeille, liens dans
  la barre d'état. **Aucun module n'a encore de contenu supprimable** ; `pnpm tauri dev` offre un élément d'essai.
- Palette Ctrl+K et raccourcis (ADR-016) : `src/lib/commands/`, liste des raccourcis dans Réglages, bouton à droite des
  onglets. Tout nouveau module y déclare ses commandes (`app-commands.ts`).
- Fenêtres détachées (ADR-017) : `src-tauri/src/windows.rs`, `src/lib/windows/`. **La fenêtre principale détient l'état
  partagé et écrit seule** ; tout nouveau module qui écrit doit passer par elle.

## Fait (étape 2)
- 2.1 : moteur de dés (ADR-018), `src/lib/dice/` (`parseDice`, `rollDice`, `formatDice`). **Pas encore relié à l'application**
  (aucune interface, aucune chaîne traduite : les codes d'erreur le seront en 2.2).

## Vérifié (Fedora 44 KDE, 2026-12-12)
- 2.1 : `pnpm verify` vert (291 tests TS, 20 tests Rust), couverture 100 % de `src/lib/dice/` (instructions, branches,
  fonctions, lignes). Le moteur n'a tourné **que sous Node** : ni dans WebKitGTK ni dans WebView2.
- 1.8, **vraie application** : le smoke test ouvre une fenêtre détachée, y fait un changement qui passe par la fenêtre
  principale et revient, puis la ferme. Essais temporaires : il échoue sans la permission de la fenêtre détachée ;
  fermer la fenêtre principale quitte l'application (et elle reste ouverte sans le gestionnaire).
- 1.8, deux WebKitGTK hors écran reliés par un faux pont : détacher, rattacher (bouton, palette), fermer (Ctrl+W),
  rail et Ctrl+3, corbeille et annulation communes, thème, taille du texte, langue et titres ; 2 skins, 420×360 à 150 %.
- CI verte sous Linux et Windows pour `main` à `bd3e9d1` (étape 1 complète) : le smoke test y ouvre aussi la fenêtre
  détachée.
- 1.7 : WebKitGTK hors écran (900×600), **vraies frappes GTK** : ouverture, flèches, Entrée, Échap (focus rendu),
  recherche sans accents, Ctrl+1 à 8, Ctrl+, , onglets (suivant, précédent, fermer), taille du texte, raccourcis
  inactifs palette ouverte ; 2 skins, FR/EN, 150 %. Le pilote a révélé que Ctrl+Maj+Tab ne marchait pas (corrigé).
- CI verte sous Linux et Windows pour `main` à `15ad754` (phases 1.1 à 1.6).
- `pnpm verify` vert (171 tests TS, 20 tests Rust) ; `tauri build --debug` + `--smoke-test` : OK.
- Le smoke test crée aussi la bibliothèque et fait un aller-retour par la corbeille.
- Écran Corbeille dans un WebKitGTK **hors écran** (900×600), SQL réellement exécuté, **vraies frappes GTK** : Ctrl+Z,
  Ctrl+Maj+Z, Ctrl+Y, Entrée sur la confirmation, champ de saisie non intercepté ; bouton d'essai absent en production.

## Vérifié (Windows 11, PC réel, 2026-12-12, `main` à `7716bb1`)
- `pnpm check`, `lint`, `test` (101 tests TS) et `rust:fmt`, `rust:clippy`, `rust:test` (15 tests) verts ;
  `tauri build --debug --no-bundle` + `--smoke-test` : OK.
- `format:check` échouait à cause des fins de ligne CRLF (`core.autocrlf=true`) : corrigé par `.gitattributes` (LF partout).
- Fenêtre WebView2 pilotée par DevTools (événements souris et clavier simulés), réglages jetables : 8 modules,
  fermeture d'onglets, 2 skins, mode table, bascule FR/EN, réglages conservés au redémarrage, console sans erreur.

## Pas testé / limites
- **Les phases 1.5 à 1.8 n'ont pas été essayées à la main sous Windows** (aucun essai consigné).
- 1.8 : **aucune manipulation à la main des vraies fenêtres**. Sous Wayland, la mise au premier plan d'une fenêtre
  existante peut être refusée par le gestionnaire : à essayer.
- 1.8 : les fenêtres détachées ne sont pas rouvertes au démarrage, ni leur taille et position conservées.
- 1.8 : à la taille minimale et à 150 %, le message de la barre d'état est tronqué.
- 1.7 : aucune frappe dans la vraie fenêtre (pilote hors écran seulement) ; AltGr n'est couvert que par Vitest.
- 1.7 : les raccourcis ne sont pas personnalisables ; après une navigation, le focus revient à la page.
- 1.7 : à 150 % en mode table, la barre de défilement du rail se dessine par-dessus la palette (WebKitGTK hors écran).
- La boîte de sélection de dossier : aucun essai consigné à ce jour (KDE ni Windows).
- Focus visible non vérifié à l'œil ; l'annulation native dans un champ de saisie n'a pas pu être observée avec le pilote.
- Après restauration ou suppression définitive d'une ligne, le focus retombe sur la page.
- Phases 1.x sous Windows : avertissements de réglages (illisible, non enregistré) et `dataDir` non essayés dans l'app.
- Animations : le réglage existe, mais l'application n'a encore aucune animation à couper (dés : 2.5).
- À 150 % en mode table sur une fenêtre 900×600, le bas du rail d'icônes ne s'atteint qu'en le faisant défiler.
- La sauvegarde avant migration n'a jamais servi en vrai (une seule migration) ; elle est testée en Rust et en TS.
- Les onglets ouverts ne sont pas conservés au redémarrage.
- **Windows 11** : phases 1.1 à 1.4 essayées sur PC réel et en CI (vertes) le 2026-12-12 ; la CI n'y fait que compiler,
  ouvrir la fenêtre et exercer le stockage. Spike du 2026-12-11 OK (voir `spikes/README.md`).
- **Saisie clavier réelle** (accents, touches mortes) : OK sous WebView2 et WebKitGTK Wayland (2026-12-11).
- OpenRouter avec une vraie clé : non testé. Ollama non testé sous Windows. Flatpak/RPM/AppImage : non testés. Aucun job CI sur Fedora.

## Problèmes connus
- CI : avertissement GitHub « Node.js 20 is deprecated » sur `checkout@v4`, `setup-node@v4`, `pnpm/action-setup@v4` (tournent de force sur Node 24). À mettre à jour quand des versions plus récentes existent.
- `svelte-check` annonce « 200 FILES » : périmètre à vérifier (0 erreur).
- Icône d'application **provisoire** (`design/app-icon-placeholder.png`).

## Dette / idées (ne pas traiter hors phase)
- Dés : réserves où les 1 retranchent des réussites, explosions cumulées (`!!`) ou pénétrantes (non demandées).
- Étape 5 : proposer de copier les campagnes lors d'un changement de dossier de données.
- Windows : vérifier que F5 / Ctrl+R de WebView2 ne rechargent pas la page (onglets et annulation perdus).
- Étapes 6 et 7 : une fenêtre détachée pourra lire la base directement, mais les migrations restent à la principale.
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
3. Au « go » pour la 2.2 : une fois la 2.1 fusionnée, créer `feat/2-2-roll-ui`, annoncer objectif / fichiers / critères / tests,
   coder, tester, mettre à jour STATE et ROADMAP, commit, attendre le « go ».
