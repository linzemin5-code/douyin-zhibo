/* 主流程：状态 → 画面。规则：先改状态并存盘，再播动画；动画播完或被撤销打断，都用 render() 按状态重画。 */
const $ = id => document.getElementById(id), LAYERS = ['setup', 'game', 'final', 'relief', 'focus', 'end', 'call'];
const LS = { get(k, d) { try { const v = JSON.parse(localStorage.getItem('yudi.' + k)); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('yudi.' + k, JSON.stringify(v)); return true; } catch (e) { toast('存储不可用，刷新后记录会丢失'); return false; } } };
const cfg = Object.assign({ amounts: Core.DEFAULT_AMOUNTS, vol: 70, muted: false, low: false, voice: true }, LS.get('cfg', {}));
let noBlurSave = false, hall = LS.get('hall', []), S, H = [], busy = false, modal = null, sel = null, toastT;
const PROGRESS = ['pick', 'open', 'ring', 'offer', 'final', 'target', 'relief', 'end'];

const css = (el, o) => { for (const k in o) el.style[k] = o[k]; };
const tf = (el, x = 0, y = 0, s = 1, o) => { el.style.transform = `translate3d(${x}px,${y}px,0) scale(${s})`; if (o != null) el.style.opacity = o; };
const on = (...ids) => LAYERS.forEach(l => { const e = $(l); e.classList.toggle('on', ids.includes(l)); e.style.opacity = ''; e.style.transform = ''; });
const amt = (el, v, cls) => { el.firstElementChild.textContent = v; if (cls != null) el.className = 'amt ' + cls; };
const who = () => S.nick || '观众', saveCfg = () => LS.set('cfg', cfg), save = () => LS.set('game', { S, H });
function toast(t) { const e = $('toast'); e.textContent = t; e.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => e.style.opacity = 0, 2200); }
function commit(fn) { const prev = Core.clone(S); if (fn(S) === false) return false; H.push(prev); if (H.length > 60) H.shift(); save(); return true; }
let flowId = 0;
function flow(fn) { Anim.clear(); busy = true; sel = null; const id = ++flowId; fn().then(() => { if (id === flowId) render(); }); }
const nudge = els => els.forEach((e, i) => Anim.run(520, (_, p) => e.style.translate = `0 ${-14 * Math.sin(Math.PI * clamp(p * 1.35 - i * .02))}px`, Ease.lin));

/* ───────── 静态画面 ───────── */
function render() {
  flowId++; Anim.clear(); FX.reset(true); busy = false; sel = null; $('fx').style.opacity = ''; $('world').style.filter = ''; $('dim').style.opacity = 0; $('focus').classList.remove('big'); $('stage').classList.remove('jp'); $('world').style.opacity = ''; $('fTag').textContent = ''; for (const e of [$('focus'), $('fx')]) e.style.translate = '';
  document.querySelectorAll('.btn').forEach(b => b.classList.remove('sel')); document.querySelectorAll('.btn,.cell,.fbox,#nickWrap,.g').forEach(b => b.style.translate = '');
  const p = S.phase;
  if (p === 'setup') { on('setup'); $('nick').value = S.nick; hero(); }
  else if (p === 'pick' || p === 'open') { drawGame(); on('game'); }
  else if (p === 'ring' || p === 'offer') { drawGame(); on('game', 'call'); showCall(false); }
  else if (p === 'final') { drawFinal(); on('final'); }
  else if (p === 'target') { drawTarget(); on('focus'); $('dim').style.opacity = DIM; }
  else if (p === 'relief') { drawRelief(); on('relief'); }
  else if (p === 'end') { drawEnd(); on('end'); }
}
const DIM = .66, CW = 182;                                  // 揭晓时背景压暗程度；格子里箱子的宽度
const hero = () => Anim.every(t => { FX.box = { x: 540, y: 930, w: 520, f: .42, light: .8 + .14 * Math.sin(t / 900), tint: FX.GOLD }; if (!FX.low && Math.random() < .16) FX.mote(540, 830, 400); });
const cellPos = i => ({ x: 48 + (i % 4) * 200 + 90, y: 470 + Math.floor(i / 4) * 200 + 90 }), TRAY = { x: 150, y: 1366, w: 161 };

