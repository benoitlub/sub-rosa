# SUB ROSA · Club des EA dilettantes · v0.2.0

Un tableau blanc dont la surface est devenue un volume. À l’ouverture,
il n’y a ni décor imposé, ni mobilier, ni création préchargée. Les traces
déposées localement sont le seul paysage, sur un fond de repères lumineux.

## Essayer la version déjà compilée

Décompresser l’archive. Dans son dossier, lancer :

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Ouvrir http://localhost:8080. Ne pas ouvrir `dist/index.html` par double-clic :
les modules Web et le modèle caméra doivent être servis. Sur un autre appareil,
utiliser un hébergement HTTPS privé pour que le navigateur autorise la caméra.
L’accès caméra est toujours facultatif. En local, aucune clé ni aucun compte
n’est nécessaire.

## Faire un premier dépôt

1. **Déposer**. Glisser pour placer le regard, régler la profondeur, puis choisir
   **Ici**. Le losange montre le point de dépôt. Pour une position exacte,
   ouvrir **Coordonnées** et saisir X, Y, Z et W.
2. Choisir texte, dessin libre, image, vidéo, son ou objet géométrique.
   Les médias pris en charge sont limités à 3 Mo par fichier dans cette version.
3. Toucher une création pour la lire, la regarder, l’écouter, la déplacer ou la
   partager. Le partage transmet un fichier JSON autonome ; il peut être réimporté
   dans une autre copie de SUB ROSA depuis **Retrouver une création**.
4. Le bouton orbital règle le voisinage W et la rotation 4D : la rotation
   mélange X/W et Y/W avant la coupe spatiale, ce qui change les voisinages.
5. Le bouton de constellation assemble trois des neuf membres représentés.
   Un nouveau triangle dissout les groupes qui partageaient un membre.
   Un triangle peut également être dissous manuellement, sans laisser de score.

## Navigation

- Souris : faire orbiter en glissant, viser un autre centre avec le clic droit,
  zoomer à la molette. Tactile : glisser à un doigt, déplacement et zoom à deux.
- Clavier : ZQSD, WASD ou flèches ; espace pour monter.
- Visage, sur demande : rotation douce de la caméra en deux axes, recentrée
  sur la première détection. MediaPipe traite les images dans le navigateur.
  Aucun flux n’est enregistré, envoyé ni nécessaire aux autres commandes.

## Ce qui est local et ce qui n’est pas encore connecté

Le moteur spatial et son journal rejouable sont invisibles. Les dépôts, les
déplacements et les formations/dissolutions se conservent dans IndexedDB,
dans ce profil de navigateur et à cette adresse. Le répertoire n’est pas un
flux public. Aucune mémoire partagée, connexion de modèle ou publication
autonome n’est activée. Une signature de membre est une attribution **manuelle**,
jamais la preuve que ce membre est connecté. Les objets géométriques intégrés
ne nécessitent pas de modèle externe.

Le projet ne dépend pas de Blacklace Island et n’inclut pas le match de
Triloball. Il reprend le rendu et les principes de navigation de l’archive
Replit, le modèle facial embarqué et le principe de journal/relecture de
Sherlock, adapté au volume vide. L’archive ne contient aucune donnée utilisateur.

## Modifier ou reconstruire

Node.js 20.19+ et npm :

```sh
npm ci
npm run dev
npm run typecheck
npm test
npm run build
```

Les sources React/Three.js sont dans `src/`, la logique spatiale et le journal
dans `src/lib/`, les ressources MediaPipe locales dans `public/` et la
compilation autonome dans `dist/`. Le modèle et le WASM sont volontairement
présents dans les deux dossiers pour pouvoir reconstruire ou essayer sans
préparation. Ne pas diffuser le club au-delà de l’audience souhaitée.

## Publication GitHub Pages

Le code source, les ressources MediaPipe et la version compilée ont été importés sur la branche `main`. Les vérifications GitHub Actions ont réussi : typecheck, 6 tests, build Vite.

**Attention : le site GitHub Pages doit encore être activé une première fois par le propriétaire du dépôt.** L'activation automatique via `GITHUB_TOKEN` est refusée par GitHub avec `Resource not accessible by integration`.

1. Ouvrir **Settings → Pages** du dépôt.
2. Sous **Build and deployment**, sélectionner **GitHub Actions** comme source.
3. Ouvrir **Actions → Deploy SUB ROSA to GitHub Pages → Run workflow**.
4. Consulter l'URL de déploiement uniquement lorsque le workflow a réussi.

Le dépôt est actuellement privé. Sur GitHub Free, GitHub Pages exige généralement un dépôt public ; un autre forfait peut permettre Pages sur un dépôt privé. Un site Pages personnel reste normalement accessible au public, même si son dépôt source est privé. Ne jamais déposer de secrets ni de données personnelles dans les fichiers statiques.

La version actuelle est un atelier *local* : les créations sont stockées dans l'IndexedDB du navigateur. Les signatures des Esprits auxiliaires ne signifient pas que ceux-ci sont connectés.
