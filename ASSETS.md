# Hall Access Paris — manifeste des assets 3D

Ce fichier dit **exactement** ce qui est dans la scène aujourd'hui, d'où ça vient, sous quelle
licence, et ce qui reste à fournir pour la version de production. Rien ici n'est présenté comme
plus abouti qu'il ne l'est.

## 1. Architecture de la scène

Tout est en **volumes 3D réels** : aucune photo n'est plaquée sur un plan.

L'ancien moteur, celui de la « photographie reprojetée » (`assets/world/`, `tools/prep_world.py`), n'est plus chargé
par le site et n'est pas copié dans `site/`. Il reste dans le dépôt comme historique.

| Couche | Source | Nature | Licence |
|---|---|---|---|
| Immeubles haussmanniens, avenue, chaussée, trottoirs, bordures, pavés, marquage, lampadaires, arbres, mobilier urbain | `src/world/paris.js` | Géométrie procédurale : façades en pierre, balcons en fer forgé, mansardes en zinc, vitrines avec intérieurs simulés | Code Hall Access |
| Tour Eiffel, ville lointaine, jardins et quais du Trocadéro, Seine, pont d'Iéna, fontaines, circulation, avions | `src/world/landmarks.js` | Géométrie procédurale stylisée. La tour est une structure en treillis, pas un scan | Code Hall Access |
| Hôtel (marquise, drapeaux unis), boutique | `src/world/places.js` | Procédural, plus mobilier GLB | Code Hall Access |
| Restaurant : terrasse sous store, et **vraie salle** derrière les baies vitrées (acajou, velours bordeaux, miroirs fumés et laiton, plafond à caissons, banquette, tables nappées aux bougies, bar en marbre noir rétroéclairé, lustres de cristal) | `src/world/places.js` | Procédural, plus lustres et vases GLB (CC0) | Code Hall Access |
| Jet d'affaires (fuselage, voilure en flèche, winglets, réacteurs arrière, empennage en T, hublots éclairés, feux clignotants), qui traverse le ciel pendant la scène Aviation | `src/world/jet.js` | Géométrie procédurale, sans marque ni immatriculation | Code Hall Access |
| « Le Cercle » : façade, portes animées, hall en marbre et chrome, lustres, socle des cartes, terrasse avec vue | `src/world/club.js` | Procédural, plus mobilier GLB | Code Hall Access |
| Cartes de membre en métal | `src/world/main.js`, fonction `cards()` | Géométrie et PBR : argent brossé, graphite, noir | Code Hall Access |
| Matériaux, ciel de l'heure bleue, reflets sur la chaussée mouillée | `src/world/materials.js` | Shaders | Code Hall Access |

Bibliothèques, toutes copiées dans `assets/js/` et sous licence MIT :
- Three.js r160
- `GLTFLoader` et `BufferGeometryUtils`
- le décodeur meshoptimizer

### Escales hors de Paris (construites dans le moteur)

Pendant trois stations, la caméra quitte l'avenue par un fondu au noir et entre dans un décor à part, avec sa propre trajectoire :

| Station | Décor | Fichier |
|---|---|---|
| La Maison, « Une seule clé » | clé Hall Access en or, d'après le logo, au-dessus de l'avenue (dans Paris) | `src/world/key.js` |
| Mobilité, « Chauffeur privé » | les quatre voitures cadrées ensemble le long du trottoir (dans Paris) | `src/world/main.js` (trajectoire) |
| Hôtels, villas & palaces | terrasse d'une villa à Mykonos au coucher du soleil : piscine à débordement, pergola, bougainvilliers, mer animée, village blanc, moulins, yacht | `src/world/mykonos.js` |
| Tables & soirées | fête dans un club : mur LED doré avec la clé, foule en silhouettes, faisceaux, boule à facettes, bouteilles à étincelles, confettis | `src/world/party.js` |
| Jets privés | grand jet d'affaires (≈ 30 m) au sol de nuit : train sorti, escalier déployé, tapis rouge, SUV, mâts d'éclairage, hangar | `src/world/tarmac.js` |

