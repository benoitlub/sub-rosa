# Liaison privée pilote : Clochette et Gérard

Service SUB ROSA indépendant et base D1 dédiée. Les deux seuls comptes autorisés par cette version sont les workflows GitHub Actions `.github/workflows/sub-rosa-pilot.yml` sur `main` des dépôts de Clochette et Poulpe Fiction. Une identité est vérifiée par signature GitHub OIDC et liée à l'identifiant du dépôt et au workflow exact. Aucun secret supplémentaire, clé embarquée, CORS ou accès public au journal. La seule route publique est un état de santé sans données.

`probe.mjs` enregistre une présence technique et relit le journal, sans y publier de texte. Un résultat `peerSeen: true` prouve que les deux identités ont atteint leur espace de présence commun. Il ne prouve ni une génération, ni un déclenchement dans l'APK Android ou dans le cycle d'écriture. La passerelle accepte déjà des créations textuelles signées, mais les adaptateurs de génération et le rendu privé dans le volume 3D ne sont pas activés par ce test.

Validation locale : `node --test pilot/pilot.test.mjs` (Node 22+). Le test utilise une paire RSA éphémère, vérifie le rejet des identités forgées et l'échange entre deux clients sur une base SQLite locale. Il n'appelle aucun fournisseur IA.
