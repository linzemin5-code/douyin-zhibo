"""用 Blender 渲染直播背景（1080×1920）：夜色天宫长廊、金色圆光、云海。原创场景。
用法: python render_bg.py 输出.png --spp 48 --scale 1.0"""
import bpy, math, argparse, os, random
from mathutils import Vector
p = argparse.ArgumentParser(); p.add_argument('out'); p.add_argument('--spp', type=int, default=48); p.add_argument('--scale', type=float, default=1); a = p.parse_args()
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = a.spp; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 5; cy.volume_bounces = 0; cy.sample_clamp_indirect = 4
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.035, .03, .11, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
random.seed(5)
def mat(n, c, m, r, e=0, ec=(1, .7, .3)):
    x = bpy.data.materials.new(n); x.use_nodes = True; b = x.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = m; b.inputs['Roughness'].default_value = r; b.inputs['Emission Color'].default_value = (*ec, 1); b.inputs['Emission Strength'].default_value = e; return x
def box(s, l, m, bev=.03):
    bpy.ops.mesh.primitive_cube_add(size=1, location=l); o = bpy.context.object; o.scale = s; bpy.ops.object.transform_apply(location=False, scale=True); b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 3; o.data.materials.append(m); return o
def cyl(r, h, l, m, v=64, bev=.03):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=l, vertices=v); o = bpy.context.object; b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 3; b.limit_method = 'ANGLE'; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def tor(R, r, l, m, rot=(math.pi / 2, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=l, rotation=rot, major_segments=160, minor_segments=16); o = bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def lamp(l, t, sx, sy, e, c):
    d = bpy.data.lights.new('a', 'AREA'); d.shape = 'RECTANGLE'; d.size = sx; d.size_y = sy; d.energy = e; d.color = c; o = bpy.data.objects.new('a', d); sc.collection.objects.link(o); o.location = l; o.visible_glossy = False; o.rotation_euler = (Vector(t) - Vector(l)).to_track_quat('-Z', 'Y').to_euler()
lac = mat('lac', (.028, .014, .075), .55, .24); red = mat('red', (.10, .012, .035), .35, .28); gold = mat('gold', (.86, .54, .19), 1, .24); floor = mat('floor', (.016, .012, .04), .75, .12); glow = mat('glow', (1, .75, .35), 0, 1, 9, (1, .66, .26)); soft = mat('soft', (1, .75, .35), 0, 1, 2.4, (1, .62, .24)); 
box((26, 60, .4), (0, 20, -.2), floor, 0)
for i in range(-1, 24):                       # 地面金线
    box((9.2, .035, .012), (0, i * 2.4, .006), gold, 0)
for x in (-4.6, 4.6, -1.35, 1.35): box((.04, 60, .012), (x, 20, .006), gold, 0)
H = 13.5
for k in range(6):                            # 盘龙柱（金箍 + 螺旋金线）
    y = 3.2 + k * 4.6
    for s in (-1, 1):
        x = s * 3.55; cyl(.58, H, (x, y, H / 2), red if k % 2 == 0 else lac); cyl(.86, .42, (x, y, .21), gold, 8); cyl(.74, .36, (x, y, .6), lac, 8)
        for z in (1.0, 4.2, 4.42, 8.6, 8.82, 12.2): tor(.59, .045, (x, y, z), gold, (0, 0, 0))
        cu = bpy.data.curves.new('s', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .062; sp = cu.splines.new('POLY'); n = 220; sp.points.add(n - 1)
        for j in range(n): t = j / (n - 1); an = s * t * math.pi * 7 + k; sp.points[j].co = (x + .61 * math.cos(an), y + .61 * math.sin(an), 1.1 + t * 11, 1)
        o = bpy.data.objects.new('s', cu); sc.collection.objects.link(o); cu.materials.append(gold)
        cyl(.26, .62, (s * 2.72, y, 7.4), soft, 24, .1); cyl(.30, .06, (s * 2.72, y, 7.74), gold, 24); cyl(.30, .06, (s * 2.72, y, 7.06), gold, 24); cyl(.012, 4.6, (s * 2.72, y, 10.1), gold, 8, 0)      # 宫灯
    box((9.4, .5, .5), (0, y, 12.7), lac); box((9.4, .54, .09), (0, y, 12.42), gold, .01); box((9.4, .54, .09), (0, y, 12.98), gold, .01)
Y = 33                                        # 尽头：圆光 + 台阶 + 宫门
for i in range(7): box((8.4 - i * .5, 1.0, .34), (0, 26.5 + i * .8, .17 + i * .34), lac, .02); box((8.4 - i * .5, .05, .05), (0, 26.0 + i * .8, .34 + i * .34), gold, .01)
tor(4.5, .10, (0, Y, 7.2), glow); tor(4.85, .035, (0, Y, 7.2), gold); tor(3.7, .03, (0, Y, 7.2), glow); tor(5.6, .025, (0, Y + .4, 7.2), soft)
for i in range(48):
    an = i / 48 * 2 * math.pi; r0, r1 = 5.1, 5.45 if i % 4 else 6.6; m = (r0 + r1) / 2; o = box((r1 - r0, .03, .035), (m * math.cos(an), Y, 7.2 + m * math.sin(an)), glow if i % 4 == 0 else gold, 0); o.rotation_euler = (0, -an, 0)
bpy.ops.mesh.primitive_circle_add(radius=3.6, fill_type='NGON', vertices=96, location=(0, Y + .1, 7.2), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(mat('moon', (.12, .07, .22), 0, 1, .55, (.55, .26, .62)))
lamp((0, Y - 3, 8), (0, 4, .5), 5, 5, 1500, (1, .60, .26)); lamp((-9, 6, 9), (0, 12, 3), 3, 12, 1300, (.36, .30, 1)); lamp((9, 6, 9), (0, 12, 3), 3, 12, 1300, (.72, .24, .95)); lamp((0, -5, 10), (0, 8, 3), 7, 3, 500, (.7, .62, 1))
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 18, 7)); v = bpy.context.object; v.scale = (24, 44, 15); vm = bpy.data.materials.new('fog'); vm.use_nodes = True; nt = vm.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); vs = nt.nodes.new('ShaderNodeVolumeScatter'); vs.inputs['Color'].default_value = (.72, .60, 1, 1); vs.inputs['Density'].default_value = .010; vs.inputs['Anisotropy'].default_value = .35; nt.links.new(vs.outputs[0], out.inputs['Volume']); v.data.materials.append(vm)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = (0, -9.5, 3.6); co.rotation_euler = (Vector((0, 20, 5.0)) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.lens = 38; sc.camera = co
sc.render.resolution_x = 1080; sc.render.resolution_y = 1920; sc.render.resolution_percentage = int(100 * a.scale); sc.render.filepath = os.path.abspath(a.out); bpy.ops.render.render(write_still=True)