function buildGrid() {
  $('grid').innerHTML = ''; for (let i = 0; i < 16; i++) { const b = document.createElement('button'); b.className = 'cell'; b.innerHTML = '<i></i><s></s><b class="num"></b>'; b.style.setProperty('--d', `${-2.8 + (i % 4 + Math.floor(i / 4)) * .16}s`); css(b, { left: i % 4 * 200 + 'px', top: Math.floor(i / 4) * 200 + 'px' }); b.onclick = () => clickCell(i); $('grid').append(b); }
}
function drawGame() {
  const last = S.phase === 'open' ? null : S.opened.length, r = S.round, left = S.phase === 'open' ? Core.leftInRound(S) : 0;
  $('grid').classList.toggle('live', S.phase === 'pick' || S.phase === 'open');
  $('headline').textContent = S.phase === 'pick' ? '选一个箱子，留到最后' : left ? `第 ${r + 1} 轮，再开 ${left} 个` : `第 ${r + 1} 轮结束`;
  let k = S.opened.length; $('dots').innerHTML = Core.ROUNDS.map((n, i) => `<span class="${i === r && S.phase !== 'pick' ? 'now' : ''}">${Array.from({ length: n }, () => `<i class="${k-- > 0 ? 'on' : ''}"></i>`).join('')}</span>`).join('');
  [...$('grid').children].forEach((c, i) => { const mine = i === S.own, op = S.opened.includes(i); c.className = 'cell' + (mine ? ' gone mine' : op ? ' gone' : ''); c.style.visibility = ''; c.style.transform = ''; c.style.opacity = ''; const b = c.lastElementChild; b.className = op ? '' : 'num'; b.textContent = op ? S.boxes[i] + '万' : i + 1; c.setAttribute('aria-label', op ? `${i + 1} 号箱已开，${S.boxes[i]}万` : `${i + 1} 号箱`); });
  drawLedger(); drawTray();
}
function drawLedger() {
  const top = Core.topBox(S), cnt = {}; S.opened.forEach(i => { if (i !== top) cnt[S.boxes[i]] = (cnt[S.boxes[i]] || 0) + 1; });
  const rows = S.boxes.map((v, i) => [v, i]).filter(x => x[1] !== top).map(x => x[0]).sort((a, b) => a - b).map(v => { const off = cnt[v] > 0; if (off) cnt[v]--; return [v, Core.rank(v), off]; }); rows.push([S.boxes[top], 5, S.opened.includes(top)]);
  $('ledger').innerHTML = rows.map(([v, r, off]) => `<div class="k${r}${off ? ' off' : ''}" data-v="${v}">${v}<u>万</u></div>`).join('');
}
function drawTray() {
  const has = S.own !== null; $('tray').classList.toggle('empty', !has); $('trayBox').innerHTML = has ? `<i></i><s></s><b class="num">${S.own + 1}</b>` : ''; $('trayBox').style.visibility = '';
  $('trayText').firstElementChild.textContent = has ? `${who()} 的箱子` : `${who()}，选一个吧`; $('trayText').lastElementChild.textContent = has ? '留到最后揭晓' : '选中的箱子会放在这里';
}
function drawFinal() {
  const o = Core.other(S), a = S.boxes[S.own], b = S.boxes[o], [lo, hi] = a < b ? [a, b] : [b, a];
  $('finalSub').innerHTML = lo === hi ? `两个都是 <b>${lo}万</b>` : `一个是 <b>${lo}万</b>，一个是 <b${[S.own, o].includes(Core.topBox(S)) ? ' class="rbt"' : ''}>${hi}万</b>`;
  for (const [id, i, t] of [['fOwn', S.own, `${who()} 的箱子`], ['fOther', o, '场上最后一个']]) { const e = $(id); e.children[1].textContent = i + 1; e.children[1].className = 'num'; e.children[2].textContent = t; tf(e); e.style.opacity = ''; }
  $('bKeep').textContent = `保留 ${S.own + 1} 号`; $('bSwap').textContent = `换成 ${o + 1} 号`;
}
const FBOX = { x: 540, y: 1098, w: 520 };
function drawTarget() {
  const v = S.target, box = S.from === 'box', r = box ? Core.rankAt(S, S.own) : 4, rb = r === 5, jp = rb || Core.tier(v) === 'jackpot'; tf($('fAmt'), 0, box ? 0 : 230); $('fAmt').style.opacity = 1; amt($('fAmt'), v, jp ? rb ? 'jackpot' : 'jackpot gold' : box ? 'k' + r : 'mid');
  $('focus').classList.toggle('big', jp); $('stage').classList.toggle('jp', rb); $('fLabel').textContent = jp ? '天庭大奖目标' : `${who()} 的脱贫目标`; tf($('fLabel'), 0, box ? 0 : 230, 1, 1);
  $('fSub').textContent = box ? '' : `接受了玉帝的第 ${S.offers.length} 次报价`; $('fSub').style.opacity = 1;
  $('fFoot').classList.toggle('solo', !box); $('fFoot').style.opacity = 1; $('fFoot').style.visibility = ''; $('fFoot').firstElementChild.textContent = box ? `另一个箱子是 ${S.boxes[Core.other(S)]}万` : '';
  if (box) FX.box = { ...FBOX, f: 1, light: tierLight(r).L, tint: tierLight(r).tint, led: tierLight(r).tint, rb, num: S.own + 1 };
  if (jp) { FX.ray = .45; FX.rayRb = rb; FX.rayY = 500; }
}
function drawRelief() {
  $('rWho').textContent = `${who()} 的脱贫目标`; amt($('rAmt'), S.target); tf($('rAmt')); [...$('games').querySelectorAll('input')].forEach((e, i) => e.value = S.games[i] === null ? '' : Core.fmt(S.games[i])); reliefBar(Core.total(S));
  const n = S.games.findIndex(v => v === null); if (n >= 0 && !Core.reached(S) && !modal) setTimeout(() => S.phase === 'relief' && !modal && $('g' + n).focus(), 0);
}
function reliefBar(got) {
  const t = S.target, pct = clamp(got / t); $('rBar').firstElementChild.style.transform = `translateX(${(pct - 1) * 100}%)`; $('rGot').innerHTML = `已带出 <b>${Core.fmt(got)}万</b>`;
  $('rLeft').innerHTML = got >= t ? '目标达成' : `还差 <b>${Core.fmt(t - got)}万</b>`; $('bFinish').disabled = !Core.canFinish(S);
}
function drawEnd() {
  const ok = S.ok, got = Core.total(S); $('end').classList.toggle('ok', ok); $('eWho').textContent = who(); $('eBig').textContent = ok ? '脱贫成功' : '下次再战';
  $('eBar').firstElementChild.style.transform = `translateX(${(clamp(got / S.target) - 1) * 100}%)`; $('eFacts').innerHTML = `<div>实际带出<b>${Core.fmt(got)}<u>万</u></b></div><div>目标<b>${S.target}<u>万</u></b></div>`;
  for (const e of $('end').children) { e.style.opacity = ''; e.style.transform = ''; }
}

