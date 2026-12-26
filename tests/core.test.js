// 规则单测：node --test tests/
const test = require('node:test'), assert = require('node:assert');
const C = require('../src/js/core.js');
const sorted = a => a.slice().sort((x, y) => x - y);
const naiveOffer = (left, pct) => Math.round(+(left.reduce((a, b) => a + b, 0) / left.length * pct / 100).toFixed(6));

test('5000 局：金额不重不漏、轮次与报价正确', () => {
  for (let g = 0; g < 5000; g++) {
    const s = C.newGame(C.DEFAULT_AMOUNTS); C.act.start(s, 'x');
    assert.deepEqual(sorted(s.boxes), sorted(C.DEFAULT_AMOUNTS));
    C.act.pick(s, g % 16);
    for (let r = 0; r < 4; r++) {
      for (let k = 0; k < C.ROUNDS[r]; k++) { assert.equal(s.phase, 'open'); const c = C.unopened(s).filter(i => i !== s.own); C.act.open(s, c[(g + k) % c.length]); }
      if (r < 3) {
        assert.equal(s.phase, 'ring'); C.act.answer(s);
        const left = C.unopened(s).map(i => s.boxes[i]); assert.equal(left.length, [11, 7, 4][r]);
        assert.equal(s.offers[r], naiveOffer(left, [50, 70, 90][r])); C.act.noDeal(s);
      }
    }
    assert.equal(s.phase, 'final'); assert.equal(C.unopened(s).length, 2);
    const own = s.own, oth = C.other(s), swap = g % 2 === 0; C.act.settle(s, swap);
    assert.equal(s.target, s.boxes[swap ? oth : own]);
    assert.deepEqual(sorted([...s.opened, own, oth]), [...Array(16).keys()]);
  }
});
test('洗牌均匀（每格出现 500万 的概率接近 1/16）', () => {
  const n = 32000, c = Array(16).fill(0); for (let i = 0; i < n; i++) c[C.newGame(C.DEFAULT_AMOUNTS).boxes.indexOf(500)]++;
  const chi = c.reduce((a, x) => a + (x - n / 16) ** 2 / (n / 16), 0); assert.ok(chi < 45, 'chi2=' + chi);
});
test('非法操作被拒绝', () => {
  const s = C.newGame(C.DEFAULT_AMOUNTS); C.act.start(s, 'x'); C.act.pick(s, 3);
  assert.equal(C.act.open(s, 3), false); C.act.open(s, 4); assert.equal(C.act.open(s, 4), false); assert.equal(C.act.deal(s), false); assert.equal(s.opened.length, 1);
});
test('带出累计无浮点误差、边界达标', () => {
  const s = C.newGame(C.DEFAULT_AMOUNTS); s.phase = 'relief'; s.target = 0.3; s.games = [0.1, 0.2, null];
  assert.ok(C.reached(s)); s.target = 100; s.games = [33.33, 33.33, 33.33]; assert.ok(!C.reached(s)); assert.ok(C.canFinish(s)); C.act.finish(s); assert.equal(s.ok, false);
  assert.equal(C.parseWan('１２．５'), 12.5); assert.equal(C.parseWan(''), null); assert.ok(Number.isNaN(C.parseWan('-3'))); assert.ok(Number.isNaN(C.parseWan('1e3')));
});
test('奖池颜色分级：炫彩只有一个箱子，且是最高金额', () => {
  assert.deepEqual([1, 80, 81, 120, 121, 180, 181, 250, 251, 400, 99999].map(C.rank), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 4]);
  for (const list of [C.DEFAULT_AMOUNTS, Array(16).fill(100), [...Array(13).fill(50), 500, 500, 500]]) for (let g = 0; g < 200; g++) {
    const s = C.newGame(list), r = s.boxes.map((_, i) => C.rankAt(s, i)); assert.equal(r.filter(x => x === 5).length, 1); assert.equal(s.boxes[r.indexOf(5)], Math.max(...list));
  }
});
