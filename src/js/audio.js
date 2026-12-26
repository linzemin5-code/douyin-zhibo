/* 音效：全部用 WebAudio 实时合成，无任何外部采样。每个音效都写成 (引擎, 起始时间)，
   因此同一套代码也能离线渲染（演示视频的声轨就是这样生成的）。 */
class SoundBank {
  constructor(ctx, dest) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -10; lim.ratio.value = 6; lim.attack.value = .004; lim.release.value = .2;
    const top = ctx.createDynamicsCompressor(); top.threshold.value = -4; top.knee.value = 2; top.ratio.value = 20; top.attack.value = .001; top.release.value = .1;
    this.master.connect(lim).connect(top).connect(dest);
    // 混响：衰减噪声脉冲
    const len = ctx.sampleRate * 2.2, ir = ctx.createBuffer(2, len, ctx.sampleRate); let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
    this.rnd = rnd;
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) { lp += (rnd() - lp) * .45; d[i] = lp * Math.pow(1 - i / len, 3.2); } }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir;
    const vg = ctx.createGain(); vg.gain.value = .55; this.verb.connect(vg).connect(this.master);
    const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = n.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = rnd();
    this.noiseBuf = n; this.pl = {}; this.newGroup();
  }
  newGroup() { this.group = this.ctx.createGain(); this.group.connect(this.master); this.send = this.ctx.createGain(); this.send.connect(this.verb); this.group.connect(this.send); this.send.gain.value = .35; }
  stopAll() { const g = this.group, s = this.send, t = this.ctx.currentTime; for (const x of [g, s]) { x.gain.setTargetAtTime(0, t, .03); } setTimeout(() => { g.disconnect(); s.disconnect(); }, 400); this.newGroup(); }
  tone(t, f, { type = 'sine', a = .004, d = .5, g = .2, to, lp } = {}) {
    const c = this.ctx, o = c.createOscillator(), e = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d * .7);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(.0001, t + a + d);
    let n = o; if (lp) { const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp; o.connect(f2); n = f2; }
    n.connect(e).connect(this.group); o.start(t); o.stop(t + a + d + .05);
  }
  noise(t, { d = .1, a = .002, g = .1, type = 'bandpass', f = 2000, to, q = 1 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), e = c.createGain(); s.buffer = this.noiseBuf; s.loop = true;
    b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(.0001, t + a + d);
    s.connect(b).connect(e).connect(this.group); s.start(t); s.stop(t + a + d + .05);
  }
  pluck(t, f, g = .3, bright = .5) {          // Karplus–Strong 拨弦，近似古筝
    const c = this.ctx, k = f + '|' + bright;
    if (!this.pl[k]) {
      const sr = c.sampleRate, N = Math.round(sr / f), b = c.createBuffer(1, sr * 1.8, sr), d = b.getChannelData(0); let p = 0;
      for (let i = 0; i < N; i++) { p += (this.rnd() - p) * (.25 + bright * .6); d[i] = p; }
      const damp = .996 - Math.min(.012, f / 220000);
      for (let i = N; i < d.length; i++) d[i] = damp * .5 * (d[i - N] + d[i - N + 1 > 0 ? i - N + 1 : 0]);
      for (let i = 0; i < 400; i++) d[d.length - 1 - i] *= i / 400;
      this.pl[k] = b;
    }
    const s = c.createBufferSource(), e = c.createGain(); s.buffer = this.pl[k]; e.gain.value = g; s.connect(e).connect(this.group); s.start(t);
  }
  bell(t, f, g = .14, d = 2) { [[1, 1, 1], [2.756, .42, .55], [5.404, .18, .3], [.5, .3, 1.1]].forEach(([r, a, l]) => this.tone(t, f * r, { d: d * l, g: g * a, a: .003 })); }
  pad(t, fs, d, g = .05) {
    for (const f of fs) for (const det of [-3, 4]) {
      const c = this.ctx, o = c.createOscillator(), l = c.createBiquadFilter(), e = c.createGain(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det;
      l.type = 'lowpass'; l.frequency.setValueAtTime(300, t); l.frequency.linearRampToValueAtTime(1800, t + d * .5);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + d * .45); e.gain.linearRampToValueAtTime(0, t + d);
      o.connect(l).connect(e).connect(this.group); o.start(t); o.stop(t + d + .05);
    }
  }
  /* 玉帝语音：离线合成好的 mp3，解码后播放 */
  async loadVoices(map) { this.voices = {}; await Promise.all(Object.entries(map).map(async ([k, b]) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); this.voices[k] = await this.ctx.decodeAudioData(u.buffer); })); }
  voice(k, t) { const b = this.voices && this.voices[k]; if (!b) return; const s = this.ctx.createBufferSource(), e = this.ctx.createGain(); s.buffer = b; e.gain.value = .5; s.connect(e).connect(this.group); s.start(t); }
  play(name, t = this.ctx.currentTime + .01) { if (name.startsWith('v:')) this.voice(name.slice(2), t); else SFX[name](this, t); }
}
const N = { D3: 146.83, A3: 220, B3: 246.94, D4: 293.66, E4: 329.63, Fs4: 369.99, G4: 392, A4: 440, B4: 493.88, D5: 587.33, E5: 659.26, Fs5: 739.99, A5: 880, B5: 987.77, D6: 1174.66, E6: 1318.5, Fs6: 1480, A6: 1760 };
const SFX = {
  tap(s, t) { s.tone(t, 320, { to: 180, d: .07, g: .16 }); s.noise(t, { d: .02, g: .05, f: 3200 }); },
  pick(s, t) { s.tone(t, 190, { to: 95, d: .16, g: .3 }); s.noise(t, { d: .025, g: .09, f: 2600 }); s.pluck(t + .05, N.D5, .3); s.pluck(t + .15, N.A5, .26); s.bell(t + .6, N.D6, .05, 1.2); },
  open(s, t) {
    s.noise(t, { d: .018, g: .22, f: 3400, q: 2 }); s.noise(t + .07, { d: .03, g: .16, f: 1900, q: 2 }); s.tone(t + .07, 130, { to: 70, d: .14, g: .22 });
    s.noise(t + .1, { d: 1.5, a: .5, g: .035, f: 350, to: 2400, q: .8 }); s.pad(t + .1, [N.D3, N.A3, N.D4], 2, .035);
  },
  // 蓄力升级：五声音阶逐级上行，级别越高越亮
  ...Object.fromEntries([N.D4, N.E4, N.A4, N.B4, N.D5, N.A5].map((f, i) => ['c' + i, (s, t) => { s.noise(t, { d: .02, g: .12, f: 3000 + i * 300, q: 2 }); s.tone(t, f / 2, { to: f, d: .3, g: .1, type: 'triangle' }); s.pluck(t, f, .3 + i * .02, .5 + i * .07); s.pluck(t + .05, f * 1.5, .16, .6); if (i > 2) s.bell(t + .03, f * 2, .05, 1.2); if (i === 5) { s.bell(t + .1, N.D6, .08, 2); s.pad(t, [N.D4, N.A4, N.D5], 1.4, .04); } }])),
  slam(s, t) { s.tone(t, 120, { to: 42, d: .42, g: .5 }); s.noise(t, { d: .07, g: .14, type: 'lowpass', f: 1400 }); },
  hit(s, t) { s.pluck(t, N.A5, .2, .8); s.bell(t + .02, N.E6, .05, .9); },
  small(s, t) { s.bell(t, N.A5, .11, 1.3); s.bell(t + .14, N.E5, .09, 1.6); },
  mid(s, t) { [N.D5, N.Fs5, N.A5, N.D6].forEach((f, i) => s.pluck(t + i * .075, f, .26)); s.bell(t + .3, N.D6, .1, 2.2); s.pad(t, [N.D4, N.A4], 1.6, .03); },
  ring(s, t) { [[0, N.D5], [.17, N.E5], [.34, N.A5], [.68, N.B5], [.85, N.A5], [1.19, N.E5]].forEach(([d, f]) => { s.pluck(t + d, f, .62, .7); s.bell(t + d, f * 2, .05, .6); }); },
  answer(s, t) { s.tone(t, 260, { to: 160, d: .08, g: .16 }); s.pluck(t + .04, N.A4, .26); s.pluck(t + .14, N.D5, .26); },
  offer(s, t) { s.pluck(t, N.D4, .3); s.pluck(t + .02, N.A4, .26); s.bell(t + .02, N.A5, .11, 2); },
  deal(s, t) { s.tone(t, 110, { to: 62, d: .35, g: .34 }); [N.D4, N.A4, N.D5, N.Fs5].forEach((f, i) => s.pluck(t + i * .05, f, .28)); s.bell(t + .22, N.D6, .11, 2.4); s.pad(t, [N.D3, N.A3, N.Fs4], 2.2, .035); },
  nodeal(s, t) { s.tone(t, 98, { to: 50, d: .3, g: .4 }); s.noise(t, { d: .06, g: .09, type: 'lowpass', f: 900 }); s.pluck(t + .16, N.A4, .3, .8); s.pluck(t + .3, N.E5, .3, .8); },
  heart(s, t) { s.tone(t, 72, { to: 40, a: .012, d: .17, g: .75 }); s.tone(t, 144, { to: 80, a: .01, d: .09, g: .12 }); s.tone(t + .24, 60, { to: 36, a: .014, d: .2, g: .5 }); },
  jackpot(s, t) {
    s.tone(t, 82, { to: 36, d: 1.3, g: .6 }); s.noise(t, { d: 2.4, a: .02, g: .05, type: 'highpass', f: 5200 });
    [N.D4, N.E4, N.Fs4, N.A4, N.B4, N.D5, N.E5, N.Fs5, N.A5, N.B5, N.D6, N.E6, N.Fs6, N.A6].forEach((f, i) => s.pluck(t + .04 + i * .05, f, .22, .7));
    s.pad(t, [N.D3, N.A3, N.D4, N.Fs4], 3, .05); s.pad(t + 2.2, [N.G4 / 2, N.B3, N.D4, N.G4], 2, .04); s.pad(t + 3.6, [N.D3, N.A3, N.D4, N.A4], 2.6, .05);
    [[.75, N.D6], [.8, N.Fs5], [2.3, N.B5], [2.9, N.D6], [3.7, N.Fs6], [3.75, N.A5]].forEach(([d, f]) => s.bell(t + d, f, .1, 3));
    [N.G4, N.B4, N.D5, N.G4 * 2].forEach((f, i) => s.pluck(t + 2.3 + i * .09, f, .26)); [N.D4, N.A4, N.D5, N.Fs5, N.A5].forEach((f, i) => s.pluck(t + 3.7 + i * .08, f, .28));
  },
  success(s, t) {
    s.pad(t, [N.G4 / 2, N.B3, N.D4], 1.5, .045); s.pad(t + 1.1, [N.A3, N.E4, N.A4], 1.5, .045); s.pad(t + 2.2, [N.D3, N.A3, N.D4, N.Fs4], 3.6, .055);
    [[0, N.G4], [.14, N.B4], [.28, N.D5], [.56, N.B5], [1.1, N.A4], [1.24, N.D5], [1.38, N.E5], [1.66, N.A5], [2.2, N.D4], [2.26, N.A4], [2.32, N.D5], [2.38, N.Fs5], [2.44, N.A5], [2.5, N.D6], [3.4, N.A5], [3.6, N.B5], [3.8, N.D6], [4.2, N.Fs6]].forEach(([d, f]) => s.pluck(t + d, f, .28, .6));
    s.tone(t + 2.2, 82, { to: 40, d: .9, g: .45 }); s.bell(t + 2.25, N.D6, .13, 3.2); s.bell(t + 3.1, N.A5, .09, 2.6); s.bell(t + 4.2, N.Fs6, .07, 2.6);
  },
  fail(s, t) { s.pluck(t, N.A4, .28); s.pluck(t + .22, N.B4, .24); s.pluck(t + .5, N.D5, .28); s.bell(t + .5, N.D5, .08, 2.4); s.pad(t, [N.D4, N.A4], 2.4, .03); },
};
const Sound = {
  bank: null, voice: true, vol: .7, muted: false, log: null,   // log：录演示视频时记录 [音效名, 时间]
  unlock() {
    if (!this.bank) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { const c = new C(); this.bank = new SoundBank(c, c.destination); this.bank.loadVoices(ASSETS.voice).catch(() => {}); this.apply(); } catch (e) { return; } }
    if (this.bank.ctx.state === 'suspended') this.bank.ctx.resume().catch(() => {});
  },
  apply() { if (this.bank) this.bank.master.gain.setTargetAtTime(this.muted ? 0 : this.vol * 3.1, this.bank.ctx.currentTime, .02); },
  play(name) { if (this.log) this.log.push([name, performance.now()]); this.unlock(); if (this.bank && this.bank.ctx.state !== 'closed') this.bank.play(name); },
  say(k) { if (this.voice) this.play('v:' + k); },
  stop() { if (this.log) this.log.push(['stop', performance.now()]); if (this.bank) this.bank.stopAll(); },
};
