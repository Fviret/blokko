// Qualité graphique : « économie » allège les effets coûteux (halo, ombres, éclats).
// En mode Auto, elle s'active toute seule si trop d'images arrivent en retard
// pendant les déplacements de pièces.
export function createQuality({ settings, store, cfg, onChange }) {
  const Q = Object.assign({ jankFrameMs: 25, jankRatio: 0.12, sampleFrames: 150 }, cfg || {});
  let autoLite = store.get('autoLite', false);
  const perf = { n: 0, slow: 0 };

  const api = {
    isLite: () => settings.quality === 'lite' || (settings.quality === 'auto' && autoLite),
    get autoLite() { return autoLite; },
    // Une image du glisser-déposer (dt = temps depuis l'image précédente)
    sample(dt) { perf.n++; if (dt > Q.jankFrameMs) perf.slow++; },
    // Après un glisser : décide s'il faut passer en économie. Renvoie true si c'est le cas.
    evaluate() {
      if (settings.quality !== 'auto' || autoLite || perf.n < Q.sampleFrames) return false;
      const ratio = perf.slow / perf.n;
      perf.n = 0; perf.slow = 0;
      if (ratio <= Q.jankRatio) return false;
      autoLite = true;
      store.set('autoLite', true);
      onChange();
      return true;
    },
    // Retour en Auto : nouvelle mesure à partir de zéro
    resetAuto() { autoLite = false; store.set('autoLite', false); perf.n = 0; perf.slow = 0; onChange(); },
  };
  return api;
}
