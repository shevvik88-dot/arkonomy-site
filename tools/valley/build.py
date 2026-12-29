# Car, yard, camp, harbour, pier and lighthouse: builds the shapes and records their light. build.py <work dir>/ <size> <samples; 0 keeps the last recording, for changes that leave every shape as it was>
import bpy, bmesh, math, sys, json, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector, Matrix
S, SIZE, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = max(1, SPP); sc.cycles.use_denoising = False; sc.cycles.max_bounces = 4; sc.cycles.diffuse_bounces = 3; sc.cycles.sample_clamp_direct = 2.5; sc.cycles.sample_clamp_indirect = .8
L = np.load(S + 'land.npz')
SIGN = json.load(open(os.path.dirname(os.path.abspath(__file__)) + '/sign.json')) # the outline of the Arkonomy sign, one unit across
MATS = {}; GLOWS = []
def mat(name, rgb, rough=0.0, glow=None, planks=None):
    """rough: how much the colour varies; glow: (rgb, night, sun); planks: boards of this width along an axis"""
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; K = nt.links.new
    out = N('ShaderNodeOutputMaterial'); d = N('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (*rgb, 1); K(d.outputs[0], out.inputs[0]); col = None
    if rough:
        c = N('ShaderNodeNewGeometry'); n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 3.2; n.inputs['Detail'].default_value = 6; K(c.outputs['Position'], n.inputs['Vector'])
        r = N('ShaderNodeMapRange'); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; r.inputs[3].default_value = 1 - rough; r.inputs[4].default_value = 1 + rough; K(n.outputs[0], r.inputs[0]); v = r.outputs[0]
        if planks:
            ax, wide = planks; s = N('ShaderNodeSeparateXYZ'); K(c.outputs['Position'], s.inputs[0]); q = N('ShaderNodeMath'); q.operation = 'DIVIDE'; K(s.outputs[ax], q.inputs[0]); q.inputs[1].default_value = wide
            f = N('ShaderNodeMath'); f.operation = 'FRACT'; K(q.outputs[0], f.inputs[0]); g = N('ShaderNodeMath'); g.operation = 'GREATER_THAN'; K(f.outputs[0], g.inputs[0]); g.inputs[1].default_value = .1
            r2 = N('ShaderNodeMapRange'); K(g.outputs[0], r2.inputs[0]); r2.inputs[3].default_value = .42; x = N('ShaderNodeMath'); x.operation = 'MULTIPLY'; K(v, x.inputs[0]); K(r2.outputs[0], x.inputs[1]); v = x.outputs[0]
        vm = N('ShaderNodeVectorMath'); vm.operation = 'SCALE'; vm.inputs[0].default_value = rgb; K(v, vm.inputs['Scale']); col = vm.outputs[0]
    if col: K(col, d.inputs[0])
    if glow:
        e = N('ShaderNodeEmission'); e.inputs[0].default_value = (*glow[0], 1); a = N('ShaderNodeAddShader'); K(d.outputs[0], a.inputs[0]); K(e.outputs[0], a.inputs[1]); K(a.outputs[0], out.inputs[0]); GLOWS.append((e, glow[1], glow[2]))
    MATS[name] = m; return m
WARM = (1, .55, .20)
WOOD = lambda ax=1: mat('wood%d' % ax, (.20, .135, .085), .35, planks=(ax, .30))
POST = lambda: mat('post', (.10, .066, .042), .3)
WHITE = lambda: mat('white', (.62, .60, .55), .08)
WIN = lambda: mat('window', (.02, .02, .02), glow=((1, .56, .19), 1.9, 1.0))
BULB = lambda: mat('bulb', (.1, .1, .1), glow=((1, .62, .26), 5, 3.2))
ROOF = lambda: mat('roof', (.035, .042, .060), .3)
STONE = lambda: mat('stone', (.115, .108, .100), .4)
class Part:
    def __init__(s, name, at, dense=1.): s.name, s.at, s.dense = name, Vector(at), dense; s.bm = bmesh.new(); s.mats = []; s.fixed = set()
    def slot(s, m):
        if m not in s.mats: s.mats.append(m)
        return s.mats.index(m)
    def put(s, verts, faces, m, M=Matrix()):
        vs = [s.bm.verts.new(M @ Vector(v)) for v in verts]; k = s.slot(m); out = []
        for f in faces: q = s.bm.faces.new([vs[i] for i in f]); q.material_index = k; out.append(q)
        return out
    def box(s, a, b, m, M=Matrix(), skip=''):
        (x, y, z), (X, Y, Z) = a, b; v = [(x, y, z), (X, y, z), (X, Y, z), (x, Y, z), (x, y, Z), (X, y, Z), (X, Y, Z), (x, Y, Z)]
        f = {'d': (3, 2, 1, 0), 'u': (4, 5, 6, 7), 'f': (0, 1, 5, 4), 'r': (1, 2, 6, 5), 'b': (2, 3, 7, 6), 'l': (3, 0, 4, 7)}; return s.put(v, [q for k, q in f.items() if k not in skip], m, M)
    def tube(s, p, q, r, m, n=6, r2=None, cap=True):
        p, q = Vector(p), Vector(q); d = (q - p).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); r2 = r if r2 is None else r2
        v = [p + (u * math.cos(t) + w * math.sin(t)) * r for t in [2 * math.pi * i / n for i in range(n)]] + [q + (u * math.cos(t) + w * math.sin(t)) * r2 for t in [2 * math.pi * i / n for i in range(n)]]
        f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]; f += [tuple(range(n, 2 * n))] if cap else []; return s.put(v, f, m)
    def ball(s, c, r, m, n=6): 
        v = [(0, 0, r)]; 
        for a in (.7, 0, -.7): v += [(r * math.cos(a) * math.cos(2 * math.pi * i / n), r * math.cos(a) * math.sin(2 * math.pi * i / n), r * math.sin(a)) for i in range(n)]
        v.append((0, 0, -r)); f = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
        for k in (0, 1): f += [(1 + k * n + i, 1 + (k + 1) * n + i, 1 + (k + 1) * n + (i + 1) % n, 1 + k * n + (i + 1) % n) for i in range(n)]
        f += [(1 + 2 * n + i, 1 + 3 * n, 1 + 2 * n + (i + 1) % n) for i in range(n)]; return s.put(v, f, m, Matrix.Translation(c))
    def garland(s, a, b, n, sag, m=None):
        a, b = Vector(a), Vector(b)
        if (a - b).length / n < .9: n = max(3, int((a - b).length / .9))
        a, b = Vector(a), Vector(b); at = lambda t: a.lerp(b, t) - Vector((0, 0, sag * 4 * t * (1 - t))); P = [at(i / n) for i in range(n + 1)]
        for i in range(n): s.tube(P[i], P[i + 1], .018, POST(), 3, cap=False)
        for i in range(1, n): s.ball(P[i] - Vector((0, 0, .10)), .085, BULB(), 4)
    def sign(s, size, place, step=.1):
        # the sign cut from sheet gold and laid on a surface: place(x, y) gives the point; real edges stay sharp at any size
        b = bmesh.new(); f = b.faces.new([b.verts.new((x * size, y * size, 0)) for x, y in SIGN]); bmesh.ops.triangulate(b, faces=[f])
        for ax in (0, 1):
            for i in range(-int(size / step), int(size / step) + 1): no = Vector((1, 0, 0) if ax == 0 else (0, 1, 0)); bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=no * i * step, plane_no=no)
        b.verts.index_update(); s.fixed.update(s.put([place(v.co.x, v.co.y) for v in b.verts], [[v.index for v in f.verts] for f in b.faces], mat('gold', (.62, .34, .055), glow=((1, .50, .10), .26, .17))))
