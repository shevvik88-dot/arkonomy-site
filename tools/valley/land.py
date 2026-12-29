# The banks with a road, a clearing for the harbour and a place for the house by the water. land.py <work dir>/ <land.js to write>
import json, base64, sys, numpy as np
S = sys.argv[1]; OUT = sys.argv[2]
rows = np.array(json.load(open(S + 'rows.json')), float); n = len(rows)
g = np.fromfile(S + 'ground.bin', '<i2').reshape(n, 44, 2); X = g[:, :, 0] / 70.; Z = g[:, :, 1] / 200.; paint = np.fromfile(S + 'paint.bin', 'u1').reshape(n, 44, 2).copy()
pl = np.fromfile(S + 'plants.bin', 'u1').reshape(-1, 10).copy()
shore = np.array([np.interp(0, Z[j, :22][::-1][np.argsort(Z[j, :22][::-1])], X[j, :22][::-1][np.argsort(Z[j, :22][::-1])]) for j in range(n)])
def smooth(v, sig):
    out = np.empty_like(v)
    for j in range(n): w = np.exp(-((rows - rows[j]) / sig) ** 2 / 2); out[j] = (w * v).sum() / w.sum()
    return out
END = 541.
# Two lanes along the left bank, through the harbour between the houses and the quay, then round the lake into the forest.
off = np.interp(rows, [-50, 284, 312, 332, 372, 470, 541], [8.2, 8.2, 5.0, 5.0, 10, 13, 26]); road = smooth(smooth(shore, 9) - smooth(off, 6), 5)
z = smooth(np.maximum(1.2, np.array([np.interp(road[j], X[j, :22], Z[j, :22]) for j in range(n)])), 14); q = np.clip(1 - np.abs(rows - 318) / 34, 0, 1); q = np.minimum(1, q * 2); z = z * (1 - q) + 1.5 * q
Z2 = Z.copy(); HALF = 3.6
for j in range(n):
    if rows[j] > END + 3: break
    a, b = road[j] - HALF - .5, road[j] + HALF + .5
    for i in range(21):
        if X[j, i + 1] >= a and X[j, i] <= b:
            for k in (i, i + 1): Z2[j, k] = z[j] - .10
# flat ground under the house, the harbour and the lighthouse
def flat(x0, x1, y0, y1, h, soft=4.):
    for j in range(n):
        for i in range(44):
            if Z[j, i] < .7: continue
            d = max(x0 - X[j, i], X[j, i] - x1, y0 - rows[j], rows[j] - y1, 0) / soft
            if d < 1: w = 1 - d * d * (3 - 2 * d); Z2[j, i] = Z2[j, i] * (1 - w) + h * w
flat(-36, -22, 114, 128, 1.6); flat(-47, -14, 300, 338, 1.40, 5)
xy = pl[:, :6].copy().view('<i2').reshape(-1, 3); px, py = xy[:, 0] / 70., xy[:, 1] / 55.; tree = pl[:, 6] < 6
rx = np.interp(py, rows, road); on = (np.abs(px - rx) < 4.3) & (py < END + 2)
near = tree & (np.abs(px - rx) < 7) & (py < END - 14)
house = (np.abs(px + 29) < 8.5) & (py > 108) & (py < 132) & (tree | (np.hypot(px + 29, py - 122) < 6.8) | ((px > -27) & (py > 106) & (py < 117)))
# houses must be seen from the river: nothing tall between them and the water
front = tree & (px > -38) & (px < rx) & (py > 80) & (py < 117)
sh = np.interp(py, rows, shore)
harbour = (px < sh + 6) & (px > -50) & (py > 284) & (py < 350) & (tree | ((px > -46) & (py > 299) & (py < 340)) | ((px > sh - 6) & (py > 285) & (py < 340)))
light = (np.hypot(px - 15, py - 318) < 9) & (tree | (np.hypot(px - 15, py - 318) < 5))
gone = on | near | house | front | harbour | light
print('plants', len(pl), 'gone', gone.sum(), 'trees gone', (gone & tree).sum())
# plants near a changed ground stand on it
keep = ~gone; pk = pl[keep]; kx, ky = px[keep], py[keep]
def gz(Zs, x, y):
    j = int(np.clip(np.searchsorted(rows, y) - 1, 0, n - 2)); f = (y - rows[j]) / (rows[j + 1] - rows[j])
    return np.interp(x, X[j], Zs[j]) * (1 - f) + np.interp(x, X[j + 1], Zs[j + 1]) * f
zz = pk[:, :6].copy().view('<i2').reshape(-1, 3).copy()
for i in range(len(pk)):
    d = gz(Z2, kx[i], ky[i]) - gz(Z, kx[i], ky[i])
    if abs(d) > .02: zz[i, 2] += int(round(d * 200))
pk[:, :6] = zz.astype('<i2').view('u1').reshape(-1, 6)
paint[:, :, 0] = 0 # the old track is gone; the road is a shape of its own
for j in range(n): paint[j, :22, 0] = np.where((X[j, :22] > -28) & (X[j, :22] < road[j]) & (rows[j] > 107) & (rows[j] < 115), 255, 0) # the drive to the house
g2 = g.copy(); g2[:, :, 1] = np.round(Z2 * 200)
R = [(float(rows[j]), round(float(road[j]), 2), round(float(z[j]), 2)) for j in range(n) if rows[j] <= END]
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
num = lambda v: ('%g' % v)
open(OUT, 'w').write('// The banks of the river and what grows there, exported from the 3D set.\nexport const rows = [' + ','.join(num(r) for r in rows) + '], across = 44;\n// The road along the left bank: [y, x, height] of its middle line.\nexport const road = ' + json.dumps(R, separators=(',', ':')) + ';\nexport const ground = "' + b64(g2) + '";\nexport const paint = "' + b64(paint) + '";\nexport const plants = "' + b64(pk) + '";\n')
np.savez(S + 'land.npz', rows=rows, X=X, Z=Z2, shore=shore, road=road, rz=z)
for y in (30, 86, 112, 160, 240, 290, 300): j = abs(rows - y).argmin(); print(rows[j], 'shore %.1f road %.1f z %.2f' % (shore[j], road[j], z[j]))
