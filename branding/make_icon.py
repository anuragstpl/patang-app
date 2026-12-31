# Patang's icon: a marigold kite tilted into the wind, its string curving down, a rival kite
# falling away cut, on a bright sky.
import cairosvg

BG = "#2E9BE6"

def kite(cx, cy, s, rot, c1, c2, mono=False, tassel=True):
    p = [(0, -130), (110, -8), (0, 112), (-110, -8)]
    pts = " ".join(f"{cx + x * s},{cy + y * s}" for x, y in p)
    g = [f'<g transform="rotate({rot} {cx} {cy})">']
    if mono:
        g.append(f'<polygon points="{pts}" fill="#ffffff"/>')
    else:
        g.append(f'<clipPath id="k{int(cx)}"><polygon points="{pts}"/></clipPath>')
        g.append(f'<polygon points="{pts}" fill="{c1}"/>')
        g.append(f'<rect x="{cx}" y="{cy - 140 * s}" width="{130 * s}" height="{260 * s}" fill="{c2}" clip-path="url(#k{int(cx)})"/>')
        g.append(f'<path d="M{cx} {cy - 130 * s} L{cx} {cy + 112 * s} M{cx - 106 * s} {cy - 14 * s} Q{cx} {cy - 64 * s} {cx + 106 * s} {cy - 14 * s}" stroke="#4a2a12" stroke-width="{7 * s}" fill="none" stroke-linecap="round" opacity="0.75"/>')
    if tassel:
        t = f"{cx},{cy + 104 * s} {cx + 30 * s},{cy + 150 * s} {cx - 30 * s},{cy + 150 * s}"
        g.append(f'<polygon points="{t}" fill="{"#ffffff" if mono else c2}"/>')
    g.append("</g>")
    return "".join(g)

def art(scale=1.0, mono=False, sky=True):
    s = scale
    X = lambda v: 512 + (v - 512) * s
    p = []
    if sky and not mono:
        p.append('<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E9BE6"/><stop offset="1" stop-color="#9FD8FF"/></linearGradient></defs>')
        p.append('<rect width="1024" height="1024" fill="url(#sky)"/>')
        p.append(f'<circle cx="{X(800)}" cy="{X(230)}" r="{90 * s}" fill="#FFF3C4" opacity="0.9"/>')
        # rooftops along the bottom
        p.append(f'<path d="M0 {X(880)} h{X(230)} v{-60 * s} h{140 * s} v{60 * s} h{210 * s} v{-90 * s} h{160 * s} v{90 * s} H1024 V1024 H0z" fill="#F2B279"/>')
    col = "#ffffff" if mono else "#ffffff"
    # the strings: ours from bottom left, the cut one hanging loose
    p.append(f'<path d="M{X(150)} {X(1000)} Q{X(330)} {X(640)} {X(470)} {X(560)}" stroke="{col}" stroke-width="{12 * s}" fill="none" stroke-linecap="round" opacity="{1 if mono else 0.95}"/>')
    if not mono:
        p.append(kite(X(780), X(560), 0.62 * s, 52, "#0F766E", "#2563EB"))
        p.append(f'<path d="M{X(770)} {X(640)} q{-30 * s} {60 * s} {10 * s} {120 * s}" stroke="#ffffff" stroke-width="{8 * s}" fill="none" stroke-linecap="round" stroke-dasharray="{4 * s} {16 * s}"/>')
    p.append(kite(X(500), X(430), 1.55 * s, -16, "#F59E0B", "#DC2626", mono))
    return "".join(p)

def svg(body, bg=None):
    b = f'<rect width="1024" height="1024" fill="{bg}"/>' if bg else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">{b}{body}</svg>'

files = {"icon.svg": svg(art(1.0), BG), "icon-fg.svg": svg(art(0.66, sky=False)), "icon-bg.svg": svg('<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E9BE6"/><stop offset="1" stop-color="#9FD8FF"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#sky)"/>'), "icon-mono.svg": svg(art(0.66, mono=True, sky=False))}
for name, content in files.items():
    open(name, "w").write(content)
    cairosvg.svg2png(bytestring=content.encode(), write_to=name.replace(".svg", ".png"), output_width=1024, output_height=1024)
cairosvg.svg2png(bytestring=files["icon.svg"].encode(), write_to="play-icon-512.png", output_width=512, output_height=512)
print("ok")
