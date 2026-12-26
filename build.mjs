// 打包成单个离线网页：node build.mjs
import { readFileSync as r, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
const js = ['core', 'audio', 'anim', 'fx', 'app'].map(f => r(`src/js/${f}.js`, 'utf8')).join('\n').replace(/<\/script/g, '<\\/script');
const font = r('src/assets/YudiHeiti.woff2').toString('base64');
const css = `@font-face{font-family:YudiHeiti;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:300 900}\n` + r('src/style.css', 'utf8');
const b64 = f => r('src/assets/' + f).toString('base64'), assets = JSON.parse(r('src/assets/frames.json', 'utf8')); Object.assign(assets, { bg: b64('bg.webp'), logo: b64('logo.webp'), voice: Object.fromEntries(readdirSync('src/assets/voice').map(f => [f.replace('.mp3', ''), b64('voice/' + f)])) });
const put = (h, k, v) => { if (!h.includes(k)) throw Error('缺少占位符 ' + k); return h.replace(k, () => v); };
let h = r('src/index.html', 'utf8'); h = put(h, '/*{{CSS}}*/', css); h = put(h, '/*{{ASSETS}}*/null', JSON.stringify(assets)); h = put(h, '/*{{JS}}*/', js);
mkdirSync('dist', { recursive: true }); writeFileSync('dist/玉帝扶贫局.html', h); console.log((h.length / 1048576).toFixed(1) + ' MB');
