/* 画布特效层：箱子帧序列、光、粒子、金币 */
const FX = {
  W: 1080, H: 1920, low: false, frames: [], lights: [], coins: [], ready: false,
  BOX_W: 610, CX: 369, CY: 520, NUM_X: 392, NUM_Y: 624, SKEW: -.107, KNOB: 8 / 51,   // 帧图 720×800 内：合盖箱体宽、中心、门板编号位置与斜度；前 8 帧只转旋钮
  RC: [[206, 216, 230], [88, 232, 148], [82, 184, 255], [188, 134, 255], [255, 204, 88], [255, 104, 150]], LED: [255, 226, 168],
  WHITE: [255, 250, 243], GOLD: [240, 205, 128], RICH: [255, 208, 104],
  init(cv) {
    this.cv = cv; this.c = cv.getContext('2d'); this.reset(); this.numCache = {};
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
    [this.off, this.offc] = mk(432, 480);
    let g; [this.dot, g] = mk(64, 64); let r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,246,222,1)'); r.addColorStop(.18, 'rgba(250,220,150,.95)'); r.addColorStop(.45, 'rgba(232,199,122,.28)'); r.addColorStop(1, 'rgba(232,199,122,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    [this.glow, this.glowc] = mk(360, 640); [this.shadow, g] = mk(240, 120); g.scale(2, 1); r = g.createRadialGradient(60, 60, 0, 60, 60, 60); r.addColorStop(0, 'rgba(10,2,24,.9)'); r.addColorStop(.55, 'rgba(10,2,24,.55)'); r.addColorStop(1, 'rgba(10,2,24,0)'); g.fillStyle = r; g.fillRect(0, 0, 120, 120);
    this.mk = mk; this.cache = {}; for (let i = 0; i < 12; i++) this.hues[i] = this.hsl(i * 30);
    // 大奖放射光：软边扇形 + 径向衰减
    [this.rays, g] = mk(900, 900); g.translate(450, 450); g.filter = 'blur(5px)';
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + Math.sin(i * 7.3) * .09, w = .035 + .04 * Math.abs(Math.sin(i * 3.7)); g.fillStyle = `rgba(245,212,138,${.28 + .32 * Math.abs(Math.cos(i * 2.1))})`; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 450, a - w, a + w); g.fill(); }
    g.filter = 'none'; g.globalCompositeOperation = 'destination-in'; r = g.createRadialGradient(0, 0, 30, 0, 0, 450); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(.5, 'rgba(0,0,0,.42)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(-450, -450, 900, 900);
    // 炫彩边光：三张七彩晕边，轮流淡入淡出
    this.aura = [0, 1, 2].map(i => { const [c, x] = mk(180, 320), q = x.createConicGradient(i * 2.094, 90, 160); for (let k = 0; k <= 12; k++) q.addColorStop(k / 12, `rgb(${this.hsl(k * 30)})`); x.fillStyle = q; x.fillRect(0, 0, 180, 320); x.globalCompositeOperation = 'destination-in'; x.translate(90, 160); x.scale(1, 320 / 180); const m = x.createRadialGradient(0, 0, 66, 0, 0, 119); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, '#000'); x.fillStyle = m; x.fillRect(-90, -90, 180, 180); return c; });
    // 炫彩放射光：每一束一个色相
    [this.raysR, g] = mk(900, 900); g.translate(450, 450); g.filter = 'blur(6px)';
    for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2, w = .045 + .035 * Math.abs(Math.sin(i * 2.7)); g.fillStyle = `hsla(${i * 24 % 360},100%,68%,${.45 + .3 * Math.abs(Math.cos(i * 1.9))})`; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 450, a - w, a + w); g.fill(); }
    g.filter = 'none'; g.globalCompositeOperation = 'destination-in'; g.fillStyle = r; g.fillRect(-450, -450, 900, 900);
  },
  hues: [], hsl(h, l = .66) { const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; },
  rainbow(now) { return this.hues[Math.floor(now / 170) % 12]; },          // 平滑转色，不闪烁
  /* 按颜色缓存光斑贴图；颜色量化，避免渐变时无限生成 */
  sprite(kind, col) {
    const q = col.map(v => Math.min(255, Math.round(v / 12) * 12)), key = kind + q; if (this.cache[key]) return this.cache[key]; let c, x;
    if (kind === 'halo') { [c, x] = this.mk(256, 256); const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); [[0, .9], [.12, .62], [.3, .3], [.55, .1], [.8, .022], [1, 0]].forEach(([s, a]) => g.addColorStop(s, `rgba(${q},${a})`)); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }
    else if (kind === 'dot') { [c, x] = this.mk(64, 64); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); [[0, '255,255,255', 1], [.2, q, .95], [.45, q, .3], [1, q, 0]].forEach(([s, k, a]) => g.addColorStop(s, `rgba(${k},${a})`)); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
    else if (kind === 'beam') { [c, x] = this.mk(400, 500); x.filter = 'blur(16px)'; const g = x.createLinearGradient(0, 480, 0, 20); g.addColorStop(0, `rgba(${q},.85)`); g.addColorStop(.35, `rgba(${q},.32)`); g.addColorStop(1, `rgba(${q},0)`); x.fillStyle = g; x.beginPath(); x.moveTo(108, 478); x.lineTo(292, 478); x.lineTo(372, 20); x.lineTo(28, 20); x.fill(); }
    else { const l = this.led, w = l.im.width + 100, h = l.im.height + 100, [m, y] = this.mk(w, h); y.drawImage(l.im, 50, 50); y.globalCompositeOperation = 'source-in'; y.fillStyle = `rgb(${q})`; y.fillRect(0, 0, w, h); [c, x] = this.mk(w, h); x.shadowColor = `rgb(${q})`; x.shadowBlur = 34; x.drawImage(m, 0, 0); x.shadowBlur = 14; x.drawImage(m, 0, 0); x.shadowBlur = 0; x.globalAlpha = .45; x.globalCompositeOperation = 'lighter'; x.drawImage(l.im, 50, 50); }
    return this.cache[key] = c;
  },
  async load(assets, onp) {
    const dec = async b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return createImageBitmap(new Blob([u], { type: 'image/webp' })); };
    const step = this.low ? 2 : 1, n = assets.base.length, jobs = []; let k = 0; this.n = n;
    const pick = i => i % step === 0 || i === n - 1;
    const add = (arr, i, [x, y, b]) => jobs.push(dec(b).then(im => { arr[i] = { im, x, y }; onp(++k / jobs.length); }));
    assets.base.forEach((f, i) => pick(i) && add(this.frames, i, f)); assets.light.forEach((f, i) => pick(i) && f && add(this.lights, i, f));
    assets.coin.forEach((f, i) => add(this.coins, i, f)); const L = []; add(L, 0, assets.led); await Promise.all(jobs);
    for (const arr of [this.frames, this.lights]) for (let i = 0; i < n; i++) if (!arr[i] && !pick(i)) arr[i] = arr[i - 1];
    this.led = L[0]; this.ready = true;
  },
  /* 合盖箱子的静态图：普通 / 金色描边发光，供网格使用 */
  statics() {
    const mk = () => { const c = document.createElement('canvas'); c.width = 720; c.height = 800; return [c, c.getContext('2d')]; }, f = this.frames[0];
    const [mask, m] = mk(); m.drawImage(f.im, f.x, f.y); m.globalCompositeOperation = 'source-in'; m.fillStyle = '#E8C77A'; m.fillRect(0, 0, 720, 800);
    const [out, o] = mk(); o.shadowColor = 'rgba(232,199,122,.75)'; o.shadowBlur = 46; o.drawImage(mask, 0, 0); o.shadowBlur = 0; for (let a = 0; a < 24; a++) o.drawImage(mask, Math.cos(a / 24 * 6.2832) * 7, Math.sin(a / 24 * 6.2832) * 7);
    this.outline = out; const exp = gold => { const c = document.createElement('canvas'); c.width = 500; c.height = 556; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.scale(500 / 720, 556 / 800); if (gold) g.drawImage(out, 0, 0); g.drawImage(f.im, f.x, f.y); return c.toDataURL('image/webp', .92); };
    
    const lc = document.createElement('canvas'); lc.width = 500; lc.height = 556; const lg = lc.getContext('2d'), sp = this.sprite('led', this.LED); lg.scale(500 / 720, 556 / 800); lg.drawImage(sp, this.led.x - 50, this.led.y - 50);
    return { box: exp(false), gold: exp(true), led: lc.toDataURL('image/webp', .9) };
  },
  setSize() { const k = this.low ? .5 : 1; if (this.cv.width !== this.W * k) { this.cv.width = this.W * k; this.cv.height = this.H * k; } this.k = k; },
  reset(soft) { this.box = null; if (!soft) { this.parts = []; this.coinList = []; this.rings = []; this.paper = []; } this.ray = 0; this.rayRb = false; this.flash = 0; this.dirty = true; this.rayY = 760; },
  num(n) {
    if (this.numCache[n]) return this.numCache[n];
    const c = document.createElement('canvas'); c.width = 400; c.height = 240; const g = c.getContext('2d'); g.font = '900 190px YudiHeiti'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const m = g.measureText(n), y = 120 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, q = g.createLinearGradient(0, 45, 0, 195);
    q.addColorStop(0, '#fff'); q.addColorStop(.55, '#d9dade'); q.addColorStop(1, '#8f9299'); g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 8; g.shadowOffsetY = 5; g.fillStyle = q; g.fillText(n, 200, y);
    return this.numCache[n] = c;
  },
  /* b: {x,y,w,f(0-1 开盖进度),light,tint,rb(炫彩),num,a,glow,led,outline} */
  drawBox(b, now) {
    const c = this.c, k = b.w / this.BOX_W, ox = b.x - this.CX * k, oy = b.y - this.CY * k, fi = clamp(b.f || 0) * (this.n - 1), i = Math.floor(fi), m = fi - i, a = b.a == null ? 1 : b.a;
    const spr = (arr, j, al) => { const s = arr[j]; if (!s || al <= .003) return; c.globalAlpha = al; c.drawImage(s.im, ox + s.x * k, oy + s.y * k, s.im.width * k, s.im.height * k); };
    const T = b.rb ? this.rainbow(now) : b.tint || this.WHITE, L = b.light || 0, led = b.rb ? T : b.led || this.LED;
    if (b.glow) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = clamp(b.glow) * a; const r = b.w * 1.15; c.drawImage(this.sprite('halo', b.led ? led : this.GOLD), b.x - r, b.y - r * .8, r * 2, r * 1.6); }
    if (L > 0) { c.globalCompositeOperation = 'lighter'; const r = b.w * (1.1 + .5 * L); c.globalAlpha = clamp(L * .55) * a; c.drawImage(this.sprite('halo', T), b.x - r, b.y - 170 * k - r, r * 2, r * 2); }
    c.globalCompositeOperation = 'source-over';
    if (b.outline) { c.globalAlpha = b.outline * a; c.drawImage(this.outline, ox, oy, 720 * k, 800 * k); }
    spr(this.frames, i, a); if (m > .01 && !this.low) spr(this.frames, Math.min(i + 1, this.n - 1), a * m);
    const ls = this.sprite('led', led); c.globalAlpha = a; c.drawImage(ls, ox + (this.led.x - 50) * k, oy + (this.led.y - 50) * k, ls.width * k, ls.height * k);
    if (b.num) { const w = 264 * k; c.save(); c.translate(ox + this.NUM_X * k, oy + this.NUM_Y * k); c.transform(1, this.SKEW, 0, 1, 0, 0); c.drawImage(this.num(b.num), -w / 2, -w * .3, w, w * .6); c.restore(); }
    if (L > .01 && this.lights[i]) {
      const o = this.offc, j = m > .5 ? Math.min(i + 1, this.n - 1) : i, s = this.lights[j]; o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, 432, 480); if (s) o.drawImage(s.im, s.x * .6, s.y * .6);
      o.globalCompositeOperation = 'multiply'; o.fillStyle = `rgb(${T})`; o.fillRect(0, 0, 432, 480); if (s) { o.globalCompositeOperation = 'destination-in'; o.drawImage(s.im, s.x * .6, s.y * .6); }
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = clamp(L) * (1 - .35 * clamp((b.f - .4) / .6)) * a; c.drawImage(this.off, ox, oy, 720 * k, 800 * k);
      const open = clamp((b.f - .24) / .5); if (open > 0) { c.globalAlpha = clamp(L * .8) * open * a; const bw = b.w * 1.6, bh = b.w * 1.5; c.drawImage(this.sprite('beam', T), b.x - bw / 2, b.y - 95 * k - bh * .96, bw, bh); }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  },
  ring(x, y, R, col, life = .7, w = 16) { this.rings.push({ x, y, R, col, life, w, t: 0 }); },       // col 为空 = 炫彩环
  /* 光点沿弧线飞向目标（奖池里的那一行） */
  fly(x0, y0, x1, y1, col, n, ms) { if (this.low) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) this.parts.push({ x: x0, y: y0, x0: x0 + (Math.random() - .5) * 220, y0: y0 + (Math.random() - .5) * 120, x1, y1, cx: (x0 + x1) / 2 + (Math.random() - .3) * 320, cy: Math.min(y0, y1) - 80 - Math.random() * 180, t: -i * .007, life: ms / 1000, r: 9 + Math.random() * 9, im: this.sprite('dot', col), fly: true }); },
  confetti(n) { if (this.low) n = Math.round(n * .3); for (let i = 0; i < n; i++) { const L = i % 2, a = (L ? -1 : 1) * (.35 + Math.random() * .75) - Math.PI / 2, v = 1100 + Math.random() * 1300; this.paper.push({ x: L ? 1100 : -20, y: 1150 + Math.random() * 200, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 13 + Math.random() * 15, h: 20 + Math.random() * 22, r: Math.random() * 6.28, vr: (Math.random() - .5) * 9, p: Math.random() * 6.28, vp: 5 + Math.random() * 7, col: `rgb(${this.hues[Math.floor(Math.random() * 12)]})` }); } },
  burst(x, y, n, v, life, size = 1, up = 0, col) { if (this.low) n = Math.round(n * .35); for (let i = 0; i < n; i++) { const a = Math.random() * 6.2832, s = v * (.35 + .65 * Math.sqrt(Math.random())); this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up, t: 0, life: life * (.6 + .4 * Math.random()), r: (5 + 13 * Math.random() ** 2) * size, drag: 1.9, g: 130, im: col === 'rb' ? this.sprite('dot', this.hues[i % 12]) : col ? this.sprite('dot', col) : null }); } },
  mote(x, y, w, col) { this.parts.push({ x: x + (Math.random() - .5) * w, y, vx: (Math.random() - .5) * 24, vy: -60 - Math.random() * 110, t: 0, life: 1.6 + Math.random(), r: 3 + Math.random() * 5, drag: .3, g: -8, soft: true, im: col ? this.sprite('dot', col) : null }); },
  coin() { const z = Math.random(), s = 62 + 92 * z * z; this.coinList.push({ x: 20 + Math.random() * 1040, y: -90, s, z, vy: 420 + 320 * z, vx: (Math.random() - .5) * 60, f: Math.random() * 24, vf: 14 + Math.random() * 16, r: (Math.random() - .5) * 1.2, vr: (Math.random() - .5) * 1.6 }); if (this.coinList.length > 1) this.coinList.sort((a, b) => a.z - b.z); },
  tick(dt, now) {
    const c = this.c, s = Math.min(dt, 60) / 1000, live = this.box || this.parts.length || this.coinList.length || this.rings.length || this.paper.length || this.ray > 0 || this.flash > 0;
    if (!live) { if (this.dirty) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv.width, this.cv.height); this.dirty = false; } return; }
    this.dirty = true; c.setTransform(this.k, 0, 0, this.k, 0, 0); c.clearRect(0, 0, 1080, 1920);
    if (this.ray > 0) {                       // 放射光都很柔，在 1/3 分辨率的小画布上合成后一次放大，省掉大半填充量
      const g = this.glowc, R = 980 * (.55 + .45 * Math.min(1, this.ray)), A = clamp(this.ray); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, 360, 640); g.setTransform(1 / 3, 0, 0, 1 / 3, 0, 0);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = A * .42; g.drawImage(this.sprite('halo', this.RICH), 540 - R, this.rayY - R, R * 2, R * 2);
      if (this.rayRb && !this.low) for (let i = 0; i < 3; i++) { const a = now / 2600 + i * 2.094, q = R * .8; g.globalAlpha = A * .34; g.drawImage(this.sprite('halo', this.hues[i * 4]), 540 + Math.cos(a) * 300 - q, this.rayY + Math.sin(a) * 260 - q, q * 2, q * 2); }
      for (const d of this.low ? [1] : [1, -1]) { g.save(); g.translate(540, this.rayY); g.rotate(d * now / 14000 + (d < 0 ? 1 : 0)); g.globalAlpha = A * .62; const q = R * 1.25; g.drawImage(this.rayRb ? this.raysR : this.rays, -q, -q, q * 2, q * 2); g.restore(); }
      if (this.rayRb) this.aura.forEach((im, i) => { const v = Math.cos(now / 955 - i * 2.094); if (v > -.5) { g.globalAlpha = A * .5 * (v + .5) / 1.5; g.drawImage(im, 0, 0, 1080, 1920); } });
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1; c.drawImage(this.glow, 0, 0, 1080, 1920);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = .62 * clamp(this.ray * 1.6); c.drawImage(this.shadow, 60, this.rayY - 230, 960, 460); c.globalAlpha = 1;   // 数字背后的软阴影，代替逐帧重算的投影
    }
    if (this.box) this.drawBox(this.box, now);
    if (this.rings.length) {
      c.globalCompositeOperation = 'lighter'; this.rings = this.rings.filter(r => (r.t += s) < r.life);
      for (const r of this.rings) { const p = r.t / r.life, e = 1 - Math.pow(1 - p, 3), R = r.R * (.35 + 1.65 * e); let st; if (r.col) st = `rgb(${r.col})`; else { st = c.createConicGradient(p * 2, r.x, r.y); for (let i = 0; i <= 12; i++) st.addColorStop(i / 12, `rgb(${this.hues[i % 12]})`); } c.strokeStyle = st; for (const [w, a] of [[r.w * 2.6, .16], [r.w, .5], [r.w * .3, .9]]) { c.globalAlpha = a * (1 - p) * (1 - p); c.lineWidth = Math.max(.5, w * (1 - p * .6)); c.beginPath(); c.arc(r.x, r.y, R, 0, 6.2832); c.stroke(); } }
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
    if (this.parts.length) {
      c.globalCompositeOperation = 'lighter'; let w = 0;
      for (const p of this.parts) {
        p.t += s; if (p.t >= p.life) continue;
        if (p.fly) { this.parts[w++] = p; if (p.t < 0) continue; const q = Ease.io(p.t / p.life), u = 1 - q, x = u * u * p.x0 + 2 * u * q * p.cx + q * q * p.x1, y = u * u * p.y0 + 2 * u * q * p.cy + q * q * p.y1, r = p.r * (1.9 - .8 * q); c.globalAlpha = Math.min(1, p.t * 12); c.drawImage(p.im, x - r, y - r, r * 2, r * 2); continue; } const d = Math.exp(-p.drag * s); p.vx *= d; p.vy = p.vy * d + p.g * s; p.x += p.vx * s; p.y += p.vy * s;
        const q = p.t / p.life; c.globalAlpha = p.soft ? Math.sin(q * Math.PI) * .6 : Math.pow(1 - q, 1.3); const r = p.r * (p.soft ? 1 : 1.6 - .6 * q) * 1.6; c.drawImage(p.im || this.dot, p.x - r, p.y - r, r * 2, r * 2); this.parts[w++] = p;
      } this.parts.length = w; c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
    if (this.coinList.length) {
      let w = 0; for (const p of this.coinList) {
        p.vy += 260 * s; p.x += p.vx * s; p.y += p.vy * s; p.f += p.vf * s; p.r += p.vr * s; if (p.y > 2020) continue; const s2 = this.coins[Math.floor(p.f) % this.coins.length];
        const co = Math.cos(p.r) * this.k, si = Math.sin(p.r) * this.k, q = p.s / 144; c.setTransform(co, si, -si, co, p.x * this.k, p.y * this.k); c.globalAlpha = .45 + .55 * p.z; c.drawImage(s2.im, (s2.x - 88) * q, (s2.y - 88) * q, s2.im.width * q, s2.im.height * q); this.coinList[w++] = p;
      } this.coinList.length = w; c.setTransform(this.k, 0, 0, this.k, 0, 0); c.globalAlpha = 1;
    }
    if (this.paper.length) {
      let w = 0; for (const p of this.paper) { const d = Math.exp(-1.35 * s); p.vx *= d; p.vy = p.vy * d + 620 * s; p.x += p.vx * s + Math.sin(p.p * .5) * 40 * s; p.y += p.vy * s; p.r += p.vr * s; p.p += p.vp * s; if (p.y > 1990) continue; const sy = Math.cos(p.p), co = Math.cos(p.r) * this.k, si = Math.sin(p.r) * this.k; c.setTransform(co, si, -si * sy, co * sy, p.x * this.k, p.y * this.k); c.globalAlpha = .7 + .3 * Math.abs(sy); c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); this.paper[w++] = p; }
      this.paper.length = w; c.setTransform(this.k, 0, 0, this.k, 0, 0); c.globalAlpha = 1;
    }
    if (this.flash > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = clamp(this.flash); const R = 1700; c.drawImage(this.sprite('halo', this.RICH), 540 - R, this.rayY - R, R * 2, R * 2); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
  },
};
