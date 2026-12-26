"""用 Blender (bpy) 渲染小保险箱：旋钮转动 → 掀盖。原创模型，不含任何第三方素材。
用法: python render_safe.py 输出目录 --frames 0-51 --pass base|light|led --spp 14 --scale 1.0 --threads 1"""
import bpy, math, argparse, os
from mathutils import Vector
p = argparse.ArgumentParser(); p.add_argument('out'); p.add_argument('--frames', default='0-51'); p.add_argument('--pass', dest='pas', default='base')
p.add_argument('--spp', type=int, default=14); p.add_argument('--scale', type=float, default=1.0); p.add_argument('--threads', type=int, default=0)
a = p.parse_args(); lo, hi = (list(map(int, a.frames.split('-'))) * 2)[:2]
N, KN, MAXA = 52, 8, 102                     # 总帧数、旋钮帧数、最大开盖角
W, D, BH, LH = 2.6, 1.9, 1.36, .34
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = a.spp; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.denoising_quality = 'BALANCED'
cy.use_adaptive_sampling = True; cy.adaptive_threshold = .04; cy.max_bounces = 5; cy.seed = 7
if a.threads: sc.render.threads_mode = 'FIXED'; sc.render.threads = a.threads
sc.view_settings.view_transform = 'Standard'; world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
bg = world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0, 0, 0, 1)
LIGHT, LED = a.pas == 'light', a.pas == 'led'
root = bpy.data.objects.new('root', None); sc.collection.objects.link(root)

def mat(name, col, metal, rough, emit=0, ecol=(1, 1, 1), coat=0, wear=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    if LED and not emit: col = (0, 0, 0); metal = 0; rough = 1
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Emission Color'].default_value = (*ecol, 1); b.inputs['Emission Strength'].default_value = emit
    if LED and not emit: b.inputs['Specular IOR Level'].default_value = 0
    if wear and not LED:                     # 边缘磨出黄铜底色 + 细微粗糙度变化
        bev = nt.nodes.new('ShaderNodeBevel'); bev.samples = 4; bev.inputs[0].default_value = .016; geo = nt.nodes.new('ShaderNodeNewGeometry'); dot = nt.nodes.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
        nt.links.new(bev.outputs[0], dot.inputs[0]); nt.links.new(geo.outputs['True Normal'], dot.inputs[1])
        nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 7; nz.inputs['Detail'].default_value = 6; tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
        inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; nt.links.new(dot.outputs['Value'], inv.inputs[1])
        mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; nt.links.new(inv.outputs[0], mu.inputs[0]); nt.links.new(nz.outputs[0], mu.inputs[1])
        rp = nt.nodes.new('ShaderNodeMapRange'); rp.inputs[1].default_value = .05; rp.inputs[2].default_value = .13; nt.links.new(mu.outputs[0], rp.inputs[0])
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (*col, 1); mx.inputs[7].default_value = (.80, .50, .20, 1); nt.links.new(rp.outputs[0], mx.inputs[0]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
        r2 = nt.nodes.new('ShaderNodeMapRange'); r2.inputs[3].default_value = rough - .07; r2.inputs[4].default_value = rough + .1; nt.links.new(nz.outputs[0], r2.inputs[0]); nt.links.new(r2.outputs[0], b.inputs['Roughness'])
    return m
def cube(size, loc, m, bev=0, seg=4, parent=True):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, scale=True)
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = seg; b.limit_method = 'ANGLE'; b.harden_normals = True
    o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def cyl(r, h, loc, m, axis='y', bev=.012, v=48):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=v, location=loc, rotation=(math.pi / 2, 0, 0) if axis == 'y' else (0, math.pi / 2, 0)); o = bpy.context.object
    b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 3; b.limit_method = 'ANGLE'; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def cut(o, size, loc, bev=.04):
    c = cube(size, loc, o.data.materials[0], bev, 3); m = o.modifiers.new('c', 'BOOLEAN'); m.object = c; m.solver = 'EXACT'; c['cutter'] = 1; return c
def area(loc, target, sx, sy, power, col=(1, 1, 1)):
    if LIGHT or LED: return
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = power; l.color = col; o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