turn = lambda a, at=(0, 0, 0): Matrix.Translation(at) @ Matrix.Rotation(a, 4, 'Z')
parts = []

# ── cars, white: the page gives each its colour
import cars
for name, K in cars.KINDS.items(): c = Part(name, (0, 0, 0), 3.0); cars.build(c, K, mat); parts.append(c)
RED = mat('red', (.46, .052, .034), .04)

# ── a yard: fence, letter box, two garden lights, a gate path; origin = the house
y = Part('yard', (-29, 122, 1.6), .8); parts.append(y)
rz = lambda Y: float(np.interp(Y, L['rows'], L['rz'])); rx = lambda Y: float(np.interp(Y, L['rows'], L['road']))
def gz(x, Y):
    j = int(np.clip(np.searchsorted(L['rows'], Y) - 1, 0, len(L['rows']) - 2)); return float(np.interp(x, L['X'][j], L['Z'][j]))
fence = [(rx(Y) - 4.9, Y) for Y in np.arange(105, 135, 2.0)]
for i, (x, Y) in enumerate(fence):
    z = gz(x, Y); p = lambda x, Y, z: (x + 29, Y - 122, z - 1.6)
    if i in (2, 3): pass
    else: y.tube(p(x, Y, z - .2), p(x, Y, z + 1.05), .06, WHITE(), 4)
    if i + 1 < len(fence) and i not in (1, 2, 3):
        x2, Y2 = fence[i + 1]; z2 = gz(x2, Y2)
        for h in (.42, .84): y.tube(p(x, Y, z + h), p(x2, Y2, z2 + h), .045, WHITE(), 4)
for Y in (107.0, 113.0): x = rx(Y) - 4.9; z = gz(x, Y); q = Vector((x + 29, Y - 122, z - 1.6)); y.tube(q, q + Vector((0, 0, 1.25)), .05, POST(), 5); y.ball(q + Vector((0, 0, 1.36)), .16, BULB(), 6)
x = rx(115) - 4.6; q = Vector((x + 29, -7, gz(x, 115) - 1.6)); y.tube(q, q + Vector((0, 0, 1.0)), .05, WHITE(), 5); y.box(tuple(q + Vector((-.16, -.28, 1.0))), tuple(q + Vector((.16, .28, 1.32))), RED)

