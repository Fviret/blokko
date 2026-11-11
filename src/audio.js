// Sons et musique, entièrement générés (aucun fichier audio).
export function createAudio({ settings, isLite, cfg }) {
  let ac = null, noiseBuf = null;

  function ctx() {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      return ac;
    } catch (e) { return null; }
  }
  // Prépare le moteur audio à l'avance, au calme (il ne jouera qu'après un premier toucher)
  function prewarm() {
    if (!settings.sound && !settings.music) return;
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* audio indisponible */ }
  }

  function tone(freq, dur, type = 'sine', vol = 0.12, when = 0) {
    if (!settings.sound) return;
    const a = ctx();
    if (!a) return;
    const t = a.currentTime + when;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(a) {
    if (!noiseBuf) {
      const len = Math.floor(a.sampleRate * 0.5);
      noiseBuf = a.createBuffer(1, len, a.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    }
    return noiseBuf;
  }
  // « Boum » : basse qui plonge + souffle filtré, d'autant plus fort qu'il y a de lignes
  function boom(lines) {
    if (!settings.sound) return;
    const a = ctx();
    if (!a) return;
    const t = a.currentTime, vol = Math.min(1, 0.45 + 0.15 * lines);
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.28);
    g.gain.setValueAtTime(0.55 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + 0.4);
    const src = a.createBufferSource();
    src.buffer = noise(a);
    const f = a.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1800 + lines * 700, t);
    f.frequency.exponentialRampToValueAtTime(250, t + 0.32);
    const g2 = a.createGain();
    g2.gain.setValueAtTime(0.32 * vol, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    src.connect(f).connect(g2).connect(a.destination);
    src.start(t); src.stop(t + 0.45);
  }

  const sfx = {
    pick: () => tone(520, 0.05, 'triangle', 0.08),
    place: () => { tone(180, 0.09, 'triangle', 0.18); tone(90, 0.08, 'sine', 0.12); },
    clear: (lines, combo) => {
      boom(lines);
      const scale = [523, 659, 784, 988, 1175, 1319, 1568];
      const base = Math.min(combo, 4);
      for (let i = 0; i < Math.min(lines + 2, 6); i++) tone(scale[(i + base) % scale.length] * (i + base >= scale.length ? 2 : 1), 0.16, 'square', 0.045, 0.03 + i * 0.06);
    },
    bonus: (n) => { for (let i = 0; i < 3 + n; i++) tone(1046 * Math.pow(1.122, i), 0.09, 'sine', 0.07, 0.25 + i * 0.05); },
    challenge: () => [196, 233, 196, 294].forEach((f, i) => tone(f, 0.18, 'sawtooth', 0.06, i * 0.12)),
    levelUp: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.2, 'triangle', 0.09, i * 0.08)),
    over: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.28, 'triangle', 0.12, i * 0.16)),
  };

  /* ----------------------------- Musique -----------------------------
   * Arpège + basse sur 4 accords. Accélère à partir du combo `accelFrom`,
   * et ajoute une rythmique (sauf en mode économie).
   * ------------------------------------------------------------------ */
  const MUS = Object.assign({ bpm: 92, accelFrom: 3, accelPerCombo: 0.1, maxSpeed: 1.6, volume: 0.6 }, cfg || {});
  const m = { on: false, timer: 0, step: 0, next: 0, speed: 1, target: 1, bus: null };
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // La m, Fa, Do, Sol
  const ARP = [0, 1, 2, 1, 0, 2, 1, 2];
  const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function voice(freq, t, d, type, v) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(m.bus);
    o.start(t); o.stop(t + d + 0.03);
  }
  function hat(t, v) {
    const src = ac.createBufferSource();
    src.buffer = noise(ac);
    const f = ac.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 7000;
    const g = ac.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(f).connect(g).connect(m.bus);
    src.start(t); src.stop(t + 0.06);
  }
  function playStep(s, t, d) {
    const ch = CHORDS[Math.floor(s / 8) % 4], i = s % 8;
    voice(mtof(ch[ARP[i]] + 12), t, d * 0.95, 'triangle', 0.55);
    if (i === 0 || i === 4) voice(mtof(ch[0] - 12), t, d * 1.9, 'sine', 1);
    if (m.target > 1 && !isLite()) {
      if (i % 2 === 1) hat(t, 0.35);
      if (i === 2 || i === 6) voice(mtof(ch[2] + 24), t, d * 0.5, 'square', 0.12);
    }
  }
  function tick() {
    if (!ac) return;
    m.speed += (m.target - m.speed) * 0.06; // transition de tempo en douceur
    const stepDur = 60 / (MUS.bpm * m.speed) / 2; // croches
    while (m.next < ac.currentTime + 0.2) {
      playStep(m.step, m.next, stepDur);
      m.next += stepDur;
      m.step = (m.step + 1) % 32;
    }
  }
  const music = {
    get on() { return m.on; },
    get speed() { return m.speed; },
    accelFrom: MUS.accelFrom,
    start() {
      if (!settings.music || m.on || document.hidden) return;
      const a = ctx();
      if (!a) return;
      if (!m.bus) { m.bus = a.createGain(); m.bus.gain.value = 0; m.bus.connect(a.destination); }
      m.bus.gain.cancelScheduledValues(a.currentTime);
      m.bus.gain.setTargetAtTime(0.08 * MUS.volume, a.currentTime, 0.5);
      m.on = true;
      m.next = a.currentTime + 0.08;
      m.timer = setInterval(tick, 50);
    },
    stop(fade = 0.25) {
      if (!m.on) return;
      m.on = false;
      clearInterval(m.timer);
      if (m.bus && ac) m.bus.gain.setTargetAtTime(0, ac.currentTime, fade);
    },
    // Tempo selon le combo en cours
    tempo(combo) {
      m.target = combo >= MUS.accelFrom ? Math.min(MUS.maxSpeed, 1 + MUS.accelPerCombo * (combo - MUS.accelFrom + 1)) : 1;
    },
  };

  return { prewarm, tone, boom, sfx, music };
}
