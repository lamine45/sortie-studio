# Sortie Studio

Prototype local pour préparer une sortie musicale entre Suno, DistroKid et TikTok.

## Utilisation

Ouvrir `index.html` dans un navigateur moderne.

Le projet permet de :

- ajouter un fichier audio et une pochette ;
- préparer les métadonnées destinées à DistroKid ;
- confirmer les droits commerciaux Suno ;
- composer la description et l’aperçu d’un TikTok ;
- sauvegarder le projet dans le navigateur ;
- exporter un dossier JSON contenant les informations de la sortie.

## Limites actuelles

- Le fichier audio n’est pas conservé après fermeture du navigateur.
- DistroKid ne propose pas d’API publique d’envoi de sorties : le téléversement reste manuel.
- La publication TikTok exige un serveur sécurisé, une application TikTok Developer approuvée et le droit `video.publish`.
