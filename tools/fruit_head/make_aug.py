import json, os, random, glob, math
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
SUP = ['apple','banana','orange','mango','grape','strawberry','pineapple','watermelon','pomegranate','guava','papaya','avocado']
CLASSES = SUP + ['other']; CI = {c: i for i, c in enumerate(CLASSES)}
M = json.load(open('/tmp/f360_map.json'))
rng = random.Random(1234); S = 224

def rand_bg(r):
    mode = r.choice([0, 1, 2, 3, 4, 4])
    col = lambda: tuple(r.randint(10, 250) for _ in range(3))
    if mode == 0: return Image.new('RGB', (S, S), col())
    if mode == 1:
        a, b = np.array(col(), float), np.array(col(), float); t = np.linspace(0, 1, S)[:, None, None]
        arr = a * (1 - t) + b * t; arr = np.repeat(arr, S, 1) if r.random() < .5 else np.repeat(arr.transpose(1, 0, 2), S, 0)
        return Image.fromarray(np.clip(arr, 0, 255).astype('uint8')).resize((S, S))
    if mode == 2:
        n = r.choice([4, 6, 10]); arr = np.array([[col() for _ in range(n)] for _ in range(n)], dtype='uint8')
        return Image.fromarray(arr).resize((S, S), Image.BICUBIC).filter(ImageFilter.GaussianBlur(r.uniform(1, 6)))
    if mode == 3:
        base = np.array(col(), float); rows = np.random.default_rng(r.randint(0, 10**6)).normal(0, 18, (S, 1, 1)); arr = base + rows + np.random.default_rng(r.randint(0, 10**6)).normal(0, 6, (S, S, 3))
        return Image.fromarray(np.clip(arr, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.8))
    v = r.randint(225, 255); yy, xx = np.mgrid[0:S, 0:S]; d = np.sqrt((yy - S / 2) ** 2 + (xx - S / 2) ** 2) / (S * .75)
    return Image.fromarray(np.clip(np.stack([v - 25 * d * r.random()] * 3, -1), 0, 255).astype('uint8'))

