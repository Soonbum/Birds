// 울음소리. 녹음 파일 없이 그 자리에서 소리를 만들어 낸다
const V = {
  chicken: [[0, 0.09, 420, 520, 'saw'], [0.13, 0.08, 400, 480, 'saw'], [0.26, 0.24, 520, 760, 'saw']], duck: [[0, 0.17, 330, 250, 'saw', 1100], [0.22, 0.15, 310, 235, 'saw', 1100], [0.42, 0.13, 290, 220, 'saw', 1000]],
  goose: [[0, 0.16, 300, 470, 'saw', 1300], [0.19, 0.26, 520, 390, 'saw', 1400]], penguin: [[0, 0.14, 230, 270, 'saw', 800], [0.17, 0.42, 300, 210, 'saw', 900, 26]], pigeon: [[0, 0.22, 300, 340, 'sine', 700, 22], [0.27, 0.4, 350, 280, 'sine', 700, 24]],
  sparrow: [[0, 0.06, 3400, 4300, 'sine', 6000], [0.1, 0.07, 4200, 3100, 'sine', 6000], [0.24, 0.06, 3600, 4400, 'sine', 6000]],
  chick: [[0, 0.07, 3100, 3900, 'sine'], [0.11, 0.08, 3300, 2700, 'sine']], eagle: [[0, 0.5, 2300, 1500, 'tri', 3200, 30], [0.56, 0.4, 2100, 1350, 'tri', 3000, 30]], gull: [[0, 0.22, 900, 1350, 'saw', 2300], [0.26, 0.3, 1400, 950, 'saw', 2300], [0.6, 0.26, 1300, 880, 'saw', 2300]],
  tick: [[0, 0.03, 1500, 700, 'tri']], crack: [[0, 0.05, 1900, 300, 'saw', 3000], [0.07, 0.04, 1500, 260, 'saw', 3000]], lay: [[0, 0.1, 500, 900, 'sine'], [0.1, 0.12, 760, 1200, 'sine']],
};
const TYPE = { saw: 'sawtooth', sine: 'sine', tri: 'triangle' };
export class Sound {
  constructor() { this.on = true; }
  play(name, stage, size = 1) {
    if (!this.on) return; try {
      const c = (this.c ??= new (window.AudioContext || window.webkitAudioContext)()); if (c.state === 'suspended') c.resume();
      const notes = V[stage === 'chick' ? 'chick' : name]; if (!notes) return; const k = (stage === 'teen' ? 1.5 : 1) * Math.pow(size, -0.35) * (0.94 + Math.random() * 0.12), big = name === 'eagle' || name === 'gull';
      for (const [t0, d, f0, f1, ty, cut = 1800, trem] of notes) { const t = c.currentTime + 0.01 + t0, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = TYPE[ty]; o.frequency.setValueAtTime(f0 * k, t); o.frequency.exponentialRampToValueAtTime(f1 * k, t + d); f.type = ty === 'saw' ? 'bandpass' : 'lowpass'; f.frequency.value = cut * Math.sqrt(k); f.Q.value = ty === 'saw' ? 1.6 : 0.5; const v = (ty === 'saw' ? 0.2 : ty === 'sine' ? 0.09 : 0.12) * (big ? 0.8 : 1); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.015); g.gain.setValueAtTime(v, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(f).connect(g).connect(c.destination); if (trem) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = trem; lg.gain.value = f0 * k * 0.045; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + d + 0.05); } o.start(t); o.stop(t + d + 0.05); }
    } catch { /* 소리를 낼 수 없는 환경 */ }
  }
}
