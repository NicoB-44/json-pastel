# JSON pastel

[English](README.md)

**Votre JSON. Un peu plus clair.**

Un outil web pour lire, explorer et partager du JSON avec des couleurs pastel qui révèlent sa structure. Sans installation ni compte : le traitement du JSON se fait dans votre navigateur.

**[Essayer JSON pastel](https://jsonpastel.net/fr/)** · [Guide détaillé](docs/GUIDE.fr.md) · [Contribuer](CONTRIBUTING.fr.md) · [À propos](https://jsonpastel.net/fr/about.html)

Par défaut, l’interface s’ouvre en français si la langue principale du navigateur est le français, et en anglais dans tous les autres cas. Le sélecteur **EN / FR** de l’en-tête permet de changer de langue. Le lien de configuration reprend la langue choisie explicitement.

![JSON pastel en thème sombre, avec le sélecteur EN/FR réglé sur FR en haut à droite et l’exemple JSON affiché à côté de son aperçu coloré.](docs/images/json-pastel.fr.png)

## Ce que vous pouvez faire

- **Lire la structure** : couleurs hiérarchiques, indentation et repli des objets et tableaux.
- **Explorer un document** : recherche, profondeur d’affichage réglable et mode plein écran.
- **Personnaliser le rendu** : palettes, nuances, typographie et thèmes sombre, clair ou automatique.
- **Partager le résultat** : export PNG 2×, HTML autonome, JSON formaté ou copie du JSON indenté.
- **Importer vos réglages** en collant un code ou un lien dans **Configuration**, puis en appuyant sur Entrée. La vue et le plein écran restent inchangés. **Copier** crée un lien complet à partager.

Collez votre JSON, déposez un fichier ou cliquez sur **Essayer un exemple** : une expédition fictive mêlant objets, tableaux et sept niveaux de profondeur. Les grands nombres, les clés répétées et les échappements conservent leur écriture d’origine.

## Votre JSON reste chez vous

Le navigateur traite le document JSON en mémoire. Le lien de configuration contient uniquement vos réglages. L’adresse d’accueil restaure vos préférences locales. Ouvrir un lien partagé les conserve jusqu’à ce que vous modifiiez un réglage.

Le contenu du JSON n’est pas envoyé à Cloudflare Web Analytics. Le site public officiel utilise ce service pour mesurer la fréquentation et les performances. Il charge un script Cloudflare et transmet à Cloudflare les adresses des pages, des informations sur la provenance des visites et des mesures de performance. Selon Cloudflare, ce service n’utilise ni cookies ni stockage dans le navigateur et ne suit pas les visiteurs individuellement dans le temps. Voir la [documentation de Cloudflare sur les données collectées](https://developers.cloudflare.com/speed/observatory/rum-beacon/).

Seuls l’éditeur et la page À propos de `https://jsonpastel.net/` chargent le script de mesure d’audience. Les aperçus locaux et les copies hébergées ailleurs ne chargent pas le script Cloudflare. Le serveur local bloque également les scripts externes et les requêtes applicatives sortantes via sa politique de sécurité du contenu. Les exports HTML autonomes ne contiennent aucun outil d’analyse d’audience.

L’hébergement sur GitHub Pages implique des requêtes pour charger les fichiers du site public ; voir la [politique de confidentialité de GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

## Lancer en local

Sous Windows, double-cliquez sur **`test-local.cmd`**. Le lanceur ouvre l’application dans le navigateur après avoir vérifié que le serveur répond. Laissez la fenêtre ouverte pendant les tests. Actualisez la page après une modification du code. Pour arrêter le serveur, fermez la fenêtre ou appuyez sur **Ctrl+C**.

Le lanceur réserve le port **4170** aux branches `release/*`. Pour les autres branches et les copies sans Git, il recherche un serveur compatible du même dossier sur **4171 à 4179**, puis prend le premier port libre si nécessaire. Pour tester plusieurs branches en parallèle, lancez chaque branche dans son propre worktree. Si le port de la release ou tous les ports de développement sont occupés par d’autres serveurs, le lanceur s’arrête avec un message.

Avec **Node.js 20 ou supérieur**, depuis le dossier du projet :

```sh
node server.mjs
```

Ouvrez l’adresse affichée dans le terminal. La release en français est disponible sur <http://127.0.0.1:4170/fr/> lorsqu’elle est lancée. Aucune installation de paquet n’est nécessaire. Le serveur écoute uniquement sur votre ordinateur.

Pour choisir un port précis hors de la plage réservée dans une session PowerShell, puis rétablir la sélection automatique à l’arrêt du serveur, utilisez la commande suivante.

```powershell
$env:PORT = "4200"
try { node server.mjs } finally { Remove-Item Env:PORT }
```

## Prototype Firefox

Sous Windows, lancez [test-firefox.cmd](test-firefox.cmd) pour tester le premier usage dans un profil Firefox temporaire. Les paramètres s’ouvrent au premier plan et les 26 scénarios restent disponibles dans l’autre onglet. Le site et l’extension utilisent le même [visualiseur](viewer/). Le [guide Firefox](firefox/README.md) détaille les autorisations, les résultats attendus et les essais automatisés.

## Tests et contributions

```sh
node --test
```

Les tests couvrent notamment la validation JSON, la conservation des valeurs, les couleurs, les replis, les exports HTML et les codes de configuration. Le workflow [Tests](.github/workflows/tests.yml) est prévu pour les pull requests et les push sur `main`.

Une idée ou un problème ? [Ouvrez une issue](https://github.com/NicoB-44/json-pastel/issues). Pour proposer une modification, consultez le [guide de contribution](CONTRIBUTING.fr.md). Les contributions passent par une pull request ; leur intégration reste à la décision du mainteneur.

## Limites utiles

- JSON strict : jusqu’à 1 million de caractères, 100 niveaux et 20 000 valeurs/lignes.
- Fichiers déposés : 3 Mo maximum avant lecture, puis contrôle de la limite de caractères.
- Export PNG : jusqu’à 16 384 pixels par dimension et 32 millions de pixels au total.
- La copie dans le presse-papiers dépend du navigateur et nécessite HTTPS ou localhost.
- Le document JSON n’est pas restauré au rechargement : pensez à l’exporter.

Voir le [guide détaillé](docs/GUIDE.fr.md) pour le fonctionnement complet.

## Publication sur GitHub Pages

Après une modification de `index.html`, `about.html` ou `viewer/language.mjs`, lancez `node build-seo.mjs` puis `node --test`. Le script met à jour les blocs SEO, génère les pages statiques de `fr/`, le plan du site et `robots.txt`. Incluez les fichiers générés dans la publication. Les deux images de partage `social.png` et `social.fr.png` sont des fichiers statiques de 1 200 × 630 pixels.

Le fichier `CNAME` définit le domaine de production `jsonpastel.net`. Dans Cloudflare Web Analytics → Manage site, le nom d’hôte doit correspondre à ce domaine.

Le destinataire de « Contact et suggestions » se configure dans Formspree. Laissez le champ e-mail facultatif dans les règles du service. Si vous changez de formulaire, mettez à jour l’identifiant public `formId` dans [contact.mjs](contact.mjs) et l’URL autorisée par `connect-src` dans `index.html` et `about.html`. Seul le site officiel en HTTPS peut envoyer un message. En local, le formulaire vérifie la saisie sans aucun envoi.

Lors de l’envoi, Formspree reçoit le sujet, le message et les coordonnées éventuellement saisies. Le formulaire comprend un champ antispam invisible. Il ne joint ni le document JSON ni les paramètres de l’éditeur.

Le site est publié depuis **Settings → Pages → Deploy from a branch → main → / (root)**. Le fichier `.nojekyll` permet de servir directement les fichiers statiques, sans compilation. Le serveur Node.js est réservé à l’usage local.

Chaque push sur `main` déclenche une publication. Les tests s’exécutent séparément et ne bloquent pas à eux seuls le déploiement.

## Auteur

Créé par **[NicoB-44](https://github.com/NicoB-44)**. [Code source](https://github.com/NicoB-44/json-pastel).

## Licence

Copyright (c) 2026 NicoB-44. JSON pastel est proposé sous **licence MIT assortie de la Commons Clause 1.0**, dont le texte complet figure dans [LICENSE](LICENSE). Il s’agit d’un projet à **code source disponible**, et non d’un logiciel libre ou open source au sens de l’OSI.

L’utilisation personnelle et professionnelle est autorisée gratuitement. La modification et le partage sont autorisés sous réserve de respecter la licence et de conserver les mentions requises, y compris la Commons Clause.

La licence n’accorde pas le droit de vendre le logiciel au sens de la Commons Clause : fournir à des tiers, contre rémunération ou autre contrepartie, un produit ou service dont la valeur provient entièrement ou substantiellement de ses fonctionnalités. Cela peut inclure l’hébergement et certaines prestations de conseil ou de support. Ces activités nécessitent une autorisation distincte du titulaire des droits. Certaines intégrations dans un produit plus large doté de sa propre valeur restent permises ; toute activité commerciale utilisant le code n’est donc pas interdite.

Pour un usage nécessitant une autorisation distincte, ouvrez une [demande d’autorisation commerciale](https://github.com/NicoB-44/json-pastel/issues/new?template=autorisation-commerciale.md). Les demandes sont publiques : n’y partagez pas d’informations confidentielles. Une demande ne vaut pas autorisation.

Ce résumé explique la licence sans la remplacer. Voir également les [explications officielles de la Commons Clause](https://commonsclause.com/).
