// 验收：用真实点击/按键完整跑 3 局（换 / 不换到底保留 / 不换到底交换），独立复算每一步。
// 用法: node tests/qa.js <网页路径> [1|2|3|4]   1-3 为各跑一局，4 为按键/设置/榜单，可并行；不填则在同一浏览器里全跑
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os');
const file = 'file://' + path.resolve(process.argv[2]), PART = +process.argv[3] || 0, SPEED = 5, DEF = [50, 60, 80, 100, 100, 120, 150, 150, 180, 200, 200, 250, 300, 300, 400, 500];
const num = s => +String(s).replace(/[^\d.]/g, ''), srt = a => [...a].sort((x, y) => x - y);
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-')), ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1080, height: 1920 } }), p = ctx.pages()[0], errs = [], net = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) net.push(r.url()); });
  const ready = async () => { await p.waitForFunction(() => !document.querySelector('#stage').classList.contains('booting'), null, { timeout: 60000 }); await p.evaluate(k => { const o = Anim.tick.bind(Anim); Anim.tick = d => o(d * k); }, SPEED); };
  const idle = () => p.waitForFunction(() => !busy, null, { timeout: 30000 }), st = () => p.evaluate(() => JSON.parse(JSON.stringify(S))), say = (...a) => console.log(...a);
  const ledger = () => p.$$eval('#ledger div', d => d.map(e => [+e.dataset.v, e.classList.contains('off')]));
  await p.goto(file); await ready();
  const plans = [{ nick: '小明', pick: 7, deal: 1, games: ['60', '.', '45.5'] }, { nick: '小红', pick: 0, swap: false, games: ['10', '20', '30'] }, { nick: '阿强', pick: 15, swap: true, games: ['600'] }];
  for (const [g, pl] of plans.entries()) {
    if (PART && PART !== g + 1) continue;
    await p.evaluate(() => { Sound.log = []; }); await p.fill('#nick', pl.nick); await p.click('#bStart'); await idle();
    let s = await st(); assert.deepEqual(srt(s.boxes), DEF, '开局金额'); await p.click(`.cell >> nth=${pl.pick}`); await idle();
    const seen = [], opened = []; let target = null;
    for (let r = 0; r < 4 && target === null; r++) {
      for (let k = 0; k < [5, 4, 3, 2][r]; k++) {
        const c = [...Array(16).keys()].filter(i => i !== pl.pick && !opened.includes(i)), i = c[(g * 5 + k * 3 + r) % c.length];
        await p.click(`.cell >> nth=${i}`); await p.click(`.cell >> nth=${c[(g * 5 + k * 3 + r + 1) % c.length]}`, { force: true }).catch(() => {});   // 连点第二个箱子：应被忽略
        await idle(); opened.push(i); s = await st(); assert.deepEqual(s.opened, opened, '开箱记录/连点'); assert.equal(await p.locator('#ledger .k5').count(), 1, '炫彩只有一个'); seen.push(num(await p.textContent('#fAmt b'))); assert.equal(seen.at(-1), s.boxes[i], '显示金额=箱内金额');
        if (s.phase !== 'final') assert.deepEqual(srt((await ledger()).filter(x => x[1]).map(x => x[0])), srt(seen), '侧边变灰');
      }
      if (r < 3) {
        assert.equal((await st()).phase, 'ring'); await p.keyboard.press('Space'); await idle(); const left = DEF.slice(); seen.forEach(v => left.splice(left.indexOf(v), 1));
        const want = Math.round(+(left.reduce((a, b) => a + b, 0) / left.length * [.5, .7, .9][r]).toFixed(6)), got = num(await p.textContent('#cAmt b')); assert.equal(got, want, '报价'); if (g === 1 && r === 0) { await p.waitForFunction(() => Sound.log.some(x => x[0] === 'v:think'), null, { timeout: 30000 }); const v = await p.evaluate(() => Sound.log.map(x => x[0]).filter(x => x.startsWith('v:') && x !== 'v:hello')); assert.deepEqual(v, ['v:ask1', 'v:high', 'v:still', 'v:think']); assert.equal(await p.evaluate(() => Object.keys(Sound.bank.voices).length), 9); assert.equal((await p.textContent('#bubble')).replace('\n', ''), '想好了没有？机会不等人哦！'); say('报价后催促语音与字幕依次播放 ✓'); }
        say(`第${g + 1}局 第${r + 1}次报价：剩 ${left.length} 箱，合计 ${left.reduce((a, b) => a + b, 0)}万 × ${[50, 70, 90][r]}% → ${want}万，画面 ${got}万 ✓`);
        if (pl.deal === r) { await p.click('#bDeal'); target = got; } else await p.click('#bNo'); await idle();
      }
    }
    if (target === null) {
      assert.equal(seen.length, 14); await p.click(pl.swap ? '#bSwap' : '#bKeep'); await p.waitForTimeout(100); await idle(); s = await st(); target = s.target; const oth = num(await p.textContent('#fFoot span'));
      assert.deepEqual(srt([...seen, target, oth]), DEF, '16 个金额不重不漏'); assert.equal(target, s.boxes[pl.swap ? [...Array(16).keys()].find(i => i !== pl.pick && !opened.includes(i)) : pl.pick]); say(`第${g + 1}局 开出 14 个 + 目标 ${target}万 + 另一个 ${oth}万 = 完整 16 个 ✓`);
    }
    assert.equal(num(await p.textContent('#fAmt b')), target); await p.keyboard.press('Space'); await idle(); let sum = 0;
    for (const [i, v] of pl.games.entries()) { await p.fill('#g' + i, v === '.' ? 'abc' : v); await p.keyboard.press('Enter'); await p.waitForTimeout(250); if (v === '.') { assert.equal((await st()).games[i], null, '无效输入不计入'); await p.fill('#g' + i, '20'); await p.keyboard.press('Enter'); sum += 20; } else sum += +v; await p.waitForTimeout(250); }
    assert.equal(num(await p.textContent('#rGot b')), sum); await p.click('#bFinish'); await p.waitForTimeout(100); await idle(); assert.equal(await p.textContent('#eBig'), sum >= target ? '脱贫成功' : '下次再战'); say(`第${g + 1}局 ${pl.nick}：目标 ${target}万，带出 ${sum}万 → ${await p.textContent('#eBig')} ✓`);
    await p.click('#bNext'); await p.waitForTimeout(200);
  }
  if (PART === 4) await p.evaluate(() => { hall = [{ id: 'a', nick: '甲', target: 100, got: 120, ok: true }, { id: 'b', nick: '乙', target: 200, got: 90, ok: false }]; LS.set('hall', hall); });
  const names = () => p.evaluate(() => JSON.parse(localStorage.getItem('yudi.hall')).map(r => r.nick + r.target + '/' + r.got)); const before = await names(); await p.reload(); await ready();
  await p.evaluate(() => DO.hall()); assert.equal(await p.locator('.hr').count(), PART === 4 ? 2 : PART ? 1 : 3); assert.deepEqual(await names(), before); say(`刷新后光荣榜 ${before.length} 条都在：` + before.join('，') + ' ✓');
  if (PART && PART < 4) { assert.deepEqual(errs, []); assert.deepEqual(net, []); await ctx.close(); return console.log('第' + PART + '份通过'); }
  const n0 = before.length; await p.click('.hr >> nth=0 >> button'); await p.click('.hr >> nth=0 >> button'); assert.equal(await p.locator('.hr').count(), n0 - 1); await p.click('#bClear'); assert.equal(await p.locator('.hr').count(), n0 - 1); await p.click('#bClear'); assert.equal(await p.locator('.hr').count(), 0); await p.keyboard.press('Escape'); say('光荣榜：单条删除、二次确认清空 ✓');
  // 键盘与撤销
  await p.fill('#nick', 'zmr 空格'); await p.focus('#nick'); await p.keyboard.type(' z'); assert.equal((await st()).phase, 'setup'); await p.keyboard.press('Enter'); await idle(); await p.click('.cell >> nth=3'); await idle(); await p.click('.cell >> nth=4'); await p.waitForTimeout(150); await p.keyboard.press('KeyZ'); let s = await st(); assert.equal(s.opened.length, 0); assert.equal(await p.evaluate(() => busy), false); await p.keyboard.press('KeyZ'); s = await st(); assert.equal(s.own, null); await p.evaluate(() => { S.phase = 'relief'; S.target = 300; S.own = 1; render(); }); await p.waitForTimeout(100); await p.fill('#g0', '60'); await p.keyboard.press('Enter'); await p.waitForTimeout(100); await p.click('#g0'); await p.keyboard.press('KeyZ'); await p.waitForTimeout(100); assert.deepEqual((await st()).games, [null, null, null], '带出金额撤销'); await p.keyboard.press('KeyR'); await p.keyboard.press('KeyR'); await p.keyboard.press('Escape'); await p.click('#bStart'); await idle(); say('Z 撤销：动画中途、连续撤销、带出金额 ✓');
  await p.keyboard.press('KeyM'); assert.ok(await p.evaluate(() => cfg.muted && Sound.bank.master.gain !== null)); await p.keyboard.press('KeyM'); await p.keyboard.press('KeyR'); assert.equal((await st()).phase, 'pick'); await p.keyboard.press('Escape'); assert.equal((await st()).phase, 'pick'); await p.keyboard.press('KeyR'); await p.keyboard.press('KeyR'); assert.equal((await st()).phase, 'setup'); say('M 静音、R 需二次确认 ✓');
  // 中途刷新恢复
  await p.keyboard.press('Escape'); await p.click('#bStart'); await idle(); await p.click('.cell >> nth=3'); await idle(); await p.click('.cell >> nth=9'); await idle(); const a = await st(); await p.reload(); await ready(); assert.deepEqual(await st(), a); say('对局中途刷新，进度恢复 ✓');
  // 改金额
  await p.keyboard.press('KeyR'); await p.keyboard.press('KeyR'); await p.evaluate(() => DO.settings()); await p.fill('#amounts input >> nth=0', 'x'); await p.click('#bSaveAmt'); assert.ok((await p.textContent('#amtMsg')).includes('整数')); await p.fill('#amounts input >> nth=0', '55'); await p.click('#bSaveAmt'); s = await st(); assert.ok(s.boxes.includes(55) && !s.boxes.includes(50) && s.boxes.length === 16); await p.keyboard.press('Escape'); say('设置里改金额：校验、生效 ✓');
  // 炫彩只属于最高金额那一个箱子；400 万是金色大奖
  const fin = (own, oth) => p.evaluate(([own, oth]) => { S.boxes = [50, 60, 80, 100, 100, 120, 150, 150, 180, 200, 200, 250, 300, 300, 400, 500]; S.own = own; S.opened = [...Array(16).keys()].filter(i => i !== own && i !== oth); S.round = 3; S.phase = 'final'; render(); doSettle(false); }, [own, oth]);
  for (const [own, oth, rb] of [[15, 14, true], [14, 15, false]]) { await fin(own, oth); await p.waitForFunction(() => FX.ray > .5, null, { timeout: 30000 }); assert.deepEqual(await p.evaluate(() => [FX.rayRb, $('stage').classList.contains('jp'), FX.coinList.length > 0 || FX.ray > 0]), [rb, rb, true]); await idle(); assert.equal(await p.evaluate(() => FX.box.rb), rb); }
  await p.evaluate(() => { S = Core.newGame([...Array(13).fill(50), 500, 500, 500]); S.phase = 'open'; S.own = S.boxes.indexOf(50); render(); }); assert.equal(await p.locator('#ledger .k5').count(), 1); await p.evaluate(() => { openModal('mSet'); }); assert.equal(await p.locator('#amounts .top').count(), 1); await p.evaluate(() => { closeModal(); newRound(true); }); say('炫彩大奖全场只有一个，400万为金色大奖 ✓');
  // 更换背景图、语音开关
  const png = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#0a0'; g.fillRect(0, 0, 300, 200); return c.toDataURL('image/png').split(',')[1]; }), 'base64'), bgv = () => p.evaluate(() => $('stage').style.getPropertyValue('--bg').slice(0, 24)), bg0 = await bgv();
  await p.setInputFiles('#bgFile', { name: 'a.png', mimeType: 'image/png', buffer: png }); await p.waitForFunction(() => localStorage.getItem('yudi.bg')); const bg1 = await bgv(); assert.notEqual(bg0, bg1); await p.reload(); await ready(); assert.equal(await bgv(), bg1); await p.setInputFiles('#bgFile', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }); await p.waitForTimeout(200); assert.equal(await bgv(), bg1); await p.evaluate(() => $('bBgReset').click()); assert.equal(await bgv(), bg0); assert.equal(await p.evaluate(() => localStorage.getItem('yudi.bg')), null);
  await p.evaluate(() => $('bVoice').click()); assert.equal(await p.evaluate(() => { Sound.log = []; Sound.say('ask1'); return Sound.log.length; }), 0); await p.evaluate(() => $('bVoice').click()); say('更换/恢复背景图、坏文件拒绝、刷新后仍在；语音开关 ✓');
  // 测试大奖不影响本局；低特效
  const b0 = await st(); await p.evaluate(() => DO.test()); await p.waitForTimeout(400); assert.ok(await p.evaluate(() => FX.coinList.length > 0)); await idle(); assert.deepEqual(await st(), b0); await p.evaluate(() => DO.low()); assert.equal(await p.evaluate(() => FX.cv.width), 540); say('测试大奖特效不影响本局、低特效模式 ✓');
  assert.deepEqual(errs, []); assert.deepEqual(net, []); say('无脚本报错，无任何网络请求（可离线）✓'); await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log('全部通过');
})().catch(e => { console.error('失败：', e.message); process.exit(1); });
