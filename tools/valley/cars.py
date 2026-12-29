# Three cars of real size: a sedan, an SUV and a pickup. Metres, nose to +y, wheels on z = 0.
# The body is a skin over cross-sections, the cabin a skin between the belt line and the roof, its glass bounded by real pillars.
import math
from mathutils import Vector
# y, underside, fender, middle of the deck, then half widths: sill, widest, fender
SEDAN = dict(body=[(-2.38, .46, .74, .76, .56, .66, .58), (-2.31, .32, .92, .96, .68, .80, .72), (-2.08, .27, 1.00, 1.045, .75, .875, .775), (-1.60, .22, 1.00, 1.05, .80, .91, .80), (-.9, .20, .97, 1.0, .82, .92, .82), (.2, .20, .945, .97, .82, .92, .82), (1.0, .20, .925, .975, .82, .92, .81), (1.55, .22, .87, .935, .80, .91, .775), (2.02, .25, .775, .84, .74, .875, .70), (2.27, .30, .66, .72, .62, .79, .60), (2.40, .40, .54, .57, .48, .62, .46)],
    cab=[(1.12, .33, .20, .27), (1.02, .66, .13, .49), (.86, .765, .03, .56), (-.22, .80, -.32, .59), (-.33, .80, -.42, .59), (-1.20, .775, -1.02, .555), (-1.66, .655, -1.17, .47), (-1.80, .32, -1.25, .25)], belt=.95, roof=1.375, crown=.065,
    wheels=(-1.36, 1.38), r=.335, tail=(.43, .80, .76, .885), head=(.42, .73, .515, .60), nose=2.31, stern=-2.34, mirror=(.80, 1.01), pillars=(2,), bar=True)
SUV = dict(body=[(-2.36, .50, .92, .94, .66, .76, .70), (-2.30, .36, 1.08, 1.10, .74, .87, .80), (-2.0, .30, 1.12, 1.14, .80, .93, .84), (-1.5, .27, 1.11, 1.13, .84, .955, .85), (-.6, .25, 1.08, 1.1, .85, .96, .85), (.4, .25, 1.06, 1.09, .85, .96, .85), (1.0, .25, 1.05, 1.11, .85, .96, .84), (1.6, .27, 1.01, 1.08, .83, .95, .81), (2.05, .30, .93, .99, .78, .91, .74), (2.28, .36, .80, .85, .68, .82, .64), (2.38, .46, .66, .69, .54, .66, .52)],
    cab=[(1.16, .35, .42, .30), (1.06, .69, .36, .54), (.92, .795, .24, .62), (-.24, .83, -.30, .655), (-.35, .83, -.40, .655), (-1.32, .82, -1.34, .645), (-1.42, .815, -1.42, .64), (-2.02, .785, -1.92, .615), (-2.17, .69, -2.00, .55), (-2.24, .34, -2.06, .29)], belt=1.07, roof=1.64, crown=.05,
    wheels=(-1.38, 1.40), r=.375, tail=(.60, .87, .84, 1.09), head=(.46, .79, .655, .75), nose=2.30, stern=-2.33, mirror=(.82, 1.14), pillars=(2, 4), rails=True)
PICKUP = dict(body=[(-2.80, .56, 1.08, 1.09, .74, .86, .82), (-2.74, .46, 1.16, 1.165, .78, .94, .88), (-2.2, .38, 1.18, 1.185, .84, .985, .90), (-1.0, .34, 1.17, 1.175, .87, .995, .90), (-.2, .32, 1.14, 1.16, .87, .995, .89), (.8, .32, 1.12, 1.17, .87, .995, .88), (1.4, .33, 1.10, 1.17, .86, .99, .86), (2.1, .36, 1.05, 1.12, .82, .965, .80), (2.48, .42, .96, 1.02, .74, .89, .72), (2.60, .52, .82, .86, .62, .76, .62)],
    cab=[(1.18, .36, .52, .31), (1.08, .70, .46, .55), (.95, .815, .34, .63), (-.02, .85, -.06, .67), (-.13, .85, -.17, .67), (-.86, .845, -.86, .66), (-1.02, .79, -.98, .61), (-1.05, .40, -1.01, .32)], belt=1.13, roof=1.74, crown=.05,
    wheels=(-1.78, 1.72), r=.405, tail=(.76, .93, .80, 1.10), head=(.50, .85, .80, .92), nose=2.51, stern=-2.775, mirror=(.80, 1.22), pillars=(2,), cover=(-2.66, -1.14))
