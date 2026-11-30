#!/usr/bin/env python3
"""Regenerates the fonts, the PNG glyph atlas and the measured values in contract.json.

Needs Pillow and fontTools (with brotli for WOFF2). Only run it when fonts or
the supported glyph list change; the outputs are committed.

    python3 tools/gen_assets.py --plex IBMPlexMono-Regular.ttf \
        --serif InstrumentSerif-Regular.ttf --serif-italic InstrumentSerif-Italic.ttf \
        --inter-dir /path/to/inter
"""
import argparse, json, pathlib
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
CELL_W, CELL_H, PER_ROW = 40, 80, 16
GLYPHS = "".join(chr(c) for c in range(32, 127)) + "░▒▓█▀▄▌▐"

p = argparse.ArgumentParser()
for name in ("plex", "serif", "serif-italic", "inter-dir"):
    p.add_argument("--" + name, required=True)
a = p.parse_args()

fonts = ROOT / "web/src/assets/fonts"
inter = pathlib.Path(a.inter_dir)
for src, out in [
    (a.plex, "plex-mono-400"), (a.serif, "instrument-serif-400"),
    (a.serif_italic, "instrument-serif-400-italic"),
    (inter / "Inter-Regular.otf", "inter-400"), (inter / "Inter-Medium.otf", "inter-500"),
    (inter / "Inter-SemiBold.otf", "inter-600"),
]:
    f = TTFont(str(src))
    f.flavor = "woff2"
    f.save(fonts / f"{out}.woff2")
(ROOT / "internal/ascii/assets/plex-mono.woff2").write_bytes((fonts / "plex-mono-400.woff2").read_bytes())

contract_path = ROOT / "internal/ascii/contract.json"
contract = json.loads(contract_path.read_text())

size = CELL_W / contract["advanceEm"]
tt = TTFont(a.plex)
upm = tt["head"].unitsPerEm
asc, desc = tt["hhea"].ascent / upm, -tt["hhea"].descent / upm
# CSS centres the content area (ascent + descent) inside the line box.
baseline_em = round((contract["lineHeightEm"] - (asc + desc)) / 2 + asc, 4)
font = ImageFont.truetype(a.plex, size=size)

rows = (len(GLYPHS) + PER_ROW - 1) // PER_ROW
atlas = Image.new("L", (PER_ROW * CELL_W, rows * CELL_H), 0)
coverage = {}
for i, ch in enumerate(GLYPHS):
    cell = Image.new("L", (CELL_W, CELL_H), 0)
    ImageDraw.Draw(cell).text((0, baseline_em * size), ch, font=font, fill=255, anchor="ls")
    atlas.paste(cell, ((i % PER_ROW) * CELL_W, (i // PER_ROW) * CELL_H))
    coverage[ch] = round(sum(cell.getdata()) / (255 * CELL_W * CELL_H), 6)
atlas.save(ROOT / "internal/ascii/assets/atlas.png", optimize=True)
(ROOT / "internal/ascii/assets/atlas.json").write_text(
    json.dumps({"cellW": CELL_W, "cellH": CELL_H, "perRow": PER_ROW, "glyphs": GLYPHS}, ensure_ascii=False) + "\n")

contract["baselineEm"] = baseline_em
contract["coverage"] = coverage
contract_path.write_text(json.dumps(contract, ensure_ascii=False, indent=2) + "\n")
print("baselineEm", baseline_em, {c: coverage[c] for c in " .01@░▒▓█"})
