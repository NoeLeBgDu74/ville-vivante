# DORIFUTO

Jeu web 3D (three.js) : balade-toi en voiture dans une petite ville où **chaque conducteur et chaque piéton connaît la carte** et évite les obstacles, les autres et toi.

**Jouer : https://noelebgdu74.github.io/ville-vivante/** — en local : `node serve.js` puis http://localhost:8310

![Une camionnette contourne un canapé posé par le joueur](docs/vision-pnj.jpg)
![Le centre-ville la nuit](docs/nuit.jpg)
![Vue intérieure : compteur, GPS et rétroviseur en direct](docs/interieur.jpg)

## Comment les PNJ réfléchissent
- Touche **I** : pose un objet sur la route ; tout le monde l'apprend aussitôt et le contourne chacun son tour.
- `js/map.js` est la carte partagée : rues, voies, carrefours, passages piétons, trottoirs, bâtiments, mobilier, voitures garées, chantiers.
- `js/traffic.js` : distance de freinage, réservation des carrefours, priorité à droite, feux, alternat devant un obstacle, déport par la gauche quand la voie d'en face est libre, écart si tu arrives en face.
- `js/peds.js` : trottoirs, contournement du mobilier et des autres, traversée seulement quand c'est sûr, esquive de ta voiture.
- Rétrécissements : chacun son tour, et on ne s'engage pas si on ne peut pas ressortir.
- Parking : des voitures se garent (clignotant, manœuvre, le conducteur descend) et d'autres quittent leur place.
- Ambulance avec sirène : le trafic se range et lui laisse le carrefour.
- Touche **V** en jeu : affiche le trajet prévu et la raison de chaque geste.

## La ville vit
- Les habitants ont un prénom, une maison, un travail et une journée. À pied, on peut leur parler.
- Un conducteur percuté descend, râle, réclame un constat ou te poursuit ; si c'est lui qui a tort, il s'excuse.
- Certains conduisent vite et perdent parfois l'arrière : ils rattrapent, ou ils finissent dans le décor. La police, l'ambulance et la dépanneuse arrivent alors par la route.
- Aucun chantier n'apparaît tout seul : une camionnette arrive, deux ouvriers posent panneau, cônes et barrière un par un, travaillent, puis remballent.
- Portières qui s'ouvrent (en élytre sur la SVJ), vitres, moteurs qui vrombissent au feu rouge, un son par modèle.
- Un relais Groq choisit certaines réactions et paroles ; sans lui, le jeu décide seul.

## Vue intérieure
Dans la M4, le compteur, le GPS et le rétroviseur fonctionnent vraiment.

## Commandes
ZQSD / flèches conduire · Espace frein à main · C caméra · souris regarder · B regarder derrière · V vision des PNJ · M plan et GPS · O pilote automatique (suit le GPS s'il y a une destination) · T mode taxi · G changer de véhicule (voitures, sportives et motos) · J sortir ou monter · U vitre · L parler · Maj cabrer à moto · N heure · P pluie · X appeler une équipe de chantier · I poser un objet (ou le ramasser) · F suivre un habitant · A / E clignotants · H klaxon · K couleur · R remettre sur la route · Échap pause. Manette et tactile pris en charge.

## Règles
Permis à 12 points : radars (points bleus du plan), feux rouges, trottoirs, gros chocs et piétons coûtent des points ; 1 km sans faute en rend un.

## Tests sans affichage
`node tools/t2.mjs <voitures> <piétons> <secondes> <graine> [park|amb|obs]` compte tous les chocs ; `node tools/t3.mjs phys` contrôle la conduite.

## Crédits des modèles 3D (Sketchfab, allégés et recolorés)
| Modèle | Auteur | Licence |
|---|---|---|
| Peugeot 206 | Car2022 | CC BY 4.0 |
| Lowpoly Peugeot 306 Maxi | anxietybot | CC BY 4.0 |
| Renault Twingo | GraveDiggerMonsterTruck | CC BY 4.0 |
| Renault Megane Sedan | Mona x Supercars | CC BY 4.0 |
| Renault scenic 411 | 1-3D.com | CC BY-SA 4.0 |
| 1999 Citroën Xsara Picasso | tonielpro520 | CC BY 4.0 |
| fiat uno Turbo ie 1995 | subishi | CC BY 4.0 |
| Toyota Corolla (KE80) | remtromol | CC BY 4.0 |
| Volkswagen Transporter T1 | Render at Night | CC BY 4.0 |
| Kia Soul 2023 | slowpoly | CC BY 4.0 |
| Mercedes-Benz Sprinter | Savelliy 07 | CC BY 4.0 |
| BMW m4 CSL 2023 | Black Snow | CC BY 4.0 |

Liens d'origine dans les métadonnées `asset.extras` de chaque GLB. Son moteur : FiExhaust, « BMW M4 CSL engine and exhaust sound », Wikimedia Commons, CC BY 3.0 (découpé en boucles). Ciels et textures : Poly Haven (CC0). Personnages : Quaternius (CC0). Projet de fan sans lien avec les marques.

## Motos (CC BY 4.0, allégées et modifiées)
- [Suzuki GSXR 750](https://sketchfab.com/3d-models/suzuki-gsxr-750-3e05cd872ef0458ca3d6b0770bb03622) par Silyboy
- [suzuki gsx 750 Bike 3D model](https://sketchfab.com/3d-models/suzuki-gsx-750-bike-3d-model-23a81cec59b24849bcc96027fd2871a7) par nouter2077
- [(FREE) Honda CRF 450](https://sketchfab.com/3d-models/free-honda-crf-450-c80f0e732e844580af412958c9d67315) par Jacobdesigns (phare, feu et clignotants ajoutés)

## Voitures de sport du trafic (CC BY 4.0, allégées)
- [2017 Mclaren 720s](https://sketchfab.com/3d-models/f7bece69400f4640a4a3be746b44998b) par _shobh19
- [Lamborghini Aventador SVJ SDC (FREE)](https://sketchfab.com/3d-models/none-784e4656aca649cca55d6b18740a19b2) par SDC PERFORMANCE
- [Porsche 911 GT3](https://sketchfab.com/3d-models/none-78d5c47ab2554c2592b7e499179a0792) par ChevroletSS
