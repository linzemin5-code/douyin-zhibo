/* 游戏规则：纯函数，不碰界面，金额单位一律为「万」 */
const Core = (() => {
  const DEFAULT_AMOUNTS = [50, 60, 80, 100, 100, 120, 150, 150, 180, 200, 200, 250, 300, 300, 400, 500];
  const ROUNDS = [5, 4, 3, 2];
  const OFFER_PCT = [50, 70, 90];
  const SMALL_MAX = 100, JACKPOT_MIN = 400;

  function randInt(n) {                       // 无偏随机整数 [0, n)
    const lim = Math.floor(4294967296 / n) * n, buf = new Uint32Array(1);
    do crypto.getRandomValues(buf); while (buf[0] >= lim);
    return buf[0] % n;
  }
  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const newGame = (amounts, nick = '') => ({
    phase: 'setup', nick, boxes: shuffle(amounts), own: null, opened: [], round: 0,
    offers: [], target: null, from: null, swapped: false, games: [null, null, null], ok: null, recordId: null,
  });
  const clone = s => JSON.parse(JSON.stringify(s));

  const openedInRound = s => s.opened.length - ROUNDS.slice(0, s.round).reduce((a, b) => a + b, 0);
  const leftInRound = s => ROUNDS[s.round] - openedInRound(s);
  const unopened = s => s.boxes.map((_, i) => i).filter(i => !s.opened.includes(i));
  const other = s => unopened(s).find(i => i !== s.own);
  const tier = v => v <= SMALL_MAX ? 'small' : v >= JACKPOT_MIN ? 'jackpot' : 'mid';

  const RANK_MAX = [80, 120, 180, 250];                               // 奖池颜色分级：灰、绿、蓝、紫，再往上是金
  const rank = v => { const i = RANK_MAX.findIndex(m => v <= m); return i < 0 ? 4 : i; };
  const topBox = s => s.boxes.indexOf(Math.max(...s.boxes));          // 炫彩大奖：全场只有一个箱子（金额并列时也只算一个）
  const rankAt = (s, i) => i === topBox(s) ? 5 : rank(s.boxes[i]);

  // 报价 = 未开金额（含自己的箱子）平均数 × 比例，四舍五入到万；全程整数运算，避免浮点误差
  function offerFor(s) {
    const u = unopened(s), sum = u.reduce((a, i) => a + s.boxes[i], 0), den = u.length * 100;
    return Math.floor((2 * sum * OFFER_PCT[s.round] + den) / (2 * den));
  }

  const act = {
    start(s, nick) { s.nick = nick; s.phase = 'pick'; },
    pick(s, i) { if (s.phase !== 'pick' || !(i in s.boxes)) return false; s.own = i; s.phase = 'open'; },
    open(s, i) {
      if (s.phase !== 'open' || i === s.own || s.opened.includes(i) || !(i in s.boxes)) return false;
      s.opened.push(i);
      if (leftInRound(s) === 0) s.phase = s.round < 3 ? 'ring' : 'final';
    },
    answer(s) { if (s.phase !== 'ring') return false; s.offers.push(offerFor(s)); s.phase = 'offer'; },
    deal(s) { if (s.phase !== 'offer') return false; s.target = s.offers[s.offers.length - 1]; s.from = 'offer'; s.phase = 'target'; },
    noDeal(s) { if (s.phase !== 'offer') return false; s.round++; s.phase = 'open'; },
    settle(s, swap) {
      if (s.phase !== 'final') return false;
      if (swap) { s.own = other(s); s.swapped = true; }
      s.target = s.boxes[s.own]; s.from = 'box'; s.phase = 'target';
    },
    relief(s) { if (s.phase !== 'target') return false; s.phase = 'relief'; },
    finish(s) { if (s.phase !== 'relief' || !canFinish(s)) return false; s.ok = reached(s); s.phase = 'end'; },
  };

  // 带出金额允许两位小数，按「百分之一万」取整累计
  const cents = v => Math.round((v || 0) * 100);
  const total = s => s.games.reduce((a, v) => a + cents(v), 0) / 100;
  const reached = s => cents(total(s)) >= cents(s.target);
  const canFinish = s => reached(s) || s.games.every(v => v !== null);
  const fmt = v => String(Math.round(v * 100) / 100);
  function parseWan(str) {                    // 返回 数值 / null（空）/ NaN（无效）
    const t = String(str).trim().replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
    if (t === '') return null;
    return /^\d{1,6}(\.\d{0,2})?$/.test(t) ? Number(t) : NaN;
  }
  return { DEFAULT_AMOUNTS, ROUNDS, OFFER_PCT, newGame, clone, act, leftInRound, openedInRound, unopened, other, tier, rank, topBox, rankAt, offerFor, total, reached, canFinish, fmt, parseWan };
})();
if (typeof module !== 'undefined') module.exports = Core;
