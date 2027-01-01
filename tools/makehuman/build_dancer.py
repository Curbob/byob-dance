# build_dancer.py — headless Blender: MakeHuman (MPFB2) human -> dance-game-style coach VRM 0.0, CC0 inputs only.
# usage: blender -b --python tools/makehuman/build_dancer.py -- <key> [--blend out.blend] [--ua 0.15] [--la 0.05]
# Inputs (all CC0): MPFB2 base mesh, macro/measure targets and game_engine rig + weights (mpfb2 LICENSE.ASSETS.md);
# makehuman_system_assets_cc0 pack: low-poly eye mesh and shoes05 sneaker mesh (packs/makehuman_system_assets.json).
# Everything else (garments, hair, hats, brows) is modelled here: garment layers are offset copies of body faces
# (same skin weights, so they follow the body exactly), hats/buns are primitives weighted 100% to the head.
# Flat colours only, no textures. Material names: 'Skin', 'Cloth_<part>', 'Hair', 'Eyes', 'Face_<part>'.
import bpy, bmesh, os, sys, json, math
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
SYS = os.path.join(HERE, 'dl', 'sys')
GAME = os.path.abspath(os.path.join(HERE, '..', '..'))

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService
from bl_ext.blender_org.mpfb.services.locationservice import LocationService

def C(h):  # sRGB hex -> linear rgb
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

# garment spec: (material name, kind, colour, offset m, extra)
CHARS = {
  'mh_jay': dict(name='Jay', sex='m', macro=dict(gender=1.0, age=0.45, muscle=0.75, weight=0.45, height=0.5, proportions=1.0,
                 race=dict(african=1.0, asian=0.0, caucasian=0.0)),
                 skin='#5a3825', hair=('crop', '#1a1410'), iris='#3a2416', shoes='#7dff3a',
                 garments=[('Cloth_Shirt', 'shirt', '#19e3ff', 0.0035, dict(sleeve=1.0, drop=0.0)),
                           ('Cloth_Vest', 'vest', '#ff2e93', 0.009, {}),
                           ('Cloth_Tie', 'tie', '#ffe11a', 0.013, {}),
                           ('Cloth_Pants', 'pants', '#6a2bd6', 0.005, {}),
                           ('Cloth_Hat', 'fedora', '#ffe11a', 0, {}), ('Cloth_HatBand', 'hatband', '#ff2e93', 0, {})]),
  'mh_lena': dict(name='Lena', sex='f', ua=0.3, macro=dict(gender=0.0, age=0.42, muscle=0.65, weight=0.4, height=0.68, proportions=1.0, cupsize=0.45,
                 race=dict(african=0.0, asian=0.0, caucasian=1.0)),
                 skin='#f2d0b8', hair=('ponytail', '#e0a040'), iris='#2a6fd0', shoes='#ffffff',
                 garments=[('Cloth_Top', 'tank', '#ff2e93', 0.005, {}),
                           ('Cloth_Stripe', 'chest_stripe', '#ffe11a', 0.0085, {}),
                           ('Cloth_Shorts', 'shorts', '#19e3ff', 0.0075, {}),
                           ('Cloth_Socks', 'socks', '#ffffff', 0.003, {}),
                           ('Cloth_SockStripe', 'sock_stripe', '#ff2e93', 0.005, {}),
                           ('Cloth_Wristbands', 'wristbands', '#ffe11a', 0.007, {})]),
  'mh_kenji': dict(name='Kenji', sex='m', ua=0.25, macro=dict(gender=1.0, age=0.42, muscle=0.7, weight=0.4, height=0.6, proportions=1.0,
                 race=dict(african=0.0, asian=1.0, caucasian=0.0)),
                 skin='#e8c4a0', hair=('crop', '#111111'), iris='#2a1a10', shoes='#ffffff',
                 garments=[('Cloth_Jacket', 'shirt', '#7dff3a', 0.006, dict(sleeve=1.0, drop=0.0)),
                           ('Cloth_Zip', 'zip', '#ff7a1a', 0.009, {}),
                           ('Cloth_Stripe', 'sleeve_stripe', '#ff7a1a', 0.009, {}),
                           ('Cloth_Joggers', 'pants', '#8a2be2', 0.0045, {}),
                           ('Cloth_LegStripe', 'leg_stripe', '#ff7a1a', 0.0075, {}),
                           ('Cloth_Cuffs', 'cuffs', '#ff7a1a', 0.010, {}),
                           ('Cloth_Cap', 'cap', '#ff7a1a', 0, {}), ('Cloth_CapBill', 'capbill', '#8a2be2', 0, {})]),
  'mh_priya': dict(name='Priya', sex='f', ua=0.3, macro=dict(gender=0.0, age=0.42, muscle=0.65, weight=0.4, height=0.68, proportions=1.0, cupsize=0.45,
                 race=dict(african=0.25, asian=0.25, caucasian=0.5)),
                 skin='#b07850', hair=('bun', '#2a1a10'), iris='#2a1a10', shoes='#ff7a1a',
                 garments=[('Cloth_Top', 'crop', '#19e3ff', 0.004, dict(sleeve=0.28)),
                           ('Cloth_Leggings', 'pants', '#a020f0', 0.0035, {}),
                           ('Cloth_Stripe', 'leg_stripe', '#7dff3a', 0.006, {}),
                           ('Cloth_Wristbands', 'wristbands', '#7dff3a', 0.007, {}),
                           ('Cloth_Headband', 'headband', '#ff7a1a', 0.011, {})]),
}
COLLAR = 0.105  # shoe collar height above the sole; the shoe mesh's built-in sock above it is removed
COVER = {'shirt', 'tank', 'crop', 'pants', 'shorts', 'socks'}  # body faces under these are removed

