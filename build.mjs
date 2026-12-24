// 打包成单个离线网页：node build.mjs
import { readFileSync as r, writeFileSync, mkdirSync } from 'node:fs';
const js = ['core', 'audio', 'anim', 'fx', 'app'].map(f => r(`src/js/${f}.js`, 'utf8')).join('\n').replace(/<\/script/g, '<\\/script');
const font = r('src/assets/YudiHeiti.woff2').toString('base64');
const css = `@font-face{font-family:YudiHeiti;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:300 900}\n` + r('src/style.css', 'utf8');
let beads = ''; for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) beads += `<circle cx="${44 + i * 14}" cy="${58 + j * 7.4}" r="${j === 4 ? 3.2 : 2.4}"/>`;
const avatar = r('src/avatar.svg', 'utf8').replace('<!--beads-->', beads);
const put = (h, k, v) => { if (!h.includes(k)) throw Error('缺少占位符 ' + k); return h.replace(k, () => v); };
let h = r('src/index.html', 'utf8'); h = put(h, '/*{{CSS}}*/', css); h = put(h, '<!--{{AVATAR}}-->', avatar); h = put(h, '/*{{ASSETS}}*/null', r('src/assets/frames.json', 'utf8')); h = put(h, '/*{{JS}}*/', js);
mkdirSync('dist', { recursive: true }); writeFileSync('dist/玉帝扶贫局.html', h); console.log((h.length / 1048576).toFixed(1) + ' MB');
