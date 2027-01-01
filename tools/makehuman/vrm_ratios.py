#!/usr/bin/env python3
# vrm_ratios.py — rest-pose proportions of VRM files straight from the glTF node tree (no Blender needed).
# arm/leg = (upperArm+lowerArm)/(upperLeg+lowerLeg); shoulder/leg = |leftUpperArm-rightUpperArm| / leg length.
import json, struct, sys, os

def load(path):
    b = open(path, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]
    return json.loads(b[20:20 + n])

def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return (aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz)

def qrot(q, v):
    x, y, z, w = q; p = (v[0], v[1], v[2], 0)
    r = qmul(qmul(q, p), (-x, -y, -z, w)); return r[:3]

def world(g):
    nodes = g['nodes']; parent = {}
    for i, n in enumerate(nodes):
        for c in n.get('children', []): parent[c] = i
    cache = {}
    def W(i):
        if i in cache: return cache[i]
        n = nodes[i]; t = n.get('translation', [0, 0, 0]); r = n.get('rotation', [0, 0, 0, 1]); s = n.get('scale', [1, 1, 1])
        if i in parent:
            pt, pr, ps = W(parent[i]); ts = [t[k] * ps[k] for k in range(3)]; rt = qrot(pr, ts)
            res = ([pt[k] + rt[k] for k in range(3)], qmul(pr, r), [ps[k] * s[k] for k in range(3)])
        else: res = (list(t), tuple(r), list(s))
        cache[i] = res; return res
    return lambda i: W(i)[0]

def humanoid(g):
    ex = g.get('extensions', {})
    if 'VRMC_vrm' in ex: return {k: v['node'] for k, v in ex['VRMC_vrm']['humanoid']['humanBones'].items()}
    return {b['bone']: b['node'] for b in ex['VRM']['humanoid']['humanBones']}

def ratios(path):
    g = load(path); H = humanoid(g); W = world(g)
    P = lambda n: W(H[n]); d = lambda a, b: sum((P(a)[k] - P(b)[k]) ** 2 for k in range(3)) ** 0.5
    ua, la = d('leftUpperArm', 'leftLowerArm'), d('leftLowerArm', 'leftHand')
    ul, ll = d('leftUpperLeg', 'leftLowerLeg'), d('leftLowerLeg', 'leftFoot')
    leg = ul + ll; head_top = max(W(i)[1] for i in range(len(g['nodes'])))
    return dict(file=os.path.basename(path), upperArm=round(ua, 3), lowerArm=round(la, 3), upperLeg=round(ul, 3), lowerLeg=round(ll, 3),
                arm_leg=round((ua + la) / leg, 3), shoulder_leg=round(d('leftUpperArm', 'rightUpperArm') / leg, 3),
                hips_h=round(P('hips')[1], 3), hips_over_leg=round(P('hips')[1] / leg, 3))

if __name__ == '__main__':
    print('rig (ours): arm_leg 0.618 (0.55/0.89), shoulder_leg 0.427 (0.38/0.89)')
    for f in sys.argv[1:]: print(json.dumps(ratios(f)))