/* ───────── 动画片段 ───────── */
const tierLight = r => ({ tint: FX.RC[r], L: [.72, .8, .86, .92, 1, 1][r] });
const mix = (a, b, p) => a.map((v, i) => lerp(v, b[i], p));
const shake = px => { if (FX.low) return; Anim.run(420, (_, p) => { const k = px * (1 - p) * (1 - p), v = p >= 1 ? '' : `${(Math.sin(p * 34) * k).toFixed(1)}px ${(Math.cos(p * 27) * k * .7).toFixed(1)}px`; $('focus').style.translate = $('fx').style.translate = v; }, Ease.lin); };
/* 蓄力：旋钮转动，指示灯从灰往上一级级变色，停在哪级就是哪级（每级 ≥0.36 秒，不频闪） */
async function charge(b, r, step = 370) {
  const x = b.x, w = b.w; b.led = FX.RC[0]; b.glow = 0;
  for (let i = 0; i <= r; i++) {
    const from = b.led, g0 = b.glow, last = i === r; Sound.play('c' + i); FX.ring(x, b.y - 10, w * .5, i === 5 ? null : FX.RC[i], .7, 8 + i * 2); if (i > 1) FX.burst(x, b.y, 6 + i * 5, 380 + i * 70, .8, .8, 0, FX.RC[i]); if (i === 5) b.rb = true;
    await Anim.run(last ? step * 1.25 : step, (_, p) => { b.led = mix(from, FX.RC[i], clamp(p * 2.4)); b.glow = lerp(g0, .22 + i * .11, p); b.f = FX.KNOB * (i + p) / (r + 1); b.w = w * (1 + (.03 + .012 * i) * Math.sin(Math.PI * Math.pow(p, .5))); b.x = x + (FX.low ? 0 : Math.sin(p * 26) * (1 + i * .9) * (1 - p * .4)); }, Ease.lin);
  }
  b.x = x; b.w = w;
}
async function openBox(b, v, r, o = {}) {        // 蓄力 → 开盖 + 光 + 数字滚动 → 砸落定格
  const { tint, L } = tierLight(r), el = $('fAmt'), ms = o.ms || 1500, K = FX.KNOB; await charge(b, r, o.step); b.tint = tint; Sound.play('open'); amt(el, 0, 'k' + r); el.style.opacity = 0;
  const m = Anim.every(() => { if (!FX.low && b.f > .3 && Math.random() < .3 + .1 * r) FX.mote(b.x, b.y - b.w * .3, b.w * .7, r === 5 ? FX.hues[Math.floor(Math.random() * 12)] : tint); }), g0 = b.glow;
  FX.ring(b.x, b.y - b.w * .2, b.w * .7, r === 5 ? null : tint, .9, 20); const lid = Anim.run(ms, p => { b.f = K + (1 - K) * Ease.out(p); b.light = L * Ease.soft(clamp(p / .5)); b.glow = g0 * (1 - p); }, Ease.lin);
  await Anim.wait(ms * .3); const y0 = o.y || 0;
  Anim.run(360, p => el.style.opacity = p, Ease.lin); await Promise.all([lid, Anim.run(1300, (e, p) => { el.firstElementChild.textContent = p >= 1 ? v : Math.round(v * e); tf(el, 0, y0 + 26 * (1 - Ease.out(clamp(p * 2)))); }, Ease.roll)]);
  if (!o.quiet) { Sound.play('slam'); Sound.play(Core.tier(v) === 'small' ? 'small' : 'mid'); FX.ring(540, 500, 230, tint, .8, 14 + r * 3); FX.burst(540, 500, 26 + r * 24, 620 + r * 90, 1.3, .9 + r * .06, 0, tint); shake(5 + r * 2.4); }
  Anim.run(620, (_, p) => tf(el, 0, y0, 1 + (.09 + .015 * r) * Math.sin(Math.PI * Math.pow(p, .42)) * (1 - p * .2)), Ease.lin); m();
}
async function jackpot(v, label, rb) {        // rb：炫彩大奖；否则是金色大奖
  const el = $('fAmt'); $('focus').classList.add('big'); $('fLabel').textContent = label; amt(el, v, rb ? 'jackpot' : 'jackpot gold'); el.style.opacity = 1; FX.rayY = 500; FX.rayRb = rb; $('stage').classList.toggle('jp', rb); const hue = i => rb ? FX.hues[i % 12] : FX.RICH; Sound.play('slam'); Sound.play('jackpot'); shake(16); for (const [d, R] of [[0, 420], [260, 560], [560, 700]]) Anim.wait(d).then(() => FX.ring(540, 500, R, rb ? null : FX.RICH, 1.4, 34));
  Anim.run(1000, e => { FX.ray = Math.max(.001, e); tf(el, 0, 0, .74 + .26 * e); }, Ease.spring); Anim.run(700, e => tf($('fLabel'), 0, 24 * (1 - e), 1, e));
  Anim.run(220, e => FX.flash = .8 * e, Ease.soft).then(() => Anim.run(1300, e => FX.flash = .8 * (1 - e)));
  FX.burst(540, 520, 170, 1000, 2, 1.2, 0, rb ? 'rb' : FX.RICH); if (rb) FX.confetti(130);
  (async () => { for (const [d, x, y, n] of [[650, 230, 640, 90], [520, 860, 560, 90], [560, 540, 330, 110], [620, 190, 420, 90], [500, 890, 820, 90], [600, 420, 700, 90], [560, 720, 380, 110]]) { await Anim.wait(d); if (rb || n === 110) { FX.burst(x, y, n, 720, 1.9, 1.05, 40, hue(x + y)); FX.ring(x, y, 130, hue(x + y), .8, 10); } } if (rb) FX.confetti(90); })(); let acc = 0, prev = Anim.now; const rate = FX.low ? 8 : 24, stop = Anim.every(t => { acc += (t - prev) / 1000 * rate; prev = t; while (acc >= 1) { acc--; FX.coin(); } });
  await Anim.wait(5000); stop(); Anim.run(1800, e => FX.ray = 1 - .65 * e, Ease.soft); await Anim.hold(2300);
}

