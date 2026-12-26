"""Builds the web assets from the original store images.
usage: python3 make_assets.py <folder with the original images> <output img folder>
Per painting: art crop, thumb, line drawing (alpha PNG), motion map (R depth, G/B flow x/y), palette."""
import sys, json, cv2, numpy as np
src, out = sys.argv[1], sys.argv[2]
P = lambda pts: np.array(pts, np.int32)

def grad(h, w, y0, y1, a, b):
    y = np.clip((np.arange(h) - y0) / (y1 - y0), 0, 1)
    return np.repeat((a + (b - a) * y)[:, None], w, 1).astype(np.float32)

def poly(m, pts, v): cv2.fillPoly(m, [P(pts)], float(v))
def ell(m, c, r, v): cv2.ellipse(m, c, r, 0, 0, 360, float(v), -1)

def canyon(h, w):
    d = grad(h, w, 600, 1283, .3, 1.); d[:600] = .06
    poly(d, [(29,177),(300,177),(345,290),(500,320),(560,480),(700,590),(540,690),(380,640),(29,760)], .42)
    poly(d, [(973,210),(850,280),(800,470),(700,630),(540,690),(680,790),(973,850)], .46)
    ell(d, (430,770), (275,140), .72)
    f = np.zeros((h, w, 2), np.float32); s = np.zeros((h, w), np.float32)
    poly(s, [(350,177),(973,177),(900,250),(820,370),(600,455),(530,390),(470,290),(370,250)], 1)
    f[..., 0] += s
    s2 = np.zeros((h, w), np.float32); poly(s2, [(29,960),(29,1283),(973,1283),(973,1000),(700,930),(300,910)], 1)
    f[..., 0] -= s2 * .9; f[..., 1] -= s2 * .5
    return d, f, None

def flt(h, w):
    d = grad(h, w, 1130, 1539, .4, 1.); d[:1130] = .06
    poly(d, [(340,1130),(600,880),(940,1130)], .24)
    for c, r, v in [((405,510),(155,245),.5), ((150,830),(98,150),.58), ((692,745),(70,115),.38),
                    ((857,980),(52,85),.3), ((960,650),(270,500),.82)]: ell(d, c, r, v)
    s = np.zeros((h, w), np.float32); s[190:900] = 1
    for c, r in [((405,510),(205,300)), ((150,830),(150,200)), ((692,745),(115,160)), ((857,980),(90,130)), ((960,650),(320,560))]: ell(s, c, r, 0)
    river = np.zeros((h, w), np.float32); poly(river, [(610,1360),(745,1415),(560,1480),(500,1539),(345,1539),(400,1480),(600,1420)], 1)
    f = np.zeros((h, w, 2), np.float32); f[..., 0] = s - river * .8; f[..., 1] = river * .55
    return d, f, None

def tempest(h, w):
    d = grad(h, w, 1040, 1514, .3, .85); d[:1040] = .06
    poly(d, [(36,560),(330,720),(500,860),(560,1040),(36,1040)], .16)
    poly(d, [(740,400),(930,400),(930,900),(1045,960),(1085,1030),(1130,1180),(960,1300),(680,1220),(640,1100),(650,1020),(725,1020)], .52)
    poly(d, [(36,1180),(150,1210),(320,1390),(400,1514),(36,1514)], .98)
    poly(d, [(500,1514),(640,1410),(850,1380),(950,1310),(1142,1175),(1142,1514)], .95)
    s = np.zeros((h, w), np.float32)
    poly(s, [(36,430),(330,720),(500,860),(700,850),(700,985),(560,1010),(36,1000)], .9)
    poly(s, [(960,870),(960,720),(1142,570),(1142,960),(1060,950)], .8)
    sea = np.zeros((h, w), np.float32)
    poly(sea, [(36,1060),(400,1070),(400,1160),(660,1200),(800,1290),(930,1310),(900,1370),(640,1400),(520,1460),(420,1420),(240,1290),(36,1160)], 1)
    ell(sea, (205,1010), (75,110), 0)
    f = np.zeros((h, w, 2), np.float32); f[..., 0] = s - sea
    return d, f, None

