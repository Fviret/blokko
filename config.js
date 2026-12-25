/* =====================================================================
 *  CONFIGURATION DU JEU — c'est ici que tu personnalises tout.
 *  Modifie, enregistre, recharge la page. Aucune compilation nécessaire.
 * ===================================================================== */
window.GAME_CONFIG = {
  // Nom affiché dans l'en-tête et l'écran de fin
  title: "Blokko",

  // Taille de grille par défaut (modifiable aussi dans les réglages en jeu)
  boardSize: 8,
  boardSizeChoices: [8, 9, 10],

  // Nombre de pièces proposées à chaque tour
  trayCount: 3,

  // Sur écran tactile, la pièce est décalée au-dessus du doigt (en cases)
  touchLiftCells: 1.6,

  // Sensations du glisser-déposer
  drag: {
    followMs: 38,       // souplesse du suivi : plus grand = pièce plus « glissée », plus petit = plus collée au doigt
    scaleMs: 70,        // vitesse à laquelle la pièce grandit quand on l'attrape
    tilt: 0.9,          // inclinaison de la pièce selon la vitesse (0 = aucune)
    maxTilt: 7,         // inclinaison maximale en degrés
    snapRadius: 0.85,   // aimant : distance (en cases) à laquelle la pièce s'accroche
    stickiness: 0.62,   // la pièce garde sa case tant que le doigt reste à moins de ça
    minMovePx: 12,      // un simple tapotement (doigt quasi immobile) ne pose jamais la pièce
    settleMs: 0,        // à la pose, la pièce glisse jusqu'à sa case pendant ce temps (0 = pose sèche)
  },

  /* ---------------------- RÈGLES PAR TÉLÉPHONE ----------------------
   *  match : texte cherché dans la marque et le modèle du téléphone.
   *  drag  : remplace les valeurs de `drag` ci-dessus, sur ces téléphones
   *          seulement. Les autres ne changent pas.
   *  (La fréquence d'écran maximale du Pixel est demandée dans MainActivity.java.)
   * ----------------------------------------------------------------- */
  devices: {
    pixel: {
      match: "\\bPixel\\b",
      drag: { followMs: 14, scaleMs: 55, tilt: 0.5, maxTilt: 5, settleMs: 90 },
    },
  },

  // Temps maximal pour préparer un nouveau lot (ms). Au-delà, le jeu construit
  // directement un lot faisable : il ne reste jamais bloqué.
  generation: { budgetMs: 30, challengeBudgetMs: 90 },

  // Effets quand des lignes sautent
  effects: {
    particles: true,        // éclats colorés
    particlesPerCell: 5,    // éclats par case effacée
    maxParticles: 360,      // limite à l'écran
    flash: true,            // flash blanc sur les lignes
    shake: true,            // secousse du plateau (2 lignes et plus)
  },

  // Musique de fond (générée en direct, aucun fichier)
  music: {
    enabled: true,          // valeur par défaut (modifiable dans les Réglages)
    bpm: 92,                // tempo normal
    accelFrom: 3,           // accélère à partir de ce combo
    accelPerCombo: 0.1,     // +10 % de tempo par niveau de combo au-delà
    maxSpeed: 1.6,          // tempo maximal (×1,6)
    volume: 0.6,
  },

  // Graphismes : "auto" passe en mode économie si le téléphone saccade
  quality: {
    mode: "auto",           // "auto", "high" (élevés) ou "lite" (économie)
    jankFrameMs: 25,        // une image est « en retard » au-delà de ce temps
    jankRatio: 0.12,        // part d'images en retard qui déclenche l'économie
    sampleFrames: 150,      // nombre d'images mesurées avant de décider
  },

  // Vibrations (en millisecondes ; un tableau = vibrer, pause, vibrer, ...)
  haptics: {
    pickup: 0,          // en attrapant une pièce (0 = aucune)
    place: 0,           // en posant une pièce sans remplir de ligne
    // Selon le nombre de lignes/colonnes remplies d'un coup : 1, 2, 3, 4, 5 et plus
    lines: [
      [40],
      [45, 35, 55],
      [60, 35, 60, 35, 80],
      [80, 35, 80, 35, 80, 35, 120],
      [150, 40, 150, 40, 300],
    ],
  },

  // FAISABILITÉ : chaque nouveau lot a au moins UNE solution où les 3 pièces
  // peuvent toutes être posées (dans un certain ordre, en comptant les lignes
  // effacées entre deux poses). La solution peut être difficile à trouver !
  solvable: true,
  solverAttempts: 30,     // tirages aléatoires testés avant d'en construire un faisable
  solverBudget: 250000,   // limite de calcul par vérification (garde le jeu fluide)

  // Utilisé seulement si solvable = false : au moins une pièce posable
  fairness: true,

  // Durée de l'animation d'effacement des lignes (ms)
  clearAnimMs: 380,

  /* ----------------------------- SCORE ----------------------------- */
  scoring: {
    perCell: 1,                         // points par case posée
    perLine: 10,                        // points par ligne/colonne effacée
    multiLineBonus: [0, 0, 20, 50, 100, 160, 240], // bonus selon nb de lignes d'un coup
    comboStep: 0.5,                     // +50 % par niveau de combo
    comboKeepMoves: 3,                  // coups sans effacement avant de perdre le combo
    perfectClear: 300,                  // bonus grille entièrement vide
  },

  /* ------------------------- GRILLE DE DÉPART -----------------------
   *  Au lancement d'une partie, la grille peut être vierge ou contenir déjà
   *  des blocs posés au hasard (jamais de ligne complète).
   *  Le mode et le niveau sont aussi modifiables dans les Réglages du jeu ;
   *  les valeurs ci-dessous sont celles par défaut.
   * ----------------------------------------------------------------- */
  startGrid: {
    mode: "random",        // "random" (au hasard), "empty" (vierge), "prefilled" (pré-remplie)
    chance: 0.5,           // en mode "random" : probabilité d'avoir une grille pré-remplie
    level: "medium",       // niveau de remplissage par défaut
    levels: {              // part de la grille remplie : [min, max]
      light:  [0.10, 0.18],
      medium: [0.20, 0.30],
      heavy:  [0.32, 0.42],
    },
    levelNames: { light: "Léger", medium: "Moyen", heavy: "Fort" },
    maxPieceCells: 4,      // taille max des formes posées au départ
    singleRatio: 0.3,      // part de blocs isolés (le reste = petites formes)
  },

  /* ------------------------- TEXTURES DES BLOCS ---------------------
   *  Tirée au hasard en début de partie, puis changée au hasard à chaque
   *  montée de niveau (jamais deux fois la même d'affilée).
   *  Dessinées en CSS (style.css, section « Textures ») : pour en ajouter
   *  une, ajoute son nom ici et sa règle `body.tex-<clé> .blk` dans style.css.
   * ----------------------------------------------------------------- */
  textures: {
    changeOnLevelUp: true,   // nouvelle texture à chaque montée de niveau
    list: {
      tiles: "Carrelage", wood: "Bois", fur: "Fourrure", stone: "Marbre",
      metal: "Métal brossé", crystal: "Cristal", lava: "Lave", stars: "Cosmos",
    },
  },

  /* ------------------------- TEMPS DE JEU -------------------------
   *  dailyLimitMin : Blokko n'est jouable que ce temps par jour (0 = sans
   *  limite). Une fois atteint, la partie est sauvegardée, Blokko se bloque
   *  jusqu'à minuit et un Sudoku est proposé à la place (son temps ne compte
   *  pas). Un avertissement apparaît `warnBeforeMin` minutes avant.
   *
   *  Rappel discret du temps passé dans l'app. Seul le temps où l'app est
   *  à l'écran compte. Le compteur repart de zéro à chaque ouverture de
   *  l'app, et aussi au retour après `resetAfterAwayMin` minutes passées
   *  ailleurs (sur Android, l'app reste souvent ouverte en arrière-plan).
   *  Le rappel s'affiche après un coup, jamais pendant que tu tiens une pièce.
   *  remindEveryMin : intervalle par défaut (0 = désactivé), modifiable
   *  dans les Réglages parmi `choices`.
   * ----------------------------------------------------------------- */
  playTime: {
    remindEveryMin: 30,
    resetAfterAwayMin: 5,
    choices: [0, 15, 30, 45, 60],
    dailyLimitMin: 120,
    warnBeforeMin: 10,
  },

  /* ----------------------------- SUDOKU -----------------------------
   *  Proposé quand le temps de Blokko du jour est écoulé.
   *  clues : nombre de chiffres donnés (moins = plus difficile).
   *  showMistakes : un chiffre faux s'affiche en rouge.
   * ----------------------------------------------------------------- */
  sudoku: {
    level: "medium",
    levels: {
      easy:   { name: "Facile",    clues: 40 },
      medium: { name: "Moyen",     clues: 32 },
      hard:   { name: "Difficile", clues: 26 },
    },
    showMistakes: true,
  },

  /* ------------------------- TOURS DE DÉFI -------------------------
   *  Tous les `every` tours (1 tour = 1 lot de pièces), le jeu propose un lot
   *  de pièces plus difficiles à poser. Le lot reste faisable (il a au moins
   *  une solution), mais c'est le lot qui a le MOINS de solutions parmi
   *  `attempts` tirages.
   * ----------------------------------------------------------------- */
  challenge: {
    every: 20,            // un défi tous les 20 tours (0 = désactivé)
    attempts: 40,         // tirages comparés pour trouver le lot le plus dur
    minCells: 4,          // seules les pièces d'au moins 4 cases sont utilisées
    solutionCap: 3000,    // plafond du comptage de solutions (au-delà = facile)
    bonus: 150,           // points gagnés quand on pose les 3 pièces du défi
    // Pièces qui n'apparaissent QUE pendant les défis
    extraPieces: [
      { shape: [".X.", "XXX", ".X."],             weight: 1.0 },                // croix
      { shape: ["X.X", "XXX"],        rotate: true, weight: 1.0 },              // U
      { shape: ["X..", ".X.", "..X"], rotate: true, weight: 0.8 },              // grande diagonale
      { shape: ["XX.", ".XX", "..X"], rotate: true, mirror: true, weight: 0.8 }, // escalier
      { shape: ["XXXX", "X..."],      rotate: true, mirror: true, weight: 1.0 }, // grand L
    ],
  },

  /* ---------------------- NIVEAUX DE DIFFICULTÉ ---------------------
   *  On commence au niveau `startLevel`. Chaque DÉFI RÉUSSI (les 3 pièces
   *  du défi posées) fait monter d'un niveau, jusqu'au dernier.
   *  Le niveau revient à `startLevel` à chaque nouvelle partie.
   *
   *  sizeBias          : favorise les grosses pièces (0 = tirage normal)
   *  hardPick          : nb de lots faisables comparés ; le jeu garde le plus
   *                      dur (1 = le premier lot faisable)
   *  extraWeight       : fréquence des pièces de défi dans les lots normaux
   *  challengeAttempts : tirages comparés pour le lot de défi (plus = plus dur)
   *  challengeMinCells : taille minimale des pièces du défi
   *  scoreMult         : multiplicateur de points (récompense la difficulté)
   *  color             : couleur du badge de niveau
   * ----------------------------------------------------------------- */
  difficulty: {
    startLevel: 1,        // niveau de départ par défaut (modifiable dans les Réglages)
    levels: [
      { name: "Découverte", sizeBias: 0.0, hardPick: 1,  extraWeight: 0,    challengeAttempts: 20,  challengeMinCells: 4, scoreMult: 1.0,  color: "#3ddc84" },
      { name: "Apprenti",   sizeBias: 0.3, hardPick: 2,  extraWeight: 0,    challengeAttempts: 30,  challengeMinCells: 4, scoreMult: 1.1,  color: "#7bd88f" },
      { name: "Habile",     sizeBias: 0.6, hardPick: 3,  extraWeight: 0.15, challengeAttempts: 40,  challengeMinCells: 4, scoreMult: 1.2,  color: "#2fb4ff" },
      { name: "Confirmé",   sizeBias: 0.9, hardPick: 4,  extraWeight: 0.3,  challengeAttempts: 50,  challengeMinCells: 4, scoreMult: 1.35, color: "#5b8cff" },
      { name: "Expert",     sizeBias: 1.2, hardPick: 6,  extraWeight: 0.5,  challengeAttempts: 60,  challengeMinCells: 5, scoreMult: 1.5,  color: "#9b6bff" },
      { name: "Maître",     sizeBias: 1.5, hardPick: 8,  extraWeight: 0.75, challengeAttempts: 80,  challengeMinCells: 5, scoreMult: 1.75, color: "#ff7ccb" },
      { name: "Champion",   sizeBias: 1.8, hardPick: 10, extraWeight: 1.0,  challengeAttempts: 100, challengeMinCells: 5, scoreMult: 2.0,  color: "#ff8a3d" },
      { name: "Légende",    sizeBias: 2.2, hardPick: 14, extraWeight: 1.4,  challengeAttempts: 120, challengeMinCells: 5, scoreMult: 2.5,  color: "#ff5d6c" },
    ],
  },

  /* ------------------------ BONUS SURPRISES ------------------------
   *  Petits bonus qui ajoutent un multiplicateur aux points du coup.
   *  Les multiplicateurs s'additionnent : symétrie (+0,25) + pile poil (+0,25)
   *  = points ×1,5. Désactivables un par un ici, ou tous dans les Réglages.
   * ----------------------------------------------------------------- */
  fun: {
    enabled: true,
    // Plateau parfaitement symétrique après le coup (miroir gauche/droite,
    // haut/bas, diagonales, demi-tour). Chaque axe trouvé ajoute `mult`.
    symmetry: { enabled: true, mult: 0.25, minCells: 4, diagonals: true },
    // La pièce bouche un trou exactement (toutes les cases voisines occupées)
    snugFit:  { enabled: true, mult: 0.25, minCells: 2 },
    // Une ligne ET une colonne effacées en même temps
    crossing: { enabled: true, mult: 0.5 },
    // Ligne effacée entièrement d'une seule couleur (par ligne)
    monoLine: { enabled: true, mult: 1.0 },
    // Pièce dorée rare : chaque bloc doré effacé ajoute `multPerBlock`
    golden:   { enabled: true, chance: 0.04, multPerBlock: 0.25, color: "#ffd23f" },
  },

  /* ----------------------------- TEXTES ---------------------------- */
  texts: {
    lines: ["", "Bien !", "Super !", "Génial !", "Incroyable !", "Légendaire !"],
    combo: "Combo",
    perfect: "Grille nette !",
    gameOver: "Plus de place !",
    newRecord: "Nouveau record !",
    best: "Record",
    playAgain: "Rejouer",
    undo: "Annuler le dernier coup",
    undone: "Coup annulé",
    round: "Tour",
    challengeIn: "Défi dans",
    challengeNext: "Défi au prochain tour !",
    challengeNow: "Défi en cours",
    challengeLabel: "DÉFI",
    challenge: "Défi !",
    challengeDone: "Défi réussi !",
    prefilled: "Grille piégée !",
    level: "Niveau",
    levelShort: "Niv.",
    levelReached: "Niveau atteint",
    levelBest: "meilleur",
    points: "points",
    newTexture: "Nouvelle texture :",
    liteOn: "Mode économie activé",
    qualityAuto: "Auto",
    qualityHigh: "Élevés",
    qualityLite: "Économie",
    qualityAutoLite: "Économie activée automatiquement",
    qualityAutoHigh: "Qualité maximale (s'allège si ça saccade)",
    symmetry: "Symétrie parfaite !",
    symmetry2: "Double symétrie !",
    symmetryN: "Symétrie totale !",
    snugFit: "Pile poil !",
    crossing: "Croisement !",
    monoLine: "Ligne unie !",
    golden: "Or",
    funPerAxis: "par axe",
    funPerBlock: "par bloc",
    funSymmetryHow: "Le plateau devient symétrique après ton coup.",
    funSnugHow: "La pièce bouche un trou parfaitement.",
    funCrossingHow: "Une ligne et une colonne sautent ensemble.",
    funMonoHow: "Une ligne effacée est d'une seule couleur.",
    funGoldenHow: "Pièce dorée rare : efface ses blocs.",
    breakTitle: "Déjà {t} de jeu",
    breakText: "Le temps file vite ! Une petite pause pour les yeux et les pouces ?",
    breakStats: "Pendant cette session : {moves} coups, {lines} lignes, +{points} points",
    breakPause: "Faire une pause",
    breakContinue: "Encore un peu",
    breakSaved: "Partie sauvegardée, à tout à l'heure !",
    breakOff: "Jamais",
    breakSession: "Session en cours : {t}",
    breakToday: "Aujourd'hui : {t} sur {max}",
    limitTitle: "C'est tout pour aujourd'hui !",
    limitText: "Tu as joué {t} à Blokko aujourd'hui. Ta partie est sauvegardée et t'attend demain.",
    limitBack: "Blokko revient dans {t}",
    limitSudoku: "Jouer au Sudoku",
    limitWarn: "Plus que {t} de Blokko aujourd'hui",
    limitReturn: "Blokko est de retour !",
    sdkTitle: "Sudoku",
    sdkNew: "Nouvelle grille",
    sdkNotes: "Notes",
    sdkErase: "Effacer",
    sdkMistakes: "{n} erreur",
    sdkMistakesN: "{n} erreurs",
    sdkDone: "Bravo ! Grille résolue en {t}",
  },

  /* ----------------------------- PIÈCES ----------------------------
   *  shape  : dessin de la pièce, "X" = bloc, "." = vide
   *  rotate : ajoute automatiquement les 4 rotations
   *  mirror : ajoute aussi la version miroir
   *  weight : fréquence d'apparition (plus grand = plus fréquent)
   * ----------------------------------------------------------------- */
  pieces: [
    { shape: ["X"],                         weight: 1.0 },
    { shape: ["XX"],              rotate: true, weight: 1.5 },
    { shape: ["XXX"],             rotate: true, weight: 1.6 },
    { shape: ["XXXX"],            rotate: true, weight: 1.3 },
    { shape: ["XXXXX"],           rotate: true, weight: 0.9 },
    { shape: ["XX", "XX"],                    weight: 1.6 },
    { shape: ["XXX", "XXX", "XXX"],           weight: 0.6 },
    { shape: ["XXX", "XXX"],      rotate: true, weight: 1.0 },
    { shape: ["X.", "XX"],        rotate: true, weight: 1.4 },
    { shape: ["X.", "X.", "XX"],  rotate: true, mirror: true, weight: 1.6 },
    { shape: ["X..", "X..", "XXX"], rotate: true, weight: 0.8 },
    { shape: ["XXX", ".X."],      rotate: true, weight: 1.2 },
    { shape: [".XX", "XX."],      rotate: true, mirror: true, weight: 1.0 },
    { shape: ["X.", ".X"],        rotate: true, weight: 0.5 },
  ],

  /* ----------------------------- THÈMES ----------------------------
   *  Ajoute ton propre thème en copiant un bloc existant.
   *  blocks : couleurs des pièces (autant que tu veux)
   *  glow   : halo lumineux autour des blocs
   * ----------------------------------------------------------------- */
  defaultTheme: "nuit",
  themes: {
    nuit: {
      name: "Nuit",
      bg: "linear-gradient(165deg, #2a3478 0%, #151b46 55%, #0c1030 100%)",
      board: "#0d1233", cell: "#1c2456", text: "#ffffff", muted: "#9aa4d8",
      accent: "#ffcf3f", panel: "#1a2150",
      blocks: ["#ff5d6c", "#ffb627", "#3ddc84", "#2fb4ff", "#9b6bff", "#ff7ccb", "#ff8a3d"],
    },
    bonbon: {
      name: "Bonbon",
      bg: "linear-gradient(165deg, #ffe3ef 0%, #f3e6ff 50%, #ddeeff 100%)",
      board: "#ffffff", cell: "#f2eaf7", text: "#3d2c55", muted: "#8f7fa8",
      accent: "#ff5f9e", panel: "#ffffff",
      blocks: ["#ff8fab", "#ffc65c", "#7ed6a5", "#78c4ff", "#b79cff", "#ff9f6e"],
    },
    foret: {
      name: "Forêt",
      bg: "linear-gradient(165deg, #2c4a37 0%, #17291e 60%, #0e1a13 100%)",
      board: "#0d1a12", cell: "#1c3326", text: "#f0f7ea", muted: "#a3c2ab",
      accent: "#f0c75e", panel: "#183022",
      blocks: ["#e76f51", "#f4a261", "#e9c46a", "#8ab17d", "#2a9d8f", "#c38e70"],
    },
    neon: {
      name: "Néon",
      bg: "radial-gradient(circle at 50% 0%, #1d0b33 0%, #07060d 70%)",
      board: "#0b0a14", cell: "#171527", text: "#f4f2ff", muted: "#8b86b3",
      accent: "#00f0ff", panel: "#14122a", glow: true,
      blocks: ["#ff2bd6", "#00f0ff", "#b6ff00", "#ffe600", "#ff6b1a", "#8f5bff"],
    },
    sable: {
      name: "Sable",
      bg: "linear-gradient(165deg, #fbf3e4 0%, #f3e3c8 100%)",
      board: "#e9d6b5", cell: "#f7ecd8", text: "#4a3826", muted: "#9b8468",
      accent: "#d9643a", panel: "#fffaf1",
      blocks: ["#d9643a", "#e8a33d", "#6b9e78", "#4f86a8", "#a26aa8", "#c75b6b"],
    },
  },

  // Styles de blocs proposés : "flat" (plat), "bevel" (relief), "glossy" (brillant)
  defaultBlockStyle: "bevel",
};