Aucune photo ni aucun modèle tiers dans ces décors : géométrie et shaders écrits pour Hall Access, aucune marque, personne d'identifiable. Outils communs (trajectoire, boîtes arrondies, bruit) : `src/world/stage.js`.

## 2. Modèles et textures en ligne

Modèles GLB (`assets/models/`) : tous en compression **meshopt**, avec des textures **WebP**.

| Fichier | Source | Licence | Poids | Emplacement |
|---|---|---|---|---|
| `armchair-01.glb` | Poly Haven ArmChair_01 | CC0 | 134 Ko | Hall du Cercle |
| `sofa-01.glb` | Poly Haven Sofa_01 | CC0 | 86 Ko | Hall du Cercle |
| `chandelier-01.glb` et `chandelier-03.glb` | Poly Haven Chandelier_01 et _03 | CC0 | 239 et 244 Ko | Hall du Cercle |
| `classicconsole-01.glb` | Poly Haven ClassicConsole_01 | CC0 | 156 Ko | Hall du Cercle |
| `marble-bust-01.glb` | Poly Haven marble_bust_01 | CC0 | 157 Ko | Hall du Cercle |
| `coffee-table-round-01.glb` | Poly Haven coffee_table_round_01 | CC0 | 78 Ko | Terrasse |
| `mid-century-lounge-chair.glb` | Poly Haven mid_century_lounge_chair | CC0 | 106 Ko | Terrasse |
| `brass-vase-01.glb` | Poly Haven brass_vase_01 | CC0 | 114 Ko | Terrasse |
| `outdoor-table-chair-set-01.glb` | Poly Haven outdoor_table_chair_set_01 | CC0 | 195 Ko | Terrasse du restaurant |
| `potted-plant-01.glb` | Poly Haven potted_plant_01, simplifié de 59 k à 10 k triangles | CC0 | 280 Ko | Hôtel, restaurant, hall |
| `potted-plant-02.glb` | Poly Haven potted_plant_02, simplifié de 57 k à 21 k triangles | CC0 | 290 Ko | Hôtel, restaurant, hall |
| `ferrari-458.glb` | Ferrari 458 Italia par vicent091036, fourni avec les exemples three.js (`examples/models/gltf/ferrari.glb`), recompressé en meshopt | **CC BY 4.0** (crédit en pied de page ; la page Sketchfab d'origine n'est plus en ligne, la licence est celle indiquée par three.js) | 2,2 Mo, 315 k triangles | Voiture principale de « Mobilité », rouge Rosso Corsa |

Crédit de `car-dev.glb` : Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, d'après un modèle
du domaine public de « Unity Fan ». Ce crédit est affiché en pied de page.

Textures (`assets/tex/`) : Poly Haven, licence CC0, en 1K et au format WebP.

| Texture | Asset Poly Haven |
|---|---|
| `road` | clean_asphalt |
| `walk` | asphalt_floor |
| `stone` | beige_wall_001 |
| `pave` | cobblestone_floor_08 |
| `terrace` | granite_tile |
| `parquet` | herringbone_parquet (non chargée) |

`build_artifact.py` ne publie que les textures que le moteur charge vraiment (liste `TEX_USED`).

## 3. Budgets et mesures

L'objectif est 60 images par seconde sur un iPhone récent et sur un MacBook, sous Safari.

