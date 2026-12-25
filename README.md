# Blokko — puzzle de blocs mobile (V1)

Place les pièces sur la grille, complète des lignes ou des colonnes pour les effacer, enchaîne les combos.
La partie s'arrête quand aucune des pièces proposées ne rentre.

C'est une **application web installable (PWA)**. Sur téléphone, elle s'ouvre en plein écran comme une app native et fonctionne hors ligne.

## Lancer le jeu

```bash
cd ~/blockblast && python3 -m http.server 8080 --bind 0.0.0.0
```

- **Sur l'ordinateur :** http://localhost:8080
- **Sur le téléphone** (même Wi-Fi) : `http://<IP-du-Mac>:8080`, par ex. http://192.168.1.20:8080
  - iPhone (Safari) : Partager → **Sur l'écran d'accueil**
  - Android (Chrome) : menu ⋮ → **Installer l'application**

## App Android (APK)

L'APK est généré à la racine du projet : **`Blokko.apk`**.

### Installer l'APK sur un téléphone Android avec un câble

1. Branche le téléphone au Mac en USB. Sur le téléphone, choisis **Transfert de fichiers** dans la notification USB.
2. Copie `Blokko.apk` dans le dossier *Download* du téléphone. Sur Mac, il faut l'app gratuite *Android File Transfer* ou *OpenMTP*.
3. Sur le téléphone, ouvre l'app **Fichiers**, puis *Téléchargements*, et touche `Blokko.apk`.
4. Android demande d'**autoriser l'installation depuis cette source** : accepte pour l'app Fichiers.
5. **Installer**. Si Play Protect affiche « App inconnue », touche *Plus de détails → Installer quand même*. C'est normal pour une app qui ne vient pas du Play Store.

Avec le débogage USB activé, une seule commande suffit :

```bash
~/Library/Android/sdk/platform-tools/adb install -r Blokko.apk
```

### Recompiler l'APK après une modification

```bash
cd ~/blockblast && source ~/.nvm/nvm.sh && nvm use 20 && npm run apk
```

`npm run apk` copie le jeu dans `www/`, le synchronise dans le projet Android (`android/`) puis compile `Blokko.apk`. Il faut Node 20 ou plus et Android Studio installé (son Java et son SDK sont utilisés automatiquement).

- **Changer l'icône ou l'écran de démarrage :** modifier les couleurs dans `scripts/android_assets.py`, puis lancer `python3 scripts/android_assets.py`.
- **Changer le nom ou l'identifiant de l'app :** `capacitor.config.json` (`appName`, `appId`). Pour le nom affiché sous l'icône : `android/app/src/main/res/values/strings.xml`.
- **Version :** `versionCode` et `versionName` dans `android/app/build.gradle`. Augmente `versionCode` à chaque nouvel APK pour pouvoir installer par-dessus l'ancien.

> Cet APK est signé avec une clé de *debug* : parfait pour le partager à la main, mais pas pour le Play Store, qui demande une clé de publication.

## Fonctionnalités V1

