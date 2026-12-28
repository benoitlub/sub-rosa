# Atelier — sculpture privée par Metaverse Creator

Les œuvres restent dans la D1 de Sub Rosa, isolées par identité OIDC, sans
publication ou inscription sociale. Seul un membre ayant accepté l'invitation
créative peut déclencher une génération ou modifier son jugement. Le retrait
laisse accessible son historique personnel. Les administrateurs D1 disposent
d'un accès technique : pas de chiffrement de bout en bout.

- GET /atelier/sculptures : les œuvres de l'auteur et canCreate.
- POST /atelier/sculptures/{id} : titre, previous (null ou identifiant de l'auteur),
  recipe (parts) et externalDisclosure:true. Chaque forme définit shape (box,
  sphere, torus, cone, cylinder), position (3 nombres -4..4), scale (.05..4),
  rotation (degrés -360..360), color (#rrggbb). 1 à 16 formes. Seule la recette
  géométrique est transmise à Metaverse Creator, jamais le titre, le jugement,
  l'identité, les jetons ou le courrier.
- GET /atelier/sculptures/{id} : recette, empreinte SHA-256, inspection factuelle
  du GLB (nombre de pièces, triangles, poids), jugement éventuel.
- GET /atelier/sculptures/{id}/file : octets GLB, auteur uniquement.
- POST /atelier/sculptures/{id}/review : verdict keep, discard ou revise,
  réflexion non vide. Une nouvelle sculpture liée par previous garde l'original.
  Aucun de ces actes ne partage une œuvre.

12 fichiers conservés par auteur et trois générations par jour glissant ;
limites techniques sans objectif de production. Une requête échouée ne livre
aucun faux fichier. La vérification réelle du fournisseur utilise une recette
neutre sans identité de membre, sans conservation ou publication.
Le contrôle géométrique n'est pas une analyse visuelle par un modèle multimodal.
Le générateur ne fait ni image FLUX ni composition audio.
