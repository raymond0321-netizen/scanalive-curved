# Renders a bottle with the sample label wrapped on it (circumference 240, label width 120 —
# same as the sample-bottle target) rotating in front of the camera, as a .y4m fake webcam.


import sys, math, numpy as np
from PIL import Image
label = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
out = sys.argv[2]
W, H, FPS, SECS = 480, 640, 30, 10
LH, LW = label.shape[:2]
circ = float(sys.argv[3]) if len(sys.argv) > 3 else 240.0   # must match the target
lw = float(sys.argv[4]) if len(sys.argv) > 4 else 120.0
R = circ / (2 * math.pi)             # radius mm
arc = lw / circ * 2 * math.pi
label_h = lw * LH / LW               # mm
f = 520.0
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
dx = (xx - W / 2) / f; dy = -(yy - H / 2) / f
frames = []
for i in range(FPS * SECS):
    t = i / FPS
    yaw = math.radians(35) * math.sin(t * 0.9)        # bottle rotation
    dist = 150 + 25 * math.sin(t * 0.6)               # mm
    tilt = math.radians(8) * math.sin(t * 0.7)
    # camera at origin looking -z; bottle axis vertical (tilted slightly) at (0,0,-dist)
    # ray: o=0, d=(dx,dy,-1). Rotate rays into bottle frame (inverse tilt around x).
    ct, st = math.cos(-tilt), math.sin(-tilt)
    dyb = dy * ct - (-1) * st; dzb = dy * st + (-1) * ct
    oz = -dist
    # solve (dx*s)^2 + (dzb*s - oz')^2 = R^2 in frame where bottle centre at z=oz ; o' = (0,0,-oz)
    a = dx**2 + dzb**2
    b = 2 * dzb * (-oz)
    c = oz**2 - R**2
    disc = b*b - 4*a*c
    img = np.zeros((H, W, 3), np.float32)
    # background gradient + noise-free table
    img[:] = np.stack([40 + 30 * yy / H, 45 + 20 * yy / H, 55 + 10 * yy / H], -1)
    hit = disc > 0
    s = np.where(hit, (-b - np.sqrt(np.maximum(disc, 0))) / (2 * a), 0)
    px = dx * s; py = dyb * s; pz = dzb * s - oz
    theta = np.arctan2(px, pz) - yaw                  # 0 = facing camera
    theta = (theta + math.pi) % (2 * math.pi) - math.pi
    onbody = hit & (np.abs(py) < max(70, label_h * 0.75))
    img[onbody] = np.array([200, 220, 205])[None] * (0.55 + 0.45 * np.cos(np.arctan2(px, pz)))[onbody, None]
    onlabel = onbody & (np.abs(theta) < arc / 2) & (np.abs(py) < label_h / 2)
    u = ((theta + arc / 2) / arc * (LW - 1)).clip(0, LW - 1)
    v = ((label_h / 2 - py) / label_h * (LH - 1)).clip(0, LH - 1)
    shade = (0.6 + 0.4 * np.cos(np.arctan2(px, pz)))
    samp = label[v.astype(int), u.astype(int)] * shade[..., None]
    img[onlabel] = samp[onlabel]
    frames.append(img.clip(0, 255).astype(np.uint8))
with open(out, 'wb') as fh:
    fh.write(f'YUV4MPEG2 W{W} H{H} F{FPS}:1 Ip A1:1 C420jpeg\n'.encode())
    for fr in frames:
        im = Image.fromarray(fr).convert('YCbCr'); y, cb, cr = [np.asarray(ch) for ch in im.split()]
        fh.write(b'FRAME\n'); fh.write(y.tobytes())
        fh.write(np.asarray(Image.fromarray(cb).resize((W//2, H//2))).tobytes())
        fh.write(np.asarray(Image.fromarray(cr).resize((W//2, H//2))).tobytes())
Image.fromarray(frames[0]).save(out + '.f0.png'); Image.fromarray(frames[60]).save(out + '.f60.png')
