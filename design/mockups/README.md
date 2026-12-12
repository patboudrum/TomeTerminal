# Maquettes de l'interface (étape 0.4)

Ouvrir `index.html` dans un navigateur, ou directement `direction-X/index.html`.
Chaque maquette est autonome (un seul fichier, aucune ressource externe, polices système).
L'état est dans l'URL : `#screen=home|play|sheet|settings&skin=...`.

Les **skins** sont de purs jeux de variables CSS (`--bg`, `--panel`, `--accent`, `--head`, `--orn`…), exactement le modèle prévu pour les design tokens JSON.
Contrastes vérifiés par calcul sur toutes les paires texte/fond de chaque skin montré : tous ≥ 4,5:1 (WCAG AA).

## Les trois directions

| | **A — Grimoire** | **B — Console** | **C — Table** |
|---|---|---|---|
| Navigation | Barre latérale étiquetée | Onglets de travail + palette Ctrl+K + barre d'état | Rail d'icônes étroit |
| Écran de jeu | 3 colonnes : outils · journal · scène | Arbre des scènes · flux du journal avec ligne de commande · rail d'outils | Journal large + oracle ; plateau de dés fixe en bas |
| Densité | Moyenne | Élevée | Faible (grandes cibles) |
| Feuille PDF | Liste de zones · page · propriétés | Explorateur · page · inspecteur · variables en direct | Page centrée, palette et propriétés flottantes |
| Skins montrés | Fantasy, Contemporain, Parchemin | Fantasy, Contemporain, Cyberpunk | Fantasy, Contemporain, Science-fiction |

### Forces et faiblesses

**A — Grimoire**
- + Navigation évidente et extensible (beaucoup de modules sans effort) ; tout est visible à l'écran de jeu ; ornements qui donnent de la personnalité aux skins fantasy et parchemin ; mise en page classique, simple à construire.
- − Trois colonnes serrées sur un écran de 1440 px ; moins orienté clavier (la palette existe mais n'est pas le centre) ; le plus « application standard » des trois.

**B — Console**
- + Répond le mieux au principe « lancer un dé ou un oracle en ≤ 2 interactions » : `2d6+3` + Entrée, ou `?` pour l'oracle, directement dans le journal. Palette Ctrl+K centrale, barre d'état utile (IA, tension, corbeille). L'éditeur de feuille est le plus puissant (variables et formules visibles en direct). Les onglets se prêtent naturellement à la fenêtre détachable.
- − Plus technique et moins chaleureux pour un joueur peu à l'aise avec l'informatique ; texte de 13 px à surveiller côté accessibilité ; des onglets seuls passent mal à l'échelle avec une dizaine de modules.

**C — Table**
- + Meilleure première impression ; grandes cibles ; le « mode table » et le plateau de dés fixe conviennent à un écran large ou secondaire, voire tactile ; lecture du journal très confortable.
- − Montre moins de choses à la fois (plus de défilement) ; les panneaux flottants de l'éditeur de feuille masquent le contenu dans une petite fenêtre ; effets (flou, grandes ombres) plus coûteux à maintenir ; le journal y est moins l'outil central pour un utilisateur avancé.

## Recommandation

**Base B, avec trois emprunts** :
1. **De C** : le rail d'icônes (réglé pour accueillir une dizaine de modules) et le **mode table** — réalisé comme un réglage de *densité* (échelle de texte, taille des cibles, plateau de dés visible) plutôt qu'une seconde interface. C'est cohérent avec l'architecture à tokens.
2. **De C** : le tableau de bord avec sa grande action « Reprendre la session » et les tuiles d'accès rapide.
3. **De A** : les ornements et les polices à empattement par skin (`--orn`, `--head`) pour que Fantasy et Parchemin gardent une vraie identité.

Raison : la Console est la seule direction qui fait de la saisie rapide au clavier le geste principal, et l'éditeur de template PDF y est le plus lisible. Les deux faiblesses de B (froideur, passage à l'échelle des onglets) se corrigent avec les emprunts ci-dessus.

À toi de choisir : une direction telle quelle, ou le mélange.
