# Guide de JSON pastel

[English](GUIDE.md)

[Retour à la présentation](../README.fr.md) · [Ouvrir l’outil](https://jsonpastel.net/fr/)

Les réglages, les nuances et les exports en détail.

## Saisie et fichiers

Par défaut, JSON pastel s’ouvre en français si la langue principale du navigateur est le français (par exemple `fr-FR` ou `fr-CA`), et en anglais dans tous les autres cas. Le sélecteur **EN / FR** de l’en-tête garde le document ouvert et mémorise la préférence sur cet appareil lorsque le stockage du navigateur est disponible. Un paramètre `lang=fr` ou `lang=en` dans l’URL a priorité sur cette préférence. Le lien dans **Partager votre configuration** reprend uniquement les choix explicites de langue.

À l’accueil, collez directement votre JSON avec **Ctrl+V** ou **⌘+V**, déposez un fichier ou choisissez **Ouvrir un fichier**. **Écrire du JSON** place le curseur dans **Source**. **Essayer un exemple** charge une expédition fictive avec sept niveaux de profondeur.

Le bouton **?** lance un tour guidé de 14 étapes sur le document d’exemple. Découvrez le panneau rétractable, les trois modes d’affichage, les replis, la recherche et le fil d’Ariane. Le tour ouvre ensuite les paramètres et illustre chaque réglage présenté sur un extrait du JSON avant de montrer le partage et les exports.

Avancez à votre rythme avec **Suivant** et **Précédent**. Sur les étapes animées, **Rejouer** relance la démonstration en cours. Les animations automatiques respectent la préférence de réduction des mouvements de votre appareil. **Échap** ou **Quitter le tour** vous ramène à votre document, avec vos réglages et votre position de lecture.

Une fois le document chargé, un collage dans l’aperçu ne le remplace jamais. Dans **Source**, le collage s’effectue au curseur ou sur la sélection. Cliquez sur l’icône de dossier pour ouvrir un autre fichier. Pour vider la source, maintenez **Effacer** pendant une seconde, le temps que le contour rouge se remplisse. Un clic bref conserve le texte. L’éditeur reste ouvert, prêt pour la saisie.

Cliquez sur les lignes décalées à gauche du dossier pour indenter le JSON selon le réglage **Indentation**. Si la source est déjà indentée, le bouton affiche deux chevrons et un clic la compacte sur une ligne. Un appui long compacte toujours le JSON. Le contour se remplit même si le texte est déjà compact. Au clavier, utilisez **Espace** ou **Entrée**. Le bouton est désactivé tant que la source est vide ou invalide.

Ces commandes conservent l’ordre et les doublons des clés, les chiffres et les espaces dans les chaînes. Le tri, la recherche et les replis de l’aperçu restent en place. Sur un écran étroit, les onglets peuvent afficher uniquement leurs icônes.

Glisser un fichier sur la page affiche la zone de dépôt dans l’aperçu si le panneau est fermé, ou dans **Source** s’il est ouvert. Annuler le glisser rétablit la vue précédente.

Sans document, **Paramètres** affiche des données fictives pour visualiser les réglages en direct. Cet aperçu temporaire disparaît en quittant l’onglet. Refermez le panneau vide pour retrouver l’accueil.

Un fichier de plus de **3 Mo** est refusé avant lecture. Après décodage UTF-8, le document reste limité à **1 million de caractères**. Une saisie, un effacement ou un nouveau dépôt annule l’effet d’une lecture précédente encore en cours : son résultat ne peut pas écraser le contenu plus récent.

Dans la zone JSON, **Tab** insère une indentation. **Maj+Tab** revient au contrôle précédent ; **Échap puis Tab** passe au contrôle suivant. Les autres contrôles utilisent la navigation habituelle du navigateur.

Dans **Source**, chaque ligne du document porte un numéro, même si elle occupe plusieurs lignes à l’écran. Les lignes vides comptent aussi.

Un triangle indique la ligne où JSON Pastel a détecté une erreur de syntaxe. Survolez le triangle ou le message d’erreur pour éclairer la ligne et surligner le caractère concerné. Si la ligne est hors champ, survolez le message pour la faire apparaître. Quand le document est incomplet, le repère peut indiquer la fin du texte. Cliquez sur le triangle ou le message pour placer le curseur à cet endroit. Au clavier, utilisez **Entrée** ou **Espace**.

## Chemin au survol

Au survol d’une clé, d’une valeur ou d’une ligne, le fil d’Ariane affiche le chemin, la valeur et son type, suivis du numéro de ligne entre parenthèses. Il apparaît au centre du pied de l’aperçu, y compris en mode Graphique. Le surlignage et les repères de parenté et de répétition apparaissent après **1,5 seconde** de survol. Se déplacer sur la même ligne ne relance pas le délai ; changer de ligne, quitter l’aperçu ou faire défiler annule l’attente précédente. Les éléments des tableaux sont numérotés à partir de **#1** et conservent leur position d’origine pendant une recherche. Les clés parentes visibles, la clé courante et sa valeur sont accentuées : texte blanc avec un léger halo en thème sombre, texte plus foncé en thème clair, sans changer la largeur du texte. Les chemins longs sont abrégés.

À gauche des numéros, un **tiret** repère les parents hiérarchiques et une **pastille** les lignes visibles portant exactement la même clé, y compris dans d’autres objets. La recherche ajoute un **triangle vers la droite** sur les lignes qui correspondent au texte recherché. La priorité est **triangle > pastille > tiret**. Les parents conservés uniquement pour le contexte de recherche ne reçoivent pas de triangle.

Les repères et l’icône de copie apparaissent et disparaissent avec un fondu de 140 ms ; le texte et le chemin utilisent 120 ms. Quitter une zone interactive termine immédiatement le survol, sans délai de maintien. La préférence système de réduction des animations désactive ces transitions. Ces indications sont propres à l’aperçu et ne sont pas incluses dans les exports.

## Copier une branche

L’icône **Copier** apparaît uniquement au survol de la zone des repères, à gauche du numéro de ligne, ou lorsqu’elle reçoit le focus au clavier. Survoler le texte ou le numéro ne l’affiche pas. Elle remplace temporairement le repère au même emplacement, sans colonne supplémentaire ; au tactile, touchez cet emplacement pour copier. Le repère revient lorsque l’action disparaît. Le chevron et les `…` restent réservés au repli.

Survoler l’icône ou lui donner le focus accentue immédiatement la cible à copier. Les lignes d’ouverture et de fermeture d’un objet ou d’un tableau copient le même bloc complet, sans sa clé parente ni virgule finale, avec l’indentation choisie. Une propriété simple se copie sous la forme `"temperature": -18.4`, **sans virgule finale** ; un élément simple de tableau ou une valeur racine se copie seul. Replis et recherche ne retirent aucune donnée de la copie. Les grands nombres, clés répétées et échappements sont conservés. Une coche confirme la copie pendant 1,5 seconde. Le bouton de copie de la barre d’outils continue de copier le document complet. Les triangles de recherche s’affichent sans attendre le délai de survol.

## Nuances

Palette : `#F7C8D8`, `#FAD7F0`, `#CFE6FF`, `#D7F7F0`, `#FFF1C9`.

Le texte et ses retraits ont un fond neutre légèrement plus foncé que celui des numéros de ligne et des chevrons. Ce fond reste visible quand la coloration hiérarchique est désactivée.

Chaque niveau initial reste toujours neutre tant qu’il ne comporte qu’un élément. Un tableau racine compte pour un seul élément. Dans `[{"test":"bla"},{"test":"bli"}]`, les crochets et leur bande d’indentation restent neutres. Les deux objets sont au même niveau et reçoivent chacun une couleur. Tous leurs descendants sont ensuite colorés.

Le dernier bloc garde toujours sa couleur, même s’il est seul ou vide. Dans `{"outer":{"a":1}}`, seule la racine est neutre. Les documents `{"a":1}`, `[]` et `{}` sont colorés dès la racine. Le repli ne change pas cette règle. Cette amélioration est toujours active, y compris pour les anciens liens qui la désactivaient.

Le premier élément coloré utilise la première teinte du nuancier. Trois modes déterminent la répartition des couleurs.

- **Interpolé** (par défaut). Chaque parent divise sa plage de couleurs en autant de segments qu’il a d’enfants. Chaque enfant prend la couleur de départ de son segment et le subdivise à son tour.
- **Alterné**. Chaque objet ou tableau recommence à la première couleur et parcourt le nuancier en boucle, sans teinte intermédiaire. Avec trois couleurs, les cinq premiers éléments utilisent les indices 1, 2, 3, 1, 2.
- **Hybride**. Le premier niveau comportant plusieurs éléments alterne les couleurs du nuancier, après les éventuelles enveloppes à enfant unique. Chaque branche reçoit la plage allant de sa couleur à la suivante, avec retour à la première après la dernière. Ses descendants subdivisent récursivement cette plage, sans recommencer le nuancier.

Les modes Interpolé et Hybride calculent les nuances intermédiaires en mélangeant les couleurs voisines dans l’espace OKLab. Les réglages de profondeur s’appliquent ensuite.

Dans les trois modes, **Profondeur** calcule l’intensité sur toutes les branches visibles, jusqu’au niveau le plus profond actuellement déplié, en excluant les niveaux neutres du début. La saturation passe par défaut de 100 % à 165 % et la luminosité de 120 % à 200 %. La luminosité est adaptée au thème pour éviter l’écrêtage au blanc. Les segments d’indentation conservent les fonds de leurs ancêtres, y compris sur les lignes de fermeture.

Le double curseur **Transparence** règle la part de couleur visible. À 0 %, les fonds deviennent neutres ; les ombres conservent leur intensité et leur flou. À 100 %, les couleurs restent intactes. **Départ** vaut 55 % et **Fin** vaut 80 % par défaut. La valeur varie linéairement entre le premier niveau coloré et le niveau le plus profond encore visible. S’il n’y a qu’un niveau coloré, seule la valeur de départ s’applique. Les ombres sont indépendantes de cette transparence dans l’aperçu et les exports HTML/PNG.

Les coches **Saturation**, **Luminosité** et **Transparence** activent chaque réglage séparément. Décocher utilise **100 % à tous les niveaux** et grise les champs et curseurs correspondants, tout en mémorisant les valeurs Départ/Fin. Recocher retrouve ces valeurs. Les liens conservent les réglages désactivés.

Le thème suit le système par défaut. Le nuancier initial va du bleu pervenche (`#8695F5`) au vert menthe (`#60D6B0`). Le trait épais du haut montre le dégradé du nuancier. Le trait fin du dessous présente les couleurs séparées par des coupes obliques. Un clic ouvre les paramètres du nuancier. Dans l’en-tête du site et à droite de l’onglet **Paramètres**, cliquez sur le bouton de thème pour alterner entre clair et sombre. Maintenez-le pour suivre à nouveau le thème du système. En plein écran, utilisez le bouton des **Paramètres**. Le lien de configuration reprend ce choix.

Le mode **Graphique** place les valeurs à droite des clés ou des index. **Coloré** affiche le JSON indenté sur des fonds hiérarchiques. **Brut** conserve l’indentation et la coloration syntaxique sur un fond neutre. Les trois modes permettent de replier les branches.

Le bouton **A-Z** à droite des modes trie les clés de chaque objet, y compris dans les tableaux. Un deuxième clic inverse le tri et un troisième rétablit l’ordre initial. Les copies et les exports suivent l’ordre affiché. Le texte source et l’ordre des éléments des tableaux restent intacts.

## Paramétrage et sauvegarde

Le panneau gauche propose deux onglets : **Source** pour le JSON et **Paramètres** pour son apparence. Les paramètres défilent indépendamment de l’aperçu, qui reste visible. Chaque onglet conserve sa position de défilement et leur bascule ne change pas la largeur de l’aperçu. Les onglets restent accessibles en haut ; au clavier, utilisez les flèches gauche/droite ou Début/Fin pour changer de vue. Sur petit écran, le panneau se place au-dessus de l’aperçu. Les deux onglets sont aussi disponibles en plein écran.

**Partager votre configuration** apparaît en premier, puis Nuancier, Profondeur, Ombres et dégradés, Affichage et Coloration syntaxique. Maintenez **Réinitialiser** pendant une seconde pour restaurer les valeurs par défaut sans changer l’ouverture du panneau. Un clic bref affiche un rappel et conserve vos réglages. Le tutoriel ouvre l’onglet adapté à chaque étape et restaure la vue précédente à sa fermeture.

Le nuancier se visualise et se modifie directement : sélecteurs de couleur, champs HEX, ajout via le bouton **+** après la dernière couleur et suppression (1 à 24 couleurs, une couleur au minimum). La liste HEX et ses boutons **Copier** et **Appliquer**, représentés par des icônes, tiennent sur une seule ligne. Survolez le champ ou les boutons pour afficher leur aide. La coche ou **Entrée** applique la liste. Les codes peuvent être collés directement (`#abc#123456`) ou séparés par tout caractère hors `0–9`, `A–F` et `#` ; les minuscules et les codes sans `#` fonctionnent aussi. Les groupes complets de trois ou six chiffres hexadécimaux sont conservés dans l’ordre ; les fragments incomplets ou trop longs sont ignorés. Si aucune couleur valide ne reste, ou si plus de 24 sont trouvées, la palette active est conservée.

Cliquez sur une couleur dans l’aperçu du nuancier ou sur la pastille correspondante pour ouvrir le sélecteur. Les couleurs de la syntaxe utilisent le même sélecteur, adapté aux thèmes clair et sombre. Glissez dans la zone de couleur, réglez la teinte ou saisissez les valeurs HEX/RVB. Les changements sont immédiats. La pastille de comparaison à gauche restaure la couleur initiale. **Terminé**, **Échap** ou un clic à l’extérieur ferme le sélecteur en conservant la couleur choisie. Dans la zone de couleur, les flèches règlent la saturation et la valeur. Maintenez **Maj** pour de plus grands pas.

Glisser-déposer une **poignée** change l’ordre des couleurs. Un **trait vertical** prévisualise l’emplacement d’insertion avant le lâcher, y compris si les couleurs occupent plusieurs lignes. Le déplacement fonctionne aussi au tactile ; au clavier, utiliser les flèches gauche/droite sur une poignée (Début/Fin pour les extrémités). Le nouvel ordre est appliqué à l’aperçu JSON, au nuancier, à la liste HEX et au code de configuration seulement après le dépôt. Un dépôt à l’extérieur ou Échap annule le déplacement.

Le pied fixe des Paramètres garde **Réinitialiser** à gauche et un bouton de copie de la configuration à droite. Cliquer sur son URL tronquée ou son icône copie le lien complet. Des ombres discrètes en haut et en bas de Source, des Paramètres et du JSON signalent le contenu hors de la zone visible ; elles disparaissent en fondu à la butée correspondante. En thème clair, le titre et les contrôles utilisent un accent plus clair que les petits textes, avec un contraste adapté à chaque usage.

Dans **À propos**, le bouton du nuancier génère une nouvelle palette pour tout le site. Sa première couleur détermine aussi l’accent du formulaire de contact.

Le bouton **Aléatoire** remplace les couleurs par le **même nombre de teintes pastel**. Il choisit un offset et un pas de hue de base sur une échelle cyclique de 0 à 255, puis applique ce pas à chaque couleur modulo 255. Le pas est humanisé à chaque étape tout en restant entre 24 et 127 : les hues peuvent se répéter et ne sont pas forcés à couvrir tout le cercle, mais deux couleurs successives ne deviennent pas trop proches. La saturation (base 44 à 84 %, variation de ±11 %) et la luminosité (base 73 à 90 %, variation de ±6 %) ont aussi de petites variations par couleur. L’aperçu, la liste HEX et le lien de configuration se mettent à jour ensemble ; les autres réglages ne changent pas.

La saturation et la luminosité ont chacune deux valeurs indépendantes **Départ / Fin** : **0 à 250 % pour la saturation**, **50 à 250 % pour la luminosité**. Les anciennes luminosités inférieures à 50 % sont automatiquement relevées à 50 %, y compris dans les liens de configuration et lorsque le réglage est désactivé. Le curseur double et les champs numériques sont synchronisés ; ses poignées Départ et Fin sont distinctes et peuvent se croiser (elles ne représentent pas un minimum et un maximum). Le mode d’échelle détermine la profondeur utilisée pour calculer les pas linéaires. La saturation règle l’intensité HSL des couleurs (0 % = gris, 100 % = valeur de base). La luminosité est adaptée au thème. Les valeurs sont bornées à la plage d’affichage des couleurs. Les couleurs syntaxiques ne sont pas filtrées. Les réglages personnalisés peuvent diminuer le contraste de lecture.

L’amplitude des nuances enfants est fixe à **100 %** et n’apparaît plus dans les réglages. L’interpolation reste limitée au segment attribué à chaque bloc ; elle ne repart jamais sur le nuancier complet. Les anciens codes de configuration restent compatibles : leur ancien champ `hueSpread` est normalisé à 100 au chargement comme à la sauvegarde.

Indentation (1 à 8 espaces), taille de texte (11 px par défaut), hauteur de ligne (20 px par défaut), arrondi (0 à 12 px, 6 px par défaut), couleurs syntaxiques de chaque thème, thème et rétraction automatique sont également réglables dans **Affichage**. Un retrait fixe de 4 px sépare la couleur du premier caractère, y compris à la racine. L’arrondi suit le bord d’indentation des lignes ; les angles ne sont appliqués qu’aux limites extérieures des groupes de frères, jamais entre deux éléments du même niveau. Les creux prennent la couleur du parent et le bord droit reste carré. Un arrondi de 0 donne des coins droits. La valeur choisie est reprise dans les exports HTML et PNG.

La réduction automatique est désactivée par défaut. Les liens existants conservent leur choix. Si vous l’activez, le panneau se ferme après un import valide par fichier, exemple ou collage dans une zone vide. Sur mobile, l’aperçu passe alors en plein écran. Le panneau reste ouvert pendant l’édition. Un JSON invalide ouvre **Source** pour correction. Le bouton à gauche de la barre d’aperçu permet de masquer ou de rouvrir le panneau, même en plein écran. L’animation respecte la préférence système de réduction des animations.

### Ombres et dégradés

Le bloc **Ombres et dégradés**, avant **Affichage**, regroupe deux options indépendantes, activées par défaut avec une intensité de **55 % pour les ombres** et de **70 % pour les dégradés** :

- **Ombres extérieures par niveau** : une ombre tout autour de chaque surface continue, y compris à droite. Les éléments consécutifs du même niveau restent jointifs, même si leurs couleurs diffèrent.
- **Dégradés radiaux de couleur** — Chaque bloc garde sa couleur principale à gauche. Le dégradé la mélange en OKLab avec la couleur suivante en bas à droite, sur toute la hauteur du bloc. En mode Alterné, la couleur suivante est celle du nuancier, avec retour au début après la dernière. En modes Interpolé et Hybride, elle correspond à la fin de la plage attribuée au bloc.

Les arrondis et les ombres partagent le même contour fermé ; le fond du parent apparaît dans les coins. Le retrait à droite reflète l’indentation à gauche. La largeur commune s’adapte au contenu, en réservant une marge après le texte ; les longues lignes restent accessibles par défilement horizontal. Les surfaces sont recalculées après recherche ou repliage. Les niveaux neutralisés restent sans dégradé ni ombre. Les effets sont repris dans les exports HTML et PNG.

Chaque effet possède une coche, un curseur et un champ numérique de **0 à 100 %**. À 0 %, l’effet est invisible. À 100 %, il atteint sa pleine intensité. Décocher désactive l’effet et grise le curseur ainsi que le champ numérique, tout en conservant la valeur choisie. Recocher réactive l’effet à cette valeur.

Le **Flou des ombres** possède son propre curseur et champ numérique, de **1 à 24 px** : une petite valeur donne un bord net, une grande valeur une ombre diffuse. La valeur par défaut est **14 px**. Le réglage est indépendant de l’intensité, grisé lorsque les ombres sont décochées et conservé pour leur prochaine activation. Il est repris dans les exports HTML et PNG.

Les liens conservent les intensités et le flou, même pour les effets désactivés.

### Ouvrir ses réglages sur un autre appareil

L’adresse d’accueil reprend les préférences du navigateur (**localStorage**). Un lien partagé a priorité pour cette visite. Modifier un réglage de personnalisation enregistre alors toute la configuration active. **Réinitialiser** enregistre les valeurs par défaut. La visite guidée et les changements de vue laissent les préférences intactes.

En haut de **Paramètres → Partager votre configuration**, le lien reprend vos choix. **Ouvrir le lien en plein écran** est coché pour les nouvelles configurations ; décochez cette option pour créer un lien qui ouvre la disposition normale. Les liens de configuration existants conservent leur mode d’ouverture ; revenir à l’adresse d’accueil ouvre toujours la disposition normale. Cliquez sur **Copier** pour enregistrer le lien dans vos favoris ou le coller dans le navigateur d’un autre appareil. Cliquez directement sur le lien pour l’essayer dans un nouvel onglet.

Le fragment `#cfg=A` conserve les anciens réglages à cinq couleurs. Le préréglage à deux couleurs correspond à `#cfg=HDZccUrw3oMJpvGaHDSvrYNawASBaP7kjB6yn8O`. Les anciens liens JP1 à JP14 restent lisibles et leur somme de contrôle est ignorée. Si le décodage échoue, l’application signale l’erreur et utilise les réglages par défaut pour cette visite.

La langue (`lang=fr` ou `lang=en`), le plein écran (`fs=1`) et la vue (`view=c` pour Coloré ou `view=r` pour Brut) sont indépendants du code. Sans indication de vue, le lien s’ouvre en **Graphique**.

Seuls les réglages visuels et la fermeture automatique du panneau sont inclus dans le code. Le JSON, la recherche, la profondeur affichée, les replis et la position du panneau restent dans l’onglet. Chaque nouveau document s’ouvre entièrement déplié, avec une recherche vide.

## Plein écran de l’éditeur

Le bouton d’agrandissement dans l’en-tête du JSON active un mode plein écran **dans la page**. L’éditeur occupe toute la surface disponible. **Ouvrir le panneau** donne accès aux onglets Source et Paramètres sans quitter le plein écran. Cliquer à nouveau sur le bouton d’agrandissement ou appuyer sur **Échap** restaure le panneau et le défilement précédents. La case de **Partager votre configuration** détermine le mode à l’ouverture du lien.

## Replis

Le champ de recherche dans l’en-tête de l’aperçu filtre les lignes sur une correspondance littérale, insensible à la casse. Les résultats incluent leurs lignes parentes et les délimiteurs de leurs blocs pour garder le contexte ; la recherche parcourt aussi les éléments repliés sans changer leurs replis. Effacer ou fermer la recherche restaure l’affichage habituel.

Utilisez **− / +** ou saisissez un entier dans **Profondeur**. Le niveau **1** affiche les propriétés ou les éléments de la racine. Chaque niveau suivant déplie une couche d’objets et de tableaux non vides. Les blocs plus profonds apparaissent sous la forme `{ … }` ou `[ … ]`. Les valeurs simples et les blocs vides restent visibles et n’ajoutent aucun cran. Lorsqu’il n’y a rien à déplier, le compteur reste à **1** et les commandes sont désactivées.

Le compteur indique la profondeur réellement dépliée. Si deux branches atteignent le niveau 6, le compteur et l’échelle de couleurs changent seulement au repli de la dernière. La recherche suit les niveaux visibles dans ses résultats.

Le pictogramme de profondeur affiche un, deux ou trois étages de branches. À partir du troisième niveau, le pictogramme reste identique et le compteur indique la profondeur exacte.

Par défaut, la profondeur suit le document : les nouveaux niveaux restent ouverts pendant la saisie, même après un JSON incomplet. Choisir une profondeur inférieure conserve cette limite au fil des modifications, même si le document devient temporairement moins profond. Revenir à la profondeur maximale du document réactive le dépliage automatique.

Dans l’aperçu, le compteur après un bloc replié indique ses éléments directs pour un tableau (`[ … ], · 24 éléments`) ou ses propriétés directes pour un objet (`{ … } · 6 propriétés`). Les blocs vides n’ont pas de compteur. Cliquez sur le chevron, les `…` ou le compteur pour ouvrir le bloc. Au clavier, utilisez **Entrée** ou **Espace**.

Un dépliage manuel au-delà du maximum ouvre seulement ce bloc. Ses enfants suivent toujours le niveau maximal, sauf réglage manuel propre. Les replis des descendants sont conservés lorsqu’on replie puis déplie leur parent, et lors d’un changement de thème.

Dans l’éditeur, les replis et changements de profondeur sont accompagnés d’une animation courte pour garder ses repères. Les actions successives réorientent le mouvement sans attendre. Les vues volumineuses utilisent un effet allégé ; la préférence système de réduction des animations désactive ces effets.

Modifier le maximum efface **tous** les réglages manuels et réapplique la règle à tout l’arbre, y compris aux blocs masqués. Modifier le JSON efface également les réglages manuels. Les copies et les fichiers exportés conservent le document complet.

## Exports

Le PNG et le HTML reprennent le mode actif (**Graphique**, **Coloré** ou **Brut**), le thème, les couleurs et les effets visibles dans ce mode. La recherche et la limite de profondeur ne retirent aucune donnée des fichiers.

- Le **PNG 2×** montre toutes les branches dépliées. Ses métadonnées indiquent JSON Pastel dans le champ `Software` et l’adresse du site dans `Comment`. L’image peut mesurer jusqu’à 16 384 px par côté, dans la limite de 32 millions de pixels. Au-delà, utilisez le HTML pour conserver le document entier.
- Le **HTML autonome** conserve les replis manuels à l’ouverture. Vous pouvez sélectionner le texte et ouvrir ou fermer les branches avec les chevrons, même hors ligne. Les styles et le script sont intégrés au fichier.
- **JSON** : texte formaté sans couleurs.
- **Copier le JSON formaté** place le document complet et indenté dans le presse-papiers. Cette action nécessite HTTPS ou localhost.

Les nombres (y compris les entiers dépassant la précision JavaScript), clés répétées et échappements conservent leurs caractères d’origine. L’outil valide le JSON strict, avec limites explicites de 1 million de caractères, 100 niveaux et 20 000 valeurs/lignes. Aucun JSON n’est enregistré ni transmis.
