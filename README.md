# Geopo

Web app installable (PWA) pour iPhone : carte géopolitique live, base de connaissances et podcast d'actualité.

Aucune étape de build : ce sont des fichiers statiques servis par GitHub Pages.

## Installer sur iPhone
1. Ouvrir l'adresse de l'app dans **Safari**.
2. Toucher le bouton **Partager** (carré avec une flèche vers le haut).
3. Choisir **Sur l'écran d'accueil**, puis **Ajouter**.

## Mettre à jour
Après chaque modification, incrémenter `CACHE` dans `sw.js` (`geopo-v2`, `geopo-v3`…) pour que les téléphones récupèrent la nouvelle version.

## Ajouter un cours (onglet Cours)
1. Créer `cours/<id>.html` (fragment HTML, voir `cours/mers.html`).
2. Ajouter l'entrée et le quiz dans `cours/catalogue.js`.
3. Ajouter les fichiers dans `ASSETS` de `sw.js` et incrémenter `CACHE`.
Les cartes SVG sont générées par `tools/gen-cartes.mjs`.

Les catégories (nom, couleur, dessin, ordre) sont dans `cours/familles.js` ; le champ `famille` d'un cours doit correspondre à l'une d'elles.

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

## Barre de lecture
- `lecteur/lecteur.js` contient le seul lecteur des épisodes (podcast et arabe), la barre du bas et les commandes de l'écran verrouillé. Une page lui passe une « piste » (décrite en tête du fichier) ; `cle` et `memo` doivent être uniques par épisode.

## Podcast
- `podcast/podcast.js` est le lecteur ; `podcast/episodes.json` la liste ; `podcast/episodes/` l'audio et le texte minuté de chaque épisode (les 24 derniers).
- Fabriquer un épisode (Python, gratuit, sans clé) : `pip install -r tools/podcast/requirements.txt`, écrire `script.txt` (sections `## Titre`, répliques `I: …` pour Ines et `J: …` pour John), puis lancer `tools/podcast/audio.py`, `verifier.py` et `publier.py`. Le mode d'emploi est en tête de chaque fichier ; les noms mal prononcés se corrigent dans `commun.py`.

## Arabe
- `arabe/arabe.js` est la page ; `arabe/cours.json` le programme (mots de tous les épisodes, repris par thème dans le lexique `#arabe/lexique`, avec un son par mot dans `arabe/mots/`) ; `arabe/episodes/` l'audio et le texte minuté.
- `tools/arabe/programme.txt` contient tous les mots, `tools/arabe/lecons/NN.txt` les phrases et le dialogue d'un épisode.
- Ajouter un épisode (gratuit, sans clé) : écrire sa leçon sur le modèle de `lecons/01.txt`, puis lancer `voix_arabe.py NN` (sons libanais, avec vérification automatique) et `episode.py NN` (montage et mise à jour de l'app).
- Le reste du lexique et la partie « Cours » (`#arabe/cours` : règles, lecture, écoute) viennent de `tools/arabe/lexique.txt`, `regles/`, `lecture.txt` et `ecoute.txt` : après une correction, lancer `exercices.py` (vérifie les textes, écrit `arabe/exercices.json`), puis le workflow `arabe.yml` avec `parts` pour enregistrer les sons manquants dans `arabe/sons/`.
- L'algérien a les mêmes pages, en plus petit : textes dans `tools/arabe/algerien/`, résultats dans `arabe/algerien/`. Mettre `DIALECTE=algerien` devant les outils, ou choisir `algerien` au lancement du workflow.

Crédits : voix arabes [Lahgtna OmniVoice v2](https://huggingface.co/oddadmix/lahgtna-omnivoice-v2) (d'après OmniVoice, licence CC BY-NC : usage non commercial), narration de l'onglet Arabe par Piper (voix française SIWIS, CC BY 4.0), voix du podcast Supertonic 3 (Supertone, licence MIT jointe au modèle) via sherpa-onnx, Natural Earth (frontières, vue française), Banque mondiale (CC BY 4.0), FMI, SIPRI, Wikidata (CC0), [The GDELT Project](https://www.gdeltproject.org/), mledoze/countries (ODbL).
