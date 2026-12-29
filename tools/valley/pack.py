# Grades the recorded light like the rest of the scene and writes the site's files. pack.py <work dir>/ <valley folder>/ <quality> <the first set's valley folder>/
import numpy as np, json, base64, sys
from PIL import Image, ImageFilter
S, V, Q = sys.argv[1], sys.argv[2], int(sys.argv[3]); OLD = sys.argv[4]
LOOK = {'night': dict(ev=1.15, sat=1.10, con=1.05, lift=(0, .006, .016), wb=(.90, 1, 1.08)), 'sun': dict(ev=.28, sat=1.16, con=1.05, lift=(.004, .003, .006), wb=(1.02, 1, .99))}
curve = lambda v: (v * (.22 * v + .03) + .002) / (v * (.22 * v + .30) + .06) - .002 / .06
def grade(rgb, q):
    x = rgb * 2 ** q['ev'] * np.array(q['wb']); w = curve(9.); K = np.array([.2126, .7152, .0722]); l = np.maximum(1e-6, x @ K)[..., None]
    a = np.maximum(0, .62 * curve(x * 1.9) / w + .38 * np.minimum(x / l * curve(l * 1.9) / w, 1.15)); y = np.where(a <= .0031308, 12.92 * a, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055); y = np.clip((y - .42) * q['con'] + .42, 0, 1) + np.array(q['lift'])
    m = (y @ K)[..., None]; return np.clip(m + (y - m) * q['sat'], 0, 1)
def soft(rgb): # take the recording's own grain away, keep the edges
    im = [Image.fromarray(np.uint8(rgb[..., i] * 255 + .5)) for i in range(3)]; m = np.stack([np.asarray(i.filter(ImageFilter.MedianFilter(3)), 'f4') / 255 for i in im], -1); d = np.abs(m - rgb).max(-1, keepdims=True); return np.where(d < .075, m, rgb)
def fill_out(g, mask): # what lies between the pieces takes the colour of its neighbours, so that small copies of the picture have no dark seams
    lv = [(g * mask[..., None], mask.astype('f4'))]
    while lv[-1][0].shape[0] > 1: c, w = lv[-1]; k = c.shape[0] // 2; c, w = c.reshape(k, 2, k, 2, 3).sum((1, 3)), w.reshape(k, 2, k, 2).sum((1, 3)); m = np.maximum(w, 1); lv.append((c / m[..., None], w / m))
    out = lv[-1][0] / max(lv[-1][1].max(), 1e-6)
    for c, w in lv[-2::-1]: up = out.repeat(2, 0).repeat(2, 1); out = c + up * (1 - w[..., None])
    return out
for n, q in LOOK.items():
    a = np.load(S + f'bake-{n}.npy'); g = soft(grade(np.maximum(a[..., :3], 0), q)); mask = a[..., 3] > 0; fill = np.array([.05, .06, .09]) if n == 'night' else np.array([.35, .30, .30]); g = np.where(mask[..., None], g, fill)
    g = fill_out(g, mask)
    Image.fromarray(np.uint8(np.clip(g, 0, 1) * 255 + .5)).save(V + f'harbour-{n}.webp', quality=Q, method=6)
b64 = lambda b: base64.b64encode(b).decode(); j = json.load(open(S + 'new.json'))
open(V + 'harbour-shape.js', 'w').write('// Car, yard, camp, harbour, pier and lighthouse, exported from the 3D set.\n' + f"export const points = '{b64(open(S + 'new.pts', 'rb').read())}';\nexport const faces = '{b64(open(S + 'new.idx', 'rb').read())}';\nexport const parts = {json.dumps(j['parts'], separators=(',', ':'))}, fire = {json.dumps(j['fire'])};\n")
# the first set keeps the house and the lanterns
P = np.fromfile(S + 'props.pts', 'u1').reshape(-1, 16); F = np.fromfile(S + 'props.idx', '<u2'); parts = json.load(open(S + 'parts.json')); keep = ('house', 'due', 'paid'); pts, idx, out, first = [], [], {}, 0; rest = []; W = 1024; used = np.zeros((W, W), bool)
from PIL import ImageDraw
mk = Image.new('L', (W, W)); d = ImageDraw.Draw(mk)
for k in keep:
    f = F[parts[k]['from']:parts[k]['from'] + parts[k]['count']]; u, inv = np.unique(f, return_inverse=True); idx.append(inv + sum(len(x) for x in pts)); pts.append(P[u]); out[k] = {**parts[k], 'from': first}; first += len(f)
    uv = P[f][:, 8:12].copy().view('<u2').reshape(-1, 3, 2) / 65535. * W
    for t in uv: d.polygon([tuple(q) for q in t], fill=255, outline=255)
mask = np.asarray(mk.filter(ImageFilter.MaxFilter(13))) > 0
for n in LOOK:
    a = np.asarray(Image.open(OLD + f'props-{n}.webp').convert('RGB')).copy(); a[~mask] = (13, 15, 23) if n == 'night' else (90, 77, 77); Image.fromarray(a).save(V + f'props-{n}.webp', quality=84, method=6)
open(V + 'props-shape.js', 'w').write('// House and lanterns, exported from the 3D set.\n' + f"export const points = '{b64(np.concatenate(pts).tobytes())}';\nexport const faces = '{b64(np.concatenate(idx).astype('<u2').tobytes())}';\nexport const parts = {json.dumps(out, separators=(',', ':'))};\n")