def decay(obj, mask, r):
    a = np.asarray(obj, float); g = a.mean(2, keepdims=True); s = r.uniform(.4, .9)
    a = (g + (a - g) * s) * np.array([.9, .75, .6]) * r.uniform(.55, .95)
    h, w = a.shape[:2]; blot = Image.new('L', (w, h), 0); d = ImageDraw.Draw(blot)
    for _ in range(r.randint(3, 9)):
        cx, cy, rad = r.randint(0, w), r.randint(0, h), r.randint(max(2, w // 14), max(3, w // 4)); d.ellipse([cx - rad, cy - rad * r.uniform(.5, 1), cx + rad, cy + rad * r.uniform(.5, 1)], fill=r.randint(120, 230))
    blot = np.asarray(blot.filter(ImageFilter.GaussianBlur(max(1, w // 25))), float)[..., None] / 255
    a = a * (1 - .8 * blot) + np.array([38, 28, 20]) * .8 * blot
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))

def jitter(im, r):
    a = np.asarray(im, float) / 255
    a = np.power(np.clip(a, 0, 1), r.uniform(.7, 1.5)) * r.uniform(.55, 1.4)
    m = a.mean(); a = (a - m) * r.uniform(.7, 1.3) + m; g = a.mean(2, keepdims=True); a = g + (a - g) * r.uniform(.7, 1.3)
    a = a * np.array([r.uniform(.88, 1.12) for _ in range(3)])
    if r.random() < .25:
        ramp = np.linspace(0, 1, S) * r.uniform(0, .5); a = a * (1 - (ramp[None, :, None] if r.random() < .5 else ramp[:, None, None]))
    a += np.random.default_rng(r.randint(0, 10**6)).normal(0, .012, a.shape)
    out = Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))
    return out.filter(ImageFilter.GaussianBlur(r.uniform(.4, 1.2))) if r.random() < .2 else out

def plain(path): return Image.open(path).convert('RGB').resize((S, S), Image.BICUBIC)

def composite(path, r, with_decay=False):
    im = Image.open(path).convert('RGB'); a = np.asarray(im)
    mask = Image.fromarray((((255 - a.min(2)) > 22) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.8))
    bb = mask.getbbox()
    if not bb: return plain(path)
    o, m = im.crop(bb), mask.crop(bb); k = (S * r.uniform(.45, .95)) / max(o.size)
    sz = (max(1, int(o.width * k)), max(1, int(o.height * k))); o, m = o.resize(sz, Image.BICUBIC), m.resize(sz, Image.BICUBIC)
    ang = r.uniform(-30, 30); o = o.rotate(ang, expand=True, resample=Image.BICUBIC); m = m.rotate(ang, expand=True, resample=Image.BICUBIC)
    if r.random() < .5: o, m = o.transpose(Image.FLIP_LEFT_RIGHT), m.transpose(Image.FLIP_LEFT_RIGHT)
    if with_decay: o = decay(o, m, r)
    bg = rand_bg(r); bg.paste(o, (r.randint(0, max(0, S - o.width)), r.randint(0, max(0, S - o.height))), m); return bg

def label_of(path):
    folder = path.split('/')[-2]; return CI[M[folder]] if M.get(folder) else CI['other'], folder

items = []   # (split, image PIL maker, label, meta)
tr = sorted(glob.glob('/home/claude/f360img/Training/*/*.jpg')); te = sorted(glob.glob('/home/claude/f360img/Test/*/*.jpg'))
for p in tr:
    y, f = label_of(p)
    items.append(('train', lambda p=p, r=rng: jitter(plain(p), r), y, f))
    dec = rng.random() < .35
    items.append(('train', lambda p=p, r=rng, d=dec: jitter(composite(p, r, d), r), y, f))
for p in te:
    y, f = label_of(p)
    items.append(('test', lambda p=p: plain(p), y, f))
    items.append(('testcomp', lambda p=p, r=random.Random(hash(p) & 0xffff): jitter(composite(p, r, False), r), y, f))
REAL = {0:'apple',1:'apple',2:'avocado',3:'banana',4:'other',5:'other',6:'other',7:'other',8:'other',9:'other',10:'other',11:'other',12:'other',13:'other',14:'mango',15:'mango',16:'orange',17:'other',18:'pineapple',19:'other',20:'watermelon',21:'watermelon',22:None,23:'other',24:'other',25:'other',26:'other',27:'pineapple',28:None,29:'pineapple',30:'banana',31:'banana',32:'watermelon',33:'watermelon',34:'other',35:'apple',36:'apple',37:'apple',38:'apple',39:'apple',40:'orange',41:'other',42:'orange',43:'other',44:'other',45:'other',46:'avocado',47:'avocado',48:'avocado',49:'avocado',50:'avocado',51:'avocado',52:'banana',53:'banana',54:'banana',55:'banana',56:'other',57:'watermelon',58:'other',59:'other',60:'other',61:'strawberry',62:'watermelon',63:'other',64:'apple',65:None,66:'other',67:'avocado',68:'other'}
idx = [l.split(',') for l in open('/home/claude/t/montage_index.txt').read().split('\n')]
for i, c, f in idx:
    lab = REAL[int(i)]
    if lab: items.append(('real', lambda c=c, f=f: Image.open(f'/home/claude/t/dataset/{c}/{f}').convert('RGB').resize((S, S), Image.BILINEAR), CI[lab], f'{c}/{f}'))
order = list(range(len(items)))
SH = 400; meta = []
os.makedirs('shards', exist_ok=True)
for s0 in range(0, len(items), SH):
    chunk = items[s0:s0 + SH]; arr = np.stack([np.asarray(mk(), dtype=np.uint8) for _, mk, _, _ in chunk]); arr.tofile(f'shards/s{s0 // SH:04d}.raw')
    meta.append({'shard': s0 // SH, 'rows': [{'split': sp, 'y': y, 'meta': f} for sp, _, y, f in chunk]})
    json.dump({'classes': CLASSES, 'shards': meta}, open('shards/meta.json', 'w')); print('shard', s0 // SH, '/', math.ceil(len(items) / SH), flush=True)
open('shards/DONE', 'w').write('1')
