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

Not tested: Windows/WebView2, real keyboard typing (dead keys / compose in WebKitGTK Wayland),
drag/resize of zones, Flatpak packaging, memory under repeated page changes (docs were not destroyed in the spike).

## Rejouer les spikes

- `spikes/fixtures/` (ignoré par Git) : y placer ses propres PDF `dnd5e-2014.pdf`, `cpr.pdf`, `dnd2024.pdf`.
- `spikes/tauri-shell/src/assets/NotoSans-Regular.ttf` (ignoré par Git, licence SIL OFL 1.1) : copier depuis `/usr/share/fonts/google-noto/`.
- `cd spikes/pdf-node && npm install && node spike.mjs` ; `cd spikes/tauri-shell && npm install && npx tauri build --debug --no-bundle`.
