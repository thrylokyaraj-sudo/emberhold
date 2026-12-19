import bpy, bmesh, math, random, os, colorsys
from mathutils import Matrix, Vector, Euler, noise

bpy.ops.wm.read_factory_settings(use_empty=True)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'pieces.glb')
TOP, PI = 0.3, math.pi
M = {}

def mat(name, col, rough=0.8, metal=0.0, emit=0.0):
    m = bpy.data.materials.new(name)
    if m.node_tree is None:
        m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    h, sat, v = colorsys.rgb_to_hsv(*col)
    col = colorsys.hsv_to_rgb(h, min(1, sat * 1.3), min(1, v * 1.12))
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*col, 1)
        b.inputs['Emission Strength'].default_value = emit
    M[name] = m

for a in [
    ('Team', (0.8, 0.1, 0.1), 0.45), ('TeamDark', (0.4, 0.05, 0.05), 0.6), ('Cobble', (0.62, 0.56, 0.46), 0.9), ('Wood2', (0.42, 0.24, 0.1)), ('Crate', (0.55, 0.36, 0.16)), ('Plaster', (0.86, 0.76, 0.58)), ('Wood', (0.3, 0.16, 0.07)), ('Bark', (0.2, 0.11, 0.05), 0.95),
    ('Stone', (0.5, 0.48, 0.44), 0.85), ('Dark', (0.04, 0.03, 0.025)), ('Thatch', (0.62, 0.45, 0.16), 0.95),
    ('Leaf', (0.05, 0.2, 0.06)), ('Leaf2', (0.1, 0.32, 0.07)), ('Leaf3', (0.03, 0.14, 0.05)), ('LeafGold', (0.55, 0.32, 0.04)),
    ('Forest1', (0.07, 0.17, 0.04), 1), ('Forest2', (0.1, 0.22, 0.05), 1), ('Forest3', (0.16, 0.12, 0.05), 1),
    ('Meadow1', (0.2, 0.5, 0.08), 1), ('Meadow2', (0.28, 0.6, 0.1), 1), ('Meadow3', (0.36, 0.58, 0.12), 1),
    ('Field1', (0.34, 0.42, 0.1), 1), ('Field2', (0.42, 0.33, 0.12), 1), ('Dike', (0.3, 0.36, 0.1), 1), ('Mud', (0.25, 0.15, 0.06), 1),
    ('Water', (0.12, 0.42, 0.45), 0.08, 0.1), ('Shoot', (0.3, 0.75, 0.12), 0.8), ('GoldGrain', (0.85, 0.58, 0.12), 0.7),
    ('Rock1', (0.2, 0.2, 0.22), 0.9), ('Rock2', (0.3, 0.29, 0.3), 0.9), ('Rust', (0.4, 0.17, 0.06), 0.9),
    ('IronOre', (0.22, 0.25, 0.3), 0.3, 0.85), ('Ember', (1.0, 0.35, 0.05), 0.3, 0.0, 3.0), ('Snow', (0.92, 0.95, 1.0), 0.6),
    ('Sand', (0.72, 0.5, 0.28), 0.95), ('Clay', (0.55, 0.2, 0.09), 0.9), ('Quarry', (0.6, 0.52, 0.42), 0.9), ('CutStone', (0.78, 0.74, 0.66), 0.7),
    ('Ash1', (0.09, 0.07, 0.065), 1), ('Ash2', (0.16, 0.12, 0.1), 1), ('Lava', (1.0, 0.25, 0.03), 0.5, 0.0, 2.2), ('Char', (0.03, 0.025, 0.02), 0.9),
    ('Bone', (0.85, 0.8, 0.66), 0.6), ('Soil', (0.22, 0.13, 0.06), 1), ('Wool', (0.95, 0.93, 0.88), 1),
    ('FlowerW', (0.95, 0.95, 0.9)), ('FlowerY', (1.0, 0.75, 0.1)), ('FlowerP', (0.9, 0.3, 0.55)), ('Sail', (0.92, 0.85, 0.7), 0.9),
    ('Scale', (0.32, 0.03, 0.03), 0.35, 0.3), ('Belly', (0.75, 0.45, 0.2), 0.6), ('Wing', (0.16, 0.02, 0.03), 0.6),
    ('Eye', (1.0, 0.8, 0.1), 0.3, 0.0, 8.0), ('Horn', (0.85, 0.76, 0.55), 0.5)]:
    mat(*a)

