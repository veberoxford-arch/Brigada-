"""Draws the launcher icon PNGs (Android 7 fallback) and the 512px Play Store icon
from the same geometry as res/drawable/ic_launcher_foreground.xml (108-unit canvas)."""
import cairocffi as cairo, math, os
ROOT = os.path.join(os.path.dirname(__file__), "..")
BLUE = (0x1D/255, 0x5F/255, 0xD1/255)
def rrect(c, x, y, w, h, r):
    c.new_sub_path(); c.arc(x+w-r, y+r, r, -math.pi/2, 0); c.arc(x+w-r, y+h-r, r, 0, math.pi/2)
    c.arc(x+r, y+h-r, r, math.pi/2, math.pi); c.arc(x+r, y+r, r, math.pi, 1.5*math.pi); c.close_path()
def foreground(c):
    c.set_source_rgb(1, 1, 1); rrect(c, 31, 35, 46, 45, 7); c.fill()
    c.save(); rrect(c, 31, 35, 46, 45, 7); c.clip(); c.set_source_rgb(0xC9/255, 0xDB/255, 1); c.rectangle(31, 35, 46, 12); c.fill(); c.restore()
    c.set_source_rgb(1, 1, 1); c.set_line_width(5); c.set_line_cap(cairo.LINE_CAP_ROUND)
    for x in (44.5, 63.5): c.move_to(x, 30.5); c.line_to(x, 39.5); c.stroke()
    c.set_source_rgb(*BLUE); c.set_line_width(6); c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.move_to(42, 63); c.line_to(50, 71); c.line_to(66, 55); c.stroke()
def icon(size, shape, path, crop=(18, 90)):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size); c = cairo.Context(s)
    if shape == "circle": c.arc(size/2, size/2, size/2, 0, 2*math.pi); c.clip()
    elif shape == "rounded": rrect(c, 0, 0, size, size, size*0.18); c.clip()
    c.set_source_rgb(*BLUE); c.paint()
    k = size / (crop[1]-crop[0]); c.scale(k, k); c.translate(-crop[0], -crop[0]); foreground(c)
    s.write_to_png(path)
dens = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
for d, px in dens.items():
    p = os.path.join(ROOT, "app/src/main/res/mipmap-" + d); os.makedirs(p, exist_ok=True)
    icon(px, "rounded", os.path.join(p, "ic_launcher.png"))
    icon(px, "circle", os.path.join(p, "ic_launcher_round.png"))
os.makedirs(os.path.join(ROOT, "store/graphics"), exist_ok=True)
icon(512, "square", os.path.join(ROOT, "store/graphics/icon-512.png"))
icon(1024, "square", os.path.join(ROOT, "store/graphics/icon-1024.png"))
print("icons done")
