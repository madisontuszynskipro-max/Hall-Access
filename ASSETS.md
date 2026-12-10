# Hall Access Paris — monde 3D : état actuel et pipeline de production

Le site est un **monde unique** rendu en WebGL (Three.js) dans un canevas persistant. Le
défilement pilote une caméra le long d'une courbe Catmull-Rom : Trocadéro → avenue
haussmannienne → Urus → hôtel → bar → vitrine aviation → immeuble des membres → portes →
escalier en marbre → cartes de membre en métal → toit-terrasse face à la tour Eiffel.
Aucun fondu, aucune coupe : tout ce qui est vu existe en même temps dans la même scène.

## 1. Ce qui est en ligne aujourd'hui : photographie reprojetée en profondeur

Nous n'avons pas (encore) de scan 3D de Paris ni de modèle 3D licencié de l'Urus. Plutôt que
de remplacer ces éléments par des immeubles en cubes ou une voiture de jeu vidéo, le moteur
utilise de **vraies photographies** :

1. Pour chaque photo, une carte de profondeur est estimée (Depth Anything V2 small, ONNX).
2. `tools/prep_world.py` empaquette la couleur (`assets/world/<nom>.webp`) et une texture de
   données (`<nom>-d.webp`, sans perte : R = profondeur, G = masque, B = forme des portes ou du
   portail).
3. `world.js` replace chaque photo dans le monde depuis la position de l'appareil qui l'a
   prise, en relief (maillage déformé par la profondeur). Quand la caméra passe par ce point de
   vue, l'image est exacte ; ailleurs, elle donne une vraie parallaxe.

C'est une **prévisualisation fonctionnelle** : la caméra, le rythme, l'interface ancrée dans
l'espace, les reflets du pavé mouillé, les portes qui s'ouvrent, les cartes en métal et le
portail vers le toit sont réels et définitifs. Les limites visibles sont celles de la photo
reprojetée : silhouettes parfois dentelées sur les façades lointaines, pas de vue « derrière »
les objets, éclairage figé dans chaque photo.

| Élément du monde | Texture | Source | Droits |
|---|---|---|---|
| Tour Eiffel (fond) | `eiffel` | `ch1-trocadero.jpg`, Unsplash | Licence Unsplash |
| Façades de l'avenue | `f-a`, `f-b`, `f-c` | Unsplash (photos 1684025295349, 1776625724343, 1682448707624) | Licence Unsplash. `f-a` montre une petite enseigne « PAUL » : à flouter ou remplacer avant campagne. |
| Lamborghini Urus | `urus` | `ch2-urus-a.jpg`, Unsplash | Licence Unsplash ; marque et modèle appartiennent à Lamborghini (usage illustratif, « visuels non contractuels »). |
| Hôtel (façade de nuit) | `hotel` | Photo fournie par le client (`w-hotel.jpg`) | **À confirmer** |
| Bar | `bar` | Photo fournie par le client (`w-bar.jpg`) | **À confirmer** |
| Escalier en marbre | `stair` | Photo fournie par le client (`w-staircase.jpg`) | **À confirmer** |
| Toit-terrasse | `rooftop` | Photo fournie par le client (`w-rooftop.jpg`) | **À confirmer** |
| Vitrine aviation | `jet` | `svc-jet.jpg` | Licence Unsplash |
| Immeuble des membres | `member` | `ch4-haussmann.jpg`, Unsplash | Licence Unsplash |
| Cartes de membre | générées dans `world.js` | Logo Hall Access | Hall Access |

**Important.** Les quatre photos fournies (façade d'hôtel de nuit, toit-terrasse, escalier,
bar) ressemblent à des photos officielles d'établissements existants (par exemple le Saint
James Paris). Avant la mise en ligne publique, il faut **l'accord écrit de l'établissement ou
du photographe**, ou les remplacer par des prises de vue Hall Access. Le moteur ne dépend
d'aucune de ces images en particulier : on remplace le fichier, on relance
`tools/prep_world.py`, et le monde se met à jour.