JOBS = [('canyon', 'canyoncruiseprintpreview.jpg', (30,178,972,1282), canyon),
        ('float', 'floatprintpreview.jpg', (38,192,1140,1537), flt),
        ('tempest', 'gathering_tempest_print_preview.jpg', (38,211,1140,1512), tempest)]
info = {}
for name, fn, (x0, y0, x1, y1), maps in JOBS:
    im = cv2.imread(f'{src}/{fn}'); H, W = im.shape[:2]
    art = im[y0:y1, x0:x1]; h, w = art.shape[:2]
    cv2.imwrite(f'{out}/{name}.jpg', art, [cv2.IMWRITE_JPEG_QUALITY, 90])
    cv2.imwrite(f'{out}/{name}-s.jpg', cv2.resize(art, (300, round(300 * h / w)), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 84])
    # Line drawing: flatten the gouache into regions, then trace where regions meet
    flat = art.copy()
    for _ in range(3): flat = cv2.bilateralFilter(flat, 9, 40, 9)
    flat = cv2.pyrMeanShiftFiltering(flat, 9, 22)
    up = cv2.resize(flat, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC); up = cv2.GaussianBlur(up, (0, 0), 2.2)
    lab = cv2.cvtColor(up, cv2.COLOR_BGR2LAB)
    e = np.zeros(lab.shape[:2], np.uint8)
    for c, (lo, hi) in enumerate([(22, 58), (14, 36), (14, 36)]): e |= cv2.Canny(lab[..., c], lo, hi)
    e = cv2.morphologyEx(e, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, lb, st, _ = cv2.connectedComponentsWithStats(e, connectivity=8)
    keep = np.isin(lb, np.where(st[:, 4] > 90)[0][1:]).astype(np.uint8) * 255
    line = cv2.resize(cv2.GaussianBlur(cv2.dilate(keep, np.ones((2, 2), np.uint8)), (0, 0), .8), (w, h), interpolation=cv2.INTER_AREA)
    rgba = np.zeros((h, w, 4), np.uint8); rgba[..., :3] = (0x45, 0x35, 0x3d); rgba[..., 3] = np.clip(line.astype(np.float32) * 1.25, 0, 255)
    cv2.imwrite(f'{out}/{name}-line.png', rgba, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    d, f, _ = maps(H, W)
    d = cv2.GaussianBlur(d, (0, 0), 16)[y0:y1, x0:x1]; f = cv2.GaussianBlur(f, (0, 0), 20)[y0:y1, x0:x1]
    m = np.dstack([f[..., 1] * 127 + 128, f[..., 0] * 127 + 128, d * 255]).clip(0, 255).astype(np.uint8)
    cv2.imwrite(f'{out}/{name}-map.png', cv2.resize(m, (256, round(256 * h / w)), interpolation=cv2.INTER_AREA))
    # Palette: k-means in Lab, then merge near-duplicates
    px = cv2.cvtColor(cv2.resize(flat, (120, 140)), cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    cv2.setRNGSeed(4)
    _, l, c = cv2.kmeans(px, 14, None, (3, 60, .5), 6, cv2.KMEANS_PP_CENTERS)
    cnt = np.bincount(l.ravel(), minlength=14); pick = []
    for i in np.argsort(-cnt * (1 + np.hypot(c[:, 1] - 128, c[:, 2] - 128) / 25)):
        if all(np.linalg.norm(c[i] - c[j]) > 30 for j in pick): pick.append(i)
        if len(pick) == 8: break
    rgb = cv2.cvtColor(c[pick][None].astype(np.uint8), cv2.COLOR_LAB2RGB)[0]
    info[name] = dict(w=w, h=h, palette=['#%02x%02x%02x' % tuple(int(v) for v in p) for p in rgb])
print(json.dumps(info, indent=1))
