# JSON Pastel Extension · prototype Firefox 0.5.2

## Essai en deux minutes

Double-cliquer sur [test-firefox.cmd](../test-firefox.cmd) à la racine du dépôt. Le lanceur crée un profil Firefox temporaire neuf et installe l’extension localement. L’accueil de JSON Pastel s’ouvre au premier plan. L’autre onglet contient les 26 scénarios, avec le résultat attendu et le nombre de requêtes reçues pour chacun.

1. Choisir **Garder le mode manuel**. Les paramètres habituels apparaissent sans demande d’autorisation. Dans le banc d’essai, ouvrir **/texte**, puis le menu de l’extension avec **Alt + Maj + J**. Cliquer sur **Make it Pastel!** pour afficher ce JSON dans l’onglet actif. Refaire le test sur **/page.json** pour vérifier le message « Pas de JSON par ici… » et la possibilité de réessayer.
2. Dans les paramètres, cliquer sur **Activer la détection automatique**. Refuser la demande de Firefox, puis réessayer et accepter. Ouvrir à nouveau **/texte** depuis le banc d’essai pour vérifier que JSON Pastel s’affiche automatiquement.
3. Comparer **/nombre** et **/nombre-json**. Les deux renvoient 42. Seul le second, déclaré JSON, ouvre le visualiseur. Vérifier également **/objet-vide** et **/tableau-vide**. Les deux structures suffisent en texte brut.
4. Essayer **/exploration**. La vue graphique s’ouvre en plein écran, panneau fermé. Chercher **Aurore**, replier une branche, parcourir les modes Coloré et Brut puis ouvrir les paramètres du rendu en haut à gauche.
5. Passer d’un onglet à l’autre. Les accolades seules indiquent que le visualiseur est fermé. Le logo à quatre traits les remplace quand le visualiseur est ouvert, y compris sur une erreur. Dans les paramètres du rendu, appliquer `#FF0000, #00FF00, #0000FF`. Le dégradé passe du rouge sur le premier trait au bleu sur le dernier. Avec une seule couleur, il devient uni. Les prochains documents reprennent ce nuancier. Les onglets déjà ouverts gardent leur apparence.
6. Dans la popup, choisir **Coloré** et cliquer sur la lune à gauche de la roue dentée. L’onglet actif garde sa vue graphique et passe en clair sans nouvelle requête. Ouvrir **/texte** dans un autre onglet pour retrouver la vue colorée en clair. L’icône du thème alterne entre **Sombre**, **Clair** et **Système**, comme sur le site. Les trois choix sont aussi disponibles directement dans les paramètres de l’extension. Les autres onglets déjà ouverts gardent leurs propres réglages.
7. Utiliser la roue dentée de la popup ou **about:addons** pour retirer l’accès. Les vues existantes restent ouvertes. Recharger **/exploration** pour retrouver le lecteur Firefox. Fermer le Firefox de test pour terminer.

Par défaut, le logo actif reprend les quatre couleurs de la favicon du site. Avec un nuancier personnalisé, ses traits forment un dégradé entre la première et la dernière couleur. La saturation HSL passe à 100 % et la luminosité à 35 % en clair ou à 65 % en sombre. Les gris restent neutres. L’icône de la barre d’outils suit le thème de Firefox. Les icônes de la popup et du visualiseur suivent le thème de JSON Pastel. Les couleurs du document et des exports restent inchangées.

Dans la popup, la première couleur règle l’accent et toutes les couleurs participent au fond radial. Modifier uniquement une couleur intermédiaire change le fond et préserve le dégradé des icônes. Les modes Graphique et Coloré sélectionnés utilisent le fond du sélecteur à 85 % d’opacité derrière le pictogramme. Le même fond apparaît derrière les lettres du tri actif. Sur un onglet sans visualiseur, la popup reprend le nuancier par défaut.

La popup et les options utilisent les couleurs, la police et les tailles de `viewer/theme.css`. Ouvrir les options depuis la popup leur transmet temporairement les couleurs du nuancier via le stockage de session. La page les retire du stockage dès leur lecture. Une ouverture directe utilise les couleurs par défaut. Dans le visualiseur, le tri conserve son contour de rang 2 dans les trois états. Son fond actif suit le retrait de 3 px du sélecteur de mode.