# ── the camp: a bell tent with the sign of Arkonomy, logs round the fire, lights on a line
R0, WALL, PEAK, SEG = 3.7, 1.0, 4.5, 24; TX, TY = 21, 166
t = Part('tent', (TX, TY, 1.45), 1.7); parts.append(t)
CLOTH = mat('cloth', (.66, .61, .52), .05, glow=((1, .60, .27), .17, .03))
door, sign = math.radians(196), math.radians(251); SIDE = 2.95
def cloth(rows):
    n = SEG
    for j in range(len(rows) - 1):
        for i in range(n):
            a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            if abs((a0 + a1) / 2 - door) < .17 and j < 3: continue
            q = [(rows[j], a0), (rows[j], a1), (rows[j + 1], a1), (rows[j + 1], a0)]; t.put([(r * math.cos(a), r * math.sin(a), z) for (r, z, s_), a in q], [(0, 1, 2, 3)], CLOTH)
slant = math.hypot(R0, PEAK - WALL); rows = [(R0 + .02, 0, slant + WALL), (R0, WALL, slant)]
for k in range(1, 7): u = k / 6; rows.append((R0 * (1 - u) + .10 * u - .32 * math.sin(math.pi * u) * u ** .3, WALL + (PEAK - WALL) * u, slant * (1 - u)))
cloth(rows)
def on_tent(x, y): # x across, y up the slope from the middle of the sign
    s_ = SIDE - y; k = next(i for i in range(len(rows) - 1) if rows[i + 1][2] <= s_); (r0, z0, a0), (r1, z1, a1) = rows[k], rows[k + 1]; u = (a0 - s_) / (a0 - a1); r, z = r0 + (r1 - r0) * u, z0 + (z1 - z0) * u
    a = sign + x / r; d = 2 * math.pi / SEG; i = math.floor(a / d); f = a / d - i; p = Vector((r * math.cos(i * d), r * math.sin(i * d), z)).lerp(Vector((r * math.cos(i * d + d), r * math.sin(i * d + d), z)), f); return p + Vector((math.cos(a), math.sin(a), .9)).normalized() * .03
t.sign(2.35, on_tent, .19)
t.tube((0, 0, 0), (0, 0, PEAK + .35), .06, POST(), 6); t.ball((0, 0, PEAK + .42), .10, mat('gold', (.62, .34, .055), glow=((1, .50, .10), .26, .17)), 6)
for s_ in (-1, 1): # door leaves folded back
    a = door + s_ * .20; b = door + s_ * .34; p1 = Vector((math.cos(a), math.sin(a), 0)); p2 = Vector((math.cos(b), math.sin(b), 0)); up = Vector((0, 0, 1))
    t.put([p1 * (R0 + .02), p2 * (R0 + .16), p2 * (R0 + .07) + up * WALL, p1 * (R0 * .64) + up * 2.15], [(0, 1, 2, 3)], CLOTH)
t.put([(2.0 * math.cos(door + d), 2.0 * math.sin(door + d), z) for d, z in ((-.6, .05), (.6, .05), (.6, 2.2), (-.6, 2.2))], [(0, 1, 2, 3)], mat('inside', (.3, .2, .1), glow=((1, .52, .17), 2.0, .9)))
for i in range(8):
    a = 2 * math.pi * (i + .5) / 8; e = Vector((math.cos(a), math.sin(a), 0)); g = gz(TX + e.x * 6, TY + e.y * 6) - 1.45; t.tube(e * R0 + Vector((0, 0, WALL)), e * 5.9 + Vector((0, 0, g)), .016, mat('rope', (.4, .36, .28)), 3, cap=False); t.tube(e * 5.9 + Vector((0, 0, g - .1)), e * 5.95 + Vector((0, 0, g + .22)), .03, POST(), 4)
FX, FY = 16.0 - TX, 160.5 - TY; fz = gz(TX + FX, TY + FY) - 1.45
for i in range(10): a = 2 * math.pi * i / 10; t.ball((FX + .72 * math.cos(a), FY + .72 * math.sin(a), fz + .08), .20 + .04 * (i % 3), STONE(), 5)
CHAR = mat('char', (.030, .018, .012), .4, glow=((1, .22, .04), .55, .3))
for i in range(5): a = 2 * math.pi * i / 5 + .3; e = Vector((math.cos(a), math.sin(a), 0)); t.tube(Vector((FX, FY, fz + .05)) + e * .55, Vector((FX, FY, fz + .72)) + e * .06, .075, CHAR, 6)
for a, r in ((.4, 2.1), (2.35, 2.2), (4.2, 2.3)):
    e = Vector((math.cos(a), math.sin(a), 0)); u = Vector((-e.y, e.x, 0)); m0 = Vector((FX, FY, 0)) + e * r; h = gz(TX + m0.x, TY + m0.y) - 1.45 + .22; t.tube(m0 - u * .95 + Vector((0, 0, h)), m0 + u * .95 + Vector((0, 0, h)), .24, mat('log', (.15, .10, .062), .35), 8); 
    for g in (-1, 1): t.tube(m0 + u * .95 * g + Vector((0, 0, h)), m0 + u * .97 * g + Vector((0, 0, h)), .22, mat('cut', (.36, .25, .14), .2), 8)
for p_, q_ in (((3.6 * math.cos(3.05), 3.6 * math.sin(3.05), 0), (-7.6, 2.4, 0)),):
    q0 = Vector(q_); q0.z = gz(TX + q0.x, TY + q0.y) - 1.45; t.tube(q0, q0 + Vector((0, 0, 3.0)), .06, POST(), 5); t.garland((0, 0, PEAK), q0 + Vector((0, 0, 3.0)), 10, .55)
    q1 = Vector((6.6, -4.6, 0)); q1.z = gz(TX + q1.x, TY + q1.y) - 1.45; t.tube(q1, q1 + Vector((0, 0, 3.0)), .06, POST(), 5); t.garland((0, 0, PEAK), q1 + Vector((0, 0, 3.0)), 9, .5)