def root(name, parent=None, loc=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.parent = parent
    e.location = loc
    return e

class B:
    def __init__(s):
        s.bm, s.mats = bmesh.new(), []
    def mi(s, m):
        if m not in s.mats:
            s.mats.append(m)
        return s.mats.index(m)
    def tag(s, verts, m):
        i = s.mi(m)
        for f in {f for v in verts for f in v.link_faces}:
            f.material_index = i
        return verts
    def mx(s, loc, rot, sc):
        return Matrix.LocRotScale(Vector(loc), rot if not isinstance(rot, tuple) else Euler(rot), Vector(sc))
    def cone(s, loc, r1, h, m, seg=8, r2=0.0, rot=(0, 0, 0), sc=(1, 1, 1)):
        return s.tag(bmesh.ops.create_cone(s.bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h, matrix=s.mx(loc, rot, sc))['verts'], m)
    def cyl(s, loc, r, h, m, seg=8, rot=(0, 0, 0), sc=(1, 1, 1)):
        return s.cone(loc, r, h, m, seg, r, rot, sc)
    def box(s, loc, size, m, rot=(0, 0, 0)):
        return s.tag(bmesh.ops.create_cube(s.bm, size=1.0, matrix=s.mx(loc, rot, size))['verts'], m)
    def ico(s, loc, r, m, sub=1, sc=(1, 1, 1), rot=(0, 0, 0), jit=0.0):
        v = bmesh.ops.create_icosphere(s.bm, subdivisions=sub, radius=r, matrix=s.mx(loc, rot, sc))['verts']
        for x in v:
            x.co += Vector([random.uniform(-jit, jit) for _ in range(3)])
        return s.tag(v, m)
    def ball(s, loc, r, m, sc=(1, 1, 1), u=8, v=6, rot=(0, 0, 0)):
        return s.tag(bmesh.ops.create_uvsphere(s.bm, u_segments=u, v_segments=v, radius=r, matrix=s.mx(loc, rot, sc))['verts'], m)
    def limb(s, a, b, r, m, seg=6, r2=None):
        a, b = Vector(a), Vector(b)
        d = b - a
        return s.cone(tuple((a + b) / 2), r, d.length, m, seg, r if r2 is None else r2, d.to_track_quat('Z', 'Y'))
    def gable(s, loc, w, d, h, m, rot=0.0):
        mt, x, y = s.mx(loc, (0, 0, rot), (1, 1, 1)), w / 2, d / 2
        vs = [s.bm.verts.new(mt @ Vector(p)) for p in [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, 0, h), (x, 0, h)]]
        fs = [s.bm.faces.new([vs[i] for i in f]) for f in [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4), (3, 2, 1, 0)]]
        bmesh.ops.recalc_face_normals(s.bm, faces=fs)
        return s.tag(vs, m)
    def tris(s, pts, faces, m):
        vs = [s.bm.verts.new(p) for p in pts]
        for f in faces:
            s.bm.faces.new([vs[i] for i in f])
        return s.tag(vs, m)
    def done(s, name, parent):
        me = bpy.data.meshes.new(name)
        s.bm.normal_update()
        s.bm.to_mesh(me)
        s.bm.free()
        for m in s.mats:
            me.materials.append(M[m])
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        o.parent = parent
        return o

def rot2(dx, dy, a):
    return dx * math.cos(a) - dy * math.sin(a), dx * math.sin(a) + dy * math.cos(a)

def hexd(x, y):
    return max(abs(x), abs(x * 0.5 + y * 0.866), abs(-x * 0.5 + y * 0.866)) / 0.866

def scatter(n, rmin, rmax, mind, avoid=()):
    pts = []
    for _ in range(6000):
        if len(pts) >= n:
            break
        x, y = random.uniform(-1, 1), random.uniform(-1, 1)
        if hexd(x, y) > rmax or math.hypot(x, y) < rmin:
            continue
        if any(math.hypot(x - a, y - b) < d for a, b, d in [(p[0], p[1], mind) for p in pts] + list(avoid)):
            continue
        pts.append((x, y))
    return pts

