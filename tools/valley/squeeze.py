# The last step: the loose set becomes what the page downloads. squeeze.py <loose folder>/ <assets/valley>/
# Shapes: alike numbers lie together, each as the difference from the one before, as text that a server packs well. Nothing is lost.
# Pictures: AVIF, and WebP for phones that do not know it.
import base64, json, os, re, shutil, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
L, V = sys.argv[1], sys.argv[2]
ABC = np.array([c for c in range(35, 127) if c not in (39, 92)], 'u1') # 90 signs, no quote and no backslash
def digits(v): # one plane of digits after another, lowest first
    out = []
    while True:
        out.append(bytes(ABC[v % 90]).decode()); v = v // 90
        if not v.any(): return out
def column(v, plain=False): # → [how many, planes, step, first], text. Plain: small counts from 0, kept as they are.
    v = np.asarray(v, 'i8')
    if plain: t = digits(v); return [len(v), len(t)], ''.join(t)
    first = int(v[0]); step = int(np.gcd.reduce(v - first)) or 1; d = np.diff((v - first) // step, prepend=0); t = digits(np.where(d < 0, -2 * d - 1, 2 * d)); return [len(v), len(t), step, first], ''.join(t)
def read(n):
    s = open(L + n).read(); return s, {k: np.frombuffer(base64.b64decode(b), 'u1') for k, b in re.findall(r"""export const (\w+) = ['"]([A-Za-z0-9+/=]{200,})['"]""", s)}
def write(n, head, cols, more=''):
    open(V + n, 'w').write(f"// {head}\n{more}export const cols = {json.dumps([c for c, _ in cols], separators=(',', ':'))};\nexport const text = '{''.join(t for _, t in cols)}';\n")
for n, head in (('boat', 'The boat'), ('props', 'House and lanterns'), ('harbour', 'Cars, yard, camp, harbour, pier and lighthouse')):
    s, q = read(n + '-shape.js'); p = q['points'].reshape(-1, 16); f = q['faces'].copy().view('<u2').astype('i8')
    _, at = np.unique(f, return_index=True); order = f[np.sort(at)]; new = np.zeros(len(p), 'i8'); new[order] = np.arange(len(order)); g = new[f]; p = p[order] # points in the order the faces ask for them
    top = np.maximum.accumulate(np.concatenate([[-1], g[:-1]])) + 1; xyz = p[:, :6].copy().view('<i2'); uv = p[:, 8:12].copy().view('<u2'); nn = p[:, 12:15].copy().view('i1')
    cols = [column(top - g, True)] + [column(v) for v in (*xyz.T, p[:, 6], p[:, 7], *uv.T, *nn.T, p[:, 15])]
    write(n + '-shape.js', head + ', exported from the 3D set, packed by tools/valley/squeeze.py.', cols, ''.join(m + '\n' for m in re.findall(r'export const parts = .*', s)))
s, q = read('land.js'); rows = json.loads(re.search(r'rows = (\[[^\]]+\])', s)[1]); g = q['ground'].copy().view('<i2').reshape(len(rows), -1, 2); c = q['paint'].reshape(len(rows), -1, 2); k = q['plants'].reshape(-1, 10)
write('land.js', 'The banks of the river and what grows there, exported from the 3D set, packed by tools/valley/squeeze.py.', [column(a[:, :, i].T.reshape(-1)) for a in (g, c) for i in (0, 1)] + [column(v) for v in (*k[:, :6].copy().view('<i2').T, *k[:, 6:].T)],
    re.search(r'export const rows = .*\n', s)[0] + re.search(r'export const road = .*\n', s)[0])
FINE = {'sky': 62, 'mid': 55, 'plants': 45}; WEBP = {'harbour': 76, 'props': 84}
def pic(n):
    k, ext = os.path.splitext(n); kind = k.split('-')[0]; im = Image.open(L + n)
    if kind == 'still': return shutil.copy(L + n, V + n)
    if ext == '.png': im = im.convert('RGB'); im.save(V + k + '.webp', quality=WEBP[kind], method=6)
    else: shutil.copy(L + n, V + n)
    im.save(V + k + '.avif', quality=FINE.get(kind, 50), speed=3, max_threads=1)
with ThreadPoolExecutor(4) as ex: list(ex.map(pic, sorted(n for n in os.listdir(L) if n.endswith(('.webp', '.png')))))
print({n: os.path.getsize(V + n) // 1024 for n in sorted(os.listdir(V))})
