# Geopo

Web app installable (PWA) pour iPhone : carte géopolitique live, base de connaissances et podcast d'actualité.

Aucune étape de build : ce sont des fichiers statiques servis par GitHub Pages.

## Installer sur iPhone
1. Ouvrir l'adresse de l'app dans **Safari**.
2. Toucher le bouton **Partager** (carré avec une flèche vers le haut).
3. Choisir **Sur l'écran d'accueil**, puis **Ajouter**.

## Mettre à jour
Après chaque modification, incrémenter `CACHE` dans `sw.js` (`geopo-v2`, `geopo-v3`…) pour que les téléphones récupèrent la nouvelle version.

## Ajouter un cours (onglet Base)
1. Créer `cours/<id>.html` (fragment HTML, voir `cours/mers.html`).
2. Ajouter l'entrée et le quiz dans `cours/catalogue.js`.
3. Ajouter les fichiers dans `ASSETS` de `sw.js` et incrémenter `CACHE`.
Les cartes SVG sont générées par `tools/gen-cartes.mjs`.

## Carte live
- `carte/carte.js` dessine la carte ; `carte/reference.js` contient les couches tenues à la main (alliances, sanctions, conflits, détroits, ressources, liens vers les cours).
- `carte/territoires.js` : outre-mer, îles lointaines, exclaves et revendications de chaque pays, affichés quand on le touche.
- Pays divisés : `carte/controle.js` contient les fiches des groupes (histoire, alliés, adversaires) et `carte/zones.json` les tracés, générés par `tools/gen-controle.mjs`. Tout est tenu à la main et daté (`maj`) : à revoir quand un front bouge.
- `tools/maj-donnees.mjs` est le robot : actualité (flux RSS) et zones chaudes (GDELT) toutes les heures, chiffres (Banque mondiale, FMI) et dirigeants (Wikidata) une fois par jour. `.github/workflows/donnees.yml` le lance et publie dans la branche `data`, que l'app lit directement.
- Lancer le robot à la main : onglet **Actions** > « Données de la carte live » > **Run workflow**. GitHub met en pause les tâches planifiées après 60 jours sans activité dans le dépôt : il suffit alors de les réactiver au même endroit.
- `carte/data/` est une copie de secours. `carte/monde.json` et `carte/vendor.js` se régénèrent avec `tools/gen-monde.mjs`.

## Marchés
- `marches/marches.js` affiche les cours ; la liste suivie est en haut du fichier (`LIGNES`), avec son pendant `COURS` dans `tools/maj-marches.mjs`.
- Le robot lit Yahoo Finance (métaux, énergie, actions, indices, bitcoin) et FRED, avec la Fed de New York en secours (taux de la Fed) toutes les heures, dans la même tâche que la carte, et écrit `marches.json` dans la branche `data`. Yahoo Finance n'est pas une API officielle : en cas de panne, l'app garde la dernière valeur avec sa date.
- `marches/marches.json` est la copie de secours.

Crédits : Natural Earth (frontières, vue française), Banque mondiale (CC BY 4.0), FMI, SIPRI, Wikidata (CC0), [The GDELT Project](https://www.gdeltproject.org/), mledoze/countries (ODbL).
