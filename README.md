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
