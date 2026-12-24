/* 统一时钟的动画引擎：所有画面动画都走这里，撤销/重开时一次性清掉 */
const Anim = {
  now: 0, list: [], ambient: new Set(),
  run(ms, cb, ease = Ease.out) { return new Promise(res => { this.list.push({ t0: this.now, ms, cb, ease, res }); cb(ease(0), 0); }); },
  wait(ms) { return this.run(ms, () => {}); },
  hold(ms) { return new Promise(res => { const a = { t0: this.now, ms, cb() {}, ease: Ease.lin, res, skippable: true }; this.list.push(a); }); },  // 可用空格/点击跳过的停留
  skip() { let hit = false; for (const a of this.list) if (a.skippable) { a.ms = 0; hit = true; } return hit; },
  every(fn) { this.ambient.add(fn); return () => this.ambient.delete(fn); },
  clear() { this.list = []; this.ambient.clear(); },
  tick(dt) {
    this.now += dt; const L = this.list; let done = null;
    for (const a of L) { const p = a.ms <= 0 ? 1 : Math.min(1, (this.now - a.t0) / a.ms); a.cb(a.ease(p), p); if (p >= 1) { a.end = true; (done = done || []).push(a); } }
    if (done) { this.list = this.list.filter(a => !a.end); done.forEach(a => a.res()); }
    for (const f of this.ambient) f(this.now);
  },
};
const Ease = {
  lin: p => p, out: p => 1 - Math.pow(1 - p, 3), in: p => p * p * p, io: p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2,
  soft: p => p * p * (3 - 2 * p),
  spring: p => p >= 1 ? 1 : 1 - Math.exp(-6.2 * p) * (Math.cos(7.2 * p) + .35 * Math.sin(7.2 * p)),   // 过冲约 4%
  roll: p => p < .55 ? p * 1.15 : .6325 + (1 - Math.pow(1 - (p - .55) / .45, 2.6)) * .3675,            // 先匀速滚动，末段减速定格
};
const lerp = (a, b, p) => a + (b - a) * p, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
