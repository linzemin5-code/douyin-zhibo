"""用 Blender (bpy) 渲染箱子开盖序列与金币。全部自建模型，不含任何第三方素材。
用法: python render_box.py 输出目录 --frames 0-63 --pass base|light|coin --spp 64 --scale 1.0 --font yu.ttf --threads 0"""
import bpy, math, sys, argparse, os
from mathutils import Vector
p = argparse.ArgumentParser()
p.add_argument('out'); p.add_argument('--frames', default='0-63'); p.add_argument('--pas', '--pass', default='base')
p.add_argument('--spp', type=int, default=64); p.add_argument('--scale', type=float, default=1.0)
p.add_argument('--font'); p.add_argument('--threads', type=int, default=0)
a = p.parse_args()
N = 64; MAXA = 104
W, D, BH, LH = 2.5, 1.7, 1.42, 0.40      # 箱体宽、深、身高、盖高
lo, hi = (list(map(int, a.frames.split('-'))) * 2)[:2]

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
sc.cycles.samples = a.spp; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.03
sc.cycles.max_bounces = 6; sc.cycles.seed = 7
sc.render.use_persistent_data = True
if a.threads: sc.render.threads_mode = 'FIXED'; sc.render.threads = a.threads
sc.view_settings.view_transform = 'Standard'
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
bg = world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0, 0, 0, 1)

def mat(name, col, metal, rough, coat=0, emit=0, ecol=(1, 1, 1)):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.12
    b.inputs['Emission Color'].default_value = (*ecol, 1); b.inputs['Emission Strength'].default_value = emit
    return m
def brushed(m, amt=0.05):
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); n = nt.nodes.new('ShaderNodeTexNoise')
    mp.inputs['Scale'].default_value = (1.2, 60, 60); n.inputs['Scale'].default_value = 5; n.inputs['Detail'].default_value = 3
    r = nt.nodes.new('ShaderNodeMapRange'); base = b.inputs['Roughness'].default_value
    r.inputs['To Min'].default_value = base - amt; r.inputs['To Max'].default_value = base + amt
    nt.links.new(tc.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], n.inputs['Vector'])
    nt.links.new(n.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs['Roughness'])

def area(loc, target, sx, sy, power, col=(1, 1, 1)):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = power; l.color = col
    o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o

def cube(name, size, loc, m, bev, seg=6):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.name = name
    o.scale = size; bpy.ops.object.transform_apply(location=False, scale=True)
    if bev:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = seg; b.limit_method = 'ANGLE'; b.harden_normals = True
    o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def cut(o, size, loc, bev=0.05):
    c = cube('cut', size, loc, o.data.materials[0], bev, 4); m = o.modifiers.new('c', 'BOOLEAN'); m.object = c; m.solver = 'EXACT'
    c.hide_render = True; return c