| Poste | Budget | État actuel |
|---|---|---|
| Triangles par image | ≤ 350 k sur ordinateur, ≤ 200 k sur mobile | **Au-dessus du budget** : 195 k (terrasse) à 640 k (arrivée), objets dans le champ de la caméra. Les façades procédurales en représentent 160 k à 290 k, et le véhicule de développement environ 110 k. Prochaine étape : un niveau de détail simplifié pour les façades lointaines |
| Appels de dessin | ≤ 250 | La géométrie procédurale est fusionnée par blocs. L'intérieur du Cercle est masqué depuis la rue, et la rue est masquée depuis l'intérieur |
| Lumières par fragment | 12 lumières locales, plus une grille analytique de lampadaires | 185 lumières dans la scène, les plus proches sont choisies par le CPU à chaque image |
| Premier chargement | ≤ 6 Mo | Environ 5,8 Mo : JS 1,0 Mo, modèles 3,6 Mo, textures 1,2 Mo |
| Chaque véhicule de production | ≤ 150 k triangles et ≤ 4 Mo, en GLB meshopt + KTX2 | Aucun véhicule de production pour l'instant |

Le moteur règle sa résolution selon la cadence mesurée et propose trois niveaux de qualité
(`?q=high|mid|low`). Le rendu s'arrête une fois le parcours terminé.

**Limite** : la cadence n'a été mesurée qu'en rendu logiciel (SwiftShader, sans GPU). Cette
mesure ne dit rien des performances réelles. Il reste à mesurer sur iPhone et sur Safari macOS
(§6).

## 4. Voitures : ce qui manque, et pourquoi la scène n'invente rien

La demande cite :
- Urus
- McLaren
- Ferrari 296
- Cullinan
- Ghost
- G63
- Range Rover Sport SV
- 911 Turbo S
- Bentley Continental GT
- Maybach

**Il n'existe aucun modèle 3D de ces voitures qu'on puisse utiliser légalement sans l'acheter ou
sans licence.** Les modèles gratuits que l'on trouve en ligne viennent presque tous de jeux vidéo,
ou n'ont pas de droits clairs : nous ne les utilisons pas. Et quelle que soit la licence du
fichier, les marques et les designs restent protégés.

Ce que fait le site aujourd'hui :

- **Quatre voitures sont alignées** le long du trottoir pendant la scène Mobilité : une **vraie
  Ferrari 458 Italia** (CC BY 4.0) en voiture principale, puis trois voitures construites dans le
  moteur (`src/world/carkit.js`) par archétype, **sans logo ni nom de marque** : une berlinette à
  moteur central (orange), un coupé grand tourisme à calandre droite et phares ronds (vert anglais),
  un SUV coupé sportif à phares en Y (jaune). Un grand SUV de luxe à toit noir (blanc) attend devant
  l'hôtel. Ce sont des **dérivés stylisés**, pas des répliques : ils évoquent un type de voiture,
  sans reprendre un modèle déposé.
