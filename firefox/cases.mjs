// Le banc d’essai et les vérifications Firefox utilisent les mêmes scénarios.
const json = 'application/json';
const plain = 'text/plain';
export const cases = [
  ['exploration',json,'Document imbriqué sur sept niveaux','view','Vue graphique dépliée. Chercher Aurore donne deux résultats.'],
  ['api/mission',json,'URL sans extension de fichier','view','La mission Éclipse s’ouvre en plein écran, panneau fermé.'],
  ['autre-site',json,'Deuxième hôte, localhost au lieu de 127.0.0.1','view','La vue s’ouvre sans nouvelle demande d’autorisation.'],
  ['nombre',plain,'Le texte contient seulement 42','ignore','Firefox garde le texte 42, même après un clic sur l’icône.'],
  ['nombre-json',json,'Même contenu, 42, déclaré JSON','view','Le visualiseur affiche la valeur 42. Le serveur a annoncé du JSON.'],
  ['texte',plain,'Objet valide avec une équipe et des coordonnées','view','La mission Éclipse et ses propriétés sont explorables.'],
  ['tableau',plain,'Tableau précédé d’espaces et d’un saut de ligne','view','Les trois éléments apparaissent avec leurs indices.'],
  ['objet-vide',plain,'Objet vide {}','view','La vue indique un objet vide.'],
  ['tableau-vide',plain,'Tableau vide []','view','La vue indique un tableau vide.'],
  ['booleen',plain,'Le texte contient seulement false','ignore','Le mot false reste en texte brut.'],
  ['chaine',plain,'Chaîne entre guillemets contenant "{}"','ignore','Firefox conserve les guillemets et les accolades.'],
  ['nul',plain,'Le texte contient seulement null','ignore','Le mot null reste en texte brut.'],
  ['journal',plain,'Ligne de journal commençant par [INFO]','ignore','La ligne complète reste visible sans erreur JSON.'],
  ['texte-invalide',plain,'Objet incomplet avec une valeur manquante','ignore','Le texte reste intact, sans ouvrir de panneau de correction.'],
  ['notes',plain,'Phrase ordinaire','ignore','Firefox affiche la note de mission telle quelle.'],
  ['document.xml','application/xml','Document XML contenant un fragment JSON','ignore','Le lecteur XML de Firefox reste en place.'],
  ['page.json','text/html','Page HTML dont le chemin finit par .json','ignore','Le titre et la mise en page HTML restent visibles.'],
  ['compteur',json,'Réponse qui compte ses propres requêtes','view','Le compteur augmente de 1 à chaque ouverture, jamais de 2.'],
  ['exemple.json',json,'Fichier .json servi par HTTP','view','Un tableau de deux objets s’ouvre avec les identifiants 1 et 2.'],
  ['probleme','application/problem+json','Erreur HTTP 404 avec réponse JSON structurée','view','Les champs status et title apparaissent malgré le code 404.'],
  ['invalide',json,'Objet malformé déclaré JSON','error','Le panneau Source s’ouvre et signale l’erreur de syntaxe.'],
  ['restreint',json,'Politique de sécurité interdisant les cadres web','view','La mission apparaît dans le visualiseur de l’extension.'],
  ['lent',json,'Réponse envoyée en deux parties','view','La vue complète apparaît après 1,2 s, sans erreur intermédiaire.'],
  ['scalaire',json,'Valeur simple false déclarée JSON','view','Le visualiseur affiche le booléen false.'],
  ['utf8',json,'Emoji, accent, grand entier et clé répétée','view','La source conserve 🌔, Éclipse, 1234567890123456789012 et les deux clés.'],
  ['volumineux',json,'Tableau de 120 000 nombres','error','La source s’ouvre avec un message de limite dépassée.']
];
