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
                 skin='#5a3825', hair=('locs', '#3a1c9c', '#ffe11a'), iris='#3a2416', shoes='#ffffff', soles='#ff2e93',
                 garments=[('Cloth_Shirt', 'shirt', '#19e3ff', 0.0035, dict(sleeve=1.0, drop=0.0)),
                           ('Cloth_Vest', 'vest', '#ff2e93', 0.010, {}),
                           ('Cloth_Tie', 'tie', '#ffe11a', 0.014, {}),
                           ('Cloth_Pants', 'pants', '#6a2bd6', 0.005, dict(baggy=0.007)),
                           ('Cloth_Tails', 'skirt', '#ff2e93', 0, dict(hem='#ffe11a', gap=130, drop=0.3, flare=0.05, pleats=0, vent=0.3)),
                           ('Cloth_Gloves', 'gloves', '#ffe11a', 0.0028, dict(start=0.8)),
                           ('Cloth_GloveCuffs', 'glove_cuffs', '#ffe11a', 0.013, dict(start=0.8)),
                           ('Cloth_Hat', 'fedora', '#ffe11a', 0, {}), ('Cloth_HatBand', 'hatband', '#ff2e93', 0, {})]),
  'mh_lena': dict(name='Lena', sex='f', ua=0.3, macro=dict(gender=0.0, age=0.42, muscle=0.65, weight=0.4, height=0.68, proportions=1.0, cupsize=0.45,
                 race=dict(african=0.0, asian=0.0, caucasian=1.0)),
                 skin='#f2d0b8', hair=('sidepony', '#ffc21f', '#b14dff'), iris='#2a6fd0', shoes='#ffffff', soles='#19e3ff',
                 shape=(('torso/measure-waist-circ-decr', 0.75), ('torso/measure-hips-circ-incr', 0.25)),
                 garments=[('Cloth_Top', 'tank', '#ff2e93', 0.0095, {}),
                           ('Cloth_Shorts', 'shorts', '#7a2bff', 0.006, dict(len=0.09)),
                           ('Cloth_Skirt', 'skirt', '#19e3ff', 0, dict(hem='#ffffff')),
                           ('Cloth_Belt', 'belt', '#ffe11a', 0.02, {}),
                           ('Cloth_Gloves', 'gloves', '#ffe11a', 0.0028, {}),
                           ('Cloth_GloveCuffs', 'glove_cuffs', '#ffe11a', 0.011, {}),
                           ('Cloth_Warmers', 'warmers', '#ff2e93', 0.008, dict(bell=0.036))]),
  'mh_kenji': dict(name='Kenji', sex='m', ua=0.25, macro=dict(gender=1.0, age=0.42, muscle=0.7, weight=0.4, height=0.6, proportions=1.0,
                 race=dict(african=0.0, asian=1.0, caucasian=0.0)),
                 skin='#e8c4a0', hair=('spikes', '#ff4a1c', '#ffe11a'), iris='#2a1a10', shoes='#ffffff', soles='#7dff3a',
                 garments=[('Cloth_Jacket', 'shirt', '#7dff3a', 0.007, dict(sleeve=0.34, drop=0.0)),
                           ('Cloth_Zip', 'zip', '#ff7a1a', 0.0105, {}),
                           ('Cloth_Joggers', 'pants', '#8a2be2', 0.005, dict(baggy=0.016)),
                           ('Cloth_Cuffs', 'ankle_cuffs', '#ff7a1a', 0.014, {}),
                           ('Cloth_Tied', 'skirt', '#19e3ff', 0, dict(hem='#ffffff', gap=215, drop=0.3, flare=0.0, pleats=6, sleeves=True)),
                           ('Cloth_Gloves', 'gloves', '#ff7a1a', 0.0028, dict(start=0.72)),
                           ('Cloth_GloveCuffs', 'glove_cuffs', '#ff7a1a', 0.012, dict(start=0.72)),
                           ('Cloth_Headband', 'headband', '#19e3ff', 0.012, {})]),
  'mh_priya': dict(name='Priya', sex='f', ua=0.3, macro=dict(gender=0.0, age=0.42, muscle=0.65, weight=0.4, height=0.68, proportions=1.0, cupsize=0.45,
                 race=dict(african=0.25, asian=0.25, caucasian=0.5)),
                 skin='#b07850', hair=('braid', '#ff2fa8', '#ffe11a'), iris='#2a1a10', shoes='#ffffff', soles='#ff7a1a',
                 shape=(('torso/measure-waist-circ-decr', 0.6), ('torso/measure-hips-circ-incr', 0.2)),
                 garments=[('Cloth_Top', 'crop', '#19e3ff', 0.005, dict(sleeve=0.28)),
                           ('Cloth_Pants', 'pants', '#7a2bff', 0.005, dict(baggy=0.027)),
                           ('Cloth_Cuffs', 'ankle_cuffs', '#7dff3a', 0.015, {}),
                           ('Cloth_Belt', 'belt', '#ff7a1a', 0.018, {}),
                           ('Cloth_Sash', 'sash', '#ff7a1a', 0, dict(hem='#ffe11a')),
                           ('Cloth_Gloves', 'gloves', '#7dff3a', 0.0028, dict(start=0.6)),
                           ('Cloth_GloveCuffs', 'glove_cuffs', '#7dff3a', 0.011, dict(start=0.6))]),
}
COLLAR = 0.105  # shoe collar height above the sole; the shoe mesh's built-in sock above it is removed
COVER = {'shirt', 'tank', 'crop', 'pants', 'shorts', 'socks', 'gloves'}  # body faces under these are removed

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
    for tname, w in ch.get('shape', ()): TargetService.load_target(bm, os.path.join(tdir, tname + '.target.gz'), weight=w)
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
    # ---- slimmer bodies: the game's glowing outline adds 1.7 cm on every side, so the body underneath gives that back.
    # Pull each vertex towards its bone's axis (lengths and joints stay put, so the motion fit doesn't change).
    SLIM = {'upperarm': 0.66, 'lowerarm': 0.7, 'hand': 0.84, 'thigh': 0.72, 'calf': 0.72, 'torso': 0.82, 'neck': 0.8, **ch.get('slim', {})}
    tv = [v.co for v, w in zip(me.vertices, VW) if w['torso'] > 0.9]; ty = sum(v.y for v in tv) / len(tv); before = [v.co.copy() for v in me.vertices]
    def slim_to(p, n):
        side = n[-2:]; part = n[:-2] if side in ('_l', '_r') else n
        if part in ('head', 'foot', 'ball'): return p.copy()
        if part in ('upperarm', 'lowerarm'): c, k = Vector((p.x, J[n].y, J[n].z)), SLIM[part]
        elif side in ('_l', '_r') and part not in ('thigh', 'calf', 'clavicle'): c, k = Vector((p.x, J['hand' + side].y, J['hand' + side].z)), SLIM['hand']
        elif part in ('thigh', 'calf'):
            u = max(0, min(1, (p.z - z_collar) / 0.09)); c, k = Vector((J[n].x, J[n].y, p.z)), 1 - (1 - SLIM[part]) * u * u * (3 - 2 * u)  # full size where it enters the shoe
        elif part == 'neck_01': c, k = Vector((0, J[n].y, p.z)), SLIM['neck']
        else: c, k = Vector((0, ty, p.z)), SLIM['torso']
        return c + (p - c) * k
    for v in me.vertices:
        gs = [(gname.get(e.group, ''), e.weight) for e in v.groups if gname.get(e.group) in J]; t = sum(w for _, w in gs)
        if t > 0: v.co = sum((slim_to(before[v.index], n) * w for n, w in gs), Vector()) / t
    for v in shoes.data.vertices:  # sneakers: a little narrower
        q = shoes.matrix_world @ v.co; fx = J['foot_l'].x * (1 if q.x > 0 else -1); q.x = fx + (q.x - fx) * 0.9; v.co = shoes.matrix_world.inverted() @ q
    me.update()
    def girth(n, t, P_):  # mean radius halfway along a bone
        a, b = J[n], J[{'upperarm_l': 'lowerarm_l', 'lowerarm_l': 'hand_l', 'thigh_l': 'calf_l', 'calf_l': 'foot_l'}[n]]; c = a.lerp(b, t); ax = (b - a).normalized()
        r = [((q - c) - ax * (q - c).dot(ax)).length for q in P_ if abs((q - c).dot(ax)) < 0.015 and (q - c).length < 0.14]; return round(100 * sum(r) / max(1, len(r)), 1)
    print('GIRTH', key, {n[:-2]: (girth(n, 0.5, before), girth(n, 0.5, [v.co for v in me.vertices])) for n in ('upperarm_l', 'lowerarm_l', 'thigh_l', 'calf_l')})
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
      'shorts': lambda p, n, w, a: AND(lowerb(p) + 0.005, p.z - (z_hip - a.get('len', 0.16))),
      'leg_stripe': lambda p, n, w, a: AND(lowerb(p) - 0.03, p.z - (z_collar + 0.005), (n.x if p.x > 0 else -n.x) - 0.8),
      'cuffs': lambda p, n, w, a: OR(AND(lowerb(p), p.z - (z_collar - 0.015), (z_collar + 0.05) - p.z), AND(fr(p) - 0.92, 1.0 - fr(p))),
      'socks': lambda p, n, w, a: AND(lowerb(p), p.z - (z_collar - 0.015), (z_knee - 0.06) - p.z),
      'sock_stripe': lambda p, n, w, a: AND(lowerb(p), p.z - (z_knee - 0.13), (z_knee - 0.08) - p.z),
      'wristbands': lambda p, n, w, a: AND(fr(p) - 0.86, 0.985 - fr(p)),
      'ankle_cuffs': lambda p, n, w, a: AND(lowerb(p), p.z - (z_collar - 0.02), (z_collar + 0.04) - p.z),
      'belt': lambda p, n, w, a: AND(p.z - (z_waist - 0.03), (z_waist + 0.012) - p.z, (xs - 0.02) - abs(p.x)),
      'gloves': lambda p, n, w, a: AND(fr(p) - a.get('start', 0.5), 1.0),
      'glove_cuffs': lambda p, n, w, a: AND(fr(p) - a.get('start', 0.5) + 0.04, a.get('start', 0.5) + 0.06 - fr(p)),
      'warmers': lambda p, n, w, a: AND(lowerb(p), p.z - (z_collar - 0.035), (z_knee - 0.05) - p.z),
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
        for v in b2.verts: v.co += nrm[v] * (off(v.co) if callable(off) else off)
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
    # ---- moving parts: bone chains (VRM spring bones) + meshes weighted along them
    springs = []  # (comment, [root bones], settings, [collider group names])
    def chain(prefix, parent, pts):
        bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = rig; rig.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT'); eb = rig.data.edit_bones; inv = rig.matrix_world.inverted(); prev = eb[parent]; names = []
        for i in range(len(pts) - 1):
            b = eb.new(f'{prefix}_{i + 1:02d}'); b.head = inv @ pts[i]; b.tail = inv @ pts[i + 1]; b.parent = prev; b.use_connect = False; prev = b; names.append(b.name)
        bpy.ops.object.mode_set(mode='OBJECT'); return names
    def spline(P, t):  # Catmull-Rom through points, t in 0..1
        n = len(P) - 1; x = min(n - 1e-6, max(0, t * n)); i = int(x); u = x - i
        g = lambda k: P[max(0, min(n, k))]
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        return 0.5 * ((2 * b) + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)
    def lock(name, mats, path, rad, bones=None, flat=1.0, lobes=0, depth=0.0, rows=22, seg=20, tip=None, parent='head', outward=None):
        # tapered, grooved strand of hair along a path. rad(t) = half width; bones = chain it follows
        path = [Vector(p) for p in path]; b2 = bmesh.new(); dl = b2.verts.layers.deform.verify(); rings = []
        o_groups = [parent] + (bones or []); nb = len(bones or [])
        for r in range(rows + 1):
            t = r / rows; c = spline(path, t); tan = (spline(path, min(1, t + 0.01)) - spline(path, max(0, t - 0.01))).normalized()
            out = Vector(outward(c) if outward else (0, -1, 0)); side = tan.cross(out).normalized(); out = side.cross(tan).normalized(); R = max(0.0006, rad(t)); ring = []
            for k in range(seg):
                an = 2 * math.pi * k / seg; gr = 1 + depth * math.cos(lobes * an + 2.2 * t) * min(1, t * 5) if lobes else 1
                v = b2.verts.new(c + side * (math.cos(an) * R * gr) + out * (math.sin(an) * R * gr * flat)); ring.append(v)
                if nb:
                    x = t * nb; i = int(min(nb - 1, x)); u = x - i  # blend across each joint
                    w = {}; lo = 0.5 * max(0, 1 - u / 0.5); hi = 0.5 * max(0, (u - 0.5) / 0.5)
                    w[i + 1] = 1 - lo - hi; w[i] = w.get(i, 0) + lo; w[min(nb, i + 2)] = w.get(min(nb, i + 2), 0) + hi
                    for g, x2 in w.items():
                        if x2 > 1e-3: v[dl][g] = x2
                else: v[dl][0] = 1.0
            rings.append(ring)
        for r in range(rows):
            for k in range(seg):
                f = b2.faces.new((rings[r][k], rings[r][(k + 1) % seg], rings[r + 1][(k + 1) % seg], rings[r + 1][k]))
                if tip is not None and r / rows > tip: f.material_index = 1
        b2.faces.new(rings[0][::-1]); e = b2.faces.new(rings[-1]); e.material_index = 1 if tip is not None else 0
        bmesh.ops.recalc_face_normals(b2, faces=b2.faces[:])
        o = new_obj(name, b2, mats[0])
        for m in mats[1:]: o.data.materials.append(m)
        for g in o_groups: o.vertex_groups.new(name=g)
        for pp in o.data.polygons: pp.use_smooth = True
        objs.append(o); return o
    def skirt(name, mat, hem, a={}):
        # a full skirt, or with gap (degrees, open at the front) coat tails / a jacket tied round the waist
        gap = math.radians(a.get('gap', 0)); span = 2 * math.pi - gap; shut = not gap
        NC, NB, SEG, ROWS, PLEATS = 16 if shut else 9, 3, 96 if shut else 60, 14, a.get('pleats', 16)
        z0, z1 = z_waist - 0.012, z_hip - a.get('drop', 0.155); flare = a.get('flare', 0.125)
        AN = lambda q: 2 * math.pi * q if shut else -math.pi / 2 + gap / 2 + span * q  # q 0..1 round the body; front is -Y
        body = [v for v, w in zip(VP, VW) if w['arm'] + w['hand'] < 0.1 and z1 - 0.05 < v.z < z0 + 0.05]
        cy = sum(v.y for v in body if abs(v.z - z0) < 0.02) / max(1, sum(1 for v in body if abs(v.z - z0) < 0.02))
        def rad(z, an):  # body radius in this direction
            dx, dy = math.cos(an), math.sin(an); return max([v.x * dx + (v.y - cy) * dy for v in body if abs(v.z - z) < 0.02] or [0.1])
        def R(t, an):
            z = z0 + (z1 - z0) * t; r0 = rad(z0, an) + 0.006
            return max(r0 + flare * t ** 0.85, rad(z, an) + 0.012 + 0.012 * t)
        pt = lambda t, an, pl=0.0: Vector((math.cos(an) * (R(t, an) + pl), cy + math.sin(an) * (R(t, an) + pl), z0 + (z1 - z0) * t))
        chains = [chain(f'skirt_{c:02d}', 'pelvis', [pt(t, AN(c / NC if shut else c / (NC - 1))) for t in (0.08, 0.38, 0.7, 1.0)]) for c in range(NC)]
        groups = ['pelvis'] + [b for c in chains for b in c]; b2 = bmesh.new(); dl = b2.verts.layers.deform.verify(); rings = []
        for r in range(ROWS + 1):
            t = r / ROWS; ring = []
            for k in range(SEG if shut else SEG + 1):
                an = AN(k / SEG)
                if a.get('vent'):  # coat vent: the two tails part below the waist at the back
                    off = k / SEG - 0.5; an += (1 if off > 0 else -1) * a['vent'] * max(0, t - 0.22) * math.exp(-(off / 0.16) ** 2)
                v = b2.verts.new(pt(t, an, (0.013 * t * math.sin(PLEATS * an) if PLEATS else 0) + (0 if shut else 0.008))); ring.append(v)
                x = max(0, (t - 0.08) / 0.92) * NB; i = int(min(NB - 1, x)); u = x - i; along = {}
                if t < 0.08: along[-1] = 1.0
                else:
                    lo = 0.5 * max(0, 1 - u / 0.5); hi = 0.5 * max(0, (u - 0.5) / 0.5) if i < NB - 1 else 0
                    along[i] = 1 - lo - hi; along[i - 1] = along.get(i - 1, 0) + lo
                    if hi: along[i + 1] = hi
                ca = k / SEG * (NC if shut else NC - 1); c0 = int(ca) % NC; cu = ca - int(ca); cu = cu * cu * (3 - 2 * cu)
                for lv, w in along.items():
                    if lv < 0: v[dl][0] = v[dl].get(0, 0) + w; continue
                    for c, cw in ((c0, 1 - cu), ((c0 + 1) % NC, cu)):
                        if w * cw > 1e-3: v[dl][1 + c * NB + lv] = w * cw
            rings.append(ring)
        for r in range(ROWS):
            for k in range(SEG):
                if a.get('vent') and r / ROWS > 0.2 and k in (SEG // 2 - 1, SEG // 2): continue
                f = b2.faces.new((rings[r][k], rings[r + 1][k], rings[r + 1][(k + 1) % len(rings[r])], rings[r][(k + 1) % len(rings[r])])); f.material_index = 1 if r >= ROWS - 2 else 0
        o = new_obj(name, b2, mat); o.data.materials.append(hem)
        for g in groups: o.vertex_groups.new(name=g)
        sm = o.modifiers.new('rim', 'SOLIDIFY'); sm.thickness = 0.003; sm.offset = -1; sm.use_rim = True; apply_mods(o, {'SOLIDIFY'})
        for pp in o.data.polygons: pp.use_smooth = True
        if a.get('sleeves'):  # the jacket's sleeves: knotted in front, ends hanging
            yk = cy - rad(z0, -math.pi / 2) - 0.03; roots = []
            b3 = bmesh.new(); bmesh.ops.create_uvsphere(b3, u_segments=16, v_segments=10, radius=1)
            for v in b3.verts: v.co = Vector((v.co.x * 0.04, v.co.y * 0.026 + yk, v.co.z * 0.03 + z0 - 0.012))
            rigid(name + 'Knot', mat, b3, groups=(('pelvis', 1.0),))
            for n, sx in ((90, -1), (91, 1)):
                side = [Vector((math.cos(q) * (rad(z0, q) + 0.016), cy + math.sin(q) * (rad(z0, q) + 0.016), z0 - 0.012)) for q in [-math.pi / 2 + sx * gap / 2 * f for f in (1.05, 0.7, 0.35, 0.02)]]
                lock(name + 'Wrap', [mat], side, lambda t: 0.024, None, flat=0.55, rows=14, seg=12, parent='pelvis', outward=lambda c: (c.x, c.y - cy, 0))
                P2 = [Vector((sx * 0.01, yk - 0.004, z0 - 0.02)), Vector((sx * 0.045, yk - 0.012, z0 - 0.1)), Vector((sx * 0.06, yk - 0.008, z0 - 0.19)), Vector((sx * 0.065, yk, z0 - 0.28))]
                bn = chain(f'skirt_{n}', 'pelvis', P2); roots.append(bn[0])
                lock(name + 'Sleeve', [mat, hem], P2, lambda t: 0.022 + 0.012 * t, bn, flat=0.6, rows=14, seg=12, tip=0.86, parent='pelvis')
            springs.append(('Sleeves', roots, dict(stiff=0.5, grav=0.5, drag=0.35, hit=0.02), []))
        objs.append(o); springs.append(('Skirt', [c[0] for c in chains], dict(stiff=1.0, grav=0.25, drag=0.4, hit=0.022), []  # legs: js/avatar.js keepOut() lifts the cloth over them; sphere colliders would part it like a curtain
                       ))

    for mname, kind, col, off, a in ch['garments']:
        mat = mtoon(mname, C(col))
        if kind in K:
            g = field_vals(K[kind], a)
            th = max(0.002, off * 0.8)
            if a.get('bell'):  # flares out towards the bottom, with soft folds
                zt, zb = z_knee - 0.05, z_collar - 0.035; o0, bell = off, a['bell']
                off = lambda c: o0 + bell * max(0, min(1, (zt - c.z) / (zt - zb))) ** 1.6 + 0.0025 * math.sin(c.z * 190)
            if a.get('baggy'):  # loose trousers: full at the thigh and calf, gathered at the ankle, with soft folds
                zt, zb = z_waist, z_collar; o1, bag = off, a['baggy']
                off = lambda c: o1 + bag * max(0, math.sin(math.pi * min(1, max(0, (zt - 0.04 - c.z) / (zt - zb))) ** 1.25)) ** 0.7 * (1 if abs(c.x) > 0.045 else max(0.15, abs(c.x) / 0.045)) + bag * 0.1 * math.sin(c.z * 95 + c.x * 30)
            shell(mname, mat, g, off, thick=th, smooth=8 if kind in COVER and kind != 'gloves' else 0)
            if kind in COVER: kill.update(i for i, x in enumerate(g) if x > 0.004)
        elif kind == 'skirt': skirt(mname, mat, mtoon(mname + 'Hem', C(a['hem'])), a)
        elif kind == 'sash':  # two ribbons from a knot on the right hip
            kx = -max(abs(v.x) for v, w in zip(VP, VW) if w['arm'] + w['hand'] < 0.1 and abs(v.z - z_waist) < 0.02) - 0.02; roots = []
            b3 = bmesh.new(); bmesh.ops.create_uvsphere(b3, u_segments=14, v_segments=10, radius=1)
            for v in b3.verts: v.co = Vector((v.co.x * 0.026 + kx, v.co.y * 0.036 + J['pelvis'].y - 0.02, v.co.z * 0.034 + z_waist - 0.012))
            rigid(mname + 'Knot', mat, b3, groups=(('pelvis', 1.0),))
            for n, dy, ln in ((90, -0.035, 0.42), (91, 0.03, 0.34)):
                P2 = [Vector((kx - 0.005 - 0.07 * f ** 0.8, J['pelvis'].y - 0.02 + dy * (0.4 + f), z_waist - 0.015 - ln * f)) for f in (0, 0.33, 0.67, 1)]
                bn = chain(f'skirt_{n}', 'pelvis', P2); roots.append(bn[0])
                lock(mname + 'End', [mat, mtoon(mname + 'Hem', C(a['hem']))], P2, lambda t: 0.018 + 0.026 * t, bn, flat=0.18, rows=18, seg=12, tip=0.85, parent='pelvis', outward=lambda c: (-1, 0, 0))
            springs.append(('Sash', roots, dict(stiff=0.45, grav=0.45, drag=0.3, hit=0.02), []))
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
    style, hcol = ch['hair'][:2]; hmat = mtoon('Hair', C(hcol))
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
    if style == 'locs':  # shoulder-length locs from under the hat, round the sides and back
        tipm = mtoon('Hair_Tip', C(ch['hair'][2])); hw, hd = head_r(z_eye + 0.04); roots = []
        for n in range(11):
            q = math.radians(-22 + 224 * n / 10); dx, dy = math.cos(q), math.sin(q); ln = 0.2 + 0.05 * math.sin(q) + 0.018 * (n % 3); z = z_eye + 0.045
            p0 = Vector((dx * (hw + 0.004), hy + dy * (hd + 0.004), z)); pp = [p0, p0 + Vector((dx * 0.024, dy * 0.024, -ln * 0.33)), p0 + Vector((dx * 0.034, dy * 0.034, -ln * 0.68)), p0 + Vector((dx * 0.034, dy * 0.034, -ln))]
            bn = chain(f'hair_loc_{n:02d}', 'head', pp); roots.append(bn[0])
            lock('Loc', [hmat, tipm], pp, lambda t: 0.0175 * (1 + 0.1 * math.sin(t * 40)) * (1 if t < 0.93 else 0.8), bn, tip=0.78, rows=20, seg=10)
        springs.append(('Locs', roots, dict(stiff=0.55, grav=0.4, drag=0.3, hit=0.018), ['head', 'neck', 'torso']))
    if style == 'spikes':  # big swept-up anime spikes, stiff but springy
        tipm = mtoon('Hair_Tip', C(ch['hair'][2])); hw, hd = head_r(z_eye + 0.05); zc = z_eye + 0.035; roots = []
        rows_ = [(-62, 5, 0.1, 0.9), (-20, 5, 0.155, 0.35), (25, 5, 0.15, -0.1), (68, 4, 0.11, -0.6)]  # angle from the forehead over the crown, count, length, lean
        for ri, (tilt, cnt, ln, lean) in enumerate(rows_):
            for k in range(cnt):
                f = (k - (cnt - 1) / 2) / ((cnt - 1) / 2); q = math.radians(f * 62); tl = math.radians(tilt)
                nrm = Vector((math.sin(q), math.sin(tl) * math.cos(q), math.cos(tl) * math.cos(q))).normalized()
                p0 = Vector((nrm.x * hw * 0.9, hy + nrm.y * hd * 0.9, zc + nrm.z * (top - zc) * 0.9)); up = (nrm * 0.75 + Vector((0.22, -0.12 * lean, 0.62))).normalized(); L2 = ln * (1 - 0.25 * abs(f)) * (1.1 if k % 2 else 0.95)
                pp = [p0, p0 + nrm * L2 * 0.4, p0 + (nrm * 0.35 + up * 0.5) * L2, p0 + (nrm * 0.25 + up * 0.85 + Vector((0.12, 0, 0))) * L2]
                bn = chain(f'hair_spike_{ri}{k}', 'head', [pp[0], pp[2], pp[3]]); roots.append(bn[0])
                lock('Spike', [hmat, tipm], pp, lambda t: 0.036 * (1 - t ** 1.6) + 0.0008, bn, flat=0.8, rows=12, seg=10, tip=0.66)
        springs.append(('Spikes', roots, dict(stiff=2.6, grav=0.05, drag=0.35, hit=0.01), []))
    if style == 'braid':  # high crown, one long thick braid, face-framing locks
        tipm = mtoon('Hair_Tip', C(ch['hair'][2])); tiem = mtoon('Cloth_Scrunchie', C('#7dff3a')); hw, hd = head_r(z_eye + 0.05)
        hf = hy - min(v.y for v in headv if abs(v.z - (z_eye + 0.05)) < 0.015); outw = lambda c: (c.x, c.y - hy, (c.z - z_eye) * 0.4)
        by, bz = hy + hd * 0.5, top + 0.012
        b2 = bmesh.new(); bmesh.ops.create_uvsphere(b2, u_segments=20, v_segments=14, radius=1)  # top knot the braid springs from
        for v in b2.verts: v.co = Vector((v.co.x * 0.062, v.co.y * 0.06 + by, v.co.z * 0.055 + bz + 0.02))
        rigid('Knot', hmat, b2)
        bp = [Vector(p) for p in [(0, by + 0.03, bz + 0.045), (0, by + 0.12, bz + 0.03), (0, by + 0.155, bz - 0.1), (0, by + 0.155, bz - 0.28), (0, by + 0.15, bz - 0.47), (0, by + 0.145, bz - 0.66)]]
        tb = chain('hair_tail', 'head', [spline(bp, i / 6) for i in range(7)])
        lock('Braid', [hmat, tipm], bp, lambda t: ((0.05 - 0.018 * t) * (0.74 + 0.26 * abs(math.sin(math.pi * 9 * t))) if t < 0.86 else 0.034 * (1 - ((t - 0.86) / 0.14) ** 2) + 0.012 if t < 0.999 else 0.001), tb, flat=0.85, rows=72, seg=16, tip=0.86, outward=lambda c: (0, 1, 0.2))
        for t in (0.02, 0.86):
            c = spline(bp, t); rr = 0.046 if t < 0.5 else 0.034; b2 = bmesh.new(); bmesh.ops.create_uvsphere(b2, u_segments=14, v_segments=8, radius=1)
            for v in b2.verts: v.co = Vector((v.co.x * rr, v.co.y * rr, v.co.z * rr * 0.62)) + c
            rigid('Tie', tiem, b2, groups=(('head' if t < 0.5 else tb[5], 1.0),))
        locks = []
        for sx in (-1, 1):  # middle-parted fringe + side locks
            lock('Fringe', [hmat], [(0.004 * sx, hy - hf * 0.5, top + 0.006), (sx * hw * 0.42, hy - hf * 0.93, top - 0.03), (sx * hw * 0.9, hy - hf * 0.62, z_eye + 0.045), (sx * (hw + 0.006), hy - hf * 0.42, z_eye + 0.0)], lambda t: 0.034 * (0.6 + 0.4 * math.sin(math.pi * min(1, t * 1.2))) * (1 - 0.6 * t ** 3), flat=0.42, rows=14, seg=14, outward=outw)
            p0 = Vector((sx * (hw + 0.006), hy - hf * 0.45, z_eye + 0.03)); pp = [p0, p0 + Vector((sx * 0.018, -0.006, -0.05)), p0 + Vector((sx * 0.018, -0.01, -0.11)), p0 + Vector((sx * 0.004, -0.014, -0.16))]
            bn = chain(f'hair_lock_{"l" if sx > 0 else "r"}', 'head', pp); locks.append(bn[0])
            lock('SideLock', [hmat, tipm], pp, lambda t: 0.018 * (1 - t ** 2.5) + 0.0006, bn, flat=0.55, tip=0.72, rows=14, seg=12, outward=outw)
        springs.append(('Braid', [tb[0]], dict(stiff=0.7, grav=0.4, drag=0.25, hit=0.04), ['head', 'neck', 'back']))
        springs.append(('Side locks', locks, dict(stiff=0.8, grav=0.2, drag=0.35, hit=0.012), ['head']))
    if style == 'sidepony':
        tipm = mtoon('Hair_Tip', C(ch['hair'][2])); hw, hd = head_r(z_eye + 0.05)
        hf = hy - min(v.y for v in headv if abs(v.z - (z_eye + 0.05)) < 0.015)  # forehead: closer to the middle than the back of the head
        outw = lambda c: (c.x, c.y - hy, (c.z - z_eye) * 0.4)
        # scalp volume: a soft cap a little bigger than the skull
        b2 = bmesh.new(); bmesh.ops.create_uvsphere(b2, u_segments=32, v_segments=20, radius=1.0); zc = z_eye + 0.03
        for v in b2.verts: v.co = Vector((v.co.x * (hw + 0.016), v.co.y * ((hd if v.co.y > 0 else hf) + 0.014) + hy + 0.004, v.co.z * (top - zc + 0.024) + zc))
        bmesh.ops.delete(b2, geom=[v for v in b2.verts if v.co.z < z_eye + 0.062 - 0.15 * max(0, min(1, (v.co.y - hy + 0.03) / 0.07))], context='VERTS')
        bmesh.ops.solidify(b2, geom=b2.faces[:], thickness=0.004); rigid('HairCap', hmat, b2)
        # high side ponytail: springs up from the tie, then falls past the shoulder
        bx, by, bz = hw * 0.62, hy + hd * 0.55, top - 0.012
        tp = [(bx, by, bz), (bx + 0.085, by + 0.035, bz + 0.065), (bx + 0.165, by + 0.04, bz - 0.01), (bx + 0.2, by + 0.03, bz - 0.14), (bx + 0.19, by + 0.02, bz - 0.28), (bx + 0.14, by + 0.01, bz - 0.42)]
        tb = chain('hair_tail', 'head', [spline([Vector(p) for p in tp], i / 5) for i in range(6)])
        lock('Tail', [hmat, tipm], tp, lambda t: (0.024 + 0.066 * math.sin(math.pi * min(1, t * 1.25 + 0.06)) ** 0.8 if t < 0.5 else 0.09 * (1 - ((t - 0.5) / 0.5) ** 1.7)) if t < 0.999 else 0.001, tb, flat=0.8, lobes=5, depth=0.13, tip=0.66, rows=34, seg=30, outward=outw)
        b2 = bmesh.new(); bmesh.ops.create_uvsphere(b2, u_segments=16, v_segments=10, radius=1)  # hair tie
        for v in b2.verts: v.co = Vector((v.co.x * 0.033 + bx + 0.012, v.co.y * 0.033 + by + 0.008, v.co.z * 0.024 + bz + 0.01))
        rigid('Scrunchie', mtoon('Cloth_Scrunchie', C('#19e3ff')), b2)
        # fringe: overlapping swept locks from a side parting
        px, pz = hw * 0.35, top + 0.004
        for x1, z1, w in ((-0.97, -0.02, 0.03), (-0.66, 0.008, 0.034), (-0.28, 0.02, 0.033), (0.1, 0.03, 0.028), (0.66, 0.018, 0.03), (0.97, -0.025, 0.026)):
            on = lambda x, pad: hy - math.sqrt(max(0, 1 - min(1, abs(x)) ** 2)) * hf - pad  # on the forehead, pad in front of it
            ez = z_eye + 0.03 + z1; xm = (px / hw + x1) / 2
            lock('Fringe', [hmat], [(px, hy - hf * 0.45, pz), (hw * xm, on(xm, -0.012), (pz + ez) / 2 + 0.022), (hw * x1 * 1.05, on(x1, 0.008), ez + 0.018), (hw * x1 * 1.09, on(x1, 0.007), ez - 0.014)],
                 lambda t, w=w: w * (0.6 + 0.4 * math.sin(math.pi * min(1, t * 1.2))) * (1 - t ** 3.5), flat=0.4, rows=14, seg=14, outward=outw)
        locks = []
        for sx, ln in ((-1, 0.2), (1, 0.16)):  # face-framing side locks
            p0 = Vector((sx * (hw + 0.008), hy - hf * 0.55, z_eye + 0.055)); pp = [p0, p0 + Vector((sx * 0.016, -0.008, -0.05)), p0 + Vector((sx * 0.016, -0.014, -ln * 0.65)), p0 + Vector((sx * 0.002, -0.02, -ln))]
            lb = chain(f'hair_lock_{"l" if sx > 0 else "r"}', 'head', [spline(pp, i / 3) for i in range(4)]); locks.append(lb[0])
            lock('SideLock', [hmat, tipm], pp, lambda t: 0.019 * (0.65 + 0.35 * math.sin(math.pi * min(1, t * 1.3))) * (1 - t ** 2.5), lb, flat=0.5, tip=0.72, rows=14, seg=12, outward=outw)
        springs.append(('Ponytail', [tb[0]], dict(stiff=0.75, grav=0.35, drag=0.28, hit=0.05), ['head', 'neck', 'torso', 'arm']))
        springs.append(('Side locks', locks, dict(stiff=0.8, grav=0.2, drag=0.35, hit=0.012), ['head']))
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
    shoes.data.materials.clear(); shoes.data.materials.append(mtoon('Cloth_Shoes', C(ch['shoes']))); shoes.data.materials.append(mtoon('Cloth_Soles', C(ch.get('soles', '#ffffff')), shade=0.8))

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
    # spring bones + colliders
    sec = ext.vrm0.secondary_animation; cgroups = {}
    def colliders(gname, bone, spheres):  # spheres: [(world position, radius)]
        cg = sec.collider_groups.add(); cg.uuid = f'{gname}-{bone}'; cg.node.bone_name = bone; cgroups.setdefault(gname, []).append(cg.uuid)
        for i, (pos, r) in enumerate(spheres):
            e = bpy.data.objects.new(f'col_{gname}_{bone}_{i}', None); bpy.context.scene.collection.objects.link(e); e.empty_display_type = 'SPHERE'; e.empty_display_size = r
            e.parent = rig; e.parent_type = 'BONE'; e.parent_bone = bone; bpy.context.view_layer.update(); e.matrix_world = Matrix.Translation(pos); cg.colliders.add().bpy_object = e
    if springs:
        W = lambda n: rig.matrix_world @ rig.data.bones[n].head_local
        colliders('head', 'head', [(Vector((0, hy, z_eye + 0.02 - zmin)), 0.1)])
        sh = W('upperarm_l').z; colliders('torso', 'spine_03', [(Vector((sx * 0.1, W('spine_03').y + 0.0, sh - 0.03)), 0.085) for sx in (-1, 1)] + [(Vector((0, W('spine_03').y, sh - 0.1)), 0.12)])
        colliders('neck', 'neck_01', [(W('neck_01').lerp(W('head'), t), 0.07) for t in (0.0, 0.6)])
        colliders('back', 'spine_03', [(W('spine_03') + Vector((0, 0.0, z)), 0.11) for z in (0.0, 0.1)]); colliders('back', 'spine_02', [(W('spine_02'), 0.11)])
        colliders('arm', 'upperarm_l', [(W('upperarm_l').lerp(W('lowerarm_l'), t), 0.055) for t in (0.0, 0.3, 0.6)])
        for comment, roots, st, cols in springs:
            g = sec.bone_groups.add(); g.comment = comment; g.stiffiness = st['stiff']; g.gravity_power = st['grav']; g.gravity_dir = (0, 0, -1); g.drag_force = st['drag']; g.hit_radius = st['hit']
            for b in roots: g.bones.add().bone_name = b
            for c in cols:
                for u in cgroups[c]: g.collider_groups.add().collider_group_uuid = u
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
