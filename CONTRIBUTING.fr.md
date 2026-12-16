# Contribuer à JSON pastel

[English](CONTRIBUTING.md)

Merci de prendre le temps d’améliorer l’outil. Les signalements, suggestions et pull requests sont les bienvenus. Pour un changement important, ouvrez d’abord une issue pour discuter du besoin.

## Signaler un problème ou proposer une idée

Utilisez les [issues du dépôt](https://github.com/NicoB-44/json-pastel/issues) et choisissez le modèle adapté. Pour un problème, précisez votre navigateur, les étapes, le résultat attendu et le résultat obtenu. Fournissez si possible un petit exemple JSON fictif.

Les issues, captures et pull requests sont publiques. Retirez les données personnelles, clés d’accès et informations confidentielles de vos exemples.

## Proposer du code

1. Créez un fork du dépôt et une branche pour votre modification.
2. Lancez `node server.mjs`, puis ouvrez l’adresse indiquée dans le terminal. Sous Windows, un double-clic sur `test-local.cmd` lance le serveur et ouvre le navigateur.
3. Faites une modification ciblée, en conservant les conventions du projet.
4. Lancez `node --test`. Pour une modification visuelle, vérifiez aussi les thèmes sombre et clair, une fenêtre étroite et la navigation au clavier.
5. Ouvrez une pull request vers `main` avec le problème résolu, les changements et les vérifications effectuées. Joignez une capture pour une modification d’interface.

Node.js 20 ou supérieur suffit ; aucun paquet n’est à installer. Les tests automatiques s’exécutent sur les pull requests et les push sur `main` une fois le dépôt publié et GitHub Actions actif. Ils ne remplacent pas la vérification du rendu dans le navigateur.

## Repères du projet

| Fichier | Rôle |
| --- | --- |
| `site.mjs` | Démarrage du site, liens de configuration et préférences locales |
| `viewer-assets.mjs` | Fichiers communs au serveur local et à la compilation Firefox. Ajouter ici chaque nouveau module ou style du visualiseur |
| `firefox/extension/` | Détection, autorisations, popup et démarrage du visualiseur dans Firefox |
| `firefox/build.mjs` | Assemblage local dans `dist/firefox/` avec `node firefox/build.mjs` |
| `index.html`, `viewer/styles.css`, `viewer/app.mjs` | Interface et interactions de l’éditeur |
| `viewer/engine.mjs` | Validation JSON, arbre, couleurs et exports HTML |
| `viewer/config.mjs` | Réglages, palettes et codes de configuration |
| `viewer/example.mjs` | Document de démonstration fictif, à sept niveaux de profondeur |
| `viewer/file-input.mjs` | Lecture bornée des fichiers et abandon des résultats périmés |
| `viewer/png-export.mjs` | Rendu PNG à partir d’un modèle complet et d’un thème |
| `viewer/engine.test.mjs`, `viewer/config.test.mjs` | Tests du moteur et de la configuration |
| `viewer/file-input.test.mjs`, `server.test.mjs` | Limites et concurrence de lecture, routes et robustesse du serveur |
| `about.html`, `about.mjs` | Présentation du projet et lecture du thème sauvegardé |
| `server.mjs` | Serveur statique local |

Préservez le traitement local du JSON, la conservation de son écriture et l’absence de dépendances externes. Gardez les chemins relatifs compatibles avec une publication sous `/json-pastel/`. Mettez à jour le [guide](docs/GUIDE.fr.md) si le comportement change.

## Licence des contributions

Le projet utilise **MIT assortie de la Commons Clause 1.0**, et non MIT seule. En soumettant une contribution destinée à être intégrée, vous acceptez qu’elle soit distribuée sous les mêmes conditions, décrites dans [LICENSE](LICENSE), et confirmez disposer des droits nécessaires pour la proposer.

Vous conservez vos droits d’auteur. Cette contribution ne constitue pas une cession de droits ni une autorisation générale de changer sa licence. Toute autorisation commerciale distincte portant sur des contributions tierces devra tenir compte des droits de leurs auteurs.

Le mainteneur examine les propositions et décide de leur intégration. Une pull request ne modifie pas à elle seule le site officiel.
