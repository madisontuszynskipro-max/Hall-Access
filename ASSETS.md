# Hall Access Paris — pipeline des visuels cinématiques

Ce document décrit les visuels actuellement utilisés, puis ceux à produire pour atteindre la
qualité « campagne cinéma » visée par le brief. Le moteur du site (`main.js`) est déjà prêt à
les recevoir : il suffit de remplacer les fichiers, sans toucher au code de mise en page.

## 1. Ce qui est en ligne aujourd'hui

| Chapitre | Fichier | Source | Remarque |
|---|---|---|---|
| I — Arrivée | `assets/img/ch1-trocadero.jpg` | Unsplash (Vinicius Brasil) | Tour Eiffel à la tombée du jour. Pas exactement depuis le Trocadéro. |
| II — Mobilité | `ch2-urus-a.jpg`, `ch2-urus-b.jpg`, `ch2-urus-c.jpg` | Unsplash (Samuel Hagger, Anes Hamzic, Chris Kursikowski) | Urus noire, trois photographes différents : la cohérence de lumière n'est pas parfaite. |
| III — Collection | `svc-*.jpg` | Hall Access (table, montre, flotte) + Unsplash | Photos fixes, travelling horizontal + parallaxe. |
| IV — Abonnements | `ch4-haussmann.jpg` | Unsplash (Muha Ajjan) | Portes d'un immeuble classique parisien. |
| V — Invitation | `ch6-night.jpg` | Unsplash (Anna Hunko) | Tour Eiffel illuminée la nuit. |

Les photos Unsplash sont sous licence Unsplash (usage commercial autorisé, sans attribution
obligatoire). Vérifier la page de chaque photo avant une campagne publicitaire.
La photo de montre porte la marque Rolex : à remplacer par une photo Hall Access si elle
provient du site de la marque.

**Comment le moteur utilise ces images.** Chaque plan est une image plein cadre. Le défilement
pilote un mouvement de caméra (`data-cam` : zoom et déplacement, interpolés en douceur), des
fondus entre plans (`data-show`) et l'apparition du texte. Le rendu reste en 2D accélérée par le
GPU (transformations CSS), ce qui garantit 60 images/s même sur mobile.

## 2. Pourquoi pas une ville en 3D temps réel

Une ville photoréaliste en WebGL demande des modèles 3D licenciés (Paris, Lamborghini Urus)
que l'entreprise ne possède pas. Une géométrie simplifiée ferait « jeu vidéo », ce que le brief
exclut. La voie retenue est hybride : photographie et vidéo pré-rendues, pilotées par le
défilement. C'est aussi la voie la plus performante sur iPhone.

## 3. Visuels à produire (priorité décroissante)

Règles communes à toutes les scènes :
- Même heure dans tout le récit : fin d'après-midi → heure bleue → nuit (chapitres I → V).
- Caméra stabilisée à hauteur d'homme (1,60 m) sauf mention contraire ; focale équivalente 35 mm ;
  mouvements lents (dolly, travelling), jamais de rotation brusque.
- Étalonnage commun : noirs profonds, hautes lumières platine, pointe de champagne dans
  l'éclairage public. Pas d'or saturé, pas de néon.
- Livrer chaque scène en 16:9 (bureau) **et** 9:16 (mobile), composées séparément.
- Vidéos destinées au défilement : encoder **toutes les images en images clés** pour que la
  lecture image par image soit fluide :
  `ffmpeg -i in.mov -c:v libx264 -preset slow -crf 23 -g 1 -pix_fmt yuv420p -an -movflags +faststart out.mp4`
  (et une version WebM VP9 `-c:v libvpx-vp9 -b:v 0 -crf 34 -g 1`).
- Budgets : image fixe 16:9 ≤ 350 Ko en AVIF 2200 px ; vidéo de défilement ≤ 4 Mo en 1080p,
  ≤ 2,5 Mo en version mobile 720 × 1280.

### S1 — Arrivée au Trocadéro (priorité 1, chargée en premier)
- **Rôle** : ouverture du site, première impression.
- **Caméra** : sur l'esplanade du Trocadéro, axe de la tour Eiffel, léger dolly avant de 3 m sur 6 s.
- **Lumière** : heure bleue, ciel dégradé bleu nuit → ambre, tour illuminée, réverbères allumés.
- **Formats** : image fixe AVIF/WebP 2200 px (affiche) + vidéo de défilement 6 s, 24 i/s.
- **Prompt** :
  > Cinematic wide shot from the esplanade of Place du Trocadéro in Paris at blue hour, the Eiffel Tower illuminated in warm platinum light across the Seine, symmetrical composition, limestone Palais de Chaillot balustrades in the foreground, wet stone reflecting street lamps, a few elegant silhouettes, gentle haze, stabilized dolly forward, 35mm lens, shallow atmospheric depth, photorealistic, luxury automotive campaign grade, no text, no logos.

