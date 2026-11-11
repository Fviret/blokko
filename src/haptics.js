// Vibrations (Android). navigator.vibrate ne règle pas la force du moteur :
// une vibration plus « forte » = plus longue et en plusieurs pulsations.
export function createHaptics(settings, cfg) {
  const HAP = Object.assign({
    pickup: 0,
    place: 0,
    lines: [[40], [45, 35, 55], [60, 35, 60, 35, 80], [80, 35, 80, 35, 80, 35, 120], [150, 40, 150, 40, 300]],
  }, cfg || {});
  const buzz = (pattern) => {
    if (!settings.haptics || !pattern || !navigator.vibrate) return;
    try { navigator.vibrate(pattern); } catch (e) { /* vibration indisponible */ }
  };
  // D'autant plus forte et longue que le coup remplit de lignes
  const buzzLines = (n) => buzz(HAP.lines[Math.min(n, HAP.lines.length) - 1]);
  return { HAP, buzz, buzzLines };
}
