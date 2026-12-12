# Tome & Terminal

Compagnon de bureau pour le **jeu de rôle en solo** : dés, oracles, tables aléatoires, journal de partie,
campagnes, feuilles de personnage PDF, le tout dans une interface thématisable (skins).
Une IA locale (Ollama) ou en ligne (OpenRouter et API compatibles OpenAI) peut aider, **mais rien n'en dépend**.

> **État : en construction (cadrage et échafaudage, aucune fonctionnalité encore).** Voir [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Principes

- **Local-first** : tes données restent sur ta machine, en formats ouverts (SQLite, Markdown, JSON). Aucune télémétrie.
- **Hors ligne** : l'application est entièrement utilisable sans Internet et sans IA.
- **Générique** : aucun système de jeu n'est codé en dur. Tables, oracles, skins et templates de feuille sont des **packs de données**.
- **Rapide à la table** : un dé ou un oracle en deux gestes, raccourcis partout, palette de commandes (Ctrl+K).
- **Accessible** : navigation au clavier, contrastes WCAG AA, taille de police réglable, respect de « réduire les animations ».

## Plateformes visées

Windows 11 et Linux (en priorité Fedora KDE Plasma, Wayland et X11). Français (Canada) et anglais.

## Développement

Prérequis : Node.js 22+, pnpm, Rust (stable) et les dépendances système de [Tauri 2](https://v2.tauri.app/start/prerequisites/)
(sous Fedora : `webkit2gtk4.1-devel libsoup3-devel librsvg2-devel openssl-devel`).

```sh
pnpm install
pnpm tauri dev        # lance l'application
pnpm verify           # types, lint, format, tests JS et Rust
```

Voir [`CLAUDE.md`](CLAUDE.md) pour les commandes et conventions, [`CONTRIBUTING.md`](CONTRIBUTING.md) pour contribuer.

## Licence

[GPL-3.0-or-later](LICENSE). Les contenus livrés (tables, oracles, polices, icônes) ont leurs propres licences, listées dans
[`docs/CONTENT_LICENSES.md`](docs/CONTENT_LICENSES.md).

---

**In English:** Tome & Terminal is a local-first desktop companion for solo tabletop role-playing (dice, oracles, random tables,
journal, campaigns, PDF character sheets, themeable skins, optional AI). It is system-agnostic, works fully offline, and is
licensed under GPL-3.0-or-later. Built with Tauri 2, SvelteKit and TypeScript. Early development: no features yet.