- Grille 8×8 (9×9 et 10×10 dans les réglages), 3 pièces par tour, glisser-déposer tactile avec la pièce décalée au-dessus du doigt
- Aperçu de l'emplacement et surbrillance des lignes qui vont sauter
- Score : cases posées + lignes, bonus multi-lignes, combos qui se cumulent, bonus « grille nette »
- **Lots toujours faisables** : un solveur vérifie qu'il existe un ordre et des positions qui permettent de poser les 3 pièces, en comptant les lignes effacées entre deux poses. La solution peut être difficile, mais elle existe toujours. Si aucun tirage aléatoire ne convient, le jeu en construit un.
- **Tours de défi** : tous les 20 tours (1 tour = 1 lot de 3 pièces), le jeu propose un lot de grosses pièces difficiles à placer, avec des formes réservées au défi (croix, U, diagonale, escalier, grand L). Le jeu compare 40 tirages et garde le lot faisable qui a le moins de solutions. +150 points si on pose les 3. Un compteur sous le score indique « Défi dans N ».
- **Niveaux de difficulté** : chaque défi réussi fait monter d'un niveau, sur 8 niveaux (Découverte → Apprenti → Habile → Confirmé → Expert → Maître → Champion → Légende). En montant, les grosses pièces sortent plus souvent, les pièces de défi apparaissent dans les lots normaux, le jeu garde le lot le plus dur parmi plusieurs lots faisables, et les défis se durcissent. En contrepartie, les points sont multipliés (×1 jusqu'à ×2,5). Le niveau de départ se choisit dans les Réglages (1 à 8, pour la prochaine partie). Le badge sous le titre indique le niveau, l'écran de fin rappelle le niveau atteint et le meilleur niveau.
- **Bonus surprises** (multiplicateurs qui s'additionnent sur les points du coup, activables dans les Réglages) :
  - *Symétrie parfaite* : +0,25 par axe si le plateau devient symétrique (gauche/droite, haut/bas, diagonales, demi-tour), avec les axes qui s'illuminent
  - *Pile poil* : +0,25 quand la pièce bouche un trou exactement
  - *Croisement* : +0,5 quand une ligne et une colonne sautent ensemble
  - *Ligne unie* : +1 par ligne effacée entièrement d'une seule couleur
  - *Pièce dorée* : pièce rare (4 %) et scintillante, +0,25 par bloc doré effacé
- **Effets de destruction** : éclats colorés, flash des lignes, secousse du plateau et « boum » sonore à chaque ligne effacée, plus intenses avec le nombre de lignes.
- **Jauge de combo** sous le score : pleine après une ligne, elle perd un cran à chaque coup sans ligne. Une **musique** générée en direct accélère à partir du combo ×3 (option *Musique* dans les Réglages).
- **Vibrations** à chaque ligne remplie, de plus en plus fortes jusqu'à 5 lignes.
- **Graphismes Auto / Élevés / Économie** : en *Auto*, le jeu passe tout seul en mode économie s'il mesure des saccades (téléphones modestes).
- **Réglages faciles à fermer** : croix toujours visible en haut, glisser la poignée vers le bas, bouton retour d'Android (qui met ensuite l'app en arrière-plan sans perdre la partie), ou touche Échap.
- **Textures des blocs** : 8 textures dessinées en CSS (Carrelage, Bois, Fourrure, Marbre, Métal brossé, Cristal, Lave, Cosmos). La texture est tirée au hasard en début de partie, puis change au hasard à chaque montée de niveau, sans jamais retomber deux fois de suite sur la même. Interrupteur *Textures des blocs* dans les Réglages.
- **Grille de départ variable** : à chaque nouvelle partie, la grille est soit vierge, soit déjà parsemée de blocs posés au hasard (jamais de ligne complète, et le premier lot reste faisable). Dans les Réglages, tu choisis le mode (Aléatoire / Vierge / Pré-remplie) et le remplissage (Léger / Moyen / Fort).
- **Rappel de pause** : un compteur caché mesure le temps passé à l'écran pendant la session. Au bout de 30 min, une fenêtre « Déjà 30 min de jeu » apparaît, avec le bilan de la session (coups, lignes, points). *Faire une pause* sauvegarde la partie et met l'app en arrière-plan ; *Encore un peu* referme la fenêtre, et le rappel revient au palier suivant (1 h, 1 h 30…). Le rappel s'affiche juste après un coup, jamais pendant que tu tiens une pièce. Le compteur repart de zéro à chaque ouverture de l'app, et au retour après 5 min passées ailleurs ; le temps en arrière-plan ne compte pas. Intervalle réglable dans les Réglages (Jamais / 15 / 30 / 45 / 60 min), avec le temps de la session en cours.
- **2 heures de Blokko par jour** : le temps passé à l'écran sur Blokko est cumulé sur la journée (toutes les sessions comptent, le compteur repart à minuit). Un message prévient 10 min avant la fin. Une fois les 2 h atteintes (après le coup en cours, jamais pendant que tu tiens une pièce), la partie est sauvegardée et Blokko se bloque jusqu'à minuit, avec le temps restant avant son retour. Le temps du jour est rappelé dans la fenêtre de pause et dans les Réglages.
- **Sudoku** à la place : bouton *Jouer au Sudoku* sur l'écran de fin de journée. Grilles générées au hasard avec une seule solution, 3 niveaux (Facile / Moyen / Difficile), chiffres faux en rouge, notes, chronomètre, compteur d'erreurs, grille en cours sauvegardée. Le temps passé au Sudoku ne compte pas dans les 2 h.
- **Annuler le dernier coup** : bouton ↶ à droite du score, et sur l'écran de fin de partie. Grille, pièces, score, combo, niveau et record reviennent comme avant le coup. Une seule annulation par tour (1 tour = 1 lot de 3 pièces) ; rejouer le même coup redonne le même lot de pièces. L'annulation n'est plus possible après avoir relancé l'app.
- **Règles par téléphone** : sur les Google Pixel, l'app demande la fréquence d'écran maximale (90/120 Hz), la pièce colle davantage au doigt et glisse jusqu'à sa case à la pose. Les autres téléphones gardent les réglages communs.
- Pièces grisées quand elles ne rentrent nulle part
- Record et partie en cours sauvegardés automatiquement (on reprend là où on s'est arrêté)
- 5 thèmes, 3 styles de blocs, sons synthétisés, vibrations (Android)

## Personnaliser

Presque tout se règle dans **`config.js`**. Enregistre le fichier, puis recharge la page.

| Je veux…                         | Où, dans `config.js`                  |
|----------------------------------|---------------------------------------|
| Changer le nom du jeu            | `title` (+ `name` dans `manifest.webmanifest`) |
| Changer la taille de grille      | `boardSize`, `boardSizeChoices`       |
| Proposer 2 ou 4 pièces par tour  | `trayCount`                           |
| Ajouter / retirer des formes     | `pieces` (dessin avec `X` et `.`)     |
| Rendre une forme plus rare       | `weight` de la pièce                  |
| Rendre le jeu plus dur           | plus de grosses pièces (`weight`), ou `solvable: false` (plus de garantie) |
| Régler le solveur                | `solvable`, `solverAttempts`, `solverBudget` |
| Grille de départ (mode par défaut, probabilité, densités) | `startGrid` |
| Bonus surprises (valeurs, fréquence de l'or, activer/désactiver) | `fun` |
| Sensations du glisser (souplesse, inclinaison, aimant) | `drag` |
| Règles propres à un téléphone (Pixel...) | `devices` |
| Vibrations selon le nombre de lignes | `haptics` |
| Effets de destruction | `effects` |
| Musique (tempo, accélération, volume) | `music` |
| Détection des saccades / mode économie | `quality` |
| Temps maximal de préparation d'un lot | `generation` |
| Textures (liste, changement à la montée de niveau) | `textures` |
| Rappel de pause (intervalle, remise à zéro, choix) | `playTime` |
| Limite par jour, avertissement avant la fin | `playTime.dailyLimitMin`, `playTime.warnBeforeMin` |
| Sudoku (niveaux, chiffres donnés, erreurs en rouge) | `sudoku` |
| Niveaux : noms, couleurs, dureté, multiplicateur, niveau de départ | `difficulty` |
| Fréquence / dureté des défis     | `challenge.every`, `challenge.attempts`, `challenge.minCells` |
| Pièces exclusives au défi        | `challenge.extraPieces`               |
| Bonus de défi réussi             | `challenge.bonus`                     |
| Changer le barème                | `scoring`                             |
| Traduire / changer les messages  | `texts`                               |
| Créer un thème                   | copier un bloc dans `themes`          |

### Exemple : ajouter une pièce en croix

```js
{ shape: [".X.", "XXX", ".X."], weight: 0.5 },
```

### Exemple : ajouter un thème

```js
ocean: {
  name: "Océan",
  bg: "linear-gradient(165deg, #0a4d68 0%, #05293a 100%)",
  board: "#04202e", cell: "#0b3448", text: "#e8f8ff", muted: "#8cc3d8",
  accent: "#ffd166", panel: "#083246",
  blocks: ["#ef476f", "#ffd166", "#06d6a0", "#118ab2", "#9b5de5"],
},
```

Pour aller plus loin, l'apparence se règle dans `style.css`, la logique dans `game.js` et les sons dans `sfx`, en haut de `game.js`.

### Tests automatiques

```bash
cd ~/blockblast && source ~/.nvm/nvm.sh && nvm use 20 && npm test
```

22 tests vérifient les règles du jeu : solveur, lignes, score, combo, symétrie, pile poil, ligne unie, or, grille de départ et cohérence de la configuration. `npm run apk` les lance avant chaque compilation et s'arrête si l'un d'eux échoue. La logique testée est dans `logic.js`, le reste du jeu (affichage, sons, gestes) dans `game.js`.

### Outils de test (console du navigateur)

```js
blokko.solve()           // une solution pour les pièces restantes (ou null)
blokko.stressTest(200)   // 200 grilles aléatoires : vérifie que chaque lot est faisable
blokko.skipToChallenge() // le prochain lot sera un défi
blokko.setLevel(5)       // passe directement au niveau 5
blokko.levelStats()      // difficulté mesurée de chaque niveau
blokko.demoBurst(3)      // déclenche les effets de destruction (pour les régler)
blokko.playTime(30)      // avance de 30 min les compteurs (session et jour)
blokko.setToday(121)     // fixe le temps joué aujourd'hui (121 = limite dépassée)
blokko.sudoku()          // ouvre le Sudoku
blokko.compareDifficulty(60, 0.45) // nb de solutions : lots normaux vs lots de défi
```

## Fichiers

```
index.html            structure de l'écran
config.js             ⭐ toute la personnalisation
logic.js              règles du jeu (testées par npm test)
sudoku.js             règles et générateur du Sudoku (testés)
game.js               affichage, gestes, sons, effets
tests/                tests automatiques
style.css             apparence et animations
manifest.webmanifest  infos d'installation (nom, icône, couleurs)
sw.js                 mode hors ligne
icons/                icône de l'app
```

## Pistes pour la suite

- Publication sur le Play Store : signer l'APK/AAB avec une clé de publication
- iPhone : `npx cap add ios` (demande Xcode)
- Modes de jeu : aventure avec objectifs, contre-la-montre, défis quotidiens
- Bonus : marteau, rotation de pièce, échange du lot
- Classement en ligne, partage de score