# ── the harbour: a quay along the bank, a pier, houses on both sides of the road
HX, HY, HZ = -24, 313, 1.55
h = Part('town', (HX, HY, HZ), 1.0); parts.append(h)
shore = lambda Y: float(np.interp(Y, L['rows'], L['shore'])); shore_s = np.convolve(np.pad(L['shore'], 3, 'edge'), np.ones(7) / 7, 'valid')
ys = [292, 297, 302, 307, 312, 317, 322, 327, 334]; edge = [(float(np.interp(Y, L['rows'], shore_s)) + float(np.interp(Y, [292, 312], [1.4, 5.6])), Y) for Y in ys]; back = [(rx(Y) + 4.0, Y) for x, Y in edge]
for i in range(len(ys) - 1):
    (a, A), (b, Bb), (c_, C), (d, D) = edge[i], edge[i + 1], back[i + 1], back[i]; o = lambda x, Y, z: (x - HX, Y - HY, z)
    h.put([o(d, D, 0), o(a, A, 0), o(b, Bb, 0), o(c_, C, 0)], [(0, 1, 2, 3)], WOOD()); h.put([o(a, A, -4), o(b, Bb, -4), o(b, Bb, 0), o(a, A, 0)], [(0, 1, 2, 3)], STONE()); h.put([o(a + .12, A, -.28), o(b + .12, Bb, -.28), o(b + .12, Bb, .06), o(a + .12, A, .06), o(a - .1, A, .06), o(b - .1, Bb, .06)], [(0, 1, 2, 3), (4, 3, 2, 5)], POST())
    for f in (.0, .5): x, Y = a + (b - a) * f, A + (Bb - A) * f; h.tube(o(x + .16, Y, -4), o(x + .16, Y, .55), .13, POST(), 6)
h.put([o(back[0][0], 292, 0), o(edge[0][0], 292, 0), o(edge[0][0], 292, -4), o(back[0][0], 292, -4)], [(0, 1, 2, 3)], STONE())
def house(p, at, w, d, wall, top, colour, name, floors, face, shop=False):
    M = turn(face, at); m = mat(name, colour, .13, planks=(2, .24)); W = w / 2
    p.put([(-W, 0, -.4), (W, 0, -.4), (W, 0, wall), (0, 0, top), (-W, 0, wall)], [(0, 1, 2, 3, 4)], m, M); p.put([(-W, d, -.4), (W, d, -.4), (W, d, wall), (0, d, top), (-W, d, wall)], [(4, 3, 2, 1, 0)], m, M)
    p.put([(W, 0, -.4), (W, d, -.4), (W, d, wall), (W, 0, wall)], [(0, 1, 2, 3)], m, M); p.put([(-W, 0, -.4), (-W, d, -.4), (-W, d, wall), (-W, 0, wall)], [(3, 2, 1, 0)], m, M)
    k = (top - wall) / W; o_ = .35
    for s_ in (-1, 1):
        a = [(0, -o_, top + .10), (s_ * (W + o_), -o_, wall - k * o_ + .10), (s_ * (W + o_), d + o_, wall - k * o_ + .10), (0, d + o_, top + .10)]; b = [(x, Y, z - .16) for x, Y, z in a]; p.put(a + b, [(0, 1, 2, 3)] if s_ > 0 else [(3, 2, 1, 0)], ROOF(), M); p.put(a + b, [(0, 4, 5, 1)], WHITE(), M); p.put(a + b, [(1, 5, 6, 2)], WHITE(), M)
        p.box((s_ * W - .09, -.05, -.4), (s_ * W + .09, .03, wall), WHITE(), M, 'db')
    n = 2 if w < 5 else 3
    def window(x, z, ww, hh, side=0):
        Q = M if not side else M @ Matrix.Translation((side * W, d / 2, 0)) @ Matrix.Rotation(side * math.pi / 2, 4, 'Z'); p.box((x - ww / 2 - .09, -.07, z - .09), (x + ww / 2 + .09, 0, z + hh + .09), WHITE(), Q, 'b'); p.put([(x - ww / 2, -.08, z), (x + ww / 2, -.08, z), (x + ww / 2, -.08, z + hh), (x - ww / 2, -.08, z + hh)], [(0, 1, 2, 3)], WIN(), Q)
        p.box((x - .03, -.10, z), (x + .03, -.07, z + hh), WHITE(), Q, 'bdu'); p.box((x - ww / 2, -.10, z + hh * .5 - .03), (x + ww / 2, -.07, z + hh * .5 + .03), WHITE(), Q, 'blr')
    for fl in range(floors):
        z = .85 + fl * 2.6
        for i in range(n):
            x = (i - (n - 1) / 2) * (w / n)
            if fl == 0 and i == n - 1: p.box((x - .5, -.08, 0), (x + .5, 0, 2.15), mat('door' + name, tuple(v * .35 for v in colour)), M, 'b'); p.ball(M @ Vector((x, -.25, 2.45)), .12, BULB(), 5); continue
            window(x, z, 1.0 if not (shop and fl == 0) else 1.35, 1.3)
        for sd in (-1, 1):
            for v in (-d / 4, d / 4): window(v, z, .9, 1.2, sd)
    window(0, wall + .15 * (top - wall), .75, .95)
    if shop:
        for i in range(8): x0 = -W + w * i / 8; p.put([(x0, -.05, 2.75), (x0 + w / 8, -.05, 2.75), (x0 + w / 8, -1.3, 2.25), (x0, -1.3, 2.25)], [(3, 2, 1, 0)], mat('awn%d' % (i % 2), (.60, .33, .07) if i % 2 else (.66, .62, .54)), M)
    p.box((W * .45 - .28, d * .55, top - 1.2), (W * .45 + .28, d * .55 + .56, top + .55), STONE(), M, 'd')