def mtoon(name, color, shade=0.7):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); g = m.vrm_addon_extension.mtoon1; g.enabled = True
    t = g.extensions.vrmc_materials_mtoon
    g.pbr_metallic_roughness.base_color_factor = (*color, 1.0)
    t.shade_color_factor = tuple(c * shade for c in color)
    t.shading_toony_factor = 0.85; t.shading_shift_factor = -0.05
    return m

def new_obj(name, bmo, mat):
    me = bpy.data.meshes.new(name); bmo.to_mesh(me); bmo.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(mat)
    return o

def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['mh_jay']
    key = argv[0]; ch = CHARS[key]
    opt = lambda k, d: type(d)(argv[argv.index(k) + 1]) if k in argv else d
    blend_out = opt('--blend', ''); ua_len = opt('--ua', ch.get('ua', 0.15)); la_len = opt('--la', 0.05)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)

    # ---- 1) body, proportions, rig, CC0 eye + sneaker meshes
    macro = TargetService.get_default_macro_info_dict()
    for k, v in ch['macro'].items(): macro[k] = v
    bm = HumanService.create_human(macro_detail_dict=macro, feet_on_ground=True)
    tdir = LocationService.get_mpfb_data('targets')
    for tname, w in (('arms/measure-upperarm-length-incr', ua_len), ('arms/measure-lowerarm-length-incr', la_len)):
        if w > 0: TargetService.load_target(bm, os.path.join(tdir, tname + '.target.gz'), weight=w)
    if ch['sex'] == 'f':  # fitted tops: no nipple detail showing through (family friendly)
        for tname, w in (('breast/nipple-point-decr', 1.0), ('breast/nipple-size-decr', 1.0), ('breast/breast-point-decr', 0.8), ('torso/measure-shoulder-dist-incr', 0.6)):
            TargetService.load_target(bm, os.path.join(tdir, tname + '.target.gz'), weight=w)
    bpy.context.view_layer.update()
    rig = HumanService.add_builtin_rig(bm, 'game_engine')
    add = lambda rel, at: HumanService.add_mhclo_asset(os.path.join(SYS, rel), bm, asset_type=at, subdiv_levels=0, material_type='MAKESKIN')
    eyes = add('eyes/low-poly/low-poly.mhclo', 'Eyes')
    shoes = add('clothes/shoes06/shoes06.mhclo', 'Clothes')
    parts = [eyes, shoes]
    TargetService.bake_targets(bm)
    for o in parts:
        for md in list(o.modifiers):
            if md.type == 'SUBSURF': o.modifiers.remove(md)

    # ---- 2) T-pose (arms along ±X, legs straight down), apply as rest
    bpy.context.view_layer.objects.active = rig; rig.select_set(True)
    bpy.ops.object.mode_set(mode='POSE'); P = rig.pose.bones
    def aim(n, target):
        bpy.context.view_layer.update(); pb = P[n]
        q = (pb.tail - pb.head).normalized().rotation_difference(Vector(target).normalized())
        pb.matrix = Matrix.Translation(pb.head) @ q.to_matrix().to_4x4() @ Matrix.Translation(-pb.head) @ pb.matrix
        bpy.context.view_layer.update()
    fd = {n: (P[n].tail - P[n].head).normalized() for n in ('foot_l', 'foot_r', 'ball_l', 'ball_r')}
    for s, sx in (('l', 1), ('r', -1)):
        for n in ('upperarm', 'lowerarm', 'hand'): aim(f'{n}_{s}', (sx, 0, 0))
        aim(f'thigh_{s}', (0, 0, -1)); aim(f'calf_{s}', (0, 0, -1)); aim(f'foot_{s}', fd[f'foot_{s}']); aim(f'ball_{s}', fd[f'ball_{s}'])
    bpy.ops.object.mode_set(mode='OBJECT')
    def apply_mods(o, types):
        bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = o; o.select_set(True)
        for md in list(o.modifiers):
            if md.type in types: bpy.ops.object.modifier_apply(modifier=md.name)
    for o in [bm] + parts: apply_mods(o, {'ARMATURE'})
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = rig; rig.select_set(True)
    bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT')
    for md in list(bm.modifiers):  # MPFB adds a MASK per clothes delete-group; we cut those ourselves below
        if md.type == 'MASK' and md.name != 'Hide helpers': bm.modifiers.remove(md)
    apply_mods(bm, {'MASK'})  # drop helper geometry
    # skin hidden by the sneakers: remembered now, removed after the garments were cut (only below the shoe collar)
    dg = {g.index for g in bm.vertex_groups if g.name.startswith('Delete.')}
    shoe_hidden = {v.index for v in bm.data.vertices if any(e.group in dg and e.weight > 0.5 for e in v.groups)}
    for o in [bm] + parts:
        for g in list(o.vertex_groups):
            if g.name not in rig.data.bones: o.vertex_groups.remove(g)
    # ---- 3) landmarks (T-pose world coords; front = -Y, up = +Z)
    J = {bn.name: (rig.matrix_world @ bn.head_local) for bn in rig.data.bones}
    xs, xw, z_sh = J['upperarm_l'].x, J['hand_l'].x, J['upperarm_l'].z
    z_neck = J['neck_01'].z - 0.03; z_waist = J['spine_01'].z - 0.005
    z_chest = J['spine_03'].z + 0.09; z_crop = J['spine_02'].z + 0.03
    z_hip, z_knee, z_ank = J['thigh_l'].z, J['calf_l'].z, J['foot_l'].z
    z_sole = min((shoes.matrix_world @ v.co).z for v in shoes.data.vertices); z_collar = z_sole + COLLAR
    ev = [eyes.matrix_world @ v.co for v in eyes.data.vertices]
    z_eye = sum(v.z for v in ev) / len(ev); x_eye = sum(abs(v.x) for v in ev) / len(ev)
    me = bm.data; gname = {g.index: g.name for g in bm.vertex_groups}
    def vweights(v):
        w = {'head': 0, 'hand': 0, 'arm': 0, 'leg': 0, 'torso': 0}
        for e in v.groups:
            n = gname.get(e.group, '')
            c = ('head' if n in ('head', 'neck_01') else 'hand' if n.startswith(('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')) else
                 'arm' if n.startswith(('upperarm', 'lowerarm')) else 'leg' if n.startswith(('thigh', 'calf', 'foot', 'ball')) else 'torso')
            w[c] += e.weight
        t = sum(w.values()) or 1
        return {k: x / t for k, x in w.items()}
    VW = [vweights(v) for v in me.vertices]
    headv = [v.co for v, w in zip(me.vertices, VW) if w['head'] > 0.5 and v.co.z > z_eye]
    hy = sum(v.y for v in headv) / len(headv); top = max(v.z for v in headv)
    def head_r(z0):  # ellipse radii of the head at height z0
        ring = [v for v in headv if abs(v.z - z0) < 0.012] or headv
        return max(abs(v.x) for v in ring), max(abs(v.y - hy) for v in ring)
    # Garments are signed fields over the T-pose surface (>0 inside); the mesh is cut exactly on the 0 iso-line,
    # so hems/necklines are smooth curves instead of face stair-steps. AND=min, OR=max, NOT=-.
    AND = lambda *a: min(a); OR = lambda *a: max(a); NOT = lambda a: -a
    fr = lambda p: (abs(p.x) - xs) / (xw - xs)          # 0 at shoulder joint, 1 at wrist (T-pose arm along X)
    nohead = lambda w: 0.5 - w['head']
    lowerb = lambda p: z_waist - p.z                     # in T-pose everything below the waist is legs
    front = lambda n: -n.y - 0.35
    zv = z_sh - 0.22
    def shirt(p, n, w, a):
        return AND(nohead(w), p.z - (z_waist - 0.025), a.get('sleeve', 1.0) - fr(p), (z_neck - a.get('drop', 0)) - p.z if a.get('drop') else 1)
    def armhole(p, cx, rx, rz):  # >0 outside an elliptical armhole centred over the shoulder joint
        return math.hypot((abs(p.x) - cx) / rx, (p.z - (z_sh + 0.03)) / rz) - 1
    def tank(p, n, w, a):
        scoop = AND(front(n), 1 - math.hypot(p.x / 0.075, (p.z - (z_neck + 0.01)) / 0.075))
        return AND(nohead(w) - 0.2, p.z - (z_waist - 0.012), (xs + 0.03) - abs(p.x),
                   armhole(p, xs + 0.01, 0.075, 0.15), NOT(scoop))
    K = {
      'shirt': shirt, 'tank': tank,
      'crop': lambda p, n, w, a: AND(shirt(p, n, w, dict(sleeve=a.get('sleeve', 0.3))), p.z - z_crop),
      'chest_stripe': lambda p, n, w, a: AND(tank(p, n, w, a), p.z - (z_chest - 0.06), (z_chest - 0.025) - p.z),
      'vest': lambda p, n, w, a: AND(nohead(w), p.z - (z_waist - 0.06), (xs - 0.01) - abs(p.x),
                                     armhole(p, xs + 0.0, 0.07, 0.17),
                                     NOT(AND(front(n), p.z - zv, 0.006 + 0.08 * (p.z - zv) / (z_neck - zv) - abs(p.x)))),
      'tie': lambda p, n, w, a: AND(-n.y - 0.5, p.z - (z_waist + 0.06), nohead(w) + 0.25,
                                    0.012 + 0.016 * (z_neck - p.z) / (z_neck - z_waist) - abs(p.x)),
      'zip': lambda p, n, w, a: AND(-n.y - 0.5, 0.009 - abs(p.x), nohead(w), p.z - (z_waist - 0.02)),
      'sleeve_stripe': lambda p, n, w, a: AND(n.z - 0.75, fr(p) - 0.04, 0.97 - fr(p)),
      'pants': lambda p, n, w, a: AND(lowerb(p) + 0.005, p.z - (z_collar - 0.015)),
      'shorts': lambda p, n, w, a: AND(lowerb(p) + 0.005, p.z - (z_hip - 0.16)),
      'leg_stripe': lambda p, n, w, a: AND(lowerb(p) - 0.03, p.z - (z_collar + 0.005), (n.x if p.x > 0 else -n.x) - 0.8),
      'cuffs': lambda p, n, w, a: OR(AND(lowerb(p), p.z - (z_collar - 0.015), (z_collar + 0.05) - p.z), AND(fr(p) - 0.92, 1.0 - fr(p))),
      'socks': lambda p, n, w, a: AND(lowerb(p), p.z - (z_collar - 0.015), (z_knee - 0.06) - p.z),
      'sock_stripe': lambda p, n, w, a: AND(lowerb(p), p.z - (z_knee - 0.13), (z_knee - 0.08) - p.z),
      'wristbands': lambda p, n, w, a: AND(fr(p) - 0.86, 0.985 - fr(p)),
      'headband': lambda p, n, w, a: AND(w['head'] - 0.5, p.z - (z_eye + 0.055), (z_eye + 0.08) - p.z),
    }
    def hairline(p, n, w, a):
        t = -n.y
        thr = z_eye + 0.035 + 0.03 * max(t, 0) - 0.11 * max(-t, 0)
        return AND(w['head'] - 0.5, p.z - (z_eye - 0.09), p.z - thr, NOT(AND((hy - 0.02) - p.y, (z_eye + 0.06) - p.z, 0.075 - abs(p.x))))
    def brow(p, n, w, a):
        d = max(0, abs(p.x) - x_eye) * 0.25
        return AND(w['head'] - 0.5, -n.y - 0.3, abs(p.x) - (x_eye - 0.02), (x_eye + 0.026) - abs(p.x), p.z - (z_eye + 0.016 - d), (z_eye + 0.03 - d) - p.z)

    # ---- 4) layered garments: field-cut, offset copies of the body (same weights) + solidify rim
    src = bmesh.new(); src.from_mesh(me); src.normal_update()
    oid = src.verts.layers.int.new('oid')
    for v in src.verts: v[oid] = v.index
    if ch['sex'] == 'f':  # flatten nipple detail under fitted tops (family friendly): local Laplacian smoothing
        for side in (1, -1):
            cand = [v for v in src.verts if 0.06 < v.co.x * side < 0.14 and z_chest - 0.14 < v.co.z < z_chest + 0.03]
            tip = min(cand, key=lambda v: v.co.y).co.copy()
            zone = [v for v in src.verts if 0.015 < v.co.x * side < 0.15 and z_chest - 0.16 < v.co.z < z_chest + 0.05 and v.co.y < tip.y + 0.07]
            y0 = tip.y
            for _ in range(60): bmesh.ops.smooth_vert(src, verts=zone, factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
            print('nipple smooth', side, tuple(round(x, 3) for x in tip), len(zone), 'tip y after', round(min(v.co.y for v in zone), 4), 'before', round(y0, 4))
        src.normal_update()
    VN = [v.normal.copy() for v in src.verts]; VP = [v.co.copy() for v in src.verts]
    kill = set(); objs = []
    def field_vals(fn, a): return [fn(VP[i], VN[i], VW[i], a) for i in range(len(VP))]
    def shell(name, mat, g, off, thick=None, smooth=0):
        b2 = src.copy(); L = b2.verts.layers.int['oid']; dl = b2.verts.layers.deform.active
        val = {v: g[v[L]] for v in b2.verts}; nrm = {v: VN[v[L]] for v in b2.verts}
        for e in list(b2.edges):
            v1, v2 = e.verts; g1, g2 = val[v1], val[v2]
            if (g1 > 0) != (g2 > 0) and abs(g1 - g2) > 1e-9:
                t = g1 / (g1 - g2)
                if t < 0.02 or t > 0.98: continue  # snap: too close to an existing vertex
                n1, n2 = nrm[v1], nrm[v2]
                ne, nv = bmesh.utils.edge_split(e, v1, t)
                nv.co = v1.co.lerp(v2.co, t); val[nv] = 0.0; nrm[nv] = n1.lerp(n2, t).normalized()
        for f in list(b2.faces):
            zs = [v for v in f.verts if val[v] == 0.0]
            if len(zs) == 2 and not any(e for e in f.edges if set(e.verts) == set(zs)):
                bmesh.ops.connect_verts(b2, verts=zs)
        drop = [f for f in b2.faces if sum(val[v] for v in f.verts) <= 0 or all(val[v] <= 0 for v in f.verts)]
        bmesh.ops.delete(b2, geom=drop, context='FACES')
        bmesh.ops.delete(b2, geom=[v for v in b2.verts if not v.link_faces], context='VERTS')
        for v in b2.verts: v.co += nrm[v] * off
        if smooth:  # cloth drapes over small body detail (nipples, crotch); boundary stays pinned to the cut
            inner = [v for v in b2.verts if not v.is_boundary]
            for _ in range(smooth): bmesh.ops.smooth_vert(b2, verts=inner, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        o = new_obj(name, b2, mat)
        for gg in bm.vertex_groups: o.vertex_groups.new(name=gg.name)
        if thick:
            sm = o.modifiers.new('rim', 'SOLIDIFY'); sm.thickness = thick; sm.offset = -1; sm.use_rim = True; sm.use_quality_normals = True
            apply_mods(o, {'SOLIDIFY'})
        for pp in o.data.polygons: pp.use_smooth = True
        objs.append(o); return o
    def rigid(name, mat, b2, groups=(('head', 1.0),)):
        o = new_obj(name, b2, mat)
        for gn, w in groups: o.vertex_groups.new(name=gn).add(list(range(len(o.data.vertices))), w, 'REPLACE')
        for pp in o.data.polygons: pp.use_smooth = True
        objs.append(o); return o
    for mname, kind, col, off, a in ch['garments']:
        mat = mtoon(mname, C(col))
        if kind in K:
            g = field_vals(K[kind], a)
            shell(mname, mat, g, off, thick=max(0.002, off * 0.8), smooth=8 if kind in COVER else 0)
            if kind in COVER: kill.update(i for i, x in enumerate(g) if x > 0.004)
        elif kind in ('fedora', 'hatband'):
            zb = max(z_eye + 0.045, top - 0.085); rx, ry = head_r(zb + 0.02); rx += 0.012; ry += 0.012
            b2 = bmesh.new()
            if kind == 'fedora':
                bmesh.ops.create_cone(b2, cap_ends=True, segments=28, radius1=1.06, radius2=0.9, depth=1.0)
                for v in b2.verts: v.co = Vector((v.co.x * rx, v.co.y * ry, (v.co.z + 0.5) * (top - zb + 0.05)))
                # pinch the crown top a little (fedora dent)
                for v in b2.verts:
                    if v.co.z > (top - zb + 0.04) and abs(v.co.x) < 0.01: v.co.z -= 0.015
                br = bmesh.new()
                bmesh.ops.create_cone(br, cap_ends=True, segments=28, radius1=1.0, radius2=1.0, depth=1.0)
                for v in br.verts: v.co = Vector((v.co.x * (rx + 0.07), v.co.y * (ry + 0.07), v.co.z * 0.008))
                me_tmp = bpy.data.meshes.new('tmp'); br.to_mesh(me_tmp); br.free(); b2.from_mesh(me_tmp); bpy.data.meshes.remove(me_tmp)
            else:
                bmesh.ops.create_cone(b2, cap_ends=False, segments=28, radius1=1.075, radius2=1.07, depth=1.0)
                for v in b2.verts: v.co = Vector((v.co.x * rx, v.co.y * ry, (v.co.z + 0.5) * 0.026 + 0.006))
                bmesh.ops.solidify(b2, geom=b2.faces[:], thickness=0.003)
            bmesh.ops.translate(b2, verts=b2.verts, vec=Vector((0, hy, zb)))
            rigid(mname, mat, b2)
        elif kind in ('cap', 'capbill'):
            zb = z_eye + 0.05; rx, ry = head_r(zb + 0.015); rx += 0.012; ry += 0.012
            b2 = bmesh.new()
            if kind == 'cap':
                bmesh.ops.create_uvsphere(b2, u_segments=28, v_segments=16, radius=1.0)
                bmesh.ops.delete(b2, geom=[v for v in b2.verts if v.co.z < -0.01], context='VERTS')
                h = top - zb + 0.018
                for v in b2.verts: v.co = Vector((v.co.x * rx, v.co.y * ry, max(v.co.z, 0) * h))
                bmesh.ops.solidify(b2, geom=b2.faces[:], thickness=0.004)
            else:
                bmesh.ops.create_cube(b2, size=1.0)
                for v in b2.verts: v.co = Vector((v.co.x * rx * 1.6, (v.co.y - 0.5) * 0.085, v.co.z * 0.01))
                bmesh.ops.rotate(b2, verts=b2.verts, cent=Vector(), matrix=Matrix.Rotation(math.radians(-8), 3, 'X'))
                bmesh.ops.translate(b2, verts=b2.verts, vec=Vector((0, -ry + 0.02, 0.006)))
            bmesh.ops.translate(b2, verts=b2.verts, vec=Vector((0, hy, zb)))
            rigid(mname, mat, b2)

    # hair: offset scalp shell (+ rigid bun / ponytail)
    style, hcol = ch['hair']; hmat = mtoon('Hair', C(hcol))
    shell('Hair', hmat, field_vals(hairline, {}), 0.008 if style != 'crop' else 0.006, thick=0.005)
    if style in ('bun', 'ponytail'):
        b2 = bmesh.new(); rx, ry = head_r(top - 0.03)
        balls = ([(0, ry * 0.75, top - 0.025, 0.048, 1.0)] if style == 'bun' else
                 [(0, ry + 0.005, z_eye + 0.075, 0.034, 1.0), (0, ry + 0.035, z_eye + 0.035, 0.03, 1.3),
                  (0, ry + 0.05, z_eye - 0.015, 0.026, 1.4), (0, ry + 0.055, z_eye - 0.06, 0.019, 1.4)])
        for (x, y, z, rad, sz) in balls:
            t = bmesh.new(); bmesh.ops.create_uvsphere(t, u_segments=16, v_segments=10, radius=rad)
            for v in t.verts: v.co = Vector((v.co.x + x, v.co.y + y + hy, v.co.z * sz + z))
            mt = bpy.data.meshes.new('tmp'); t.to_mesh(mt); t.free(); b2.from_mesh(mt); bpy.data.meshes.remove(mt)
        rigid('HairTie', hmat, b2)
    # brows
    bf = field_vals(brow, {})
    if max(bf) > 0: shell('Brows', mtoon('Face_Brows', C(ch['hair'][1] if ch['hair'][1] not in ('#e0a040',) else '#8a5a2a')), bf, 0.0015, thick=0.001)

    # body: Skin only, minus faces hidden under covering garments
    # a body face is hidden when all its vertices are inside a covering garment
    bmesh.ops.delete(src, geom=[f for f in src.faces if all(v[oid] in kill for v in f.verts)], context='FACES')
    bmesh.ops.delete(src, geom=[v for v in src.verts if v[oid] in shoe_hidden and v.co.z < z_collar - 0.01], context='VERTS')
    bmesh.ops.delete(src, geom=[v for v in src.verts if not v.link_faces], context='VERTS')
    src.verts.layers.int.remove(oid); src.to_mesh(me); src.free()
    me.materials.clear(); me.materials.append(mtoon('Skin', C(ch['skin']), shade=0.78))
    for p in me.polygons: p.material_index = 0
    # eyes: iris cap dark, rest white
    eme = eyes.data; eme.materials.clear(); eme.materials.append(mtoon('Face_EyeWhite', C('#f2f2f2'), shade=0.85)); eme.materials.append(mtoon('Eyes', C(ch['iris']), shade=0.8))
    for side in (1, -1):
        idx = [v.index for v in eme.vertices if v.co.x * side > 0]
        cen = sum((eme.vertices[i].co for i in idx), Vector()) / len(idx)
        for p in eme.polygons:
            if p.center.x * side > 0: p.material_index = 1 if (p.center - cen).normalized().y < -0.86 else 0
    sb = bmesh.new(); sb.from_mesh(shoes.data)
    bmesh.ops.delete(sb, geom=[f for f in sb.faces if f.calc_center_median().z > z_collar], context='FACES')
    bmesh.ops.delete(sb, geom=[v for v in sb.verts if not v.link_faces], context='VERTS')
    for f in sb.faces: f.material_index = 1 if f.calc_center_median().z < z_sole + 0.018 else 0
    sb.to_mesh(shoes.data); sb.free()
    shoes.data.materials.clear(); shoes.data.materials.append(mtoon('Cloth_Shoes', C(ch['shoes']))); shoes.data.materials.append(mtoon('Cloth_Soles', C('#ffffff'), shade=0.8))

    # ---- 5) join + bind + ground
    meshes = [bm] + parts + objs
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active = bm; bpy.ops.object.join()
    body = bm; body.name = body.data.name = 'Body'
    for md in list(body.modifiers): body.modifiers.remove(md)
    body.parent = None; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    zmin = min(v.co.z for v in body.data.vertices)
    for v in body.data.vertices: v.co.z -= zmin
    rig.location.z -= zmin; bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True); bpy.context.view_layer.objects.active = rig
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    body.parent = rig; md = body.modifiers.new('Armature', 'ARMATURE'); md.object = rig
    rig.name = 'Armature'

    # ---- 6) VRM 0.0 humanoid + CC0 meta
    ext = rig.data.vrm_addon_extension; ext.spec_version = '0.0'
    from bl_ext.blender_org.vrm.editor.vrm0.property_group import Vrm0HumanoidPropertyGroup
    Vrm0HumanoidPropertyGroup.fixup_human_bones(rig)
    M = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'upperChest': 'spine_03', 'neck': 'neck_01', 'head': 'head'}
    for s, side in (('l', 'left'), ('r', 'right')):
        M.update({f'{side}Shoulder': f'clavicle_{s}', f'{side}UpperArm': f'upperarm_{s}', f'{side}LowerArm': f'lowerarm_{s}',
                  f'{side}Hand': f'hand_{s}', f'{side}UpperLeg': f'thigh_{s}', f'{side}LowerLeg': f'calf_{s}',
                  f'{side}Foot': f'foot_{s}', f'{side}Toes': f'ball_{s}'})
        for fv, fm in (('Thumb', 'thumb'), ('Index', 'index'), ('Middle', 'middle'), ('Ring', 'ring'), ('Little', 'pinky')):
            for i, seg in enumerate(('Proximal', 'Intermediate', 'Distal')): M[f'{side}{fv}{seg}'] = f'{fm}_0{i + 1}_{s}'
    hum = ext.vrm0.humanoid
    for hb in hum.human_bones:
        if hb.bone in M: hb.node.bone_name = M[hb.bone]
    print('VRM humanoid unassigned:', [k for k in M if not any(hb.bone == k and hb.node.bone_name == M[k] for hb in hum.human_bones)])
    meta = ext.vrm0.meta
    meta.title = f"{ch['name']} (dance coach)"; meta.version = '1.0'
    meta.author = 'BYOB Dance (MakeHuman/MPFB2 base)'
    meta.reference = 'MakeHuman MPFB2 base mesh/rig (CC0) + makehuman_system_assets_cc0 eye & shoe meshes (CC0)'
    meta.allowed_user_name = 'Everyone'; meta.violent_ussage_name = 'Disallow'; meta.sexual_ussage_name = 'Disallow'
    meta.commercial_ussage_name = 'Allow'; meta.license_name = 'CC0'
    meta.other_permission_url = 'https://creativecommons.org/publicdomain/zero/1.0/'

    Jw = {bn.name: (rig.matrix_world @ bn.head_local) for bn in rig.data.bones}
    ua = (Jw['upperarm_l'] - Jw['lowerarm_l']).length; la = (Jw['lowerarm_l'] - Jw['hand_l']).length
    ul = (Jw['thigh_l'] - Jw['calf_l']).length; ll = (Jw['calf_l'] - Jw['foot_l']).length
    rep = dict(key=key, height=round(max(v.co.z for v in body.data.vertices), 3), upperArm=round(ua, 3), lowerArm=round(la, 3),
               upperLeg=round(ul, 3), lowerLeg=round(ll, 3), arm_leg=round((ua + la) / (ul + ll), 3),
               shoulder_leg=round((Jw['upperarm_l'] - Jw['upperarm_r']).length / (ul + ll), 3), hips_z=round(Jw['pelvis'].z, 3),
               verts=len(body.data.vertices), materials=[m.name for m in body.data.materials])
    rep['unweighted_verts'] = sum(1 for v in body.data.vertices if not v.groups or sum(e.weight for e in v.groups) < 0.5)
    print('PROPORTIONS', json.dumps(rep))
    if blend_out: bpy.ops.wm.save_as_mainfile(filepath=blend_out)
    out = os.path.join(GAME, 'assets', 'avatars', key + '.vrm')
    r = bpy.ops.export_scene.vrm(filepath=out, ignore_warning=True, armature_object_name=rig.name)
    print('EXPORT', r, out, os.path.getsize(out) if os.path.exists(out) else None)

main()