def ground(b, H, shade, N=12):
    s, c, sn, pts = 1 / N, math.cos(PI / 6), math.sin(PI / 6), {}
    for q in range(-N, N + 1):
        for r in range(-N, N + 1):
            if max(abs(q), abs(r), abs(q + r)) > N:
                continue
            x0, y0 = (q + r * 0.5) * s, r * 0.8660254 * s
            x, y = x0 * c - y0 * sn, x0 * sn + y0 * c
            pts[(q, r)] = b.bm.verts.new((x, y, H(x, y)))
    for (q, r) in list(pts):
        for tri in (((q, r), (q + 1, r), (q, r + 1)), ((q + 1, r), (q + 1, r + 1), (q, r + 1))):
            if all(t in pts for t in tri):
                f = b.bm.faces.new([pts[t] for t in tri])
                cx, cy, cz = [sum(pts[t].co[i] for t in tri) / 3 for i in range(3)]
                f.material_index = b.mi(shade(cx, cy, cz))
    bnd = sorted([v for k, v in pts.items() if max(abs(k[0]), abs(k[1]), abs(k[0] + k[1])) == N], key=lambda v: math.atan2(v.co.y, v.co.x))
    bot = [b.bm.verts.new((v.co.x, v.co.y, 0)) for v in bnd]
    for i in range(len(bnd)):
        j = (i + 1) % len(bnd)
        b.bm.faces.new([bot[i], bot[j], bnd[j], bnd[i]]).material_index = b.mi('Soil')

def heightfn(amp, freq, seed, clear=0.36, bias=0.0):
    def H(x, y):
        e = min(1, max(0, (1 - hexd(x, y)) / 0.2))
        c = min(1, max(0, (math.hypot(x, y) - clear) / 0.14))
        return TOP + amp * (noise.noise(Vector((x * freq, y * freq, seed))) + bias) * e * c
    return H

def pick(*opts):
    return random.choice(opts)

# ---------- decor ----------
def pine(b, x, y, z, h):
    b.cyl((x, y, z + 0.04 * h), 0.022 * h, 0.08 * h, 'Bark', 5)
    for k, (r, hh, zz) in enumerate([(0.13, 0.2, 0.15), (0.1, 0.17, 0.25), (0.065, 0.14, 0.34)]):
        b.cone((x, y, z + zz * h), r * h, hh * h, pick('Leaf', 'Leaf3') if k != 1 else 'Leaf', 7, rot=(0, 0, random.random()))

def oak(b, x, y, z, h):
    b.cone((x, y, z + 0.08 * h), 0.03 * h, 0.16 * h, 'Bark', 5, 0.018 * h)
    b.ico((x, y, z + 0.22 * h), 0.12 * h, pick('Leaf2', 'Leaf2', 'LeafGold'), 1, (1, 1, 0.85), jit=0.012 * h)

def bush(b, x, y, z, r=0.05):
    b.ico((x, y, z + r * 0.5), r, pick('Leaf2', 'Leaf'), 1, (1, 1, 0.7), jit=r * 0.12)

def sheep(b, x, y, z, a):
    b.ico((x, y, z + 0.075), 0.055, 'Wool', 1, (1.35, 1, 0.9), (0, 0, a), jit=0.006)
    hx, hy = rot2(0.075, 0, a)
    b.ball((x + hx, y + hy, z + 0.09), 0.028, 'Dark', (1.3, 0.9, 0.9), rot=(0, 0, a))
    for dx in (-0.035, 0.035):
        for dy in (-0.025, 0.025):
            lx, ly = rot2(dx, dy, a)
            b.cyl((x + lx, y + ly, z + 0.022), 0.009, 0.045, 'Dark', 4)

def boulder(b, x, y, z, r, m='Rock2'):
    b.ico((x, y, z + r * 0.3), r, m, 0, (1, 1, 0.7), (0, 0, random.random() * 6), jit=r * 0.25)

def hut(b, x, y, z, a, roof='Thatch'):
    b.box((x, y, z + 0.04), (0.12, 0.09, 0.08), 'Plaster', (0, 0, a))
    b.gable((x, y, z + 0.08), 0.15, 0.12, 0.07, roof, a)
    dx, dy = rot2(0, -0.046, a)
    b.box((x + dx, y + dy, z + 0.025), (0.025, 0.004, 0.05), 'Wood', (0, 0, a))

def tile_forest():
    H = heightfn(0.05, 3.0, 1.0)
    b = B()
    ground(b, H, lambda x, y, z: pick('Forest1', 'Forest1', 'Forest2', 'Forest3'))
    stump = (0.45, -0.3)
    for x, y in scatter(30, 0.4, 0.86, 0.1, [(stump[0], stump[1], 0.16)]):
        h = random.uniform(0.7, 1.25) * (1.15 if math.hypot(x, y) > 0.6 else 0.9)
        (pine if random.random() < 0.72 else oak)(b, x, y, H(x, y), h)
    for x, y in scatter(12, 0.36, 0.9, 0.05):
        bush(b, x, y, H(x, y), random.uniform(0.03, 0.05))
    x, y = stump
    z = H(x, y)
    b.cyl((x, y, z + 0.02), 0.04, 0.04, 'Bark', 7)
    b.box((x + 0.01, y, z + 0.07), (0.008, 0.008, 0.08), 'Wood', (0.3, 0, 0))
    b.box((x + 0.01, y + 0.012, z + 0.1), (0.035, 0.006, 0.02), 'Stone', (0.3, 0, 0))
    for i, (dx, dz) in enumerate([(-0.03, 0.018), (0.03, 0.018), (0, 0.048)]):
        b.cyl((x - 0.08 + dx * 0.3, y + 0.08 + dx, z + dz), 0.022, 0.2, 'Bark', 6, (PI / 2, 0, 0.5))
    return b

