// Music-box rendition of "Silent Night" (Franz Gruber, 1818 — public domain), synthesized with Web Audio.
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n) => { const m = n.match(/^([A-G])(\d)$/); return NOTE[m[1]] + (parseInt(m[2], 10) + 1) * 12; };
const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);

const MEL = [
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3], ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
  ['D5', 2], ['D5', 1], ['B4', 3], ['C5', 2], ['C5', 1], ['G4', 3],
  ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1], ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
  ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1], ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
  ['D5', 2], ['D5', 1], ['F5', 1.5], ['D5', 0.5], ['B4', 1], ['C5', 3], ['E5', 3],
  ['C5', 1.5], ['G4', 0.5], ['E4', 1], ['G4', 1.5], ['F4', 0.5], ['D4', 1], ['C4', 3],
];
const PROG = ['C', 'C', 'C', 'C', 'G', 'G', 'C', 'C', 'F', 'F', 'C', 'C', 'F', 'F', 'C', 'C', 'G', 'G7', 'C', 'C', 'C', 'G7', 'C'];
const CHORD = { C: ['C3', 'E3', 'G3'], G: ['G2', 'B2', 'D3'], G7: ['G2', 'B2', 'F3'], F: ['F2', 'A2', 'C3'] };
const BEAT = 0.74;
const LOOP_BEATS = PROG.length * 3 + 3;

function buildEvents() {
  const ev = [];
  let b = 0;
  for (const [n, d] of MEL) { ev.push({ beat: b, f: freq(midi(n) + 12), v: 0.2, dur: 2.4 }); b += d; }
  PROG.forEach((c, m) => {
    const [r, t, f] = CHORD[c].map((x) => freq(midi(x) + 12));
    ev.push({ beat: m * 3, f: r, v: 0.11, dur: 2.8 });
    if (m < PROG.length - 1) {
      ev.push({ beat: m * 3 + 1, f: t, v: 0.055, dur: 1.8 });
      ev.push({ beat: m * 3 + 2, f, v: 0.055, dur: 1.8 });
    } else {
      ev.push({ beat: m * 3 + 0.12, f: t, v: 0.06, dur: 3.2 });
      ev.push({ beat: m * 3 + 0.24, f, v: 0.06, dur: 3.2 });
    }
  });
  return ev.sort((a, b2) => a.beat - b2.beat);
}

export class MusicBox {
  constructor() { this.ctx = null; this.muted = false; this.level = 0.55; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3;
    this.master.connect(comp); comp.connect(ctx.destination);
    const dry = ctx.createGain(); dry.gain.value = 0.8; dry.connect(this.master);
    const conv = ctx.createConvolver(); conv.buffer = this.impulse(3.2);
    const wet = ctx.createGain(); wet.gain.value = 0.42; conv.connect(wet); wet.connect(this.master);
    this.bus = ctx.createGain(); this.bus.connect(dry); this.bus.connect(conv);
    this.master.gain.setTargetAtTime(this.level, ctx.currentTime, 1.2);

    this.events = buildEvents();
    this.ei = 0;
    this.loopStart = ctx.currentTime + 0.8;
    this.timer = setInterval(() => this.schedule(), 60);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ctx.suspend(); else if (!this.muted) ctx.resume();
    });
  }

  impulse(sec) {
    const rate = this.ctx.sampleRate, len = Math.floor(rate * sec);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    return buf;
  }

  note(f, time, vel, dur) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur);
    g.connect(this.bus);
    for (const [m, a] of [[1, 1], [2, 0.32], [3, 0.1], [4.17, 0.07]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * m * (1 + (Math.random() - 0.5) * 0.0015);
      const og = ctx.createGain();
      og.gain.setValueAtTime(a, time);
      if (m > 3) og.gain.exponentialRampToValueAtTime(0.0001, time + 0.25);
      o.connect(og); og.connect(g);
      o.start(time); o.stop(time + dur + 0.05);
    }
  }

  schedule() {
    const now = this.ctx.currentTime;
    if (this.ctx.state !== 'running') return;
    for (;;) {
      const e = this.events[this.ei];
      const t = this.loopStart + e.beat * BEAT;
      if (t > now + 0.3) break;
      if (t >= now - 0.05) this.note(e.f, t, e.v, e.dur);
      this.ei++;
      if (this.ei >= this.events.length) { this.ei = 0; this.loopStart += LOOP_BEATS * BEAT; }
    }
  }

  chime(vol = 0.5) {
    if (!this.ctx || this.muted) return;
    const scale = [84, 86, 88, 91, 93, 96];
    const t = this.ctx.currentTime + 0.02;
    let base = Math.floor(Math.random() * 3);
    for (let i = 0; i < 3; i++) this.note(freq(scale[base + i]), t + i * 0.09, 0.09 * vol, 1.4);
  }

  toggle() {
    this.muted = !this.muted;
    if (this.ctx) {
      if (!this.muted) this.ctx.resume();
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.level, this.ctx.currentTime, 0.25);
    }
    return this.muted;
  }
}
