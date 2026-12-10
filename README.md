# Hall Access Paris — site

Un seul plan-séquence : le défilement fait avancer une caméra dans un Paris continu, du
Trocadéro jusqu'au toit-terrasse, en passant par l'Urus, l'hôtel, le bar, l'aviation, puis
l'immeuble des membres, dont les portes s'ouvrent sur l'escalier en marbre et les cartes de
membre en métal. L'interface (panneaux en verre, repères) est ancrée dans le monde.

## Fichiers sources
- `index.html` — tout le contenu texte (indexable, lisible sans JavaScript ni WebGL).
- `styles.css` — vue classique (base) + couche monde (`html.w3d`).
- `main.js` — langues FR/EN, liens WhatsApp, panneaux ancrés, navigation, dialogues,
  formulaire, bascule vue classique.
- `world.js` — moteur 3D (module) : scène, courbe de caméra, reflets, portes, portail, cartes.
- `assets/js/three.module.min.js` — Three.js r160 (licence MIT).
- `assets/world/` — textures du monde, produites par `tools/prep_world.py`.
- `ASSETS.md` — état actuel des visuels, droits, et pipeline de production photoréaliste.

## Générer le site
```bash
python3 tools/prep_world.py   # seulement si une photo du monde a changé
python3 build_artifact.py
```
Produit :
- `site/` — version à mettre en ligne (Netlify, GitHub Pages).
- `dist/hall-access.html` — page unique pour le lien Claude (Three.js depuis jsDelivr).

## Mettre à jour hallaccessparis.com (Netlify)
Glisser le dossier `site/` (ou `hall-access-site.zip`) dans **Deploys → Drop new files**.

## Comportement
- Défilement natif : jamais de capture de la molette, entièrement réversible ; liens directs
  (`#arrivee`, `#maison`, `#mobilite`, `#abonnements`, `#contact`).
- Rendu à la demande, résolution adaptative selon la cadence mesurée, trois niveaux de qualité
  (`?q=high|mid|low` pour forcer) ; reflets désactivés en niveau « low ».
- Vue classique automatique si : mouvement réduit demandé, pas de WebGL, pas de modules ES,
  chargement > 20 s, ou choix de l'utilisateur (bouton « Vue classique », mémorisé).
- Clavier : chaque bouton d'un panneau amène la caméra à sa station quand il reçoit le focus.
- Formulaire : prépare un message WhatsApp (aucune donnée envoyée à un serveur).

## À compléter
- Droits des quatre photos fournies (hôtel, bar, escalier, toit) — voir `ASSETS.md`.
- Nombre de séances de coach sportif (abonnement Premium).
- Mentions légales complètes : raison sociale, SIRET, adresse, directeur de publication.
- Liste des marques de la bande « Sur demande » : ne garder que celles réellement proposées.
