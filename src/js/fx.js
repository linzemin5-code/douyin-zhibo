/* 画布特效层：箱子帧序列、光、粒子、金币 */
const FX = {
  W: 1080, H: 1920, low: false, frames: [], lights: [], coins: [], ready: false,
  BOX_W: 576, CX: 360, CY: 528, NUM_Y: 622,          // 帧图 720×800 内：合盖箱体宽、中心、铭牌中心
  WHITE: [255, 250, 243], GOLD: [240, 205, 128], RICH: [255, 208, 104],
  init(cv) {
    this.cv = cv; this.c = cv.getContext('2d'); this.reset(); this.numCache = {};
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
    [this.off, this.offc] = mk(432, 480);
    let g; [this.dot, g] = mk(64, 64); let r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,246,222,1)'); r.addColorStop(.18, 'rgba(250,220,150,.95)'); r.addColorStop(.45, 'rgba(232,199,122,.28)'); r.addColorStop(1, 'rgba(232,199,122,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const halo = col => { const [c, x] = mk(256, 256), q = x.createRadialGradient(128, 128, 0, 128, 128, 128); [[0, .9], [.12, .62], [.3, .3], [.55, .1], [.8, .022], [1, 0]].forEach(([s, a]) => q.addColorStop(s, `rgba(${col},${a})`)); x.fillStyle = q; x.fillRect(0, 0, 256, 256); return c; };
    this.halo = { [this.WHITE]: halo(this.WHITE), [this.GOLD]: halo(this.GOLD), [this.RICH]: halo(this.RICH) };
    // 光束：上宽下窄，边缘羽化
    const beam = col => { const [c, x] = mk(400, 500); x.filter = 'blur(16px)'; const q = x.createLinearGradient(0, 480, 0, 20); q.addColorStop(0, `rgba(${col},.85)`); q.addColorStop(.35, `rgba(${col},.32)`); q.addColorStop(1, `rgba(${col},0)`); x.fillStyle = q; x.beginPath(); x.moveTo(108, 478); x.lineTo(292, 478); x.lineTo(372, 20); x.lineTo(28, 20); x.fill(); return c; };
    this.beam = { [this.WHITE]: beam(this.WHITE), [this.GOLD]: beam(this.GOLD), [this.RICH]: beam(this.RICH) };
    // 大奖放射光：软边扇形 + 径向衰减
    [this.rays, g] = mk(900, 900); g.translate(450, 450); g.filter = 'blur(5px)';
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + Math.sin(i * 7.3) * .09, w = .035 + .04 * Math.abs(Math.sin(i * 3.7)); g.fillStyle = `rgba(245,212,138,${.28 + .32 * Math.abs(Math.cos(i * 2.1))})`; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 450, a - w, a + w); g.fill(); }
    g.filter = 'none'; g.globalCompositeOperation = 'destination-in'; r = g.createRadialGradient(0, 0, 30, 0, 0, 450); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(.5, 'rgba(0,0,0,.42)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(-450, -450, 900, 900);
  },
  async load(assets, onp) {
    const dec = async b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return createImageBitmap(new Blob([u], { type: 'image/webp' })); };
    const step = this.low ? 2 : 1, n = assets.base.length, jobs = []; let k = 0; this.n = n;
    const pick = i => i % step === 0 || i === n - 1;
    const add = (arr, i, [x, y, b]) => jobs.push(dec(b).then(im => { arr[i] = { im, x, y }; onp(++k / jobs.length); }));
    assets.base.forEach((f, i) => pick(i) && add(this.frames, i, f)); assets.light.forEach((f, i) => pick(i) && f && add(this.lights, i, f));
    assets.coin.forEach((f, i) => add(this.coins, i, f)); await Promise.all(jobs);
    for (const arr of [this.frames, this.lights]) for (let i = 0; i < n; i++) if (!arr[i] && !pick(i)) arr[i] = arr[i - 1];
    this.ready = true;
  },
  /* 合盖箱子的静态图：普通 / 金色描边发光，供网格使用 */
  statics() {
    const mk = () => { const c = document.createElement('canvas'); c.width = 720; c.height = 800; return [c, c.getContext('2d')]; }, f = this.frames[0];
    const [mask, m] = mk(); m.drawImage(f.im, f.x, f.y); m.globalCompositeOperation = 'source-in'; m.fillStyle = '#E8C77A'; m.fillRect(0, 0, 720, 800);
    const [out, o] = mk(); o.shadowColor = 'rgba(232,199,122,.75)'; o.shadowBlur = 46; o.drawImage(mask, 0, 0); o.shadowBlur = 0; for (let a = 0; a < 24; a++) o.drawImage(mask, Math.cos(a / 24 * 6.2832) * 7, Math.sin(a / 24 * 6.2832) * 7);
    this.outline = out; const exp = gold => { const c = document.createElement('canvas'); c.width = 500; c.height = 556; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.scale(500 / 720, 556 / 800); if (gold) g.drawImage(out, 0, 0); g.drawImage(f.im, f.x, f.y); return c.toDataURL('image/webp', .92); };
    return { box: exp(false), gold: exp(true) };
  },
  setSize() { const k = this.low ? .5 : 1; if (this.cv.width !== this.W * k) { this.cv.width = this.W * k; this.cv.height = this.H * k; } this.k = k; },
  reset() { this.box = null; this.parts = []; this.coinList = []; this.ray = 0; this.flash = 0; this.dirty = true; this.rayY = 760; },
  num(n) {
    if (this.numCache[n]) return this.numCache[n];
    const c = document.createElement('canvas'); c.width = 400; c.height = 240; const g = c.getContext('2d'); g.font = '900 190px YudiHeiti'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const m = g.measureText(n), y = 120 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, q = g.createLinearGradient(0, 45, 0, 195);
    q.addColorStop(0, '#fff'); q.addColorStop(.55, '#d9dade'); q.addColorStop(1, '#8f9299'); g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 8; g.shadowOffsetY = 5; g.fillStyle = q; g.fillText(n, 200, y);
    return this.numCache[n] = c;
  },
  /* b: {x,y,w,f(0-1 开盖进度),light,tint,num,a,glow,beam} */
  drawBox(b) {
    const c = this.c, k = b.w / this.BOX_W, ox = b.x - this.CX * k, oy = b.y - this.CY * k, fi = clamp(b.f || 0) * (this.n - 1), i = Math.floor(fi), m = fi - i, a = b.a == null ? 1 : b.a;
    const spr = (arr, j, al) => { const s = arr[j]; if (!s || al <= .003) return; c.globalAlpha = al; c.drawImage(s.im, ox + s.x * k, oy + s.y * k, s.im.width * k, s.im.height * k); };
    const T = b.tint || this.WHITE, L = b.light || 0;
    c.globalCompositeOperation = 'source-over';
    if (b.glow) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = b.glow * a; const r = b.w * 1.15; c.drawImage(this.halo[this.GOLD], b.x - r, b.y - r * .8, r * 2, r * 1.6); }
    if (L > 0) { c.globalCompositeOperation = 'lighter'; const r = b.w * (1.1 + .5 * L); c.globalAlpha = clamp(L * .5) * a; c.drawImage(this.halo[T], b.x - r, b.y - 200 * k - r, r * 2, r * 2); }
    c.globalCompositeOperation = 'source-over';
    if (b.outline) { c.globalAlpha = b.outline * a; c.drawImage(this.outline, ox, oy, 720 * k, 800 * k); }
    spr(this.frames, i, a); if (m > .01 && !this.low) spr(this.frames, Math.min(i + 1, this.n - 1), a * m);
    if (b.num) { c.globalAlpha = a; const w = 330 * k; c.drawImage(this.num(b.num), b.x - w / 2, oy + this.NUM_Y * k - w * .3, w, w * .6); }
    if (L > .01 && this.lights[i]) {
      const o = this.offc, j = m > .5 ? Math.min(i + 1, this.n - 1) : i, s = this.lights[j]; o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, 432, 480); if (s) o.drawImage(s.im, s.x * .6, s.y * .6);
      o.globalCompositeOperation = 'multiply'; o.fillStyle = `rgb(${T})`; o.fillRect(0, 0, 432, 480); if (s) { o.globalCompositeOperation = 'destination-in'; o.drawImage(s.im, s.x * .6, s.y * .6); }
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = clamp(L) * (1 - .4 * clamp((b.f - .3) / .7)) * a; c.drawImage(this.off, ox, oy, 720 * k, 800 * k);
      const open = clamp((b.f - .12) / .6); if (open > 0) { c.globalAlpha = clamp(L * .75) * open * a; const bw = b.w * 1.5, bh = b.w * 1.45; c.drawImage(this.beam[T], b.x - bw / 2, b.y - 78 * k - bh * .96, bw, bh); }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  },
  burst(x, y, n, v, life, size = 1, up = 0) { if (this.low) n = Math.round(n * .35); for (let i = 0; i < n; i++) { const a = Math.random() * 6.2832, s = v * (.35 + .65 * Math.sqrt(Math.random())); this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up, t: 0, life: life * (.6 + .4 * Math.random()), r: (5 + 13 * Math.random() ** 2) * size, drag: 1.9, g: 130 }); } },
  mote(x, y, w) { this.parts.push({ x: x + (Math.random() - .5) * w, y, vx: (Math.random() - .5) * 24, vy: -60 - Math.random() * 110, t: 0, life: 1.6 + Math.random(), r: 3 + Math.random() * 5, drag: .3, g: -8, soft: true }); },
  coin() { const z = Math.random(), s = 62 + 92 * z * z; this.coinList.push({ x: 20 + Math.random() * 1040, y: -90, s, z, vy: 420 + 320 * z, vx: (Math.random() - .5) * 60, f: Math.random() * 24, vf: 14 + Math.random() * 16, r: (Math.random() - .5) * 1.2, vr: (Math.random() - .5) * 1.6 }); if (this.coinList.length > 1) this.coinList.sort((a, b) => a.z - b.z); },
  tick(dt, now) {
    const c = this.c, s = Math.min(dt, 60) / 1000, live = this.box || this.parts.length || this.coinList.length || this.ray > 0 || this.flash > 0;
    if (!live) { if (this.dirty) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv.width, this.cv.height); this.dirty = false; } return; }
    this.dirty = true; c.setTransform(this.k, 0, 0, this.k, 0, 0); c.clearRect(0, 0, 1080, 1920);
    if (this.ray > 0) {
      c.globalCompositeOperation = 'lighter'; const R = 980 * (.55 + .45 * Math.min(1, this.ray)); c.globalAlpha = clamp(this.ray) * .42; c.drawImage(this.halo[this.RICH], 540 - R, this.rayY - R, R * 2, R * 2);
      for (const d of this.low ? [1] : [1, -1]) { c.save(); c.translate(540, this.rayY); c.rotate(d * now / 14000 + (d < 0 ? 1 : 0)); c.globalAlpha = clamp(this.ray) * .62; const q = R * 1.25; c.drawImage(this.rays, -q, -q, q * 2, q * 2); c.restore(); }
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
    if (this.box) this.drawBox(this.box);
    if (this.parts.length) {
      c.globalCompositeOperation = 'lighter'; let w = 0;
      for (const p of this.parts) {
        p.t += s; if (p.t >= p.life) continue; const d = Math.exp(-p.drag * s); p.vx *= d; p.vy = p.vy * d + p.g * s; p.x += p.vx * s; p.y += p.vy * s;
        const q = p.t / p.life; c.globalAlpha = p.soft ? Math.sin(q * Math.PI) * .6 : Math.pow(1 - q, 1.3); const r = p.r * (p.soft ? 1 : 1.6 - .6 * q) * 1.6; c.drawImage(this.dot, p.x - r, p.y - r, r * 2, r * 2); this.parts[w++] = p;
      } this.parts.length = w; c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
    if (this.coinList.length) {
      let w = 0; for (const p of this.coinList) {
        p.vy += 260 * s; p.x += p.vx * s; p.y += p.vy * s; p.f += p.vf * s; p.r += p.vr * s; if (p.y > 2020) continue; const s2 = this.coins[Math.floor(p.f) % this.coins.length];
        const co = Math.cos(p.r) * this.k, si = Math.sin(p.r) * this.k, q = p.s / 144; c.setTransform(co, si, -si, co, p.x * this.k, p.y * this.k); c.globalAlpha = .45 + .55 * p.z; c.drawImage(s2.im, (s2.x - 88) * q, (s2.y - 88) * q, s2.im.width * q, s2.im.height * q); this.coinList[w++] = p;
      } this.coinList.length = w; c.setTransform(this.k, 0, 0, this.k, 0, 0); c.globalAlpha = 1;
    }
    if (this.flash > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = clamp(this.flash); const R = 1700; c.drawImage(this.halo[this.RICH], 540 - R, this.rayY - R, R * 2, R * 2); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
  },
};