/* ───────── 流程 ───────── */
function doStart() {
  const n = $('nick').value.trim().slice(0, 12); if (!n) { $('nick').focus(); Anim.run(420, (_, p) => $('nickWrap').style.translate = `${Math.sin(p * 18) * 12 * (1 - p)}px 0`, Ease.lin); return; }
  commit(s => Core.act.start(s, n)); $('nick').blur(); Sound.play('tap');
  flow(async () => {
    const b = { ...FX.box }; await Anim.run(320, e => { tf($('setup'), 0, 0, 1, 1 - e); $('fx').style.opacity = 1 - e; });
    FX.reset(); $('fx').style.opacity = ''; drawGame(); on('game'); const cells = [...$('grid').children]; cells.forEach(c => c.style.opacity = 0); [...document.querySelectorAll('#game > :not(#grid)')].forEach(e => Anim.run(500, p => e.style.opacity = p));
    await Promise.all(cells.map(async (c, i) => { await Anim.wait(30 * i); await Anim.run(560, (e, p) => tf(c, 0, 40 * (1 - e), .86 + .14 * e, clamp(p * 3)), Ease.spring); }));
  });
}
function clickCell(i) {
  if (busy || modal) return; if (S.phase === 'pick') return doPick(i); if (S.phase !== 'open' || i === S.own || S.opened.includes(i)) return; doOpen(i);
}
function doPick(i) {
  if (!commit(s => Core.act.pick(s, i))) return; Sound.play('pick');
  flow(async () => {
    const c = cellPos(i), b = FX.box = { x: c.x, y: c.y, w: CW, num: i + 1, outline: 0, glow: 0 }; $('grid').children[i].style.visibility = 'hidden'; $('grid').classList.remove('live');
    Anim.run(400, e => $('dim').style.opacity = .55 * e); await Anim.run(720, (e, p) => { b.x = lerp(c.x, 540, e); b.y = lerp(c.y, 880, e); b.w = lerp(CW, 430, e); b.outline = clamp(p * 2); b.glow = .55 * clamp(p * 1.6); }, Ease.spring);
    await Anim.wait(420); Anim.run(620, e => $('dim').style.opacity = .55 * (1 - e)); $('trayText').firstElementChild.textContent = `${who()} 的箱子`; $('trayText').lastElementChild.textContent = '留到最后揭晓';
    await Anim.run(700, (e, p) => { b.x = lerp(540, TRAY.x, e); b.y = lerp(880, TRAY.y, e) - 60 * Math.sin(Math.PI * p); b.w = lerp(430, TRAY.w, e); b.glow = lerp(.55, .3, p); }, Ease.io); Sound.play('tap');
    await Anim.run(260, (_, p) => { b.y = TRAY.y - 9 * Math.sin(Math.PI * p); b.glow = .3 * (1 - p); }, Ease.lin);
  });
}
function doOpen(i) {
  if (!commit(s => Core.act.open(s, i))) return; const v = S.boxes[i], r = Core.rankAt(S, i);
  flow(async () => {
    const c = cellPos(i), b = FX.box = { x: c.x, y: c.y, w: CW, num: i + 1, f: 0 }; $('grid').children[i].style.visibility = 'hidden'; $('grid').classList.remove('live'); on('game', 'focus'); $('fAmt').style.opacity = 0; $('fSub').textContent = ''; $('fFoot').style.visibility = 'hidden';
    const W = $('world'); $('fLabel').textContent = `${i + 1} 号箱`; tf($('fLabel'), 0, 0, 1, 0); Sound.play('tap'); Anim.run(450, e => { $('dim').style.opacity = DIM * e; W.style.opacity = 1 - e; $('fLabel').style.opacity = e; });
    await Anim.run(720, e => { b.x = lerp(c.x, 540, e); b.y = lerp(c.y, 1120, e); b.w = lerp(CW, 450, e); }, Ease.spring);
    await openBox(b, v, r); const top = Math.max(...Core.unopened(S).map(k => S.boxes[k])), tag = $('fTag'), alive = !S.opened.includes(Core.topBox(S));
    tag.textContent = r === 5 ? `炫彩大奖离场，最高还剩 ${top}万` : alive ? r <= 2 ? `好兆头！${top}万 炫彩大奖还在场上` : `${top}万 炫彩大奖还在场上` : `场上最高还剩 ${top}万`; tag.className = 'k' + (alive ? 5 : 0); Anim.run(420, (e, p) => tf(tag, 0, 0, .8 + .2 * e, clamp(p * 3)), Ease.spring); await Anim.hold(1900);
    // 收起：左侧金额变灰，箱子退场
    const row = [...$('ledger').children].filter(e => +e.dataset.v === v && !e.classList.contains('off')).pop(), L = b.light; FX.fly(540, 500, 950, 498 + 48.5 * drawGameAfter(i, v, r), FX.RC[r], 20, 460); Anim.wait(450).then(() => Sound.play('hit'));
    await Anim.run(420, e => { b.a = 1 - e; b.light = L * (1 - e); b.y = 1120 + 40 * e; $('focus').style.opacity = 1 - e; $('dim').style.opacity = DIM * (1 - e); W.style.opacity = e; }, Ease.soft); await Anim.wait(520);
    if (S.phase === 'final') { await Anim.wait(500); await Anim.run(300, e => $('game').style.opacity = 1 - e); FX.reset(); drawFinal(); on('final'); const F = $('final'); await Anim.run(600, e => tf(F, 0, 40 * (1 - e), 1, e)); }
    else if (S.phase === 'ring') { await Anim.wait(650); FX.reset(); on('game', 'call'); await showCall(true); }
  });
}
function drawGameAfter(i, v, r) { drawGame(); $('grid').classList.remove('live'); const c = $('grid').children[i]; Anim.run(500, e => c.style.opacity = e); const n = [...$('ledger').children].filter(e => e.classList.contains('k' + r) && e.dataset.v == v && e.classList.contains('off')).pop(); if (n) { const c3 = FX.RC[r]; n.classList.remove('off'); Anim.wait(450).then(() => { n.classList.add('off'); return Anim.run(480, e => { n.style.boxShadow = e >= 1 ? '' : `0 0 ${46 * (1 - e)}px rgba(${c3},${1 - e}), inset 0 0 60px rgba(${c3},${.9 * (1 - e)})`; n.style.transform = `scale(${1 + .16 * Math.sin(Math.PI * Math.pow(e, .4))})`; }); }); } return [...$('ledger').children].indexOf(n); }

