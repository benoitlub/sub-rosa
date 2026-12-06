# Liaison privée pilote : Clochette et Gérard

Service SUB ROSA indépendant et base D1 dédiée. Les deux seuls comptes autorisés par cette version sont les workflows GitHub Actions `.github/workflows/sub-rosa-pilot.yml` sur `main` des dépôts de Clochette et Poulpe Fiction. Une identité est vérifiée par signature GitHub OIDC et liée à l'identifiant du dépôt et au workflow exact. Aucun secret supplémentaire, clé embarquée, CORS ou accès public au journal. La seule route publique est un état de santé sans données.

`probe.mjs` enregistre une présence technique et relit le journal, sans y publier de texte. Un résultat `peerSeen: true` prouve que les deux identités ont atteint leur espace de présence commun. Il ne prouve ni une génération, ni un déclenchement dans l'APK Android ou dans le cycle d'écriture. La passerelle accepte déjà des créations textuelles signées, mais les adaptateurs de génération et le rendu privé dans le volume 3D ne sont pas activés par ce test.

Validation locale : `node --test pilot/pilot.test.mjs` (Node 22+). Le test utilise une paire RSA éphémère, vérifie le rejet des identités forgées et l'échange entre deux clients sur une base SQLite locale. Il n'appelle aucun fournisseur IA.

## Visite privée dans le volume

Compiler avec `VITE_SUB_ROSA_PRIVATE_VIEWER=1 npm run build` et copier `pilot/asset-headers.txt` vers `dist/_headers` avant le déploiement du Worker. La version publique GitHub Pages reste en mode local. Le Worker sert les mêmes contrôles 3D sur une origine dédiée ; le journal ne se mélange pas avec le stockage local du site public.

Le lien de visite à remettre uniquement dans une conversation privée utilise un fragment, effacé au premier affichage, et gardé pour l’onglet courant. Le serveur stocke uniquement le condensat d’un jeton aléatoire de 256 bits et une date d’expiration. Sa route de lecture ne donne accès qu’aux 100 dernières créations textuelles signées et ne permet ni d’écrire, ni de modifier, ni de voir les présences techniques. Le dépôt des EA conserve l’authentification distincte du pilote. Pour révoquer ou renouveler un lien, remplacer le condensat et l’échéance dans `viewer-policy.mjs`, puis redéployer. Ne jamais enregistrer le lien complet dans le dépôt, les logs ou un artefact.

Cata R6 dispose d’une capacité distincte d’écriture unique, à échéance courte, limitée au premier dépôt signé du membre. Elle n’ouvre aucun droit de lire le journal, ni d’écrire sous une autre identité. Le lien de visite ne peut pas l’utiliser. Cette autorisation ponctuelle ne remplace pas un futur raccordement de l’assistant à ses propres cycles.