left = lambda Y: rx(Y) - 4.3 # the side of the road where the pavement starts
for x, Y, w, d, wl, tp, colr, nm, fl, fc, sh in [
    (left(309) - 16.6, 309.5, 5.4, 7, 5.2, 8.0, (.30, .20, .085), 'ochre', 2, .42, False), (left(313) - 11.6, 312.6, 4.8, 7, 5.7, 8.9, (.27, .050, .036), 'barn', 2, .36, False), (left(316) - 7.0, 316.0, 5.2, 7, 5.0, 7.9, (.50, .47, .40), 'cream', 2, .30, True),
    (left(320.5) - 2.6, 320.5, 4.7, 7, 6.1, 9.4, (.050, .115, .125), 'teal', 2, .20, False), (rx(330) + 7.0, 329.0, 4.3, 5, 3.3, 5.7, (.34, .15, .055), 'rust', 1, .10, False)]: house(h, (x - HX, Y - HY, 0), w, d, wl, tp, colr, nm, fl, fc, sh)
def lamp(x, Y): q = Vector((x - HX, Y - HY, 0)); h.tube(q, q + Vector((0, 0, 4.6)), .07, POST(), 6); h.tube(q + Vector((0, 0, 4.52)), q + Vector((0, 0, 4.62)), .26, POST(), 6, .10); h.ball(q + Vector((0, 0, 4.35)), .20, BULB(), 6); return q + Vector((0, 0, 4.5))
quay = lambda Y, k: float(np.interp(Y, ys, [b[0] * (1 - k) + e[0] * k for b, e in zip(back, edge)]))
l1, l2, l3, l4 = lamp(quay(299, .85), 299), lamp(quay(307, .85), 307), lamp(quay(316, .88), 316), lamp(quay(325, .88), 325); m1, m2 = lamp(left(300) - .4, 300), lamp(left(309) - .4, 309)
at_ = lambda x, Y, z: Vector((x - HX, Y - HY, z))
h.garland(l1, m1, 12, .5); h.garland(l2, m2, 12, .5); h.garland(l3, at_(left(320.5) - .6, 319.9, 5.8), 10, .6); h.garland(m2, at_(left(313) - 11.6, 311.8, 5.8), 12, .9); h.garland(l4, at_(rx(330) + 7.0, 328.6, 4.6), 5, .3)
for d, Y, s_ in ((.42, 303.4, .9), (.34, 304.7, .7), (.52, 304.6, .6), (.5, 321.0, .8)): x = quay(Y, d); h.box((x - HX - s_ / 2, Y - HY - s_ / 2, 0), (x - HX + s_ / 2, Y - HY + s_ / 2, s_), mat('crate', (.27, .185, .10), .3, planks=(2, .2)))
for x, Y in ((left(311) - 5.6, 311.8), (left(311) - 2.4, 313.6)): # café tables with sunshades
    q = at_(x, Y, -.1); h.tube(q, q + Vector((0, 0, 2.4)), .035, WHITE(), 4); h.tube(q + Vector((0, 0, .82)), q + Vector((0, 0, .88)), .5, WHITE(), 8); h.tube(q + Vector((0, 0, 2.1)), q + Vector((0, 0, 2.65)), 1.25, mat('shade', (.60, .33, .07)), 8, .05)

# ── the pier the boat comes to, with the flag
PX, PY = -9, 288.4
p = Part('pier', (PX, PY, 1.25), 1.2); parts.append(p)
p.box((-7.6, -1.25, -.16), (8.6, 1.25, 0), WOOD(0)); p.box((-7.6, -1.32, -.42), (8.6, -1.2, -.02), POST()); p.box((-7.6, 1.2, -.42), (8.6, 1.32, -.02), POST())
for x in (-6, -3, 0, 3, 6, 8.4):
    for s_ in (-1, 1): p.tube((x, s_ * 1.36, -3.6), (x, s_ * 1.36, .62 if x < 8 else 1.0), .13, POST(), 7); p.tube((x, s_ * 1.36, .62 if x < 8 else 1.0), (x, s_ * 1.36, .70 if x < 8 else 1.08), .15, WHITE(), 7)