/* 玉帝来电 */
const SAY = { hello: ['玉帝来电啦！', 1.9], ask1: ['换不换？', 1.4], ask2: ['这个数，换不换？', 2], last: ['最后一次报价了，换不换？', 3.5], high: ['快换吧，很高了！', 2], still: ['这还不换？', 1.6], think: ['想好了没有？机会不等人哦！', 3.8], no: ['有胆量！继续开！', 2], yes: ['好！就这么定了！', 2] };
const NUDGE = [[5000, 'high'], [11000, 'still'], [18000, 'think'], [30000, 'ask1']]; let talk = null;      // 报价后迟迟不选，玉帝会催
function say(k) { const [t, d] = SAY[k]; talk = { t0: Anim.now, ms: d * 1000 }; Sound.say(k); $('bubble').textContent = t.replace(/([，？！])(?=.)/, '$1\n'); }
function talkTick() {                         // 字幕气泡：独立于流程动画，换画面也不会被掐断
  if (!talk) return; const q = Anim.now - talk.t0, end = talk.ms + 700; tf($('bubble'), 0, 0, .7 + .3 * Ease.spring(clamp(q / 420)), Math.min(clamp(q / 140), clamp((end - q) / 260))); if (q >= end) talk = null;
}
const hush = () => { talk = null; $('bubble').style.opacity = 0; Sound.stop(); };
function showCall(enter) {
  const ringing = S.phase === 'ring', card = $('card'), rings = card.querySelectorAll('.ring'), av = $('logo'), n = S.round + 1, live = !busy;
  $('cSub').textContent = ringing ? `第 ${n} 次报价` : `目标就定这个数`; card.classList.toggle('ringing', ringing); $('bAnswer').style.display = ringing ? '' : 'none'; $('offerBtns').style.display = ringing ? 'none' : ''; $('cAmt').style.visibility = ringing ? 'hidden' : ''; $('offerBtns').style.opacity = 1; tf($('cAmt'));
  if (!ringing) { const o = S.offers[S.offers.length - 1]; amt($('cAmt'), o); $('bDeal').lastElementChild.textContent = `目标定为 ${o}万`; }
  const t0 = Anim.now; let next = 0, nk = 0, hi = false;
  Anim.every(t => { const q = t - t0; if (ringing && q >= next) { next += 3000; Sound.play('ring'); } if (ringing && !hi && q >= 1750) { hi = true; say('hello'); }
    if (!ringing && live && nk < NUDGE.length && q >= NUDGE[nk][0]) { if (!modal) say(NUDGE[nk][1]); nk++; }
    rings.forEach((r, i) => { const p = ((q / 2600 + i * .5) % 1); r.style.transform = `scale(${1 + .42 * Ease.out(p)})`; r.style.opacity = (ringing ? .75 : .4) * Math.sin(Math.PI * Math.pow(p, .6)); }); const tk = talk && t < talk.t0 + talk.ms ? 1 : 0; av.style.transform = `translateY(${(-7 * tk * Math.abs(Math.sin(t / 95))).toFixed(1)}px) rotate(${(ringing ? 2.2 * Math.sin(q / 60) * Math.max(0, Math.sin(q / 477)) : 0).toFixed(2)}deg) scale(${(1 + .018 * Math.sin(q / 420) + .02 * tk).toFixed(4)})`; });
  const blur = e => { $('dim').style.opacity = .5 * e; if (!FX.low) $('world').style.filter = `blur(${(20 * e).toFixed(1)}px)`; };
  if (!enter) { blur(1); tf(card, 0, 0, 1, 1); return Promise.resolve(); }
  // 来电动画结束后保持响铃（不触发重画，否则铃声会从头来）
  Anim.run(500, blur, Ease.soft); return Anim.run(900, (e, p) => tf(card, 0, 1300 * (1 - e), 1, clamp(p * 4)), Ease.spring).then(() => { busy = false; flowId++; return new Promise(() => {}); });
}
function doAnswer() {
  if (!commit(s => Core.act.answer(s))) return; hush(); Sound.play('answer'); const o = S.offers[S.offers.length - 1];
  flow(async () => {
    showCall(false); amt($('cAmt'), 0); $('offerBtns').style.opacity = 0; $('cAmt').style.opacity = 0; await Anim.wait(250); const el = $('cAmt'); Anim.run(300, e => el.style.opacity = e);
    await Anim.run(1300, (e, p) => el.firstElementChild.textContent = p >= 1 ? o : Math.round(o * e), Ease.roll); Sound.play('slam'); Sound.play('offer'); FX.ring(540, 942, 260, FX.GOLD, .9, 18); FX.burst(540, 942, 60, 700, 1.3, 1, 0, FX.GOLD); Anim.wait(350).then(() => say(['ask1', 'ask2', 'last'][S.round])); Anim.run(560, (_, p) => tf(el, 0, 0, 1 + .06 * Math.sin(Math.PI * Math.pow(p, .55))), Ease.lin);
    await Anim.wait(250); await Anim.run(420, e => { $('offerBtns').style.opacity = e; $('offerBtns').style.transform = `translateY(${24 * (1 - e)}px)`; });
  });
}
const callOut = () => { const card = $('card'); Anim.run(420, e => { if (!FX.low) $('world').style.filter = `blur(${(20 * (1 - e)).toFixed(1)}px)`; }, Ease.soft); return Anim.run(420, e => tf(card, 0, 1300 * e, 1, 1 - e * .3), Ease.in); };
function doDeal() {
  if (!commit(s => Core.act.deal(s))) return; hush(); Sound.play('deal');
  flow(async () => { say('yes'); await Anim.wait(500); Anim.run(420, e => $('dim').style.opacity = .5 + (DIM - .5) * e); await callOut(); drawTarget(); on('focus'); $('world').style.filter = ''; $('fFoot').style.opacity = 0; $('fSub').style.opacity = 0; const L = $('fLabel'), A = $('fAmt'); Anim.run(500, e => L.style.opacity = e); await Anim.run(900, (e, p) => tf(A, 0, 230, .8 + .2 * e, clamp(p * 3)), Ease.spring); await Anim.run(450, e => { $('fSub').style.opacity = e; $('fFoot').style.opacity = e; }); });
}
function doNo() {
  if (!commit(s => Core.act.noDeal(s))) return; hush(); Sound.play('nodeal');
  flow(async () => { say('no'); await Anim.wait(500); drawGame(); $('grid').classList.remove('live'); Anim.run(420, e => $('dim').style.opacity = .5 * (1 - e)); await callOut(); const h = $('headline'); on('game'); $('world').style.filter = ''; await Anim.run(520, e => tf(h, 0, 18 * (1 - e), 1, e)); });
}

/* 最终揭晓：全黑 1 秒 → 心跳、镜头推近 → 开箱 */
function doSettle(swap) {
  const a = $('fOwn'), o = $('fOther'); if (!commit(s => Core.act.settle(s, swap))) return; const v = S.target, r = Core.rankAt(S, S.own), rb = r === 5, jp = rb || Core.tier(v) === 'jackpot'; Sound.play(swap ? 'deal' : 'nodeal');
  flow(async () => {
    const btn = $('finalBtns'); Anim.run(250, e => btn.style.opacity = 1 - e);
    if (swap) { await Anim.run(900, (e, p) => { const h = Math.sin(Math.PI * p); tf(a, 480 * e, 70 * h, 1 - .1 * h); tf(o, -480 * e, -70 * h, 1 + .1 * h); }, Ease.io); a.classList.remove('own'); o.classList.add('own'); await Anim.wait(500); }
    else await Anim.run(600, (_, p) => tf(a, 0, -22 * Math.sin(Math.PI * p)), Ease.lin);
    await Anim.run(380, e => $('dim').style.opacity = e, Ease.soft); on('focus'); btn.style.opacity = ''; a.classList.add('own'); o.classList.remove('own');
    $('fAmt').style.opacity = 0; $('fSub').textContent = ''; $('fFoot').style.visibility = 'hidden'; $('fLabel').textContent = `${who()} 的脱贫目标`; tf($('fLabel'), 0, 0, 1, 0);
    const beats = [0, 1000, 1950, 2800, 3550], t0 = Anim.now, b = { x: 540, y: 960, w: 250, a: 0, f: 0, num: S.own + 1, outline: 0, glow: 0 }; let k = 0, last = -1e4;
    const stop = Anim.every(t => { const q = t - t0; if (k < beats.length && q >= beats[k]) { k++; last = t; Sound.play('heart'); if (k > 1) FX.ring(540, b.y, b.w * .55, FX.GOLD, .8, 8); } const d = t - last; b.glow = (Math.exp(-d / 260) + (d > 240 ? .6 * Math.exp(-(d - 240) / 240) : 0)) * .55 * (b.a > 0 ? 1 : 0); });
    await Anim.wait(1000);                                   // 全黑 1 秒，只有心跳
    FX.box = b; Anim.run(1100, e => { b.a = e; $('dim').style.opacity = lerp(1, DIM + .12, e); }, Ease.soft); await Anim.run(3300, e => { b.w = lerp(230, FBOX.w, e); b.y = lerp(930, FBOX.y, e); }, Ease.io); stop(); b.glow = 0;
    Anim.run(600, e => $('fLabel').style.opacity = e); await openBox(b, v, r, { ms: 1900, step: 560, quiet: jp });
    if (jp) await jackpot(v, '天庭大奖目标', rb); else await Anim.wait(900);
    drawTarget(); FX.box = b; const f = $('fFoot'); await Anim.run(450, e => f.style.opacity = e);
  });
}
function doRelief() { if (!commit(s => Core.act.relief(s))) return; Sound.play('tap'); flow(async () => { await Anim.run(320, e => { tf($('focus'), 0, 0, 1, 1 - e); $('fx').style.opacity = 1 - e; }); FX.reset(); $('fx').style.opacity = ''; $('dim').style.opacity = 0; drawRelief(); on('relief'); await Anim.run(560, e => tf($('relief'), 0, 36 * (1 - e), 1, e)); }); }