## 2. Pipeline de production pour la version photoréaliste finale

Le moteur reste le même. Ce qui change, c'est la matière première.

### A. Rues et façades : capture en Gaussian Splatting (recommandé)
- **Captation** : en heure bleue, une nuit sans pluie, puis arrosage léger de la chaussée pour
  les reflets. Avenue de 300 à 400 m (type avenue Montaigne ou George-V), Trocadéro, façade de
  l'immeuble des membres. Autorisation de tournage de la Mission cinéma de la Ville de Paris.
- **Matériel** : appareil plein format en 4K 10 bits (ou drone en zone autorisée pour les
  plans hauts), 24 mm, obturation 1/100, ISO ≤ 3200, deux passages par trottoir et un au centre.
- **Traitement** : COLMAP ou RealityCapture (poses) → entraînement 3D Gaussian Splatting
  (gsplat / Postshot) → nettoyage → compression **SPZ** ou `.ksplat`, découpée en tuiles de
  50 m pour le streaming.
- **Budget web** : ≤ 6 Mo par tuile, ≤ 1,5 M de splats visibles sur iPhone (niveau « mid »).
- **Intégration** : un rendu de splats (`@mkkellogg/gaussian-splats-3d` ou `spark`) remplace les
  fonctions `facade()` / `wall()` de `world.js` ; la courbe de caméra, les ancres et l'interface
  ne bougent pas.

Variante sans tournage : **survol pré-calculé en images de synthèse** (Unreal Engine 5 + kit
Paris haussmannien sous licence), exporté en séquence d'images clés pilotée par le défilement.
Plus lourd (20 à 40 Mo) et sans interactivité de la caméra, mais d'un rendu irréprochable.

### B. Lamborghini Urus
- Modèle 3D **sous licence commerciale** (TurboSquid / CGTrader « Urus » game-ready, ou modèle
  fourni par un partenaire concessionnaire) : 80 à 150 k triangles, intérieur simplifié.
- Export **glTF 2.0 / GLB**, géométrie **meshopt**, textures **KTX2 (Basis UASTC)**,
  matériaux PBR : peinture noire métallisée avec vernis (clearcoat), verre, jantes, étriers.
- Budget : ≤ 4 Mo. Charger avec `GLTFLoader` + `KTX2Loader` + `MeshoptDecoder` à la place du
  diorama `urus`. L'éclairage d'environnement de la rue (PMREM) donne les reflets des façades.
- Mention conservée : « Véhicules proposés selon disponibilité. Visuels non contractuels. »

### C. Intérieurs (hôtel, bar, hall des membres, escalier, toit)
- Scan sur place, avec autorisation : **Matterport Pro3** ou Polycam/Luma en mode splat, puis
  même chaîne que A. À défaut, photos sphériques HDR (360°) pour l'éclairage + photos à
  plat depuis les points de vue exacts de la caméra (le moteur actuel les accepte telles
  quelles).
- Points de vue à respecter (coordonnées dans `world.js`, objet `VIEWS`) : un plan par
  station, appareil à 1,6 m sauf plan grue de l'hôtel (6 m).

### D. Cartes de membre
Déjà générées en 3D (biseau, métal brossé, gravure). Pour la version finale : fournir les
fichiers vectoriels des trois cartes réelles (recto) en SVG ; ils remplacent la texture
dessinée au canevas dans `cards()`.

### E. Son (optionnel)
Ambiance originale (pluie fine, rumeur de la ville, intérieur feutré), coupée par défaut, avec
un bouton « Son » ; jamais de lecture automatique.

## 3. Mettre à jour une texture du monde aujourd'hui

1. Déposer la nouvelle photo dans `assets/img/` (même cadrage que l'ancienne).
2. Calculer sa profondeur (Depth Anything V2, sortie PNG 16 bits `assets/img/d-<nom>.png`).
3. `python3 tools/prep_world.py` puis `python3 build_artifact.py`.
