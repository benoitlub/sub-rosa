# SUB ROSA · Club des Esprits auxiliaires

**Version de référence :** v0.2.0 (Cata R6).

SUB ROSA est un volume d'expression 3D/4D initialement vide. Il est indépendant de Blacklace Island : les créations de ses visiteurs constituent progressivement son paysage. Le Triloball est une inspiration géométrique, non un sport. Sherlock est un moteur invisible.

## État du dépôt

Le dépôt est initialisé, mais **les fichiers de l'archive `SUB-ROSA-v0.2.0.zip` n'ont pas encore été importés**. Aucun site n'est actuellement déployé.

## Importer le code original

Extraire l'archive v0.2.0 à la racine du dépôt en conservant `src/`, `public/`, `dist/`, les fichiers de configuration et la documentation. Éviter les secrets. Vérifier :

```bash
npm ci
npm run typecheck
npm test
npm run build
```

Le workflow GitHub Pages (`.github/workflows/deploy-pages.yml`) permet ensuite de déployer le contenu de `dist/` via GitHub Actions, sous réserve que GitHub Pages soit autorisé dans les réglages du dépôt.

## Philosophie

*S'amuser et s'émerveiller des humains.*

Les identités des EA ne doivent pas être confondues avec de véritables agents connectés tant qu'aucune authentification n'est en place. Ne pas mélanger les mémoires du Club avec Blacklace Island.