for x in (-4.5, 1.5): p.tube((x, 1.25, 0), (x, 1.25, 2.6), .055, POST(), 5); p.ball((x, 1.25, 2.72), .19, BULB(), 6)
p.garland((-4.5, 1.25, 2.6), (1.5, 1.25, 2.6), 8, .45); p.garland((1.5, 1.25, 2.6), (4.9, 1.0, 3.6), 5, .3)
p.tube((4.9, 1.0, 0), (4.9, 1.0, 6.6), .06, WHITE(), 6); p.ball((4.9, 1.0, 6.68), .11, mat('gold', (.62, .34, .055), glow=((1, .50, .10), .26, .17)), 6)
NAVY = mat('flag', (.022, .036, .075), glow=((.3, .5, 1), .05, .02)); n = 8; FW, FH = 2.7, 1.8
for i in range(n):
    a = lambda k, z: (4.9 - .06 - FW * k / n, 1.0 + .17 * math.sin(k * 1.05) * (k / n) ** .6, z - .10 * (k / n)); p.fixed.update(p.put([a(i, 4.65), a(i + 1, 4.65), a(i + 1, 4.65 + FH), a(i, 4.65 + FH)], [(3, 2, 1, 0)], NAVY))
def on_flag(x, y): k = clamp_((.5 - x / FW) * n, 0, n - 1e-6); i = int(k); a = lambda k: Vector((4.9 - .06 - FW * k / n, 1.0 + .17 * math.sin(k * 1.05) * (k / n) ** .6, 4.65 + FH / 2 + y - .10 * (k / n))); return a(i).lerp(a(i + 1), k - i) + Vector((0, -.02, 0))
clamp_ = lambda v, a, b: max(a, min(b, v))
p.sign(1.38, on_flag, .17)
def dinghy(p, at, yaw, colour, name):
    M = turn(yaw, at); st = [(-1.7, .52, .50), (-.8, .74, .44), (.3, .72, .44), (1.2, .46, .52), (1.85, .05, .64)]; m = mat(name, colour, .1)
    for i in range(4):
        (a, w, z), (b, W, Z) = st[i], st[i + 1]
        for s_ in (-1, 1): p.fixed.update(p.put([(a, s_ * w, z), (b, s_ * W, Z), (b, s_ * W * .55, -.12), (a, s_ * w * .6, -.12)], [(0, 1, 2, 3)] if s_ > 0 else [(3, 2, 1, 0)], m, M)); p.put([(a, s_ * w * .9, z - .02), (b, s_ * W * .9, Z - .02), (b, 0, .12), (a, 0, .12)], [(0, 1, 2, 3)], mat('inboat', (.24, .16, .09), .2), M); p.put([(a, s_ * w, z), (b, s_ * W, Z), (b, s_ * W * .88, Z), (a, s_ * w * .88, z)], [(0, 1, 2, 3)], WHITE(), M)
    a, w, z = st[0]; p.put([(a, -w, z), (a, w, z), (a, w * .6, -.12), (a, -w * .6, -.12)], [(0, 1, 2, 3)], m, M)
    for x in (-.9, .4): p.box((x - .14, -.62, .34), (x + .14, .62, .39), mat('inboat', (.24, .16, .09), .2), M)
dinghy(p, (-2.6, -2.6, -1.2), .12, (.050, .115, .125), 'boat1'); dinghy(p, (2.6, 2.75, -1.2), 2.95, (.27, .050, .036), 'boat2')

# ── the lighthouse on the other bank
l = Part('light', (15.5, 318, 1.2), 1.0); parts.append(l)
for i in range(5):
    r = lambda k: 1.75 - .62 * k / 5; l.tube((0, 0, .6 + i * 1.9), (0, 0, .6 + (i + 1) * 1.9), r(i), mat('navy', (.030, .050, .105), .08) if i % 2 else WHITE(), 16, r(i + 1), cap=False)
l.tube((0, 0, -1.4), (0, 0, .7), 2.5, STONE(), 12, 2.05); l.tube((0, 0, 10.0), (0, 0, 10.22), 1.62, POST(), 16); l.tube((0, 0, 10.22), (0, 0, 11.6), .80, mat('lamp', (.1, .1, .1), glow=((1, .72, .34), 7, 5)), 10); l.tube((0, 0, 11.6), (0, 0, 12.6), 1.10, mat('barn', (.27, .05, .036)), 12, .08)
for i in range(12): a = 2 * math.pi * i / 12; e = Vector((math.cos(a), math.sin(a), 0)); f_ = Vector((math.cos(a + math.pi / 6), math.sin(a + math.pi / 6), 0)); l.tube(e * 1.55 + Vector((0, 0, 10.2)), e * 1.55 + Vector((0, 0, 10.95)), .03, WHITE(), 3); l.tube(e * 1.55 + Vector((0, 0, 10.95)), f_ * 1.55 + Vector((0, 0, 10.95)), .03, WHITE(), 3)
for z, a in ((3.2, 4.55), (6.6, 4.3)): e = Vector((math.cos(a), math.sin(a), 0)); u = Vector((-e.y, e.x, 0)); r = 1.75 - .62 * ((z - .6) / 9.5) + .02; l.put([e * r - u * .24 + Vector((0, 0, z)), e * r + u * .24 + Vector((0, 0, z)), e * r + u * .24 + Vector((0, 0, z + .85)), e * r - u * .24 + Vector((0, 0, z + .85))], [(0, 1, 2, 3)], WIN())
house(l, (3.6, 1.0, -.2), 4.2, 5, 2.7, 4.6, (.50, .47, .40), 'cream', 1, -.25)
for i in range(9): a = math.pi + .35 * i; l.ball((-2.9 + 1.1 * math.cos(a * 2.3), -3 + .85 * i, -1.0 - .1 * (i % 3)), .75 + .3 * (i % 3), STONE(), 6)