### Premier lancement et autorisations

Depuis [Firefox Add-ons](https://support.mozilla.org/fr/kb/trouver-installer-modules-firefox), l’utilisateur choisit « Ajouter à Firefox » puis confirme l’installation. Le lanceur saute la fiche du store, le téléchargement et la confirmation d’ajout. Le parcours commun commence quand Firefox signale la première installation à l’extension. JSON Pastel ouvre alors ses paramètres, y compris pour une installation temporaire. Une mise à jour ne déclenche pas cette ouverture.

Le message de bienvenue est réservé au premier chargement de cet onglet. **Activer la détection automatique** déclenche la demande native de Firefox. Les paramètres remplacent l’accueil dès le clic. Un refus ou une annulation laisse la détection désactivée. On peut réessayer depuis les paramètres. **Garder le mode manuel** et la touche **Échap** sur l’accueil affichent les paramètres sans demander l’accès. Un rechargement ou une réouverture des paramètres affiche directement la page habituelle, même si on avait fermé l’accueil sans faire de choix.

Le lanceur ne préaccorde aucun accès aux sites. L’interrupteur des paramètres et celui de la popup demandent l’accès aux sites HTTP et HTTPS si nécessaire. Firefox affiche sa propre demande. Un refus laisse la détection désactivée. Couper la détection depuis la popup ou les paramètres conserve l’autorisation. On peut la réactiver sans nouvelle demande, même après avoir fermé la popup. Dans les paramètres, **Autoriser** accorde l’accès seul et **Retirer l’accès** révoque l’autorisation et désactive la détection.

Quand la détection est coupée, **Make it Pastel!** utilise l’accès à l’onglet actif. Sur du texte brut contenant un objet ou un tableau JSON valide, l’affichage se fait sans nouvelle requête. Si le lecteur natif protège le document, une mention sous **Make it Pastel!** annonce le rechargement avant le clic. Un clic suffit pour recharger la page et répéter la requête. Si l’accès manque, Firefox demande d’abord l’autorisation pour ce site. Un refus laisse la page intacte. L’extension retire cet accès temporaire après l’essai et conserve les permissions déjà accordées. L’ouverture du menu seule ne déclenche aucune analyse.

Lors de l’activation depuis la popup, si le lecteur Firefox protège le JSON déjà ouvert, l’extension recharge une fois l’onglet. Cette opération répète la requête HTTP. Sur une API réelle, privilégier l’activation avant de charger le document. Une fois la détection activée, chaque ouverture d’un cas de test entraîne une seule requête.

## Ce que l’extension peut lire et modifier

Le mode automatique demande une autorisation étendue pour reconnaître les documents avant le lecteur natif de Firefox, quelle que soit leur adresse. Les pages protégées par Firefox restent soumises à ses restrictions. Le prototype examine les en-têtes des navigations principales HTTP et HTTPS. Il laisse les appels fetch et XHR des pages intacts.

| Type annoncé | Traitement automatique |
|---|---|
| application/json ou application/*+json | Présentation du contenu en texte UTF-8 avant le lecteur Firefox. Affichage du résultat de la validation, y compris les erreurs et les valeurs simples. |
| text/plain | Visualiseur uniquement si le document complet est un objet ou un tableau JSON valide. |
| Autres | Affichage inchangé. |

La détection utilise JSON.parse, puis le texte original est transmis au visualiseur embarqué par la messagerie interne de Firefox, sans nouvelle requête. Le contenu n’est pas placé dans l’URL. Le mode d’ouverture et le thème choisis dans la popup sont conservés dans le profil. Le profil Firefox mémorise aussi le nuancier, la coloration syntaxique, les effets et la mise en forme du panneau latéral. Une modification s’applique aux prochains documents, y compris après un redémarrage avec le même profil. Les onglets déjà ouverts restent indépendants. La réinitialisation rétablit les réglages graphiques par défaut. La recherche, le tri, la profondeur visible et les branches repliées restent propres au document. Les liens de configuration renvoient vers le site officiel avec les seuls paramètres visuels.

Le moteur embarqué reprend les limites du site (un million de caractères, 20 000 valeurs ou lignes, profondeur 100). En cas de dépassement, le panneau Source affiche le diagnostic. Au-delà de cinq millions de caractères, la détection elle-même est ignorée. Les fichiers locaux, les pièces jointes, le cache et les API authentifiées ne font pas partie des scénarios validés.

## Compteurs locaux et audience de l’extension

Les compteurs « JSON améliorés » enregistrent chaque ouverture réussie en vue Graphique, Coloré ou Brut. Les erreurs, les documents trop volumineux, les changements de paramètres et les ouvertures de la popup ne comptent pas. Une nouvelle ouverture du même document compte à nouveau. Aucun contenu, nom de fichier ou historique n’est associé à ces nombres.

Le compteur de session utilise le stockage de session de Firefox. Le total utilise le stockage local du profil et survit aux redémarrages de Firefox pour une installation permanente. **test-firefox.cmd** crée un profil temporaire neuf à chaque lancement. Il repart donc à zéro, préférences comprises. Le serveur du banc de test compte séparément les requêtes vers ses exemples locaux.

Pour suivre l’adoption de l’extension, JSON Pastel utilisera uniquement les statistiques natives de Mozilla sur addons.mozilla.org. Les compteurs « JSON améliorés » restent dans le profil Firefox. L’extension ne les transmet à aucun service externe.

## Développement

Le site et Firefox utilisent les mêmes modules et styles dans [viewer/](../viewer/) et le même contenu HTML dans [index.html](../index.html). Les commentaires `viewer:styles` délimitent les styles partagés et `site-only` identifie le bouton de sortie du plein écran. Le script [build.mjs](build.mjs) assemble ces éléments avec une politique réseau locale et le point d’entrée [receiver.mjs](extension/receiver.mjs). Les scripts de contact et de mesure d’audience du site restent hors de l’extension.

Les paramètres, la popup et les libellés de l’extension suivent la langue de Firefox. Les traductions sont dans [les catalogues de l’extension](extension/_locales/), avec l’anglais comme langue de repli. Utiliser `test-firefox.cmd --fr` ou `test-firefox.cmd --en` pour demander la langue du profil temporaire. Pour les essais automatisés, utiliser `test-firefox.cmd --check --fr` et `test-firefox.cmd --check --en`. Le banc de scénarios local reste en français.

Depuis la racine, `node firefox/build.mjs` assemble le dossier autonome `dist/firefox/`. Les lanceurs le font à chaque démarrage. Modifier les sources dans `viewer/` et `firefox/extension/`. Ajouter chaque nouveau fichier partagé à [viewer-assets.mjs](../viewer-assets.mjs). Les fichiers générés dans `dist/` sont exclus de Git.

- Windows, Firefox 140 ou plus récent et Node.js 20 ou plus récent. Essais réalisés avec Firefox 162 et Node.js 24. Aucun paquet à installer. Définir FIREFOX_EXE si Firefox est installé ailleurs.
- Le serveur du banc de test écoute uniquement sur 127.0.0.1, sur un port libre. Le lanceur utilise Marionette dans un profil temporaire réservé aux essais. Éviter d’y ouvrir des comptes personnels. La fermeture normale de Firefox supprime le profil.
- Pour charger le code modifié, redémarrer le lanceur ou relancer `node firefox/build.mjs`, utiliser le bouton Recharger du module dans about:debugging puis actualiser la page testée.
- **test-firefox.cmd --check** lance les essais automatisés sans interface. Seul ce mode donne à Marionette accès à l’interface de Firefox pour tester l’icône, la popup et les permissions dans son propre profil. Avec OpenSSL fourni par Git pour Windows ou indiqué via OPENSSL_EXE, un essai HTTPS supplémentaire utilise un certificat éphémère accepté dans la seule session automatisée. Aucun certificat n’est installé.
- Pour une installation temporaire manuelle, sélectionner **dist/firefox/manifest.json** dans about:debugging. Le profil de test est préférable pour isoler les permissions.
