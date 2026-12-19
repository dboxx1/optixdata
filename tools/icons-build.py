# Makes each directory's favicons from its Optix product's mark (the Optix iris: four wedges, the two notches in the
# industry colour). Run once when a brand colour changes: python3 tools/icons-build.py. Writes engine/brand/<optix>.ico/-180.png/-512.png.
# Same geometry and colours as optix-group src/lib/brand-assets.ts and src/lib/products.ts.
from PIL import Image, ImageDraw
import os
OUT = os.path.join(os.path.dirname(__file__), '..', 'engine', 'brand')
INK = (10, 10, 10, 255)
TR = [(186.0,14.0),(110.9,14.0),(89.9,71.6),(186.0,106.6)]
BL = [(14.0,186.0),(89.1,186.0),(110.1,128.4),(14.0,93.4)]
BODY = [[(186.0,186.0),(186.0,110.9),(128.4,89.9),(93.4,186.0)], [(14.0,14.0),(14.0,89.1),(71.6,110.1),(106.6,14.0)]]
BRANDS = {'CareOptix':['#2563EB'], 'FleetOptix':['#0437F2','#ff0000'], 'BuildOptix':['#ff0000'], 'WasteOptix':['#00c200'], 'AgencyOptix':['#a855f7'],
          'CleanOptix':['#06b6d4'], 'FacilityOptix':['#b45309'], 'FireOptix':['#ea580c'], 'PropertyOptix':['#0d9488'], 'SecureOptix':['#1e3a8a'], 'ScaffoldOptix':['#ff5c00']}
def hexa(h): h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4)) + (255,)
def mark(size, accents, ground=None, pad=0.0):
    S = size * 8; im = Image.new('RGBA', (S, S), ground or (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    inner = S * (1 - 2 * pad); off = S * pad
    P = lambda pts: [(off + (x - 14) / 172 * inner, off + (y - 14) / 172 * inner) for x, y in pts]
    for b in BODY: d.polygon(P(b), fill=INK)
    d.polygon(P(TR), fill=hexa(accents[0])); d.polygon(P(BL), fill=hexa(accents[-1]))
    return im.resize((size, size), Image.LANCZOS)
os.makedirs(OUT, exist_ok=True)
for name, acc in BRANDS.items():
    slug = name.lower()
    ico = mark(256, acc)  # transparent, like optix-group's favicon.ico
    ico.save(os.path.join(OUT, slug + '.ico'), sizes=[(16, 16), (32, 32), (48, 48)])
    mark(180, acc, ground=(255, 255, 255, 255), pad=.14).convert('RGB').save(os.path.join(OUT, slug + '-180.png'))
    mark(512, acc, ground=(255, 255, 255, 255), pad=.14).convert('RGB').save(os.path.join(OUT, slug + '-512.png'))
print('wrote', len(BRANDS) * 3, 'files to', os.path.normpath(OUT))