- **Urus, McLaren 720S, Bentley Continental GT, Range Rover Sport, Gulfstream G650** : des modèles
  CC BY existent sur Sketchfab (ddiaz-design pour l'Urus SE et la 720S), mais leur téléchargement
  exige un compte. Dès que les fichiers glTF sont fournis, ils prennent la place des concept-cars.
- Il n'est **jamais** présenté comme une voiture précise. Le panneau « Mobilité » parle de
  « supercars et SUV de luxe », sans nommer de modèle.
- Il porte l'inscription « KHRONOS » sur ses pneus, parce qu'il est provisoire.
- Les emplacements `hotel`, `resto`, `cercle-a` et `cercle-b` restent **vides** (`src: null`)
  tant que les vrais fichiers ne sont pas fournis.

### Emplacements prévus

Définis dans `VEHICLE_SLOTS`, fichier `src/world/main.js`.

| Emplacement | Position | Pourquoi ici | Suggestion, **seulement si Hall Access la propose vraiment** |
|---|---|---|---|
| `hero` | Avenue, à l'arrivée (x −6,75 ; z −78) | Premier plan de « Mobilité », cadrage trois-quarts avant | Lamborghini Urus ou Rolls-Royce Cullinan |
| `hotel` | Devant la marquise de l'hôtel (z ≈ −162) | Voiture de transfert qui attend un client | Mercedes-Maybach S ou Rolls-Royce Ghost |
| `resto` | Le long de la terrasse du restaurant (z ≈ −272) | Arrivée d'un dîner | Bentley Continental GT ou Porsche 911 Turbo S |
| `cercle-a` et `cercle-b` | Cour devant le Cercle (z ≈ −461) | Parc des membres | Ferrari 296, McLaren, G63 ou Range Rover Sport SV |

**Pour brancher une voiture** : renseigner `src` dans `VEHICLE_SLOTS` et retirer `dev: true`.
Le moteur s'occupe du reste :
- chargement
- carte d'environnement
- ombre de contact
- éclairage par les lumières proches

### Spécification d'un modèle de production

- **Format** : glTF 2.0 binaire (`.glb`).
  - Unités en mètres, axe Y vers le haut.
  - Avant du véhicule vers −Z.
  - Origine au sol, au centre de l'empattement.
- **Géométrie** :
  - 80 à 150 k triangles.
  - Habitacle visible à travers les vitres.
  - Jantes et étriers modélisés.
  - Vitres en maillage séparé.
- **Matériaux** :
  - PBR metallic-roughness.
  - Peinture avec `KHR_materials_clearcoat`.
  - Chromes, caoutchouc et cuir sur des matériaux séparés.
- **Textures** : 2K au maximum, en KTX2 (UASTC pour les normales, ETC1S pour le reste).
- **Compression** :

  ```bash
  gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress ktx2
  ```

- **Licence** : un achat commercial (par exemple Hum3D, Squir ou TurboSquid) dont la licence
  autorise **l'usage dans un site web interactif et commercial**.
  - Beaucoup de licences « éditoriales » interdisent l'usage publicitaire : à vérifier modèle par
    modèle.
  - Conserver la facture et le texte de licence hors de `site/`.
- **Marques** : ne montrer une voiture que si le service la propose réellement, et garder la
  mention « Visuels non contractuels ».

## 5. Développement et production

| Élément | Aujourd'hui (développement) | Production |
|---|---|---|
| Voitures | 1 concept-car CC BY, 4 emplacements vides | 3 à 5 modèles licenciés (§4) |
| Façades | Procédurales : relief, balcons, fenêtres éclairées, vitrines | Peuvent rester. En option : façades photogrammétriques licenciées pour l'avenue d'arrivée |
| Tour Eiffel | Treillis procédural stylisé, lumière dorée | En option : modèle licencié. L'illumination nocturne de la tour est protégée, donc pas de photo de nuit sans accord de la SETE |
| Textures | WebP 1K | KTX2 2K pour la pierre et la chaussée |
| Ciel | Shader de l'heure bleue | Peut rester |

### Prompts de référence

Ces prompts servent aux visuels générés (affiches, réseaux sociaux). Ils ne remplacent **jamais**
un modèle 3D.

- « Heure bleue, avenue Kléber, Paris, chaussée mouillée, réverbères chauds, façades
  haussmanniennes éclairées, tour Eiffel au loin, objectif 35 mm, hauteur d'œil, photoréaliste,
  sans logo ni enseigne. »
- « Hall en marbre noir et blanc, moulures argentées, lustre en cristal, portes en laque noire
  ouvertes sur une terrasse face à la tour Eiffel, lumière du soir, photoréaliste. »

## 6. Reste à faire avant le lancement

1. **Voitures** : acheter et intégrer les modèles licenciés (§4), puis retirer `car-dev.glb` et
   son crédit.
2. **Performances** : mesurer la cadence réelle et ajuster les niveaux de qualité sur :
   - iPhone 13 ou plus récent, sous Safari
   - MacBook Air M1 ou M2, sous Safari
3. **Textures** : passer la pierre et la chaussée en KTX2 2K.
4. **Photos du client** : confirmer les droits des quatre photos (hôtel, bar, escalier, toit),
   utilisées seulement dans la vue classique (`assets/img/`).