/* 扶贫页 */
function commitGame(i) {
  const e = $('g' + i), v = Core.parseWan(e.value); if (S.phase !== 'relief' || noBlurSave) return false;
  if (Number.isNaN(v)) { toast('请填数字，单位是万，例如 86.5'); e.value = S.games[i] === null ? '' : Core.fmt(S.games[i]); return false; }
  if (v === S.games[i]) return false; const from = Core.total(S); commit(s => { s.games[i] = v; }); e.value = v === null ? '' : Core.fmt(v); Sound.play('tap'); const to = Core.total(S); Anim.run(900, x => S.phase === 'relief' && reliefBar(lerp(from, to, x))); return true;
}
function nextRelief() {
  let ch = false; for (let i = 0; i < 3; i++) ch = commitGame(i) || ch; if (Core.canFinish(S) && !ch) return doFinish();
  if (Core.reached(S)) { document.activeElement.blur(); return; } const n = S.games.findIndex(v => v === null); if (n >= 0) $('g' + n).focus(); else document.activeElement.blur();
}
function doFinish() {
  const got = Core.total(S), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  if (!commit(s => { if (Core.act.finish(s) === false) return false; s.recordId = id; })) return; document.activeElement.blur();
  hall.unshift({ id, nick: who(), target: S.target, got, ok: S.ok, ts: Date.now() }); LS.set('hall', hall);
  flow(async () => {
    await Anim.run(260, e => tf($('relief'), 0, 0, 1, 1 - e)); drawEnd(); on('end'); const E = $('end'), [w, big, bar, facts, btns] = E.children, fill = bar.firstElementChild, pct = clamp(got / S.target); [big, facts, btns].forEach(e => e.style.opacity = 0);
    Anim.run(400, e => w.style.opacity = bar.style.opacity = e); if (S.ok) Sound.play('success'); await Anim.run(S.ok ? 1000 : 1200, e => fill.style.transform = `translateX(${(pct * e - 1) * 100}%)`, Ease.io);
    if (S.ok) {                                             // 金色粒子绽放，全程 6 秒
      Anim.run(1100, (e, p) => tf(big, 0, 0, .7 + .3 * e, clamp(p * 4)), Ease.spring); FX.rayY = 640; FX.rayRb = true; Anim.run(1400, e => FX.ray = .001 + .5 * e); FX.burst(540, 640, 240, 1250, 2.8, 1.25, 80, 'rb'); FX.confetti(110); FX.ring(540, 610, 460, null, 1.3, 30); FX.burst(540, 858, 90, 700, 2, 1);
      Anim.wait(500).then(() => Anim.run(500, e => facts.style.opacity = e)); for (const [d, x, y] of [[900, 230, 520], [750, 860, 460], [850, 540, 380], [800, 300, 760], [600, 800, 720]]) { await Anim.wait(d); FX.burst(x, y, 110, 760, 2.3, 1, 40, FX.hues[(x + y) % 12]); FX.ring(x, y, 130, FX.hues[(x + y) % 12], .8, 10); }
      Anim.run(1100, e => FX.ray = .5 * (1 - e), Ease.soft); await Anim.run(600, e => btns.style.opacity = e); await Anim.hold(500);
    } else { Sound.play('fail'); await Anim.run(800, (e, p) => tf(big, 0, 30 * (1 - e), 1, clamp(p * 2)), Ease.out); await Anim.run(450, e => { facts.style.opacity = e; btns.style.opacity = e; }); }
  });
}
function newRound(keep) { S = Core.newGame(cfg.amounts, keep ? S.nick : ''); H = []; hush(); FX.reset(); save(); render(); Anim.run(500, e => { $('setup').style.opacity = e; $('fx').style.opacity = e; }); if (!keep) setTimeout(() => $('nick').focus(), 0); }
function undo() {
  if (!H.length) return toast('没有可以撤销的操作'); noBlurSave = true; if (document.activeElement) document.activeElement.blur(); noBlurSave = false; const cur = S; S = H.pop(); if (cur.recordId && !S.recordId) { hall = hall.filter(r => r.id !== cur.recordId); LS.set('hall', hall); }
  save(); hush(); FX.reset(); render(); toast('已撤销一步');
}
function testJackpot() { if (busy) return toast('动画播完再测试'); closeModal(); hush(); flow(async () => { on('focus'); $('world').style.filter = ''; FX.reset(); $('dim').style.opacity = DIM; $('fSub').textContent = '特效测试，不计入本局'; tf($('fSub'), 0, 0, 1, 1); $('fFoot').style.visibility = 'hidden'; await jackpot(Math.max(...cfg.amounts), '天庭大奖目标', true); await Anim.run(300, e => { $('focus').style.opacity = 1 - e; $('fx').style.opacity = 1 - e; }); }); }