def tile_fields():
    b = B()
    H = lambda x, y: TOP
    ground(b, H, lambda x, y, z: pick('Mud', 'Field2'))
    mill, house = (-0.5, 0.42), (0.55, -0.35)
    avoid = [mill, house]
    for gx in range(-4, 5):
        for gy in range(-5, 6):
            cx, cy, w, h = gx * 0.235, gy * 0.18, 0.2, 0.145
            if any(hexd(cx + sx * w / 2, cy + sy * h / 2) > 0.95 for sx in (-1, 1) for sy in (-1, 1)):
                continue
            if math.hypot(cx, cy) < 0.43 or any(math.hypot(cx - a, cy - c) < 0.2 for a, c in avoid):
                continue
            zt = TOP + 0.012 + 0.01 * ((gy + 6) % 3)
            paddy = random.random() < 0.6
            b.box((cx, cy, (TOP + zt) / 2), (w + 0.03, h + 0.03, zt - TOP), 'Dike')
            b.box((cx, cy, zt + 0.002), (w, h, 0.008), 'Water' if paddy else 'Field1')
            for sx in (-1, 1):
                b.box((cx + sx * (w / 2 + 0.008), cy, zt + 0.006), (0.016, h + 0.03, 0.012), 'Dike')
                b.box((cx, cy + sx * (h / 2 + 0.008), zt + 0.006), (w + 0.03, 0.016, 0.012), 'Dike')
            for i in range(3):
                for j in range(5 if paddy else 6):
                    px, py = cx - w / 2 + (j + 0.5) * w / (5 if paddy else 6), cy - h / 2 + (i + 0.5) * h / 3
                    if paddy:
                        b.cone((px, py, zt + 0.03), 0.012, 0.05, 'Shoot', 3, rot=(0, 0, random.random()))
                    else:
                        b.cone((px, py, zt + 0.045), 0.014, 0.08, 'GoldGrain', 4, rot=(0, 0, random.random()))
    x, y = mill
    b.cone((x, y, TOP + 0.14), 0.075, 0.28, 'Plaster', 8, 0.05)
    b.cone((x, y, TOP + 0.32), 0.065, 0.09, 'Thatch', 8)
    hub = Vector((x + 0.06, y, TOP + 0.27))
    for k in range(4):
        a = k * PI / 2 + 0.4
        b.box(tuple(hub + Vector((0, -math.sin(a) * 0.1, math.cos(a) * 0.1))), (0.006, 0.035, 0.19), 'Sail', (a, 0, 0))
    b.cyl(tuple(hub), 0.015, 0.02, 'Wood', 6, (0, PI / 2, 0))
    hut(b, house[0], house[1], TOP, 0.6)
    for k in range(5):
        b.box((house[0] - 0.12 + k * 0.03, house[1] + 0.12, TOP + 0.03), (0.025, 0.025, 0.06), 'GoldGrain', (0, 0, k))
    return b

def tile_meadow():
    H = heightfn(0.09, 2.2, 3.0, bias=0.3)
    b = B()
    ground(b, H, lambda x, y, z: pick('Meadow1', 'Meadow2', 'Meadow3'))
    for k in range(14):
        a = math.radians(-60 + k * 8)
        x, y = 0.68 * math.cos(a), 0.68 * math.sin(a)
        b.cyl((x, y, H(x, y) + 0.035), 0.01, 0.07, 'Wood', 4)
        if k:
            px, py = 0.68 * math.cos(a - math.radians(8)), 0.68 * math.sin(a - math.radians(8))
            for zz in (0.03, 0.055):
                b.limb((px, py, H(px, py) + zz), (x, y, H(x, y) + zz), 0.006, 'Wood', 4)
    for x, y in scatter(8, 0.4, 0.8, 0.14):
        sheep(b, x, y, H(x, y), random.random() * 6.28)
    for x, y in scatter(40, 0.36, 0.92, 0.04):
        b.ico((x, y, H(x, y) + 0.012), 0.013, pick('FlowerW', 'FlowerY', 'FlowerP', 'FlowerW'), 0)
    for x, y in scatter(5, 0.5, 0.92, 0.15):
        bush(b, x, y, H(x, y), 0.06)
    oak(b, -0.55, 0.35, H(-0.55, 0.35), 1.3)
    hut(b, -0.35, -0.55, H(-0.35, -0.55), 2.2)
    return b