def camera(z, tz, dist, lens):
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co)
    co.location = (0, -dist, z); co.rotation_euler = (Vector((0, 0, tz)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    cam.lens = lens; sc.camera = co; return co

light_pass = a.pas == 'light'
if a.pas in ('base', 'light'):
    metal = mat('metal', (.105, .109, .12), 1, .30, .25); brushed(metal)
    panel = mat('panel', (.05, .052, .058), 1, .40); brushed(panel, .07)
    gold = mat('gold', (.83, .58, .27), 1, .22)
    inner = mat('inner', (.55, .47, .36), .6, .38)
    glow = mat('glow', (1, 1, 1), 0, 1, 0, 16 if light_pass else 0.0, (1, .96, .9))
    if light_pass:      # 光线通道：外壳要能接住箱内漏出的光
        for m in (metal, panel): m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .4
    body = cube('body', (W, D, BH), (0, 0, BH / 2), metal, .13)
    cut(body, (W - .26, D - .26, BH), (0, 0, BH / 2 + .16), .08)
    cut(body, (W - .52, .10, BH - .50), (0, -D / 2, BH / 2 - .02), .045)     # 正面内凹铭牌
    cube('panel', (W - .56, .03, BH - .54), (0, -D / 2 + .055, BH / 2 - .02), panel, .012)
    cube('floor', (W - .3, D - .3, .03), (0, 0, .62), glow, 0)
    # 盖子（轴在后上沿）
    piv = bpy.data.objects.new('piv', None); sc.collection.objects.link(piv); piv.location = (0, D / 2 - .06, BH + .02)
    lid = cube('lid', (W, D, LH), (0, 0, BH + .012 + LH / 2), metal, .13)
    c2 = cut(lid, (W - .26, D - .26, LH), (0, 0, BH + .012 + LH / 2 - .13), .06)
    lin = cube('lidin', (W - .3, D - .3, .02), (0, 0, BH + LH - .115), inner, 0)
    trim = cube('trim', (W - .07, D - .07, .05), (0, 0, BH + .03), gold, .015, 3)
    c3 = cut(trim, (W - .26, D - .26, .2), (0, 0, BH + .03), 0)
    bpy.context.view_layer.update()
    for o in (lid, c2, lin, trim, c3):
        o.parent = piv; o.matrix_parent_inverse = piv.matrix_world.inverted()
    if not light_pass:
        area((0, -2.2, 6.5), (0, 0, 1), 5, 2.2, 420)
        area((0, 3.6, 4.6), (0, 0, 1.2), 5, .7, 300, (1, .93, .82))
        area((-5.2, -2.5, 2.2), (0, 0, .9), .8, 4, 170)
        area((5.2, -2.5, 2.2), (0, 0, .9), .8, 4, 120, (1, .95, .88))
        area((0, -7.5, 4.2), (0, 0, .7), 7, 1.8, 330)
        area((0, -6, -1.6), (0, 0, .5), 6, 1.2, 120, (1, .93, .82))
        bg.inputs[0].default_value = (.5, .52, .56, 1); bg.inputs[1].default_value = .12
    sc.render.film_transparent = not light_pass
    camera(4.6, 1.47, 13.5, 139)
    sc.render.resolution_x = 720; sc.render.resolution_y = 800
    step = lambda i: MAXA * ((i / (N - 1)) ** 2 * (3 - 2 * i / (N - 1)))   # 缓起缓落
else:
    gold = mat('gold', (.90, .62, .27), 1, .20, .3); field = mat('field', (.50, .30, .10), 1, .42)
    bpy.ops.mesh.primitive_cylinder_add(radius=1, depth=.17, vertices=96); c = bpy.context.object
    b = c.modifiers.new('b', 'BEVEL'); b.width = .035; b.segments = 4; b.limit_method = 'ANGLE'
    c.data.materials.append(field); bpy.ops.object.shade_smooth()
    root = bpy.data.objects.new('root', None); sc.collection.objects.link(root); parts = [c]
    for s in (1, -1):
        bpy.ops.mesh.primitive_torus_add(major_radius=.86, minor_radius=.045, major_segments=96, location=(0, 0, s * .085)); t = bpy.context.object
        t.data.materials.append(gold); bpy.ops.object.shade_smooth(); parts.append(t)
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = '玉'; cu.font = bpy.data.fonts.load(os.path.abspath(a.font)); cu.size = 1.18
        cu.extrude = .07; cu.bevel_depth = .014; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
        o = bpy.data.objects.new('t', cu); sc.collection.objects.link(o); o.location = (0, 0, s * .085)
        if s < 0: o.rotation_euler = (0, math.pi, 0)
        o.data.materials.append(gold); parts.append(o)
    for o in parts: o.parent = root
    area((-3, -5, 5), (0, 0, 0), 4, 3, 420); area((4, -4, 1), (0, 0, 0), 1, 5, 260, (1, .9, .75)); area((0, -7, -3), (0, 0, 0), 6, 1, 90)
    bg.inputs[0].default_value = (.9, .75, .5, 1); bg.inputs[1].default_value = .35
    sc.render.film_transparent = True; camera(0, 0, 12, 175)
    sc.render.resolution_x = sc.render.resolution_y = 176; N = 24
sc.render.resolution_percentage = int(100 * a.scale)
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB' if light_pass else 'RGBA'
for i in range(lo, hi + 1):
    if a.pas == 'coin': root.rotation_euler = (math.pi / 2, 0, math.pi * i / N)
    else: piv.rotation_euler = (-math.radians(step(i)), 0, 0)
    sc.render.filepath = os.path.join(os.path.abspath(a.out), f'{a.pas}_{i:03d}.png'); bpy.ops.render.render(write_still=True)
