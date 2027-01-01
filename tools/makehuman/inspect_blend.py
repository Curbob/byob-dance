import bpy, bmesh
from mathutils import Vector
body = bpy.data.objects['Body']; me = body.data
b = bmesh.new(); b.from_mesh(me); b.normal_update()
for nm in ('Cloth_Top', 'Cloth_Shorts'):
    mi = [i for i, m in enumerate(me.materials) if m.name == nm][0]
    vs = {v for f in b.faces if f.material_index == mi for v in f.verts}
    res = []
    for v in vs:
        if v.is_boundary or not v.link_edges: continue
        nbs = [e.other_vert(v).co for e in v.link_edges]
        avg = sum(nbs, Vector()) / len(nbs)
        res.append(((v.co - avg).dot(v.normal), tuple(round(x, 3) for x in v.co)))
    res.sort(reverse=True)
    print(nm, res[:8])
