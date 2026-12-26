"""渲染 PNG → 裁边 → webp。用法: python pack_frames.py 渲染目录 输出assets目录"""
import sys, json, base64, io, os
from PIL import Image, ImageChops
from concurrent.futures import ThreadPoolExecutor
src, out = sys.argv[1:3]
def one(a):
    kind, i = a; p = f'{src}/{kind}_{i:03d}.png'
    if not os.path.exists(p): return None
    im = Image.open(p)
    if kind == 'light':
        im = im.convert('RGB'); im = im.resize((432, 480), Image.LANCZOS) if im.size != (432, 480) else im; bb = im.convert('L').point(lambda v: 255 if v > 5 else 0).getbbox()
        if not bb: return None
    elif kind == 'led': im = im.convert('RGB'); bb = im.convert('L').point(lambda v: 255 if v > 20 else 0).getbbox()
    else: im = im.convert('RGBA'); bb = im.getchannel('A').point(lambda v: 255 if v > 3 else 0).getbbox()
    im = im.crop(bb)
    if kind in ('light', 'led'):          # 亮度转成透明度，叠加时不会把背景压黑
        r, g, bl = im.split(); al = ImageChops.lighter(ImageChops.lighter(r, g), bl); px = [(0, 0, 0, 0) if a < 4 else (min(255, R * 255 // a), min(255, G * 255 // a), min(255, B * 255 // a), a) for (R, G, B), a in zip(im.getdata(), al.getdata())]
        im = im.convert('RGBA'); im.putdata(px)
    elif kind == 'base':         # 压深中间调，保留高光和金边
        a = im.getchannel('A'); im = im.convert('RGB').point([round(255 * (v / 255) ** 1.12) for v in range(256)] * 3); im.putalpha(a)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=88 if kind != 'light' else 80, method=5)
    q = 1 / .6 if kind == 'light' else 1
    return [bb[0] * q, bb[1] * q, base64.b64encode(b.getvalue()).decode()]
with ThreadPoolExecutor(4) as ex: r = {k: list(ex.map(one, [(k, i) for i in range(n)])) for k, n in (('base', 52), ('light', 52), ('coin', 24), ('led', 1))}; r['led'] = r['led'][0]
json.dump(r, open(os.path.join(out, 'frames.json'), 'w'), separators=(',', ':'))
print({k: sum(len(x[2]) for x in v if x) // 1024 for k, v in r.items() if k != 'led'}, 'KB(base64)')