/* ───────── 弹层、设置、光荣榜 ───────── */
function openModal(id) { modal = id; $('modals').classList.add('on'); ['mHall', 'mSet', 'mAsk'].forEach(m => $(m).classList.toggle('on', m === id)); if (document.activeElement) document.activeElement.blur(); if (id === 'mHall') drawHall(); if (id === 'mSet') drawSet(); }
function closeModal() { modal = null; $('modals').classList.remove('on'); }
function sure(btn, text, fn) { if (btn.classList.contains('sure')) { btn.classList.remove('sure'); return fn(); } const old = btn.textContent; btn.textContent = text; btn.classList.add('sure'); setTimeout(() => { if (btn.isConnected && btn.classList.contains('sure')) { btn.classList.remove('sure'); btn.textContent = old; } }, 3000); }
function drawHall() {
  const L = $('hallList'); L.innerHTML = ''; $('hallCount').textContent = hall.length ? `共 ${hall.length} 位，脱贫 ${hall.filter(r => r.ok).length} 位` : ''; $('bClear').style.display = hall.length ? '' : 'none'; $('bClear').textContent = '清空'; $('bClear').classList.remove('sure');
  if (!hall.length) { L.innerHTML = '<div class="empty0">还没有人上榜<br>完成一局后会自动记录</div>'; return; }
  for (const r of hall) { const d = document.createElement('div'); d.className = 'hr' + (r.ok ? ' ok' : ''); d.innerHTML = '<div><div class="n"></div><div class="s"></div></div><div class="v"><small>目标</small></div><div class="v"><small>带出</small></div><button>删除</button>'; d.querySelector('.n').textContent = r.nick; d.querySelector('.s').textContent = r.ok ? '脱贫成功' : '下次再战'; const v = d.querySelectorAll('.v'); v[0].append(r.target + '万'); v[1].append(Core.fmt(r.got) + '万'); const b = d.querySelector('button'); b.onclick = () => sure(b, '确认？', () => { hall = hall.filter(x => x.id !== r.id); LS.set('hall', hall); drawHall(); }); L.append(d); }
}
function drawSet() { fillAmounts(cfg.amounts); $('amtMsg').textContent = S.phase === 'setup' ? '' : '本局进行中，改动从下一局生效'; $('vol').value = cfg.vol; syncCtl(); }
function fillAmounts(a) { $('amounts').innerHTML = ''; a.forEach((v, i) => { const e = document.createElement('input'); e.value = v; e.inputMode = 'numeric'; e.maxLength = 5; e.setAttribute('aria-label', `第 ${i + 1} 个金额`); e.oninput = markTop; $('amounts').append(e); }); markTop(); }
function markTop() { const els = [...$('amounts').children], n = els.map(e => +e.value || 0), k = n.lastIndexOf(Math.max(...n)); els.forEach((e, i) => e.classList.toggle('top', i === k)); }
function saveAmounts() {
  const els = [...$('amounts').children], vals = els.map(e => /^[1-9]\d{0,4}$/.test(e.value.trim()) ? +e.value.trim() : NaN); els.forEach((e, i) => e.classList.toggle('bad', Number.isNaN(vals[i])));
  if (vals.some(Number.isNaN)) { $('amtMsg').textContent = '标红的格子要填 1 到 99999 的整数'; return; }
  cfg.amounts = vals.sort((a, b) => a - b); saveCfg(); fillAmounts(cfg.amounts); if (S.phase === 'setup') { S = Core.newGame(cfg.amounts, $('nick').value.trim()); save(); $('amtMsg').textContent = '已保存，本局生效'; } else $('amtMsg').textContent = '已保存，下一局生效';
}
function syncCtl() { Sound.vol = Math.pow(cfg.vol / 100, 1.5); Sound.muted = cfg.muted; Sound.apply(); const m = document.querySelector('[data-do=mute]'), l = document.querySelector('[data-do=low]'); m.textContent = $('bMute2').textContent = cfg.muted ? '取消静音' : '静音'; m.classList.toggle('on', cfg.muted); $('bVoice').textContent = cfg.voice ? '已开启' : '已关闭'; Sound.voice = cfg.voice; $('bLow').textContent = cfg.low ? '已开启' : '已关闭'; l.classList.toggle('on', cfg.low); FX.low = cfg.low; FX.setSize(); FX.dirty = true; $('stage').classList.toggle('low', cfg.low); }
const toggle = (k, a, b) => { cfg[k] = !cfg[k]; saveCfg(); syncCtl(); toast(cfg[k] ? a : b); };
const DO = { settings: () => modal === 'mSet' ? closeModal() : openModal('mSet'), hall: () => modal === 'mHall' ? closeModal() : openModal('mHall'), undo: () => { closeModal(); undo(); }, mute: () => toggle('muted', '已静音', '声音已打开'), restart: () => modal === 'mAsk' ? (closeModal(), newRound(true)) : openModal('mAsk'), low: () => { toggle('low', '低特效模式已开启', '低特效模式已关闭'); if (['ring', 'offer'].includes(S.phase) && !busy) $('world').style.filter = cfg.low ? '' : 'blur(20px)'; }, test: testJackpot };

/* ───────── 下一步与键盘 ───────── */
const CHOICES = { offer: ['bDeal', 'bNo'], final: ['bKeep', 'bSwap'] };
function next() {
  if (busy) return Anim.skip(); const p = S.phase;
  if (p === 'setup') doStart(); else if (p === 'pick' || p === 'open') nudge([...$('grid').children].filter(c => !c.classList.contains('gone')));
  else if (p === 'ring') doAnswer(); else if (CHOICES[p]) sel === null ? nudge(CHOICES[p].map($)) : $(CHOICES[p][sel]).click();
  else if (p === 'target') doRelief(); else if (p === 'relief') nextRelief(); else if (p === 'end') newRound(false);
}
function onKey(e) {
  if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return; const t = e.target, typing = t.tagName === 'INPUT' && t.type !== 'range', free = typing && !t.closest('.g'), k = e.code;
  if (k === 'Escape' && modal) return closeModal(); if (typing && k === 'Enter') { e.preventDefault(); if (e.repeat) return; if (t.id === 'nick') return doStart(); if (t.closest('#amounts')) return saveAmounts(); return nextRelief(); }
  if (free) return;                                         // 正在输入昵称/金额时，字母和空格照常输入
  if (!['Space', 'KeyZ', 'KeyM', 'KeyR', 'ArrowLeft', 'ArrowRight'].includes(k)) return; if (typing && k.startsWith('Arrow')) return; if (t.type === 'range' && k.startsWith('Arrow')) return; e.preventDefault(); if (e.repeat) return; Sound.unlock();
  if (k === 'KeyM') return DO.mute(); if (k === 'KeyR') return DO.restart(); if (modal) return; if (k === 'KeyZ') return undo(); if (k === 'Space') return next();
  const c = CHOICES[S.phase]; if (c && !busy) { sel = k === 'ArrowLeft' ? 0 : 1; c.forEach((id, i) => $(id).classList.toggle('sel', i === sel)); }
}

