# JSON Pastel — Journal des changements

## 17 décembre 2026 · Site web

### Source et navigation

- Sur ordinateur, l’éditeur s’ajuste à l’espace entre l’en-tête et le pied de page. La page défile uniquement si la fenêtre est trop basse pour afficher l’éditeur à sa hauteur minimale.
- Les lignes du JSON sont numérotées. En cas d’erreur, survolez le triangle pour repérer le caractère concerné ou cliquez dessus pour placer le curseur à cet endroit.
- Le bouton de mise en forme indente le JSON ou le compacte s’il est déjà indenté. Un appui long force le compactage. Le formatage conserve les clés en double, leur ordre et l’écriture des nombres.
- Le bouton **A-Z** trie les clés de chaque objet par ordre croissant, puis décroissant. Un troisième clic rétablit l’ordre d’origine. La source et l’ordre des éléments des tableaux restent intacts.
- Le compteur de profondeur et les couleurs suivent le niveau le plus profond encore visible, y compris dans les résultats de recherche.
- Un appui d’une seconde confirme **Effacer** et **Réinitialiser**. Le pied du panneau **Source** affiche la commande **Effacer** et la taille du document.

### Couleurs et réglages

- Le site suit par défaut le thème du système et utilise un nuancier pervenche et menthe. Un clic sur le bouton de thème alterne entre clair et sombre. Un appui long rétablit le thème du système.
- Les deux traits de pinceau montrent le dégradé et les couleurs du nuancier. Dans les paramètres, cliquez sur une couleur de l’aperçu pour la modifier.
- Les modes **Interpolé** et **Hybride** mélangent les couleurs en OKLab. Les dégradés des blocs utilisent aussi cette méthode dans le visualiseur et les exports HTML et PNG.
- Le contraste des icônes et de la coloration syntaxique en thème clair a été renforcé.
- Dans **Paramètres → Configuration**, importez vos réglages depuis un code ou un lien. L’import mémorise les réglages et conserve la vue, la langue et le mode plein écran. Les anciens liens restent compatibles.

### Exports et découverte

- Le menu **Exporter** distingue par une icône les formats PNG, HTML et JSON et la copie du JSON formaté.
- Le nouveau logo à quatre traits figure dans les exports PNG et HTML, avec le nombre de lignes et de niveaux. Dans le document HTML autonome, il ouvre [JSON Pastel](https://jsonpastel.net/fr/).
- La page [À propos](https://jsonpastel.net/fr/about.html), en français et en anglais, permet d’essayer les trois modes d’affichage ou de lire la page entière en JSON. Le pinceau y change le nuancier des onglets ouverts sans modifier leur document.

### Code source

Le site et l’extension Firefox partagent le visualiseur. Le code de l’extension est disponible dans [firefox/](firefox/). Cette livraison du site n’inclut aucune distribution sur Firefox Add-ons.