def tile_mines():
    H = heightfn(0.07, 4.0, 4.0, bias=0.2)
    b = B()
    ground(b, H, lambda x, y, z: pick('Rock1', 'Rock2', 'Rock1', 'Rust'))
    peaks = [(0, 0.62, 0.3, 2.1), (-0.56, -0.32, 0.27, 1.8), (0.56, -0.32, 0.25, 1.6), (-0.6, 0.32, 0.18, 1.4), (0.6, 0.3, 0.16, 1.3)]
    for x, y, r, k in peaks:
        b.ico((x, y, TOP), r, pick('Rock2', 'Rock1'), 1, (1, 1, k), (0, 0, random.random()), jit=r * 0.18)
        b.ico((x, y, TOP + r * k * 0.82), r * 0.38, 'Snow', 1, (1, 1, 0.8), jit=0.01)
    for x, y in scatter(7, 0.4, 0.9, 0.16, [(p[0], p[1], p[2] + 0.06) for p in peaks]):
        z = H(x, y)
        for _ in range(random.randint(3, 5)):
            b.ico((x + random.uniform(-0.05, 0.05), y + random.uniform(-0.05, 0.05), z + 0.02), random.uniform(0.025, 0.045), 'IronOre', 0, rot=tuple(random.random() * 3 for _ in range(3)), jit=0.008)
        for _ in range(2):
            b.cone((x + random.uniform(-0.04, 0.04), y + random.uniform(-0.04, 0.04), z + 0.04), 0.014, 0.09, 'Ember', 5, rot=(random.uniform(-0.4, 0.4), random.uniform(-0.4, 0.4), 0))
    ex, ey = 0.0, 0.42
    for sx in (-1, 1):
        b.box((ex + sx * 0.06, ey, TOP + 0.07), (0.022, 0.022, 0.14), 'Wood')
    b.box((ex, ey, TOP + 0.145), (0.16, 0.03, 0.025), 'Wood')
    b.box((ex, ey + 0.02, TOP + 0.06), (0.1, 0.02, 0.12), 'Dark')
    for k in range(7):
        b.box((ex, ey - 0.04 - k * 0.035, TOP + 0.004), (0.08, 0.016, 0.008), 'Wood')
    for sx in (-1, 1):
        b.box((ex + sx * 0.025, ey - 0.14, TOP + 0.011), (0.006, 0.24, 0.008), 'Stone')
    b.box((ex, ey - 0.12, TOP + 0.045), (0.07, 0.1, 0.05), 'Wood')
    b.ico((ex, ey - 0.12, TOP + 0.075), 0.035, 'IronOre', 0, (1, 1.2, 0.6), jit=0.006)
    return b

