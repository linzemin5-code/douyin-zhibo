"""把思源黑体可变字体裁成常用字集，改名后输出 woff2（OFL 协议要求修改版不得沿用 Source 名称）。
用法: python make_font.py SourceHanSansCN-VF.ttf 输出.woff2 [粗体静态ttf，给 Blender 用]"""
import sys
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer

src, out = sys.argv[1], sys.argv[2]
chars = set(range(0x20, 0x7F)) | set(range(0xA0, 0x100)) | set(range(0x3000, 0x3100)) | set(range(0xFF00, 0xFFF0))
chars |= set(range(0x2010, 0x2040)) | set(range(0x2190, 0x219A)) | set(range(0x25A0, 0x2610))
def add(enc, hi, lo):
    for a in hi:
        for b in lo:
            try: chars.add(ord(bytes([a, b]).decode(enc)))
            except Exception: pass
add('gb2312', range(0xA1, 0xF8), range(0xA1, 0xFF))          # 简体 6763 字
add('big5', range(0xA4, 0xC7), list(range(0x40, 0x7F)) + list(range(0xA1, 0xFF)))  # 繁体常用 5401 字
chars |= set(map(ord, '丶灬乄氵彡丨丿亅巛冫囍槑焱淼犇羴骉烎喆堃珺玥翀垚彧昇甯祎婳嫣'))
opt = subset.Options(); opt.layout_features = ['kern', 'liga', 'palt', 'locl']; opt.name_IDs = [0, 13, 14]
opt.hinting = False; opt.notdef_outline = True
f = TTFont(src)
sub = subset.Subsetter(opt); sub.populate(unicodes=chars); sub.subset(f)
f = instancer.instantiateVariableFont(f, {'wght': (300, 400, 900)})
nm = f['name']
nm.names = [n for n in nm.names if n.nameID in (0, 13, 14)]
for i, v in {1: 'Yudi Heiti', 2: 'Regular', 4: 'Yudi Heiti', 6: 'YudiHeiti'}.items():
    nm.setName(v, i, 3, 1, 0x409)
if 'STAT' in f: del f['STAT']
for ax in f['fvar'].axes: ax.axisNameID = 2
f['fvar'].instances = []
f.flavor = 'woff2'; f.save(out)
if len(sys.argv) > 3:
    b = TTFont(src); s2 = subset.Subsetter(opt); s2.populate(text='玉0123456789'); s2.subset(b)
    b = instancer.instantiateVariableFont(b, {'wght': 800})
    for i, v in {1: 'YuHei', 2: 'Regular', 4: 'YuHei', 6: 'YuHei'}.items(): b['name'].setName(v, i, 3, 1, 0x409)  # 没有字体名 Blender 会崩溃
    from fontTools.ttLib.removeOverlaps import removeOverlaps; removeOverlaps(b)  # 需要 skia-pathops
    b.save(sys.argv[3])
