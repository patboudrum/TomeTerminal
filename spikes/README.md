# Spikes (throwaway — not part of the final app)

Run on Fedora 44 / KDE Plasma / Wayland, WebKitGTK 2.54.3, Tauri 2.x, pdfjs-dist 6.5, @cantoo/pdf-lib 2.11, fontkit 3.0.
`fixtures/` holds copyrighted sample sheets and is git-ignored. Never commit them.

| Area | Result |
|---|---|
| pdf.js render in Tauri/WebKitGTK (Wayland) | OK on 3 sheets; page 1 renders in 80–260 ms (debug build) |
| Overlay zones (DOM inputs over canvas) + typed values | OK (text with accents, number, checkbox) |
| AcroForm widgets → starting zones | OK: 336 (5e) / 487 (CPR) widgets read via `getAnnotations()` |
| Export overlay with pdf-lib (accents) | OK on all 3; source file never modified (hash checked) |
| Export: `form.flatten()` | FAILS on CPR (rich-text fields) → use overlay + strip Widget annots |
| Font subsetting | `@pdf-lib/fontkit` 1.1.1 crashes; `fontkit` 3.0.0 works (6 KB vs 343 KB) |
| CSP restrictive (worker blob:, wasm-unsafe-eval) | pdf.js worker OK |
| Detached 2nd window | OK (needs `core:window:allow-create` capability) |
| File dialog | GTK dialog by default; portal only with `GTK_USE_PORTAL=1` (automatic in Flatpak) |
| Keychain (keyring 4.2, Secret Service) | OK set/get/delete round trip, 40 ms (KWallet via ksecretd) |
| Ollama | detect 3 ms, list models, streaming + cancel OK (cold model load ~5 s) |
| OpenRouter | reachable (466 models listed), 401 path OK. NOT tested with a real key |

Real keyboard typing (accents, dead keys) in WebKitGTK Wayland (`ca` layout): OK, reported by the tester on 2026-12-11.
Not tested: drag/resize of zones, Flatpak packaging, memory under repeated page changes (docs were not destroyed in the spike).

### Windows 11 / WebView2 (2026-12-11) — PASSES

Run on Windows 11 Pro, WebView2 (Chromium/Edge 158), Tauri 2.13, Node 24, Rust 1.98 (`stable-x86_64-pc-windows-msvc`), debug build.
Automatic suite: all green. Raw output: `out/report.json` (git-ignored).

| Area | Result |
|---|---|
| pdf.js render in Tauri/WebView2 | OK on 3 sheets; page 1 renders in 42 ms (5e), 88 ms (CPR), 350 ms (2024, 16 MB) |
| AcroForm widgets → starting zones | OK: 106 (5e, page 1) / 289 (CPR, page 1); 2024 sheet has no form → manual zones |
| Typed values with accents (`Élodie Gagné`, number, checkbox) | OK, read back identically |
| Export overlay with pdf-lib | OK on all 3 (193–290 ms for 5e/CPR, 82 ms for 2024); 0 widgets left in the exported file |
| CSP restrictive (worker blob:) | pdf.js worker OK |
| Detached 2nd window | OK |
| Keychain (keyring 4.2, Windows Credential Manager) | OK set/get/delete round trip, 4 ms |
| OpenRouter | reachable (466 models listed), 401 path OK. NOT tested with a real key |
| Ollama | not installed/running on the test machine (`localhost:11434` unreachable): not tested |
| **Real keyboard typing (interactive “Test clavier”)** | **OK** — accents and dead keys typed correctly in the keyboard-test box (reported by the tester, not part of `report.json`) |

Windows-specific notes:
- `src-tauri/icons/icon.ico` is required by `tauri-build` on Windows (committed; generated from `icon.png` with `npx tauri icon`).
- `src/assets/NotoSans-Regular.ttf` is imported at build time, so it must exist before `npx tauri build` (Arial copied from `C:\Windows\Fonts` is enough for a test).
- Vite warns `IMPORT_IS_UNDEFINED` for `fk.default` (fontkit browser build); the `?? fk` fallback works, export is unaffected.

## Rejouer le spike Tauri (Linux ou Windows)

Fichiers à fournir (ignorés par Git, jamais commités) :
- `spikes/fixtures/dnd5e-2014.pdf`, `cpr.pdf`, `dnd2024.pdf` : ses propres feuilles de personnage.
- `spikes/tauri-shell/src/assets/NotoSans-Regular.ttf` : n'importe quelle police TTF (Noto Sans, licence SIL OFL, ou `arial.ttf` pour un simple essai).

### Windows 11 (PowerShell)
Prérequis : Git, Node.js 22+, Rust (`rustup default stable-msvc`), Visual Studio Build Tools 2022 (« Développement Desktop en C++ »). WebView2 est déjà là.
```powershell
git clone -b chore/0-5-scaffold https://github.com/patboudrum/TomeTerminal.git
cd TomeTerminal\spikes\tauri-shell
npm install
npx tauri build --debug --no-bundle          # plusieurs minutes la première fois
$env:SPIKE_FIXTURES = (Resolve-Path ..\fixtures).Path
$env:SPIKE_OUT      = "$PWD\out"
$env:SPIKE_KEEP     = "1"                    # voir ci-dessous
.\src-tauri\target\debug\spike-tauri-shell.exe
```
### Linux
Mêmes commandes avec `export SPIKE_FIXTURES=… SPIKE_OUT=… SPIKE_KEEP=1` puis `./src-tauri/target/debug/spike-tauri-shell`.

### Modes (`SPIKE_KEEP`)
- *(vide)* : suite automatique, puis la fenêtre se ferme. Résultats dans `out/report.json` et `out/*-export.pdf`.
- `1` : suite automatique (sans capture d'écran), **puis la fenêtre reste ouverte en mode interactif** :
  - boutons `dnd5e-2014` / `cpr` / `dnd2024` : page 1 avec **tous** les champs AcroForm importés comme zones (3 zones manuelles pour la feuille sans formulaire) ; clique dans une zone et **tape au clavier** ;
  - `Exporter ▸` : incruste les valeurs saisies, écrit `out/<nom>-interactive-export.pdf` et affiche le PDF re-rendu à droite ;
  - encadré **Test clavier** en bas : tape é è ê à ù ç œ ’ « » et des touches mortes (`^` puis `e`…). Il affiche les caractères obtenus (avec leur code Unicode) et les derniers événements clavier. Les zones de la feuille alimentent le même journal.
  Fermer la fenêtre pour quitter.
- `selftest` : exécute par script les mêmes chemins du mode interactif (sans clavier réel) et écrit `selftest` dans `report.json`.

Les captures d'écran du mode automatique ne fonctionnent que sous Linux (`spectacle`) ; elles prennent tout l'écran, donc ne les partage pas telles quelles.
`report.json` peut contenir des chemins avec ton nom d'utilisateur : relis-le avant de le partager.
