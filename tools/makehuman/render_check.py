# render_check.py — workbench renders of a built .blend (front / back / side), material colours, for quick visual QA.
# usage: blender -b file.blend --python render_check.py -- out_prefix [zcenter] [ortho_scale]
import bpy, sys, math
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
out = a[0]; zc = float(a[1]) if len(a) > 1 else 0.9; osc = float(a[2]) if len(a) > 2 else 2.0
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
sc.render.resolution_x = 900; sc.render.resolution_y = 1000
for m in bpy.data.materials:
    try: c = m.vrm_addon_extension.mtoon1.pbr_metallic_roughness.base_color_factor; m.diffuse_color = tuple(c)
    except Exception: pass
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = osc
for name, pos in (('front', (0, -5, zc)), ('back', (0, 5, zc)), ('side', (5, 0, zc)), ('q', (3.5, -3.5, zc + 0.5))):
    cam.location = pos; d = Vector((0, 0, zc)) - Vector(pos); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{out}-{name}.png'; bpy.ops.render.render(write_still=True)
