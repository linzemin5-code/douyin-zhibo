"""背景调色：高光染金 + 辉光 + 提饱和，输出 webp。用法: python grade_bg.py 渲染.png src/assets/bg.webp"""
import sys, numpy as np
from PIL import Image, ImageFilter, ImageEnhance
im = Image.open(sys.argv[1]).convert('RGB'); im = im if im.size == (1080, 1920) else im.resize((1080, 1920), Image.LANCZOS)
a = np.asarray(im).astype(np.float32) / 255
yy, xx = np.mgrid[:1920, :1080]; a *= (1 - .52 * np.clip((172 - np.hypot(xx - 540, yy - 886)) / 14, 0, 1))[..., None].astype(np.float32)      # 圆光内部压暗，箱子和文字更清楚
m = np.clip((a.min(2) - .62) / .3, 0, 1)[..., None]; gold = np.array([1, .60, .24], np.float32)      # 近白的灯和圆环 → 暖金
warm = np.clip((a[..., 0] - a[..., 2]) * 3, 0, 1)[..., None]; a = a * (1 - m * .92) + a * gold * 1.15 * m * .92; a = a * (1 + warm * np.array([.38, .16, -.12], np.float32))
glow = Image.fromarray((np.clip(a * m + a * warm * .35, 0, 1) * 255).astype('uint8')); g = sum(np.asarray(glow.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255 * k for r, k in ((9, .5), (34, .6), (110, .75)))
a = 1 - (1 - np.clip(a, 0, 1)) * (1 - np.clip(g * np.array([1, .68, .36], np.float32), 0, 1))
a = np.clip(a, 0, 1); a = a * (.80 + .20 * a * (3 - 2 * a) * 1.4)
o = ImageEnhance.Color(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))).enhance(1.28); o.save(sys.argv[2], quality=88, method=6)