def outward(bm, fixed):
    # thin sheets (sails of cloth, awnings) stay as they are; for the rest: which side sees more of the sky and the water
    from mathutils.bvhtree import BVHTree
    bm.normal_update(); tree = BVHTree.FromBMesh(bm); dirs = [Vector(v).normalized() for v in ((0, -1, .25), (-.6, -.8, .2), (.6, -.8, .2), (.9, -.2, .4), (-.9, -.2, .4), (0, 0, 1), (.3, -.3, .9), (.7, .7, .3), (-.7, .7, .3), (0, 1, .2))]; n = 0
    for f in bm.faces:
        if f in fixed: continue
        c = f.calc_center_median(); a = b = 0
        for d in dirs:
            k = d.dot(f.normal)
            if abs(k) < .05: continue
            free = tree.ray_cast(c + f.normal * (.004 if k > 0 else -.004), d)[0] is None
            if k > 0: a += free * k
            else: b -= free * k
        if b > a + 1e-6: f.normal_flip(); n += 1
    print('turned', n, 'of', len(bm.faces)); bm.normal_update()
obs = []
for q in parts:
    outward(q.bm, q.fixed)
    bmesh.ops.triangulate(q.bm, faces=q.bm.faces[:]); me = bpy.data.meshes.new(q.name); q.bm.to_mesh(me); me.set_sharp_from_angle(angle=math.radians(38)); ob = bpy.data.objects.new(q.name, me); [me.materials.append(m) for m in q.mats]; sc.collection.objects.link(ob); ob.location = q.at if q.name not in cars.KINDS else (-200 + 12 * len(obs), 60, 60); obs.append(ob)
    me.uv_layers.new(name='atlas'); me.uv_layers.active = me.uv_layers['atlas']; me.uv_layers['atlas'].active_render = True; print(q.name, len(me.polygons), 'tris', [round(v, 1) for v in ob.dimensions])
vl = bpy.context.view_layer
def pick(list_): [o.select_set(o in list_) for o in sc.objects]; vl.objects.active = list_[0]
for ob, q in zip(obs, parts):
    pick([ob]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=.0, area_weight=.0); bpy.ops.object.mode_set(mode='OBJECT')
    # the same number of points per metre everywhere, times how close the thing is seen
    me = ob.data; uv = me.uv_layers['atlas'].data; A = B_ = 0
    for f in me.polygons: a, b, c0 = [uv[i].uv for i in f.loop_indices]; B_ += abs((b - a).cross(c0 - a)) / 2; A += f.area
    k = math.sqrt(A / max(B_, 1e-9)) * q.dense
    for d in uv: d.uv = d.uv * k