/* ───────── 启动 ───────── */
function fit() { const s = Math.min(innerWidth / 1080, innerHeight / 1920); $('stage').style.transform = `translate(${(innerWidth - 1080 * s) / 2}px,${(innerHeight - 1920 * s) / 2}px) scale(${s})`; }
function loop() {
  let prev = performance.now(), n = 0, t0 = prev;
  const f = t => { const dt = Math.max(0, Math.min(100, t - prev)); prev = t; Anim.tick(dt); talkTick(); FX.tick(dt, Anim.now); n++; if (t - t0 >= 1000) { if (modal === 'mSet') $('fps').textContent = `当前 ${Math.round(n * 1000 / (t - t0))} 帧/秒`; n = 0; t0 = t; } requestAnimationFrame(f); }; requestAnimationFrame(f);
}
/* 背景图：可在设置里换成自己的图（缩成 1080×1920 存在本机） */
function setBg(url) { $('stage').style.setProperty('--bg', `url(${url || 'data:image/webp;base64,' + ASSETS.bg})`); $('bBgReset').style.display = url ? '' : 'none'; }
async function pickBg(file) {
  if (!file) return; let im; try { im = await createImageBitmap(file); } catch (e) { return toast('这个文件打不开，请选 JPG 或 PNG 图片'); }
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const k = Math.max(1080 / im.width, 1920 / im.height), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, (1080 - im.width * k) / 2, (1920 - im.height * k) / 2, im.width * k, im.height * k);
  const url = c.toDataURL('image/jpeg', .88); setBg(url); if (LS.set('bg', url)) toast('背景已更换');
}
/* 云雾与浮尘：静态贴图 + 位移动画，只占合成开销 */
function sky() {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 260; const g = c.getContext('2d'); let sd = 11; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) { const x = rnd() * 1080, y = 128 + (rnd() - .5) * 60, r = 40 + rnd() * 55, a = .05 + rnd() * .07; for (const d of [-1080, 0, 1080]) { const q = g.createRadialGradient(x + d, y, 0, x + d, y, r); q.addColorStop(0, `rgba(214,200,255,${a})`); q.addColorStop(1, 'rgba(214,200,255,0)'); g.fillStyle = q; g.fillRect(x + d - r, y - r, r * 2, r * 2); } }
  $('stage').style.setProperty('--cloud', `url(${c.toDataURL('image/webp', .8)})`); 
  { const [c, g] = FX.mk(540, 550); g.filter = 'blur(7px)'; [[-29, 9, '255,214,140', .3], [-15, 11, '196,160,255', .28], [2, 9, '255,214,140', .26], [17, 11, '150,190,255', .24], [30, 7, '255,214,140', .24]].forEach(([d, w, col, a]) => { const q = g.createLinearGradient(0, 0, 0, 520); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; const x = t => 270 + Math.tan(t * Math.PI / 180) * 640; g.beginPath(); g.moveTo(262, -40); g.lineTo(278, -40); g.lineTo(x(d + w / 2), 600); g.lineTo(x(d - w / 2), 600); g.fill(); }); $('stage').style.setProperty('--shaft', `url(${c.toDataURL()})`); }
  $('dust').innerHTML = Array.from({ length: 14 }, (_, i) => `<i style="left:${(i * 367 % 1080)}px;--s:${3 + i % 4 * 2}px;--t:${11 + i * 7 % 13}s;--w:${-(i * 5 % 24)}s;--x:${(i * 53 % 160) - 80}px"></i>`).join('');
}
async function boot() {
  fit(); addEventListener('resize', fit); FX.low = cfg.low; FX.init($('fx')); sky(); setBg(LS.get('bg', '')); $('logo').src = 'data:image/webp;base64,' + ASSETS.logo; buildGrid();
  $('games').innerHTML = [0, 1, 2].map(i => `<div class="g glass"><label for="g${i}">第 ${i + 1} 局带出</label><input id="g${i}" inputmode="decimal" maxlength="9" placeholder="待填写" autocomplete="off"><small>万</small></div>`).join('');
  [0, 1, 2].forEach(i => { $('g' + i).onblur = () => commitGame(i); });
  await Promise.all([FX.load(ASSETS, p => $('boot').firstElementChild.style.transform = `scaleX(${p})`), document.fonts.load('900 40px YudiHeiti', '玉帝0123'), document.fonts.load('400 40px YudiHeiti', '玉帝')]);
  const st = FX.statics(); $('stage').style.setProperty('--box', `url(${st.box})`); $('stage').style.setProperty('--boxgold', `url(${st.gold})`); $('stage').style.setProperty('--led', `url(${st.led})`);
  const sv = LS.get('game', null); if (sv && sv.S && PROGRESS.includes(sv.S.phase) && sv.S.boxes.length === 16) { S = sv.S; H = sv.H || []; } else S = Core.newGame(cfg.amounts);
  const click = (id, fn) => $(id).onclick = () => { if (!busy && !modal) fn(); };
  click('bStart', doStart); click('bAnswer', doAnswer); click('bDeal', doDeal); click('bNo', doNo); click('bKeep', () => doSettle(false)); click('bSwap', () => doSettle(true)); click('fOwn', () => doSettle(false)); click('fOther', () => doSettle(true)); click('bRelief', doRelief); click('bFinish', doFinish); click('bNext', () => newRound(false)); click('bHall', () => openModal('mHall'));
  $('bRestart').onclick = DO.restart; $('bClear').onclick = () => sure($('bClear'), '再点一次，全部清空', () => { hall = []; LS.set('hall', hall); drawHall(); }); $('bDefault').onclick = () => { fillAmounts(Core.DEFAULT_AMOUNTS); $('amtMsg').textContent = '已填入默认金额，点保存生效'; }; $('bSaveAmt').onclick = saveAmounts; $('bMute2').onclick = DO.mute; $('bLow').onclick = DO.low; $('bVoice').onclick = () => { toggle('voice', '玉帝语音已开启', '玉帝语音已关闭'); if (cfg.voice) Sound.say('high'); }; $('bBg').onclick = () => $('bgFile').click(); $('bgFile').onchange = e => { pickBg(e.target.files[0]); e.target.value = ''; }; $('bBgReset').onclick = () => { try { localStorage.removeItem('yudi.bg'); } catch (e) {} setBg(''); toast('已恢复默认背景'); }; $('bTest2').onclick = testJackpot;
  $('vol').oninput = e => { cfg.vol = +e.target.value; saveCfg(); syncCtl(); }; $('vol').onchange = () => { Sound.play('small'); $('vol').blur(); };
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal); $('modals').onclick = e => { if (e.target === $('modals')) closeModal(); }; document.querySelectorAll('#dock button').forEach(b => b.onclick = () => { b.blur(); DO[b.dataset.do](); });
  addEventListener('keydown', onKey); addEventListener('keyup', e => { if (e.code === 'Space' && e.target.tagName === 'BUTTON') e.preventDefault(); });
  addEventListener('pointerdown', e => { Sound.unlock(); if (busy && !modal && !e.target.closest('#dock')) Anim.skip(); });
  let idle; const wake = () => { $('stage').classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => S.phase !== 'setup' && !modal ? $('stage').classList.add('idle') : wake(), 3000); }; addEventListener('pointermove', wake); wake();
  syncCtl(); render(); $('stage').classList.remove('booting'); loop();
}
boot();