def tile_quarry():
    H = heightfn(0.03, 3.0, 5.0)
    b = B()
    ground(b, H, lambda x, y, z: pick('Sand', 'Quarry', 'Sand', 'Clay'))
    for deg in range(15, 175, 13):
        a = math.radians(deg)
        for r, hh, m in [(0.76, 0.34, 'Quarry'), (0.6, 0.18, 'Clay'), (0.47, 0.07, 'Quarry')]:
            x, y = r * math.cos(a), r * math.sin(a)
            if hexd(x, y) > 0.97:
                continue
            h = hh * random.uniform(0.75, 1.2)
            b.box((x, y, TOP + h / 2), (0.16, 0.13, h), m, (0, 0, a + random.uniform(-0.1, 0.1)))
    for cx, cy in [(-0.5, -0.35), (0.15, -0.6), (0.55, -0.15)]:
        for k in range(random.randint(2, 4)):
            b.box((cx + (k % 2) * 0.09, cy, TOP + 0.03 + (k // 2) * 0.06), (0.08, 0.06, 0.055), pick('CutStone', 'Clay'), (0, 0, random.uniform(-0.15, 0.15)))
    x, y = -0.3, -0.62
    b.cyl((x, y, TOP + 0.17), 0.016, 0.34, 'Wood', 6)
    b.limb((x, y, TOP + 0.32), (x + 0.3, y + 0.25, TOP + 0.36), 0.012, 'Wood', 5)
    b.limb((x + 0.27, y + 0.22, TOP + 0.35), (x + 0.27, y + 0.22, TOP + 0.15), 0.003, 'Dark', 4)
    b.box((x + 0.27, y + 0.22, TOP + 0.12), (0.07, 0.05, 0.05), 'CutStone')
    for xx, yy in scatter(14, 0.38, 0.92, 0.07):
        boulder(b, xx, yy, H(xx, yy), random.uniform(0.015, 0.035), pick('Quarry', 'CutStone'))
    return b

def tile_waste():
    H = heightfn(0.06, 3.5, 6.0, clear=0.0)
    b = B()
    ground(b, lambda x, y: H(x, y) - (0.012 if noise.noise(Vector((x * 5, y * 5, 9.0))) < -0.45 else 0),
           lambda x, y, z: 'Lava' if noise.noise(Vector((x * 5, y * 5, 9.0))) < -0.45 and hexd(x, y) < 0.9 else pick('Ash1', 'Ash2', 'Ash1'))
    for x, y in scatter(5, 0.45, 0.85, 0.25):
        z = H(x, y)
        b.cone((x, y, z + 0.12), 0.028, 0.24, 'Char', 5, 0.008)
        for k in range(3):
            a = random.random() * 6.28
            b.limb((x, y, z + 0.1 + k * 0.04), (x + math.cos(a) * 0.09, y + math.sin(a) * 0.09, z + 0.17 + k * 0.04), 0.008, 'Char', 4, 0.002)
    sx, sy = -0.35, 0.15
    for i in range(5):
        x = sx + i * 0.09
        pts = [(x, sy + 0.16 * math.cos(t), TOP + 0.15 * math.sin(t) * (1 - i * 0.12)) for t in [k * PI / 6 for k in range(7)]]
        for p, q in zip(pts, pts[1:]):
            b.limb(p, q, 0.012, 'Bone', 4)
    b.limb((sx - 0.05, sy, TOP + 0.01), (sx + 0.5, sy, TOP + 0.01), 0.018, 'Bone', 5)
    b.ball((sx + 0.6, sy - 0.05, TOP + 0.05), 0.08, 'Bone', (1.4, 1, 0.8), rot=(0, 0, -0.4))
    for k in (-1, 1):
        b.ball((sx + 0.66, sy - 0.05 + k * 0.035, TOP + 0.08), 0.017, 'Dark')
        b.limb((sx + 0.56, sy - 0.05 + k * 0.05, TOP + 0.08), (sx + 0.48, sy - 0.05 + k * 0.12, TOP + 0.2), 0.02, 'Horn', 5, 0.002)
    for x, y in scatter(10, 0.3, 0.92, 0.1, [(sx + 0.2, sy, 0.35)]):
        boulder(b, x, y, H(x, y), random.uniform(0.02, 0.05), 'Rock1')
    return b

TILES = {'timber': tile_forest, 'grain': tile_fields, 'wool': tile_meadow, 'iron': tile_mines, 'stone': tile_quarry, 'waste': tile_waste}
for i, (name, fn) in enumerate(TILES.items()):
    random.seed(100 + i)
    fn().done('TileMesh_' + name, root('Tile_' + name))

# ---------- pieces ----------
b = B()
b.box((0, 0, 0.05), (0.16, 0.11, 0.1), 'Plaster')
b.gable((0, 0, 0.1), 0.19, 0.15, 0.08, 'Team')
b.box((-0.03, -0.056, 0.028), (0.032, 0.004, 0.056), 'Wood')
b.box((0.04, -0.056, 0.06), (0.024, 0.004, 0.024), 'Dark')
b.box((0.06, 0.07, 0.033), (0.08, 0.07, 0.066), 'Plaster')
b.gable((0.06, 0.07, 0.066), 0.1, 0.09, 0.05, 'Team', PI / 2)
b.box((-0.05, 0.03, 0.16), (0.022, 0.022, 0.06), 'Stone')
b.done('VillageMesh', root('Village'))

b = B()
b.box((0, 0, 0.06), (0.28, 0.28, 0.12), 'Stone')
for k in range(-3, 4):
    for side in range(4):
        x, y = rot2(k * 0.04, 0.13, side * PI / 2)
        b.box((x, y, 0.135), (0.022, 0.022, 0.03), 'Stone')
for x in (-1, 1):
    for y in (-1, 1):
        b.cyl((x * 0.14, y * 0.14, 0.12), 0.05, 0.24, 'Stone', 8)
        b.cone((x * 0.14, y * 0.14, 0.29), 0.065, 0.11, 'Team', 8)
b.box((0, 0, 0.19), (0.13, 0.13, 0.26), 'Plaster')
b.cone((0, 0, 0.38), 0.11, 0.13, 'Team', 4, rot=(0, 0, PI / 4))
b.cyl((0, 0, 0.5), 0.005, 0.12, 'Wood', 4)
b.box((0.03, 0, 0.535), (0.05, 0.004, 0.03), 'Team')
b.box((0, -0.141, 0.045), (0.07, 0.01, 0.09), 'Wood')
b.done('CastleMesh', root('Castle'))

random.seed(3)
b = B()
b.box((0, 0, 0.025), (0.76, 0.17, 0.05), 'TeamDark')
for sy in (-1, 1):
    b.box((0, sy * 0.075, 0.062), (0.74, 0.025, 0.03), 'Team')
for i in range(10):
    for j in range(3):
        x = -0.33 + i * 0.074 + (j % 2) * 0.037
        if abs(x) < 0.355:
            b.box((x, -0.04 + j * 0.04, 0.056), (0.064, 0.034, 0.022), 'Team', (0, 0, random.uniform(-0.15, 0.15)))
for x in (-0.36, 0.36):
    for sy in (-1, 1):
        b.cyl((x, sy * 0.075, 0.09), 0.014, 0.08, 'Wood', 6)
        b.cone((x, sy * 0.075, 0.14), 0.02, 0.03, 'Team', 6)
b.done('RoadMesh', root('Road'))

b = B()
for i in range(11):
    b.box((0.05 + i * 0.1, 0, 0.07), (0.088, 0.36, 0.022), pick('Wood', 'Wood2'), (0, 0, random.uniform(-0.04, 0.04)))
for sy in (-1, 1):
    b.box((0.55, sy * 0.15, 0.045), (1.1, 0.035, 0.03), 'Wood')
    for x in (0.05, 0.4, 0.75, 1.05):
        b.cyl((x, sy * 0.18, -0.05), 0.026, 0.28, 'Bark', 7)
    b.cyl((1.0, sy * 0.13, 0.11), 0.028, 0.06, 'Dark', 8)
    b.box((0.55, sy * 0.18, 0.15), (1.0, 0.015, 0.015), 'Wood')
for x in (0.1, 0.4, 0.75, 1.05):
    for sy in (-1, 1):
        b.cyl((x, sy * 0.18, 0.11), 0.012, 0.1, 'Wood', 5)
b.box((0.22, 0.08, 0.125), (0.09, 0.09, 0.09), 'Crate', (0, 0, 0.2))
b.box((0.3, 0.1, 0.11), (0.07, 0.07, 0.06), 'Crate', (0, 0, -0.3))
b.cyl((0.3, -0.08, 0.12), 0.04, 0.08, 'Wood2', 10)
b.cyl((0.92, -0.13, 0.24), 0.01, 0.3, 'Wood', 5)
b.box((0.92, -0.13, 0.4), (0.04, 0.04, 0.05), 'Ember')
b.cone((0.92, -0.13, 0.44), 0.035, 0.03, 'Dark', 4)
b.done('DockMesh', root('Dock'))

dr = root('Dragon')
b = B()
b.ball((0, 0, 0), 0.17, 'Scale', (1.45, 0.8, 0.75), 10, 8)
b.ball((0.03, 0, -0.05), 0.13, 'Belly', (1.3, 0.7, 0.5), 8, 6)
for x, z, r in [(0.2, 0.05, 0.075), (0.29, 0.1, 0.065), (0.37, 0.14, 0.058)]:
    b.ball((x, 0, z), r, 'Scale')
b.ball((0.46, 0, 0.16), 0.075, 'Scale', (1.4, 0.85, 0.75))
b.box((0.56, 0, 0.145), (0.12, 0.07, 0.05), 'Scale', (0, 0.15, 0))
b.box((0.54, 0, 0.11), (0.1, 0.055, 0.022), 'Belly', (0, -0.15, 0))
for y in (-1, 1):
    b.ball((0.5, y * 0.045, 0.19), 0.016, 'Eye')
    b.cone((0.4, y * 0.04, 0.24), 0.02, 0.13, 'Horn', 5, rot=(-y * 0.3, -1.0, 0))
    b.ball((-0.12, y * 0.1, -0.07), 0.05, 'Scale', (1.4, 0.8, 0.8))
    b.cone((-0.2, y * 0.1, -0.09), 0.025, 0.08, 'Horn', 4, rot=(0, -PI / 2, 0))
    b.ball((0.14, y * 0.08, -0.08), 0.035, 'Scale')
for i, (x, z) in enumerate([(0.33, 0.19), (0.24, 0.15), (0.12, 0.12), (0.0, 0.13), (-0.12, 0.12), (-0.25, 0.07), (-0.4, 0.04), (-0.55, 0.03)]):
    b.cone((x, 0, z + 0.02), 0.022 - i * 0.002, 0.07 - i * 0.004, 'Horn', 4, rot=(0, -0.6, 0))
tail = [(-0.25, 0, -0.0, 0.09), (-0.38, 0, -0.02, 0.07), (-0.5, 0.02, -0.03, 0.055), (-0.61, 0.05, -0.02, 0.042), (-0.7, 0.08, 0.0, 0.03)]
for x, y, z, r in tail:
    b.ball((x, y, z), r, 'Scale', (1.4, 1, 1))
b.cone((-0.77, 0.1, 0.0), 0.06, 0.1, 'Wing', 3, rot=(0, -PI / 2, 0), sc=(0.3, 1, 1))
b.done('DragonBody', dr)
for name, sy in (('WingL', 1), ('WingR', -1)):
    piv = root(name, dr, (0.04, sy * 0.09, 0.08))
    b = B()
    S, E = (0, 0, 0), (0.02, sy * 0.3, 0.1)
    tips = [(-0.05, sy * 0.66, 0.14), (-0.26, sy * 0.58, 0.06), (-0.4, sy * 0.4, 0.0), (-0.3, sy * 0.08, -0.02)]
    b.limb(S, E, 0.016, 'Scale', 5, 0.012)
    for t in tips[:3]:
        b.limb(E, t, 0.009, 'Scale', 4, 0.003)
    b.cone(tips[0], 0.012, 0.05, 'Horn', 4, rot=(0, -1.2, 0))
    b.tris([S, E] + tips, [(0, 1, 2), (1, 2, 3), (1, 3, 4), (0, 1, 4), (0, 4, 5)], 'Wing')
    b.done(name + 'Mesh', piv)

random.seed(7)
for name, fn in [('Tree', lambda b: pine(b, 0, 0, 0, 1)), ('Sheep', lambda b: sheep(b, 0, 0, 0, 0)),
                 ('Peak', lambda b: (b.ico((0, 0, 0), 0.25, 'Rock2', 1, (1, 1, 1.7), jit=0.04), b.ico((0, 0, 0.35), 0.1, 'Snow', 1))),
                 ('Wheat', lambda b: [b.cone((math.cos(k) * 0.04, math.sin(k) * 0.04, 0.05), 0.015, 0.1, 'GoldGrain', 4) for k in range(7)]),
                 ('Bricks', lambda b: [b.box((-0.07 + (k % 2) * 0.14, 0, 0.04 + (k // 2) * 0.08), (0.13, 0.09, 0.075), 'Clay') for k in range(3)]),
                 ('Crystal', lambda b: [b.cone((math.cos(k * 2) * 0.04, math.sin(k * 2) * 0.04, 0.08), 0.03, 0.16, 'Ember', 5, rot=(0.3 * math.cos(k * 2), 0.3 * math.sin(k * 2), 0)) for k in range(3)]),
                 ('Bones', lambda b: [b.limb((-0.15, 0, 0.01), (0.15, 0, 0.01), 0.02, 'Bone'), b.ball((0.2, 0, 0.05), 0.07, 'Bone', (1.3, 1, 0.9))])]:
    b = B()
    fn(b)
    b.done(name + 'Mesh', root(name))

b = B()
b.box((0, 0, 0.05), (0.32, 0.13, 0.08), 'Wood')
b.cone((0.2, 0, 0.05), 0.092, 0.12, 'Wood', 4, rot=(PI / 4, PI / 2, 0), sc=(0.9, 1, 1))
b.box((-0.14, 0, 0.12), (0.08, 0.12, 0.07), 'Wood')
b.box((0, 0, 0.092), (0.3, 0.11, 0.004), 'Plaster')
for x, h in ((0.05, 0.42), (-0.07, 0.32)):
    b.cyl((x, 0, h / 2 + 0.05), 0.009, h, 'Wood', 5)
    b.box((x + 0.01, 0, 0.1 + h * 0.5), (0.012, 0.2, h * 0.55), 'Sail', (0, 0, 0.1))
b.box((0.05, 0.03, 0.48), (0.004, 0.06, 0.03), 'Team')
b.done('ShipMesh', root('Ship'))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB')
print('EXPORTED', OUT)