KINDS = {'sedan': SEDAN, 'suv': SUV, 'pickup': PICKUP}
def build(c, K, mat):
    PAINT = mat('paint', (.66, .66, .67)); GLASS = mat('glass', (.014, .018, .023), glow=((.50, .38, .24), .035, .02)); BLACK = mat('trim', (.016, .017, .019)); TYRE = mat('tyre', (.013, .013, .014)); CHROME = mat('chrome', (.36, .37, .39)); RIM = mat('rim', (.30, .31, .33))
    TAIL = mat('tail', (.16, .01, .01), glow=((1, .04, .015), 2.6, 1.3)); HEAD = mat('head', (.5, .5, .5), glow=((1, .90, .72), 9, 4)); PLATE = mat('plate', (.62, .64, .66), glow=((1, .9, .75), .16, .05))
    soft = lambda fs: [setattr(f, 'smooth', True) for f in fs]
    def ring(y, lo, zb, zt, ws, wm, wb):
        h = [(ws * .6, lo), (ws, lo + .015), (wm * .965, lo + .11), (wm * .995, lo + (zb - lo) * .40), (wm, lo + (zb - lo) * .66), (wm * .985, zb - .085), (wm * .5 + wb * .5, zb - .028), (wb, zb), (wb * .62, zt - .012), (wb * .22, zt)]
        return [(x, y, z) for x, z in h] + [(-x, y, z) for x, z in h[::-1]]
    R = [ring(*s) for s in K['body']]; n = len(R[0]); v = [q for r in R for q in r]
    soft(c.put(v, [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(len(R) - 1) for i in range(n)], PAINT)); c.put(R[0], [tuple(range(n))], PAINT); c.put(R[-1], [tuple(range(n))[::-1]], PAINT)
    # cabin
    half = K['cab']; N = len(half); ring_ = [(x, y, xr, yr) for y, x, yr, xr in half] + [(-x, y, -xr, yr) for y, x, yr, xr in half[::-1]]; M = len(ring_); zb, zr = K['belt'], K['roof']
    LV = [(-.06, 0), (.05, 0), (.36, .020), (.68, .022), (.93, .008), (1, 0)]; lv = []
    for t, b in LV:
        row = []
        for x, y, xr, yr in ring_: k = 1 + b / max(.3, abs(x)); row.append(((x + (xr - x) * t) * k, y + (yr - y) * t + (b if y > .9 else -b if y < K['cab'][-1][0] + .3 else 0), zb + (zr - zb) * t))
        lv.append(row)
    pillar = set(); B = K['pillars']
    kind = {}
    for i in range(M):
        j = min(i, M - 2 - i) if i != N - 1 and i != M - 1 else None # the pair of neighbours, the same on both sides
        if j is None or j == 0: kind[i] = GLASS # windscreen, rear window
        elif j == 1: kind[i] = PAINT # the front pillar
        elif j == N - 2: kind[i] = GLASS
        elif j == N - 3: kind[i] = PAINT if K is not SUV else PAINT
        else: kind[i] = BLACK if j % 2 else GLASS
    vv = [q for r in lv for q in r]; m = M
    for j in range(len(lv) - 1):
        for i in range(M): soft(c.put([lv[j][i], lv[j][(i + 1) % M], lv[j + 1][(i + 1) % M], lv[j + 1][i]], [(3, 2, 1, 0)], kind[i] if 0 < j < len(lv) - 2 else PAINT if kind[i] is not GLASS or j else BLACK))
    top = lv[-1]; mid = (sum(q[1] for q in top) / M); caps = [top]
    for k, up in ((.90, .55), (.55, .92)): caps.append([(x * k, mid + (y - mid) * k, zr + K['crown'] * up) for x, y, z in top])
    v = [q for r in caps for q in r] + [(0, mid, zr + K['crown'])]
    soft(c.put(v, [(j * M + i, (j + 1) * M + i, (j + 1) * M + (i + 1) % M, j * M + (i + 1) % M) for j in range(2) for i in range(M)] + [(2 * M + i, 3 * M, 2 * M + (i + 1) % M) for i in range(M)], PAINT))
    # wheels: arch, tyre, rim with five spokes
    r = K['r']; at = lambda y: max(s[5] for s in K['body'] if abs(s[0] - y) < .6)
    for y in K['wheels']:
        for s_ in (-1, 1):
            X = at(y) + .004; e = lambda a, q, x: (s_ * x, y + q * math.cos(a), r + q * math.sin(a)); C = 14; A = [math.pi * i / 10 - .12 + (.24 * i / 10) for i in range(11)]
            c.put([e(a, r * 1.17, X) for a in A], [tuple(range(11))], BLACK)
            for q0, x0, q1, x1, mt in ((r, X - .20, r, X - .02, TYRE), (r, X - .02, r * .93, X + .010, TYRE), (r * .93, X + .010, r * .70, X + .012, TYRE), (r * .70, X + .012, r * .66, X + .004, CHROME)):
                soft(c.put([e(2 * math.pi * i / C, q0, x0) for i in range(C)] + [e(2 * math.pi * i / C, q1, x1) for i in range(C)], [(i, (i + 1) % C, C + (i + 1) % C, C + i) for i in range(C)], mt))
            c.put([e(2 * math.pi * i / C, r * .66, X + .004) for i in range(C)], [tuple(range(C))], BLACK)
            for i in range(5): a = 2 * math.pi * i / 5 + .3; c.put([e(a - .5, r * .16, X + .012), e(a + .5, r * .16, X + .012), e(a + .17, r * .66, X + .010), e(a - .17, r * .66, X + .010)], [(0, 1, 2, 3)], RIM)
            c.put([e(2 * math.pi * i / 8, r * .17, X + .014) for i in range(8)], [tuple(range(8))], CHROME)
    # lights, bumpers, plates, mirrors
    a, b, z0, z1 = K['tail']; ys = K['stern']; body = K['body']
    for s_ in (-1, 1):
        q = lambda x, y, z: (s_ * x, y, z)
        def lens(x0, x1, z0, z1, y, back, m): c.put([q(x0, y, z0), q(x1 - .05, y - .01 * back, z0 + .01), q(x1 - .05, y - .01 * back, z1), q(x0, y, z1), q(x1 + .012, y - back * .30, z0 + .03), q(x1 + .004, y - back * .26, z1)], [(0, 1, 2, 3), (1, 4, 5, 2)], m)
        lens(a, b, z0, z1, ys - .035, -1, TAIL); h0, h1, hz0, hz1 = K['head']; lens(h0, h1, hz0, hz1, K['nose'] + .035, 1, HEAD)
        my, mz = K['mirror']; w = at(my); c.box((min(s_ * (w - .06), s_ * (w + .14)), my - .06, mz), (max(s_ * (w - .06), s_ * (w + .14)), my + .08, mz + .135), PAINT); c.box((min(s_ * (w - .04), s_ * (w + .13)), my - .066, mz + .015), (max(s_ * (w - .04), s_ * (w + .13)), my - .058, mz + .12), GLASS, skip='')
        sill = body[len(body) // 2]; y0, y1 = K['wheels'][0] + r * 1.2, K['wheels'][1] - r * 1.2; x = sill[5]; c.put([q(x * .975 + .006, y0, sill[1] + .02), q(x * .975 + .006, y1, sill[1] + .02), q(x * .985 + .006, y1, sill[1] + .15), q(x * .985 + .006, y0, sill[1] + .15)], [(0, 1, 2, 3)], BLACK)
        for y in (.86 if K is not PICKUP else .95, half[3][0] - .05, half[5][0] + .06): c.put([q(x + .003, y - .008, sill[1] + .18), q(x + .003, y + .008, sill[1] + .18), q(x * .99 + .004, y + .008, sill[2] - .09), q(x * .99 + .004, y - .008, sill[2] - .09)], [(0, 1, 2, 3)], BLACK)
        for y in (half[3][0] + .12, half[5][0] + .28): c.box((min(s_ * x, s_ * (x + .022)), y - .09, sill[2] - .19), (max(s_ * x, s_ * (x + .022)), y + .09, sill[2] - .165), CHROME)
        if K.get('rails'): c.tube(q(.60, .25, zr + .055), q(.59, -1.80, zr + .055), .022, CHROME, 5)
    s0, e0 = body[0], body[-1]; lo = s0[1] - .10
    c.box((-s0[5] * .98, ys - .055, lo), (s0[5] * .98, ys + .10, lo + .17), BLACK if K is not PICKUP else CHROME); c.box((-.16, ys - .062, (z0 + lo) / 2 + .02), (.16, ys - .03, (z0 + lo) / 2 + .15), PLATE)
    if K.get('bar'): c.box((-a, ys - .05, z1 - .055), (a, ys - .02, z1 - .025), TAIL)
    f = K['nose']; zg0, zg1 = e0[1] - .06, K['head'][2] - .015
    c.box((-K['head'][0] * 1.05, f, zg0 + .10), (K['head'][0] * 1.05, e0[0] + .012, zg1 + .06), BLACK); c.box((-e0[5] * 1.02, f - .1, zg0 - .06), (e0[5] * 1.02, e0[0] + .02, zg0 + .05), BLACK)
    if 'cover' in K: y0, y1 = K['cover']; z = 1.192; c.put([(-.80, y0, z), (.80, y0, z), (.80, y1, z), (-.80, y1, z)], [(0, 1, 2, 3)], BLACK); c.box((-.72, ys - .045, .86), (.72, ys - .02, 1.02), PAINT)