pick(obs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0022, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
# the ground around things, for the light that comes from it and the shade on it
me = bpy.data.meshes.new('ground'); bm = bmesh.new(); rows_, X, Z = L['rows'], L['X'], L['Z']; g = [[bm.verts.new((X[j, i], rows_[j], min(Z[j, i], 40))) for i in range(44)] for j in range(len(rows_))]
for j in range(len(rows_) - 1):
    for i in range(43): bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
bm.to_mesh(me); gr = bpy.data.objects.new('ground', me); me.materials.append(mat('earth', (.045, .046, .025))); sc.collection.objects.link(gr); gr.location.z = -.02
fire = bpy.data.lights.new('fire', 'POINT'); fire.shadow_soft_size = .3; fire.color = (1, .42, .12); fo = bpy.data.objects.new('fire', fire); fo.location = (TX + FX, TY + FY, 1.45 + fz + .9); sc.collection.objects.link(fo)
sun = bpy.data.lights.new('sun', 'SUN'); so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
im = bpy.data.images.new('bake', SIZE, SIZE, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
for m in MATS.values(): n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
LIGHT = {'night': dict(to=(-.485, -.621, .616), amb=(.075, .13, .25), key=(.42, .73, 1.40), soft=.02, fire=260, k=1), 'sun': dict(to=(0, .97, .17), amb=(.74, .62, .66), key=(7.5, 4.3, 2.1), soft=.03, fire=150, k=2)}
sc.render.bake.margin = 3; sc.render.bake.use_clear = True; pick(obs)
for name, q in LIGHT.items() if SPP else ():
    so.rotation_euler = Vector(q['to']).to_track_quat('Z', 'Y').to_euler(); m = max(q['key']); sun.color = [v / m for v in q['key']]; sun.energy = m; sun.angle = q['soft']; bg.inputs[0].default_value = (*q['amb'], 1); fire.energy = q['fire']
    for e, a, b in GLOWS: e.inputs[1].default_value = a if name == 'night' else b
    bpy.ops.object.bake(type='COMBINED', pass_filter={'EMIT', 'DIRECT', 'INDIRECT', 'DIFFUSE'}); a = np.empty(SIZE * SIZE * 4, 'f4'); im.pixels.foreach_get(a); np.save(S + f'bake-{name}.npy', a.reshape(SIZE, SIZE, 4)[::-1]); print('baked', name)
# Wheels turn, so the light recorded on them must not: every ring, disc and spoke takes its own mean, one for each side of the car.
from PIL import Image, ImageDraw, ImageFilter
def wheel(q, f, me): # 1 the back wheel, 2 the front one, 0 the rest of the car
    if q.name not in cars.KINDS or q.mats[f.material_index].name not in ('tyre', 'chrome', 'rim', 'trim'): return 0
    K = cars.KINDS[q.name]; v = [me.vertices[i].co for i in f.vertices]
    return next((i + 1 for i, y in enumerate(K['wheels']) if all(math.hypot(p.y - y, p.z - K['r']) < K['r'] * 1.002 and abs(p.x) > .55 for p in v)), 0)
groups = {}; rest = []
for ob, q in zip(obs, parts):
    me = ob.data; uv = me.uv_layers['atlas'].data
    for f in me.polygons:
        t = [(uv[i].uv.x * SIZE, (1 - uv[i].uv.y) * SIZE) for i in f.loop_indices]
        if wheel(q, f, me): c = f.center; K = cars.KINDS[q.name]; y = K['wheels'][wheel(q, f, me) - 1]; far = max(math.hypot(me.vertices[i].co.y - y, me.vertices[i].co.z - K['r']) for i in f.vertices); groups.setdefault((q.name, c.x > 0, q.mats[f.material_index].name, round(far / K['r'], 2), abs(f.normal.x) > .7), []).append(t)
        else: rest.append(t)
def cover(tris): im_ = Image.new('L', (SIZE, SIZE)); d = ImageDraw.Draw(im_); [d.polygon(t, fill=255, outline=255) for t in tris]; return im_
busy = np.asarray(cover(rest)) > 0
for name in LIGHT:
    a = np.load(S + f'bake-{name}.npy')
    for tris in groups.values():
        im_ = cover(tris); own = np.asarray(im_) > 0; wide = (np.asarray(im_.filter(ImageFilter.MaxFilter(5))) > 0) & ~busy; lit = own & (a[..., 3] > 0); a[wide | own, :3] = a[lit, :3].mean(0)
    np.save(S + f'bake-{name}.npy', a)
print('wheels', len(groups), 'kinds of surface')
# shapes
out = {}; P, F = [], []; base = 0; first = 0; GLOSS = {'paint': (255, 120), 'glass': (0, 255), 'chrome': (0, 190), 'rim': (0, 90), 'trim': (0, 40)}
for ob, q in zip(obs, parts):
    me = ob.data; uv = me.uv_layers['atlas'].data; seen = {}; idx = []
    car = q.name in cars.KINDS; names = [m.name for m in q.mats]; cn = me.corner_normals; dark = None
    if car: f = max((f for f in me.polygons if names[f.material_index] == 'trim' and not wheel(q, f, me)), key=lambda f: f.area); dark = sum((uv[i].uv for i in f.loop_indices), Vector((0, 0))) / 3 # the seams of the doors are thinner than a point of the picture: they borrow a dark one
    for f in me.polygons:
        kk = GLOSS.get(names[f.material_index], (0, 0)) if car else (0, 0); turns = wheel(q, f, me); seam = car and not turns and names[f.material_index] == 'trim' and f.area < .012
        for li in f.loop_indices:
            n = cn[li].vector if car else f.normal; v = me.vertices[me.loops[li].vertex_index].co; u = dark if seam else uv[li].uv; R = lambda t, st: round(t / st) * st; k = (R(v.x * 1500, 8), R(v.y * 1500, 8), R(v.z * 1500, 8), R(u.x * 65535, 16), R((1 - u.y) * 65535, 16), round(n.x * 127), round(n.y * 127), round(n.z * 127), *kk, turns)
            if k not in seen: seen[k] = base + len(seen); P.append(k)
            idx.append(seen[k])
    F += idx; out[q.name] = {'from': first, 'count': len(idx), 'at': [round(v, 2) for v in q.at]}
    if car: K = cars.KINDS[q.name]; out[q.name]['axles'] = [*K['wheels'], K['r']]
    first += len(idx); base += len(seen)
a = np.array(P); assert np.abs(a[:, :3]).max() < 32767, np.abs(a[:, :3]).max(0) / 1500; assert len(P) < 65536
b = np.zeros((len(P), 16), 'u1'); b[:, :6] = a[:, :3].astype('<i2').view('u1').reshape(-1, 6); b[:, 8:12] = np.clip(a[:, 3:5], 0, 65535).astype('<u2').view('u1').reshape(-1, 4); b[:, 12:15] = a[:, 5:8].astype('i1').view('u1'); b[:, 6:8] = a[:, 8:10]; b[:, 15] = a[:, 10]
b.tofile(S + 'new.pts'); np.array(F, '<u2').tofile(S + 'new.idx'); json.dump({'parts': out, 'fire': [TX + FX, TY + FY, round(1.45 + fz, 2)]}, open(S + 'new.json', 'w')); print(len(P), 'points', len(F) // 3, 'tris', out, fz)
