// Stockage local (record, réglages, partie en cours) et réglages par défaut.
const KEY = 'blokko:';

export const store = {
  get(k, d) { try { const v = localStorage.getItem(KEY + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } },
  del(k) { try { localStorage.removeItem(KEY + k); } catch (e) { /* stockage indisponible */ } },
};

// Réglages du joueur : valeurs de config.js, remplacées par ce qu'il a choisi
export function loadSettings(CFG) {
  const settings = Object.assign({
    theme: CFG.defaultTheme,
    blockStyle: CFG.defaultBlockStyle,
    boardSize: CFG.boardSize,
    sound: true,
    music: !CFG.music || CFG.music.enabled !== false,
    haptics: true,
    fun: !CFG.fun || CFG.fun.enabled !== false,                       // bonus surprises
    startMode: (CFG.startGrid && CFG.startGrid.mode) || 'random',     // 'random' | 'empty' | 'prefilled'
    prefillLevel: (CFG.startGrid && CFG.startGrid.level) || 'medium', // clé de startGrid.levels
    startLevel: (CFG.difficulty && CFG.difficulty.startLevel) || 1,   // niveau de départ (1 = premier)
    quality: (CFG.quality && CFG.quality.mode) || 'auto',             // 'auto' | 'high' | 'lite'
    textures: true,                                                   // textures des blocs (tirées au hasard)
    breakEvery: CFG.playTime ? (CFG.playTime.remindEveryMin | 0) : 0, // rappel de pause, en minutes (0 = jamais)
  }, store.get('settings', {}));
  if (!CFG.themes[settings.theme]) settings.theme = CFG.defaultTheme;
  if (!CFG.boardSizeChoices.includes(settings.boardSize)) settings.boardSize = CFG.boardSize;
  if (CFG.startGrid && !CFG.startGrid.levels[settings.prefillLevel]) settings.prefillLevel = CFG.startGrid.level;
  if (CFG.playTime && Array.isArray(CFG.playTime.choices) && !CFG.playTime.choices.includes(settings.breakEvery)) settings.breakEvery = CFG.playTime.remindEveryMin | 0;
  return settings;
}

export const saveSettings = (settings) => store.set('settings', settings);
