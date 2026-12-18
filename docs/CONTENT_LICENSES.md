# Provenance et licences des contenus livrés

> Aucune table ni texture n'est encore livrée avec l'application ; une police l'est (export PDF des fiches, ligne ci-dessous).
> Chaque ajout futur doit être listé ici **avant** d'être fusionné : fichier, auteur, licence, source, attribution à afficher.

| Contenu | Fichier(s) | Auteur / source | Licence | Attribution affichée dans l'app |
|---|---|---|---|---|
| Icône d'application provisoire | `design/app-icon-placeholder.png`, `src-tauri/icons/*` | Créée pour le projet (formes simples) | GPL-3.0-or-later | — |
| Icônes de l'interface | `src/lib/shell/Icon.svelte` | Dessinées pour le projet (tracés SVG) | GPL-3.0-or-later | — |
| Échelle de l'oracle Oui/Non (niveaux, réponses, événements, tension) | `src/lib/oracles/yes-no.ts` | Créée pour le projet | GPL-3.0-or-later | — |
| Mots d'inspiration (4 listes de 100 mots, FR et EN) | `src/lib/oracles/words/*.json` | Rédigés pour le projet (Claude), sans reprise d'un jeu publié | GPL-3.0-or-later | — |
| Générateurs PNJ, lieu, accroche, rebondissement (FR et EN) | `src/lib/oracles/builtin/*.json` | Rédigés pour le projet (Claude), sans reprise d'un jeu publié | GPL-3.0-or-later | Auteur et licence affichés avec le pack |
| Modèles d'entrée de journal (début de session, scène, résumé ; FR et EN) | `src/lib/i18n/locales/*.json` (`journal.template.*`) | Rédigés pour le projet (Claude), sans reprise d'un jeu publié | GPL-3.0-or-later | — |
| Skins « Fantasy médiéval » et « Parchemin » | `src/lib/skins/packs/*.json` | Créés pour le projet (maquettes 0.4) ; polices du système, ornements Unicode | GPL-3.0-or-later | — |
| Police *Noto Sans Regular* (écrit les valeurs d'une fiche exportée en PDF, en sous-ensemble) | `static/fonts/NotoSans-Regular.ttf`, `static/fonts/OFL.txt` | The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic) | SIL Open Font License 1.1 | — (le texte de la licence est livré avec la police) |

## Hors livraison (ne pas distribuer)

- Les feuilles de personnage PDF servant aux essais (`spikes/fixtures/`, ignorées par Git) appartiennent à leurs éditeurs.
  Elles ne sont jamais copiées dans le dépôt ni dans les paquets ; les templates partageables ne contiennent que du JSON.

## Règles

- Contenu original, ou sous licence libre (CC-BY, CC0, ORC, OGL…). Pas de table protégée (ex. Mythic GME).
- Respecter les obligations d'attribution et de partage à l'identique de chaque licence.
