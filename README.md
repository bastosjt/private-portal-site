# Our Space

Application web privée à deux. Idées, lieux et envies communes, synchronisés en temps réel, avec carte interactive.

**Version** `2.8.2` · SPA JavaScript, Firebase, MapLibre · GitHub Pages

## Fonctionnalités

- Connexion Firebase, accès limité aux deux comptes
- Activités, restaurants, films & séries, voyages, wishlist, décorations
- Listes, filtres, vue liste ou grille, fiches détail
- Carte interactive, mode voyage, déplacement des pins
- Accueil : jours ensemble, countdown, suggestions
- Thèmes glass par personne
- Recherche de lieux, import de liens, photos wishlist et décorations
- Profil, réglages, suivi des APIs

## Architecture

`index.html` est l’entrée unique. La navigation passe par le hash (`#accueil`, `#carte`, …).

| Dossier | Rôle |
| --- | --- |
| `assets/js/app.js` | Démarrage et session |
| `assets/js/config.js` | Catégories, champs, version |
| `assets/js/pages/` | Écrans |
| `assets/js/ui/` | Modales et chrome |
| `assets/js/lib/` | Utilitaires |
| `assets/js/firebase/` | Auth et données |

Collections Firestore : `activities`, `restaurants`, `movies`, `travels`, `wishlist`, `decorations`.

Les clés TMDB, Google Places et Exabase ne sont plus publiées dans le JavaScript du site. Après connexion, l’app les lit dans Firestore (`space/apiKeys`). Ce document doit rester lisible uniquement par les deux comptes autorisés.

Avant le prochain déploiement GitHub Pages :
1. Vérifier que les règles Firestore n’autorisent lecture/écriture qu’aux deux UID du couple. `space/apiKeys` suit alors la même protection que le reste des données.
2. Se connecter une fois en local pour enregistrer les clés dans `space/apiKeys` si le document est encore vide.
3. Déployer seulement ensuite, puis faire tourner les clés déjà exposées et restreindre la clé Google Places aux domaines du site.

## Lancer en local

1. Copier `assets/js/firebase/config.example.js` vers `assets/js/firebase/config.js`.
2. Copier les fichiers `*.example.js` de `assets/js/lib/` vers `tmdb-config.js`, `google-places-config.js` et `exabase-config.js`, puis renseigner les clés si besoin.
3. Servir le dossier, par exemple :

```bash
python3 -m http.server 8080
```

## Versions

### 2.8.2

- Splash fixe au démarrage, sans laisser voir l’écran suivant
- Le splash se termine quand l’accueil est prêt, animation de fin comprise
- Démarrage et changements de page plus rapides
- Squelette de la carte d’accueil à la même taille que la carte chargée
- iPhone, app installée : nav et modales jusqu’au bord bas de l’écran

<details>
<summary>Versions précédentes</summary>

### 2.8.1

- Chargement plus léger : styles différés, pages préchargées, carte préchauffée
- Arrivée des pages en fondu, fond déjà visible pendant le splash
- Décorations : une seule liste commune
- Voyages : Liste / Carte au-dessus des destinations, carte avec le chargement de la carte interactive
- Téléphone : barre du bas collée au bord de l’écran
- Modales du bas : fond continu jusqu’en bas de l’écran

### 2.8.0

- Nouvelle DA glass sur l’accueil, les listes, les fiches, les filtres et le splash
- Catégorie Décorations
- Countdown de retrouvailles
- Filtres rapides et transitions de listes
- Point de localisation carte modernisé

### 2.7.2
- Wishlist : panneau partenaire vide au chargement
- Mode voyage : chip de focus et animation
- Association voyage automatique à moins de 1 km

### 2.7.0
- Wishlist manuelle, photo, bascule Moi / Partenaire
- TMDB pour les films, import de liens Maps
- Vues liste / grille et liste / carte
- Consommation API dans les réglages

### 2.6.0
- Google Places, suggestions de type, brouillons
- Formulaire d’ajout en sheet mobile
- Dates d’activité

### 2.5.x
- Thèmes liquid glass, thème par utilisateur
- Connexion toujours navy

### 2.4.x
- Page Profil et réglages en sous-écrans
- Tags, recherche carte, animations de pins

### 2.3.x
- Mode voyage, transitions de page, splash avec progression

### 2.2.0
- Nouvelles icônes, pins déplaçables, brouillons

### 2.1.x
- Bottom navigation et page Explorer

### 2.0.x
- Ligne v2, cache Firestore, correctifs carte

### 1.x
- Fondations : auth, listes, carte, splash, paramètres

</details>
