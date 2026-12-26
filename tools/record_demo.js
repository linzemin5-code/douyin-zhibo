// 逐帧录制：虚拟时钟驱动网页，每 1/60 秒截一张；分 K 段并行。用法: node record.js 网页 输出目录 段号 总段数 [dry]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const [, , html, out, seg, K, mode] = process.argv, FPS = 60, k = +seg, n = +K;
const init = () => {
  let vt = 0, seq = 1, raf = [], tm = []; const real = setTimeout.bind(window); let sd = 20261224; const rnd = () => { sd |= 0; sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  Math.random = rnd; Crypto.prototype.getRandomValues = a => { for (let i = 0; i < a.length; i++) a[i] = rnd() * 4294967296; return a; }; performance.now = () => vt; Date.now = () => 1766570000000 + vt;
  window.requestAnimationFrame = f => { raf.push(f); return seq++; }; window.setTimeout = (f, d = 0) => { tm.push({ id: ++seq, at: vt + d, f }); return seq; }; window.clearTimeout = id => { tm = tm.filter(t => t.id !== id); };
  const css = new WeakMap();
  window.__step = async dt => { vt += dt; const due = tm.filter(t => t.at <= vt); tm = tm.filter(t => t.at > vt); due.forEach(t => t.f()); const r = raf; raf = []; r.forEach(f => f(vt)); await null; await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); for (const a of document.getAnimations()) { if (!css.has(a)) { css.set(a, vt); a.pause(); } a.currentTime = vt - css.get(a); } };
};
// 剧本：在满足条件后等 wait 毫秒再执行
const script = () => {
  const A = []; const go = (wait, fn, cond) => A.push({ wait, fn, cond: cond || (() => !busy) }), order = [[2, 11, 8, 13, 0], [5, 14, 3, 10], [7, 12, 1], [4, 15]], amounts = [120, 60, 150, 200, 300, 100, 500, 150, 300, 80, 250, 100, 180, 50, 200, 400];
  const name = '小明同学'; go(1500, () => {}); [...name].forEach((_, i) => go(150, () => { $('nick').value = name.slice(0, i + 1); })); go(700, () => { doStart(); S.boxes = amounts.slice(); }); go(1100, () => clickCell(6));
  order.forEach((r, ri) => { r.forEach((b, i) => { go(ri || i > 1 ? 350 : 700, () => clickCell(b)); if (ri || i > 1) go(ri ? 250 : 600, () => Anim.skip(), () => Anim.list.some(a => a.skippable)); }); if (ri < 3) { go(ri ? 1500 : 4000, next, () => S.phase === 'ring' && !busy); go([7300, 12900, 3600][ri], () => { sel = 1; $('bNo').classList.add('sel'); }); go(450, next); } });
  go(2600, () => { sel = 0; $('bKeep').classList.add('sel'); }); go(500, next); go(1700, next, () => S.phase === 'target' && !busy); ['168.5', '142', '205.6'].forEach((v, i) => { go(i ? 1100 : 700, () => {}); [...v].forEach((_, j) => go(130, () => { $('g' + i).value = v.slice(0, j + 1); })); go(300, nextRelief); }); go(1500, doFinish); go(2300, () => { window.__done = true; }, () => S.phase === 'end' && !busy);
  let i = 0, t0 = null; window.__act = () => { const a = A[i]; if (!a) return; if (t0 === null) { if (!a.cond()) return; t0 = performance.now(); } if (performance.now() - t0 >= a.wait) { a.fn(); i++; t0 = null; } };
};
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1920 } }); p.on('pageerror', e => console.log('ERR', e.message)); await p.addInitScript(init); await p.goto('file://' + path.resolve(html));
  while (await p.evaluate(async () => { await __step(1); return $('stage').classList.contains('booting'); })) await new Promise(r => setTimeout(r, 30));
  await p.evaluate(() => { Sound.unlock = () => {}; Sound.log = []; window.__t0 = performance.now(); }); await p.evaluate(script);
  const cdp = await p.context().newCDPSession(p), step = () => p.evaluate(async ms => { __act(); await __step(ms); return !!window.__done; }, 1000 / FPS);
  const draw = v => p.evaluate(v => { for (const c of [FX.c, FX.offc]) if (v) { delete c.drawImage; delete c.fillRect; } else { c.drawImage = c.fillRect = () => {}; } FX.dirty = true; }, v);   // 快进时跳过绘制
  if (mode === 'dry') {
    await draw(false);                                    // 只跑时间线：得到总帧数与声音日志，并离线合成声轨
    let r, x = 0; do { r = await p.evaluate(async ms => { window.__m = window.__m || { c: 0, mark: [], ph: '' }; let { c, mark, ph } = __m; const lim = c + 1500; while (!window.__done && c < lim) { __act(); await __step(ms); c++; if (S.phase !== ph) mark.push([ph = S.phase, (c / 60).toFixed(1)]); } window.__m = { c, mark, ph }; return { done: !!window.__done, c, mark, log: Sound.log.map(([n, t]) => [n, (t - __t0) / 1000]) }; }, 1000 / FPS); console.log(r.c, r.mark.at(-1).join()); } while (!r.done && ++x < 9);
    fs.writeFileSync(out + '/meta.json', JSON.stringify(r)); console.log(r.c, 'frames', JSON.stringify(r.mark));
    const wav = await p.evaluate(async ({ log, dur }) => {
      const sr = 48000, c = new OfflineAudioContext(2, Math.ceil(dur * sr), sr), k = new SoundBank(c, c.destination); k.master.gain.value = 1.8; await k.loadVoices(ASSETS.voice);
      for (const [n, t] of log) { if (n === 'stop') { for (const g of [k.group, k.send]) { g.gain.setValueAtTime(g === k.group ? 1 : .35, t); g.gain.linearRampToValueAtTime(0, t + .08); } k.newGroup(); } else k.play(n, t + .005); }
      const buf = await c.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), o = new Int16Array(L.length * 2); let pk = 0; for (let i = 0; i < L.length; i++) { pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { b: btoa(s), pk };
    }, { log: r.log, dur: r.c / FPS }); fs.writeFileSync(out + '/audio.pcm', Buffer.from(wav.b, 'base64')); console.log('peak', wav.pk.toFixed(2)); await b.close(); return;
  }
  const total = JSON.parse(fs.readFileSync(out + '/meta.json')).c, bounds = process.env.BOUNDS ? process.env.BOUNDS.split(',').map(Number) : Array.from({ length: n + 1 }, (_, i) => Math.round(total * i / n)), a = bounds[k], z = bounds[k + 1];
  if (a) { await draw(false); await p.evaluate(async ([ms, a]) => { for (let i = 0; i < a; i++) { __act(); await __step(ms); } }, [1000 / FPS, a]); await draw(true); }
  const ff = require('child_process').spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '' + FPS, '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', '-threads', '1', `${out}/seg${String(k).padStart(2, '0')}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = a; i < z; i++) { await step(); const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, optimizeForSpeed: true }); if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise(r => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close(); console.log('seg', k, a, z);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