### S2 — Lamborghini Urus sur une avenue parisienne (priorité 1)
- **Rôle** : chapitre Mobilité ; la voiture devient le sujet.
- **Caméra** : avenue haussmannienne (type avenue Montaigne), voiture garée le long du trottoir ;
  orbite lente de 70° autour de l'avant-trois-quarts, puis rapprochement sur la jante. 8 s.
- **Lumière** : fin d'après-midi rasante, reflets des façades dans la carrosserie noire.
- **Cohérence** : Urus noir mat (ou graphite), jantes noires, étriers rouges ; mêmes détails dans
  tous les plans.
- **Prompt** :
  > A black matte Lamborghini Urus parked on an elegant Haussmannian avenue in Paris in late afternoon light, limestone facades and wrought-iron balconies reflected in the bodywork and windows, slow cinematic orbit around the front three-quarter view ending on a close-up of the black wheel and red brake caliper, 35mm then 85mm lens, controlled depth of field, realistic automotive materials, luxury car commercial look, no people, no license plate text, no logos other than the car's own badge.
- **Mention à conserver** : « Véhicules proposés selon disponibilité. Visuels non contractuels. »

### S3 — Entrée haussmannienne (priorité 2)
- **Rôle** : chapitre Abonnements, sentiment de club privé.
- **Caméra** : dolly avant lent vers une double porte cochère en bois sculpté, qui s'entrouvre
  sur une cour éclairée. 6 s.
- **Prompt** :
  > Slow cinematic dolly toward a grand carved wooden double door of a Haussmannian building in Paris at dusk, the door slightly ajar revealing a softly lit private courtyard, limestone facade, brass details, quiet and intimate atmosphere, warm interior light against cool blue exterior, 35mm lens, photorealistic, no people, no text.

### S4 — Panorama final de nuit (priorité 2)
- **Rôle** : invitation finale.
- **Caméra** : depuis un toit-terrasse privé (rive gauche), légère montée verticale révélant la
  tour illuminée au loin. 6 s.
- **Prompt** :
  > Elevated cinematic view from a private Parisian rooftop terrace at night, the illuminated Eiffel Tower in the distance, zinc rooftops and chimneys in the foreground, soft city glow, a single lounge chair and a glass on a low table in the foreground, slow vertical crane-up revealing the skyline, 35mm lens, photorealistic, luxurious and intimate, no text.

### S5 — Pièces de la collection (priorité 3)
Une image fixe 16:9 + 9:16 par service, même étalonnage :
1. **Tables & soirées** — table dressée sur une terrasse avec vue sur la tour Eiffel (photo Hall Access actuelle, à décliner en 9:16).
2. **Adresses d'exception** — salon d'un appartement haussmannien, parquet Versailles, vue sur les toits.
3. **Jets privés** — cabine d'un jet privé, cuir crème, hublot sur un coucher de soleil.
4. **Pièces rares** — vitrine d'une boutique de joaillerie place Vendôme, sans marque visible.
5. **Chauffeur privé** — photo Hall Access actuelle (flotte devant la tour Eiffel).

Gabarit de prompt :
> Editorial luxury photograph of [SCENE] in Paris, late afternoon light, limestone and brushed metal tones, restrained palette of black, graphite, platinum and porcelain with a hint of champagne light, 35mm lens, shallow depth of field, photorealistic, no text, no visible brand logos.

### Option — cartes de profondeur (parallaxe 2,5D)
Pour un effet de profondeur supplémentaire, fournir pour chaque image fixe une carte de
profondeur en niveaux de gris (même cadrage, PNG 8 bits, 1024 px). Elle peut alimenter un
petit shader WebGL de parallaxe en amélioration progressive (non activé aujourd'hui).

## 4. Intégrer une vidéo dans le moteur

Remplacer, dans `index.html`, l'image d'un plan par :

```html
<video class="plate__img" data-scrub muted playsinline preload="auto"
       poster="assets/img/ch1-trocadero.jpg" style="--fx:50%;--fy:50%">
  <source src="assets/video/ch1-trocadero.webm" type="video/webm">
  <source src="assets/video/ch1-trocadero.mp4" type="video/mp4">
</video>
```

Le moteur avance la vidéo selon la progression du chapitre (`data-scrub`), dans les deux sens.
Garder l'attribut `data-cam` si l'on veut ajouter un léger zoom par-dessus.

## 5. Son (optionnel, non activé)

Aucune piste sonore n'est livrée : il faut une ambiance originale ou sous licence. Si une piste
est fournie, l'ajouter coupée par défaut, avec un bouton « Son » dans la barre du haut, et sans
lecture automatique.
