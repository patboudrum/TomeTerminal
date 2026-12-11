# Contribuer à Tome & Terminal

Merci de l'intérêt ! Le projet est jeune : avant de proposer un changement important, ouvre d'abord une *issue* pour en discuter.

## Mise en place

Voir la section « Développement » du [README](README.md). Avant chaque *pull request* : `pnpm verify` doit passer.

## Règles

- **Une PR = un objectif.** Pas de refactor ou de « tant qu'à y être » non annoncé.
- **Commits** : [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`…), rédigés en anglais.
- **Code et commentaires** en anglais. **Interface** : aucune chaîne en dur, tout passe par l'i18n (fr-CA et EN fournis ensemble).
- **Tests** : toute logique métier (dés, tables, oracles, formules, import/export) est testée.
- **Dépendances** : indique licence (compatible GPL-3.0-or-later), maintenance, poids et alternative native.
- **Contenus** (tables, oracles, polices, icônes) : uniquement originaux ou sous licence libre, avec attribution dans
  `docs/CONTENT_LICENSES.md`. **N'ajoute jamais de contenu protégé** (tables de jeux commerciaux, feuilles de personnage PDF, etc.).
- **Sécurité** : ne publie ni clé d'API ni donnée personnelle. Signale une faille en privé plutôt que dans une issue publique.

## Licence des contributions

En contribuant, tu acceptes que ta contribution soit distribuée sous la licence du projet (GPL-3.0-or-later).
