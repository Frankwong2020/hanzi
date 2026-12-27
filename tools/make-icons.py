"""生成主屏幕图标（icons/）。改了图标样式后重跑：python tools/make-icons.py
需要 Pillow 和系统里的华文楷体（C:/Windows/Fonts/STKAITI.TTF）。"""
import math
import os
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = 'C:/Windows/Fonts/STKAITI.TTF'
TOP, BOTTOM = (255, 160, 110), (255, 122, 80)   # 与程序主色 #ff8a5c 同一色系
PAPER, INK, GOLD = (255, 248, 236), (59, 47, 47), (255, 179, 0)
S = 1024  # 先画大图再缩小，边缘更平滑


def star(draw, cx, cy, r, fill):
    pts = []
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.45
        pts.append((cx + rr * math.cos(ang), cy + rr * math.sin(ang)))
    draw.polygon(pts, fill=fill)


def art():
    """整张铺满的方形图。主要内容都在中间 80% 的圆内，被系统裁成圆形也不会缺。"""
    img = Image.new('RGB', (S, S))
    px = img.load()
    for y in range(S):
        t = y / (S - 1)
        row = tuple(round(TOP[i] + (BOTTOM[i] - TOP[i]) * t) for i in range(3))
        for x in range(S):
            px[x, y] = row
    d = ImageDraw.Draw(img)
    # 田字格卡片
    m = int(S * 0.20)
    d.rounded_rectangle([m, m, S - m, S - m], radius=int(S * 0.09), fill=PAPER)
    dash, gap, w = 26, 22, 6
    grid = (240, 214, 180)
    for p in range(m + 40, S - m - 40, dash + gap):
        d.line([p, S // 2, min(p + dash, S - m - 40), S // 2], fill=grid, width=w)
        d.line([S // 2, p, S // 2, min(p + dash, S - m - 40)], fill=grid, width=w)
    # “字”
    font = ImageFont.truetype(FONT, int(S * 0.50))
    box = d.textbbox((0, 0), '字', font=font)
    d.text(((S - (box[2] - box[0])) / 2 - box[0], (S - (box[3] - box[1])) / 2 - box[1]), '字', font=font, fill=INK)
    # 右上角的小星星
    star(d, S - m - 6, m + 6, int(S * 0.085), GOLD)
    return img


def rounded(img):
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.size[0] - 1, img.size[1] - 1], radius=int(img.size[0] * 0.22), fill=255)
    out = img.convert('RGBA')
    out.putalpha(mask)
    return out


def main():
    if not os.path.exists(FONT):
        sys.exit('找不到字体 ' + FONT)
    out = os.path.join(ROOT, 'icons')
    os.makedirs(out, exist_ok=True)
    base = art()
    small = lambda im, n: im.resize((n, n), Image.LANCZOS)
    small(rounded(base), 192).save(os.path.join(out, 'icon-192.png'))
    small(rounded(base), 512).save(os.path.join(out, 'icon-512.png'))
    small(base, 512).save(os.path.join(out, 'icon-maskable-512.png'))
    small(base, 180).save(os.path.join(out, 'apple-touch-icon.png'))   # 苹果设备自己裁圆角，不能带透明
    print('已生成', sorted(os.listdir(out)))


if __name__ == '__main__':
    main()
