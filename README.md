# Hall Access Paris — site

Un seul plan-séquence en 3D temps réel, à hauteur d'œil, à l'heure bleue. Le défilement fait
avancer la caméra :

1. de l'esplanade du Trocadéro jusqu'à une avenue haussmannienne (lampadaires, arbres,
   vitrines, chaussée mouillée) ;
2. devant la voiture, l'hôtel, le restaurant, le ciel des jets et la boutique ;
3. jusqu'au Cercle, le pavillon des membres. Ses portes s'ouvrent sur un hall en marbre et en
   chrome, où sont posées les cartes de membre en métal ;
4. puis de l'autre côté, sur la terrasse face à la tour Eiffel, où s'affiche l'invitation.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Tout le contenu texte. Il reste indexable et lisible sans JavaScript ni WebGL |
| `styles.css` | Vue classique (base), puis la couche 3D `html.w3d` : panneaux « liquid glass » argent |
| `main.js` | Langues FR/EN, liens WhatsApp, **machine à états** des scènes, dialogues, formulaire, bascule vers la vue classique |
| `src/world/*.js` | Sources du moteur 3D : `main` (rendu, caméra, voitures, cartes), `paris` (avenue), `landmarks` (tour, Seine, ville), `places` (hôtel, restaurant, boutique), `club` (Cercle), `materials` (shaders), `util` |
| `world.js` | Bundle du moteur, généré depuis `src/world` (ne pas modifier à la main) |
| `assets/js/` | Three.js r160, GLTFLoader, meshopt (licence MIT) |
| `assets/models/`, `assets/tex/` | Modèles GLB et textures, détaillés dans `ASSETS.md` |
| `ASSETS.md` | Manifeste des assets : sources, licences, budgets, ce qui manque pour la production |

## Générer le site

Pour régénérer `world.js` après une modification de `src/world` :

```bash
npx esbuild src/world/main.js --bundle --format=esm --external:three --minify --legal-comments=none --outfile=world.js
```

Pour produire `site/` et `dist/` :

```bash
python3 build_artifact.py
```

On obtient deux sorties :
- `site/` : la version à mettre en ligne (Netlify, GitHub Pages). Three.js est chargé en local
  par importmap.
- `dist/hall-access.html` : une page unique pour le lien Claude. Les modèles et textures y sont
  intégrés, et Three.js vient de jsDelivr.

## Mettre à jour hallaccessparis.com (Netlify)

Glisser le dossier `site/`, ou `hall-access-site.zip`, dans **Deploys → Drop new files**.

## États de l'interface

L'état visible est une **fonction pure** de deux choses :
- la position de défilement ;
- le dialogue ouvert.

Il n'y a aucun minuteur ni aucune animation cumulée. C'est pour ça que l'état reste juste après
un défilement rapide ou inverse, une ancre, un rafraîchissement, un redimensionnement ou un
changement d'orientation.

| État | Plage de défilement (`data-p`) |
|---|---|
| Arrivée | −1 → 0,045 |
| Maison | 0,06 → 0,125 |
| Mobilité (voiture) | 0,15 → 0,24 |
| Adresses (hôtel) | 0,265 → 0,345 |
| Tables (restaurant) | 0,37 → 0,45 |
| Aviation | 0,475 → 0,56 |
| Abonnements (aperçu) | 0,59 → 0,70 |
| Cartes (intérieur du Cercle) | 0,775 → 0,86 |
| Invitation (terrasse) | 0,93 → 1,03 |
| Détail d'abonnement | Modale |
| Formulaire de contact | Modale dédiée `#d-form` |

- **Plages** : elles ne se chevauchent jamais, donc au plus un panneau est visible.
- **Panneau inactif** : il reçoit `inert` et `aria-hidden`. Il ne peut donc ni être vu, ni
  recevoir le focus, ni être lu par un lecteur d'écran.
- **Modale** : une seule à la fois.
  - Pendant qu'elle est ouverte, `html[data-modal]` masque le panneau du parcours.
  - À sa fermeture, le focus revient au bouton d'origine.
- **Formulaire** : il est déplacé dans sa propre modale pendant le parcours 3D, puis il revient à
  sa place.

## Comportement

- **Défilement natif** : la molette n'est jamais capturée et tout est réversible. Les ancres
  restent directes : `#arrivee`, `#mobilite`, `#abonnements`, `#contact`, etc.
- **Caméra** : à hauteur d'œil, sur une courbe Catmull-Rom lissée.
  - Le sujet est cadré au tiers, du côté opposé au panneau.
  - En portrait, le champ est élargi.
- **Qualité** : la résolution s'adapte à la cadence mesurée. Trois niveaux sont disponibles :
  `?q=high|mid|low`.
- **Vue classique automatique** dans ces cas :
  - mouvement réduit demandé ;
  - pas de WebGL ou pas d'importmap ;
  - échec du chargement ;
  - choix de l'utilisateur (bouton « Vue classique », choix mémorisé).
- **Formulaire** : il prépare un message WhatsApp. Aucune donnée n'est envoyée à un serveur.

## À compléter

- **Voitures** : modèles 3D licenciés, voir `ASSETS.md` §4. La voiture affichée aujourd'hui est
  un véhicule de développement générique sous licence CC BY.
- **Performances** : mesurer sur iPhone et sur Safari macOS (voir `ASSETS.md` §6).
- **Photos fournies** : droits des quatre photos (hôtel, bar, escalier, toit), utilisées dans la
  vue classique.
- **Abonnement Premium** : nombre de séances de coach sportif.
- **Mentions légales** : raison sociale, SIRET, adresse, directeur de publication.
- **Bande « Sur demande »** : ne garder que les marques réellement proposées.