steel = mat('steel', (.155, .15, .16), 1, .34, wear=True); dark = mat('dark', (.035, .035, .042), 1, .42); brass = mat('brass', (.82, .53, .22), 1, .26); black = mat('black', (.012, .012, .014), 0, .35, coat=.6)
inner = mat('inner', (.5, .42, .32), .6, .4); ledm = mat('led', (1, 1, 1), 0, .5, 0 if LIGHT else (6 if LED else .10)); glow = mat('glow', (1, 1, 1), 0, 1, 16 if LIGHT else 0, (1, .97, .93))
F = -D / 2                                   # 正面 y
body = cube((W, D, BH), (0, 0, BH / 2), steel, .055); cut(body, (W - .3, D - .3, BH), (0, 0, BH / 2 + .16), .05)
cut(body, (W - .30, .06, BH - .34), (0, F, BH / 2 - .03), .03)                       # 正面门板内凹
cut(body, (.14, .74, .40), (-W / 2, .05, .86), .05)                                  # 侧面提手槽
cube((.03, .72, .38), (-W / 2 + .075, .05, .86), brass, .02); cube((.05, .78, .07), (-W / 2 - .005, .05, 1.05), brass, .02); cube((.05, .78, .07), (-W / 2 - .005, .05, .67), brass, .02)
cube((W - .36, .02, BH - .40), (0, F + .035, BH / 2 - .03), dark, .008)
cube((.98, .035, .15), (-.60, F + .012, 1.06), black, .014); cube((.86, .03, .085), (-.60, F - .008, 1.06), ledm, .01)      # 发光标签条
cube((.70, .035, .17), (.72, F + .010, 1.06), brass, .016)                                                               # 黄铜键盘牌
for i in range(5): cube((.085, .03, .085), (.48 + i * .12, F - .012, 1.06), black, .012)
cyl(.038, .04, (-1.13, F + .005, .92), ledm)                                                                             # 状态灯
cyl(.200, .05, (.95, F + .005, .56), brass); knob = [cyl(.150, .10, (.95, F - .05, .56), black), cube((.052, .05, .26), (.95, F - .115, .56), brass, .012)]
for x in (-1, 1):
    for z in (.09, BH - .13): cyl(.035, .03, (x * (W / 2 - .085), F - .004, z), brass, v=20)                                # 四角铆钉
cube((W - .34, D - .34, .03), (0, 0, .62), glow)
for x in (-1, 1): cube((.20, D * .8, .10), (x * (W / 2 - .3), 0, -.05), black, .02)
lid = cube((W + .05, D + .05, LH), (0, 0, BH + .02 + LH / 2), steel, .06); c2 = cut(lid, (W - .28, D - .28, LH), (0, 0, BH + .02 + LH / 2 - .12), .05)
c4 = cut(lid, (W - .5, D - .5, .06), (0, 0, BH + .02 + LH), .03); lin = cube((W - .32, D - .32, .02), (0, 0, BH + LH - .115), inner); trim = cube((W - .05, D - .05, .05), (0, 0, BH + .03), brass, .01); c3 = cut(trim, (W - .28, D - .28, .3), (0, 0, BH + .03), 0)
rib = [cube((.10, D - .62, .05), (x, 0, BH + LH - .005), dark, .015) for x in (-.72, .72)]
# 固化布尔/倒角，每帧只需变换
bpy.ops.object.select_all(action='DESELECT'); cutters = [o for o in sc.objects if o.get('cutter')]
for o in [o for o in sc.objects if o.type == 'MESH' and not o.get('cutter') and o.modifiers]:
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    o.select_set(False)
for c in cutters: bpy.data.objects.remove(c)
lids = [lid, lin, trim] + rib
piv = bpy.data.objects.new('piv', None); sc.collection.objects.link(piv); piv.location = (0, D / 2 - .05, BH + .02); kp = bpy.data.objects.new('kp', None); sc.collection.objects.link(kp); kp.location = (.95, F, .56); bpy.context.view_layer.update()
def par(o, q): o.parent = q; o.matrix_parent_inverse = q.matrix_world.inverted()
for o in lids: par(o, piv)
for o in knob: par(o, kp)
for o in list(sc.objects):
    if o.parent is None and o.type in ('MESH', 'EMPTY') and o is not root: par(o, root)
root.rotation_euler = (0, 0, math.radians(21))
area((-1, -3, 6.5), (0, 0, 1), 5, 2.4, 560); area((0, 3.8, 4.6), (0, 0, 1.2), 5, .8, 420, (.62, .72, 1)); area((-5.4, -2.2, 2.4), (0, 0, .9), .9, 4, 260, (1, .80, .52)); area((5.4, -2.6, 2.2), (0, 0, .9), .9, 4, 240, (.55, .66, 1)); area((1, -7.5, 4.2), (0, 0, .7), 7, 2, 420)
if not (LIGHT or LED): bg.inputs[0].default_value = (.45, .48, .6, 1); bg.inputs[1].default_value = .13
sc.render.film_transparent = not (LIGHT or LED); cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = (0, -13.5, 5.0)
co.rotation_euler = (Vector((0, 0, 1.40)) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.lens = 122; sc.camera = co
sc.render.resolution_x = 720; sc.render.resolution_y = 800; sc.render.resolution_percentage = int(100 * a.scale); sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB' if (LIGHT or LED) else 'RGBA'
ss = lambda t: t * t * (3 - 2 * t)
from bpy_extras.object_utils import world_to_camera_view
bpy.context.view_layer.update()
if lo == 0 and a.pas == 'base':              # 正面四角的画面坐标，供网页把编号贴到斜面上
    for n, c in dict(tl=(-W / 2, F, BH), tr=(W / 2, F, BH), bl=(-W / 2, F, 0), num=(-.12, F, .52), top=(0, 0, BH)).items():
        v = world_to_camera_view(sc, co, root.matrix_world @ Vector(c)); print('PT', n, round(v.x * 720, 1), round((1 - v.y) * 800, 1), flush=True)
for i in range(lo, hi + 1):
    kp.rotation_euler = (0, math.radians(135 * ss(min(1, i / KN))), 0); piv.rotation_euler = (-math.radians(MAXA * ss(max(0, i - KN) / (N - 1 - KN))), 0, 0)
    sc.render.filepath = os.path.join(os.path.abspath(a.out), f'{a.pas}_{i:03d}.png'); bpy.ops.render.render(write_still=True)
