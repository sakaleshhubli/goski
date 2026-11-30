#!/usr/bin/env python3
"""Draws the grunge backgrounds and the film grain. Everything is generated here,
so there are no third-party image licences. Change the colors or SEED and re-run:

    python3 tools/gen_textures.py     (needs Pillow and numpy)
"""
import pathlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "web/src/assets/img"
W, H, SEED = 1920, 1280, 7

SLATE_LIGHT, WHITE, SLATE, ORANGE, BLACK = "#B0BEC5", "#FFFFFF", "#263238", "#FFAB40", "#212121"

def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))

def clouds(rng, scale):
    small = Image.fromarray((rng.random((H // scale + 2, W // scale + 2)) * 255).astype(np.uint8))
    return np.asarray(small.resize((W, H), Image.BICUBIC), dtype=np.float32) / 255

def paint(img, mask, color, strength):
    layer = Image.new("RGB", img.size, rgb(color))
    alpha = Image.fromarray((np.clip(mask * strength, 0, 1) * 255).astype(np.uint8))
    return Image.composite(layer, img, alpha)

def background(base, stain, mark, name):
    rng = np.random.default_rng(SEED)
    img = Image.new("RGB", (W, H), rgb(base))
    # Blotchy, uneven ink, like a worn concrete wall.
    worn = clouds(rng, 320) * 0.55 + clouds(rng, 90) * 0.3 + clouds(rng, 22) * 0.15
    img = paint(img, np.clip((worn - 0.45) * 2.6, 0, 1), stain, 0.55)
    img = paint(img, np.clip((0.5 - worn) * 2.6, 0, 1), mark, 0.14)

    def layer(draw_fn, color, strength, blur=0.0):
        m = Image.new("L", (W, H), 0)
        draw_fn(ImageDraw.Draw(m))
        if blur:
            m = m.filter(ImageFilter.GaussianBlur(blur))
        return paint(img, np.asarray(m, dtype=np.float32) / 255, color, strength)

    def scratches(d):
        for _ in range(420):
            x, y = rng.uniform(0, W), rng.uniform(0, H)
            angle = rng.normal(-1.15, 0.22)
            length = rng.pareto(2.2) * 40 + 8
            d.line((x, y, x + np.cos(angle) * length, y + np.sin(angle) * length), fill=int(rng.uniform(80, 255)), width=1)

    def splatter(d):
        for cx, cy, spread, n in [(W * .06, H * .16, 60, 420), (W * .95, H * .82, 85, 620), (W * .78, H * .05, 38, 200)]:
            for _ in range(n):
                x, y = rng.normal(cx, spread), rng.normal(cy, spread)
                r = min(14, rng.pareto(2.0) * 1.3 + 0.4)
                d.ellipse((x - r, y - r, x + r, y + r), fill=255)

    def halftone(d):
        for cx, cy, radius in [(W * .9, H * .22, 330), (W * .12, H * .88, 280)]:
            for j, y in enumerate(range(int(cy - radius), int(cy + radius), 13)):
                for x in range(int(cx - radius) + (j % 2) * 6, int(cx + radius), 13):
                    k = 1 - np.hypot(x - cx, y - cy) / radius
                    if k > 0:
                        r = k * 5.2
                        d.ellipse((x - r, y - r, x + r, y + r), fill=255)

    img = layer(halftone, mark, 0.2)
    img = layer(scratches, WHITE, 0.38)
    img = layer(scratches, BLACK, 0.2)
    img = layer(splatter, ORANGE, 0.85, 0.5)
    noise = rng.normal(0, 7, (H, W, 1))
    out = np.clip(np.asarray(img, dtype=np.float32) + noise, 0, 255).astype(np.uint8)
    Image.fromarray(out).save(OUT / name, quality=68, method=6)

def grain(name, tone):
    rng = np.random.default_rng(SEED + 1)
    a = np.zeros((220, 220, 4), dtype=np.uint8)
    a[..., :3] = rgb(tone)
    speck = rng.random((220, 220))
    a[..., 3] = np.where(speck > 0.72, ((speck - 0.72) / 0.28 * 34).astype(np.uint8), 0)
    Image.fromarray(a, "RGBA").save(OUT / name, lossless=True)

OUT.mkdir(parents=True, exist_ok=True)
background(SLATE_LIGHT, SLATE, BLACK, "grunge-light.webp")
background(BLACK, SLATE, SLATE_LIGHT, "grunge-dark.webp")
grain("grain-light.webp", BLACK)
grain("grain-dark.webp", WHITE)
