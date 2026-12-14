"""Genera las ilustraciones SVG originales de PausaSegura.

    python scripts/make_illustrations.py

Comparten piezas (persona, celular, escudo, lupa...) para mantener un mismo estilo.
Solo usan atributos de presentación: compatibles con la política de seguridad (CSP).
"""
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "frontend" / "assets" / "illustrations"

PETROL, EMERALD, MINT, DEEP, WHITE = "#114C43", "#23836D", "#DDF3E9", "#103D35", "#FFFFFF"
BLUE, BLUE_S, AMBER, AMBER_S = "#326BC1", "#E5EFFB", "#A66A12", "#FFF3D6"
RED, RED_S, LAV, LAV_D = "#B83238", "#FDE9E7", "#EEE8FA", "#6D55A8"
GOLD, CORAL, LINE = "#F2C14E", "#E8776B", "#C9D8D3"
SKIN, SKIN_2, HAIR, HAIR_2 = "#EDB893", "#B9805A", "#2F2A28", "#6B4030"


def rect(x, y, w, h, fill, r=0, extra=""):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" {extra}/>'


def circle(cx, cy, r, fill, extra=""):
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}" {extra}/>'


def path(d, fill="none", stroke=None, width=4, extra=""):
    s = f'stroke="{stroke}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"' if stroke else ""
    return f'<path d="{d}" fill="{fill}" {s} {extra}/>'


def group(x, y, scale, *parts, rotate=0):
    r = f" rotate({rotate})" if rotate else ""
    return f'<g transform="translate({x} {y}){r} scale({scale})">{"".join(parts)}</g>'


def shield(x, y, s=1.0, fill=EMERALD, mark="pause", mark_color=WHITE):
    """Escudo de 60x70 con pausa, visto, alerta o signo de ayuda."""
    marks = {
        "pause": rect(20, 21, 7, 24, mark_color, 3) + rect(33, 21, 7, 24, mark_color, 3),
        "check": path("M18 34 l9 9 17-18", stroke=mark_color, width=7),
        "alert": rect(26, 19, 8, 20, mark_color, 4) + circle(30, 48, 4.5, mark_color),
        "plus": rect(26, 20, 8, 28, mark_color, 3) + rect(16, 30, 28, 8, mark_color, 3),
        "none": "",
    }
    return group(x, y, s, path("M30 0 L58 10 V34 C58 52 46 64 30 70 C14 64 2 52 2 34 V10 Z", fill=fill),
                 path("M30 7 L51 15 V34 C51 47 43 57 30 62", stroke=WHITE, width=2, extra='opacity=".28"'), marks[mark])


def magnifier(x, y, s=1.0, color=PETROL):
    return group(x, y, s, circle(26, 26, 24, WHITE, f'fill-opacity=".55" stroke="{color}" stroke-width="7"'),
                 path("M44 44 L64 64", stroke=color, width=10),
                 path("M13 22 a15 15 0 0 1 12-11", stroke=WHITE, width=5))


def check_badge(x, y, r=13, fill=EMERALD):
    return circle(x, y, r + 3, WHITE) + circle(x, y, r, fill) + path(f"M{x - r*.45} {y} l{r*.32} {r*.34} {r*.6} {-r*.65}", stroke=WHITE, width=max(2.5, r * .24))


def alert_badge(x, y, r=13, fill=RED):
    return circle(x, y, r + 3, WHITE) + circle(x, y, r, fill) + rect(x - 2, y - r * .55, 4, r * .68, WHITE, 2) + circle(x, y + r * .48, 2.4, WHITE)


def bubble(x, y, w, h, fill, lines=2, line_color=LINE, tail="left"):
    out = [rect(x, y, w, h, fill, 12)]
    tx = x + 14 if tail == "left" else x + w - 14
    out.append(path(f"M{tx - 6} {y + h - 2} l{-4 if tail == 'left' else 4} 10 14 -9 z", fill=fill))
    for i in range(lines):
        out.append(rect(x + 11, y + 11 + i * 11, (w - 22) * (1 if i < lines - 1 else .62), 5, line_color, 2.5))
    return "".join(out)


def phone(x, y, w=64, h=116, screen=WHITE, content=""):
    return (rect(x, y, w, h, DEEP, 13) + rect(x + 5, y + 7, w - 10, h - 14, screen, 8)
            + rect(x + w / 2 - 9, y + 3, 18, 3, "#4E7A70", 1.5) + content)


def envelope(x, y, s=1.0, fill=WHITE, flap=BLUE_S, stroke=BLUE):
    return group(x, y, s, rect(0, 0, 96, 66, fill, 9, f'stroke="{stroke}" stroke-width="3.5"'),
                 path("M5 8 L48 40 L91 8", fill=flap, stroke=stroke, width=3.5),
                 path("M6 60 L34 34 M90 60 L62 34", stroke=stroke, width=3))


def person(x, y, s=1.0, top=EMERALD, skin=SKIN, hair=HAIR, style="short"):
    """Busto de 80x100."""
    hairs = {
        "short": path("M20 30 C17 6 63 2 61 29 C55 19 40 24 30 17 C28 24 24 27 20 30 Z", fill=hair),
        "long": path("M19 34 C10 4 70 -2 62 34 C62 46 68 52 68 58 L56 58 L55 30 C44 27 34 22 30 16 C27 24 24 28 25 32 L24 58 L13 58 C15 50 19 44 19 34 Z", fill=hair),
        "bun": circle(52, 8, 9, hair) + path("M20 30 C17 4 63 4 60 30 C52 16 30 16 20 30 Z", fill=hair),
        "gray": path("M20 30 C16 8 64 4 61 30 C58 18 24 16 20 30 Z", fill="#B9C2C0"),
    }
    return group(x, y, s,
                 path("M4 100 C6 66 20 56 40 56 C60 56 74 66 76 100 Z", fill=top),
                 rect(34, 46, 12, 15, skin, 5),
                 circle(40, 30, 20, skin), hairs[style],
                 circle(33, 32, 2.2, DEEP), circle(47, 32, 2.2, DEEP),
                 path("M34 40 q6 5 12 0", stroke=DEEP, width=2.2),
                 path("M31 58 q9 10 18 0", stroke=WHITE, width=2.5, extra='opacity=".6"'))


def blob(w, h, fill):
    return path(f"M{w*.08} {h*.55} C{w*.02} {h*.18} {w*.30} {h*.02} {w*.55} {h*.09} C{w*.82} {h*.04} {w*.99} {h*.28} {w*.94} {h*.56} "
                f"C{w*.98} {h*.86} {w*.72} {h*.99} {w*.46} {h*.93} C{w*.20} {h*.99} {w*.10} {h*.82} {w*.08} {h*.55} Z", fill=fill)


def sparkle(x, y, s=6, color=GOLD):
    return path(f"M{x} {y-s} Q{x} {y} {x+s} {y} Q{x} {y} {x} {y+s} Q{x} {y} {x-s} {y} Q{x} {y} {x} {y-s} Z", fill=color)


def doc(x, y, w=78, h=100, accent=EMERALD):
    out = [path(f"M{x} {y+8} q0 -8 8 -8 h{w-28} l20 20 v{h-28} q0 8 -8 8 h{-(w-16)} q-8 0 -8 -8 z", fill=WHITE, stroke=PETROL, width=3),
           path(f"M{x+w-20} {y} v12 q0 8 8 8 h12", stroke=PETROL, width=3), rect(x + 12, y + 16, 26, 7, accent, 3.5)]
    out += [rect(x + 12, y + 34 + i * 13, w - 24 - (14 if i == 3 else 0), 5, LINE, 2.5) for i in range(4)]
    return "".join(out)


def svg(w, h, *parts):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">{"".join(parts)}</svg>\n'


def tile(bg, *parts):
    return svg(200, 160, blob(200, 160, bg), *parts)


def illustrations() -> dict:
    return {
        # Portada: persona usando su celular, con escudo, mensajes, lupa y verificación.
        "hero": svg(420, 320,
            blob(420, 320, MINT), circle(352, 58, 30, AMBER_S), circle(58, 262, 22, BLUE_S),
            person(118, 80, 2.4, top=PETROL, hair=HAIR_2, style="long"),
            group(236, 150, 1, phone(0, 0, 76, 132, WHITE, bubble(12, 22, 46, 30, MINT, 2) + bubble(18, 64, 46, 30, BLUE_S, 2, tail="right") + check_badge(38, 112, 11)), rotate=8),
            path("M208 266 q26 14 46 -8", stroke=SKIN, width=20),
            shield(316, 96, 1.35, EMERALD, "pause"), bubble(36, 86, 78, 42, WHITE, 2), alert_badge(108, 86, 12),
            magnifier(46, 160, 1.0), envelope(304, 214, .78), check_badge(372, 214, 13),
            sparkle(92, 52, 9), sparkle(288, 44, 7), sparkle(392, 170, 6, EMERALD)),
        "mensaje": tile(MINT,
            bubble(30, 26, 112, 46, WHITE, 2), bubble(62, 88, 112, 46, "#BFE8D4", 2, "#7FBFA4", "right"),
            alert_badge(146, 36, 17, AMBER), sparkle(40, 112, 7)),
        "correo": tile(BLUE_S, envelope(34, 36, 1.2), magnifier(108, 76, 1.0, BLUE), alert_badge(46, 40, 12), sparkle(170, 34, 7)),
        "enlace": tile(LAV,
            group(52, 54, 1, rect(0, 0, 58, 32, "none", 16, f'stroke="{LAV_D}" stroke-width="10"'), rect(40, 0, 58, 32, "none", 16, f'stroke="{PETROL}" stroke-width="10"'), rotate=-12),
            rect(40, 112, 120, 22, WHITE, 11), circle(54, 123, 5, LAV_D), rect(66, 120, 66, 6, LINE, 3), check_badge(152, 46, 16), sparkle(36, 40, 7)),
        "captura": tile(AMBER_S,
            rect(44, 26, 100, 108, WHITE, 12, f'stroke="{PETROL}" stroke-width="3.5"'), rect(56, 38, 76, 54, BLUE_S, 6),
            circle(72, 54, 8, GOLD), path("M56 92 l24 -26 18 17 12 -11 22 20 z", fill=EMERALD),
            rect(56, 102, 62, 6, LINE, 3), rect(56, 114, 44, 6, LINE, 3),
            path("M28 40 v-18 h20 M160 40 v-18 h-20 M28 120 v18 h20 M160 120 v18 h-20", stroke=AMBER, width=5),
            rect(30, 76, 128, 4, CORAL, 2), sparkle(172, 76, 8)),
        "compra": tile(RED_S,
            path("M54 58 h80 l8 76 q1 8 -8 8 h-80 q-9 0 -8 -8 z", fill=CORAL), path("M74 68 v-18 a20 20 0 0 1 40 0 v18", stroke=PETROL, width=6),
            circle(74, 70, 4, WHITE), circle(114, 70, 4, WHITE), rect(72, 92, 44, 7, WHITE, 3.5), rect(80, 106, 28, 7, "#F8CFC9", 3.5),
            shield(126, 74, 1.0, EMERALD, "check"), sparkle(44, 44, 7)),
        "billetera": tile(MINT,
            rect(58, 34, 74, 44, GOLD, 7, 'transform="rotate(-9 95 56)"'), rect(40, 54, 112, 78, PETROL, 14), rect(40, 66, 112, 10, DEEP),
            rect(108, 86, 52, 30, EMERALD, 10), circle(124, 101, 6, WHITE), shield(34, 88, .82, BLUE, "pause"), sparkle(166, 44, 8)),
        "emergencia": tile(RED_S,
            circle(100, 82, 58, "none", f'stroke="{WHITE}" stroke-width="18"'),
            circle(100, 82, 58, "none", f'stroke="{CORAL}" stroke-width="18" stroke-dasharray="46 45"'),
            shield(70, 46, 1.0, RED, "plus"), sparkle(34, 32, 7), sparkle(172, 130, 6)),
        "aprender": tile(LAV,
            person(20, 40, 1.15, top=LAV_D, skin=SKIN_2, style="bun"),
            path("M104 126 v-44 q22 -10 38 0 q16 -10 38 0 v44 q-22 -10 -38 0 q-16 -10 -38 0 z", fill=WHITE, stroke=PETROL, width=3.5),
            path("M142 82 v44", stroke=PETROL, width=3), rect(112, 92, 20, 5, LINE, 2.5), rect(112, 104, 20, 5, LINE, 2.5), rect(152, 92, 20, 5, LINE, 2.5),
            circle(142, 42, 20, GOLD), rect(134, 60, 16, 10, PETROL, 3), path("M142 12 v-6 M170 42 h6 M114 42 h-6 M163 22 l5 -5 M121 22 l-5 -5", stroke=GOLD, width=4)),
        "mi_reporte": tile(MINT, doc(48, 24, 86, 112), shield(104, 68, 1.15, fill=PETROL, mark="check"), sparkle(150, 34, 7), sparkle(30, 70, 5)),
        "reporte": tile(BLUE_S, doc(52, 28), group(126, 62, 1, rect(0, 0, 16, 66, GOLD, 4), path("M0 66 l8 16 8 -16 z", fill=SKIN), path("M5 76 l3 6 3 -6 z", fill=DEEP), rect(0, 0, 16, 12, CORAL, 4), rotate=28), check_badge(52, 124, 15)),
        "confianza": tile(AMBER_S,
            person(24, 52, 1.05, top=EMERALD, style="short"), person(100, 52, 1.05, top=BLUE, skin=SKIN_2, style="gray"),
            bubble(58, 14, 62, 34, WHITE, 2), path("M148 26 c-6 -10 -20 -2 -13 8 l13 12 13 -12 c7 -10 -7 -18 -13 -8 z", fill=CORAL)),
        "analizando": tile(MINT, doc(56, 24, 84, 112), magnifier(104, 68, 1.05), shield(24, 82, .72, EMERALD, "pause"), sparkle(166, 36, 8)),
        "error": tile(AMBER_S,
            path("M58 108 a26 26 0 0 1 4 -52 a36 36 0 0 1 68 -6 a29 29 0 0 1 10 58 z", fill=WHITE, stroke=PETROL, width=3.5),
            alert_badge(146, 110, 19, AMBER), path("M78 126 l-6 14 M100 126 l-6 14 M122 126 l-6 14", stroke=BLUE, width=4)),
        "listo": tile(MINT, shield(62, 30, 1.3, EMERALD, "check"), sparkle(44, 44, 10), sparkle(158, 38, 8, EMERALD), sparkle(162, 108, 9), sparkle(40, 112, 6, BLUE), circle(62, 22, 4, CORAL), circle(144, 136, 5, LAV_D)),
        "vacio": tile(BLUE_S,
            person(58, 40, 1.2, top=EMERALD, style="long", hair=HAIR_2), check_badge(150, 48, 17),
            path("M34 134 h132", stroke=PETROL, width=5), rect(32, 108, 20, 24, CORAL, 5), path("M42 108 q-16 -16 -2 -30 q8 12 2 30 q6 -20 18 -24 q2 16 -18 24", fill=EMERALD)),
        "candado": tile(LAV,
            path("M76 72 v-16 a24 24 0 0 1 48 0 v16", stroke=PETROL, width=10), rect(58, 68, 84, 66, LAV_D, 14),
            circle(100, 96, 9, WHITE), rect(96, 100, 8, 18, WHITE, 4), check_badge(146, 68, 15), sparkle(46, 46, 8)),
        "celular": tile(BLUE_S, phone(68, 18, 64, 124, WHITE, rect(80, 40, 40, 40, MINT, 10) + shield(85, 45, .5, EMERALD, "check") + rect(80, 92, 40, 6, LINE, 3) + rect(80, 104, 28, 6, LINE, 3)), sparkle(46, 48, 8), alert_badge(146, 108, 13, AMBER)),
        "pausa": tile(AMBER_S, circle(100, 80, 54, WHITE, f'stroke="{PETROL}" stroke-width="5"'), rect(80, 56, 14, 48, PETROL, 6), rect(106, 56, 14, 48, PETROL, 6), path("M100 18 v8 M162 80 h-8 M100 142 v-8 M38 80 h8", stroke=AMBER, width=5), sparkle(166, 32, 8)),
        "evidencias": tile(AMBER_S, rect(34, 44, 90, 72, WHITE, 10, f'stroke="{PETROL}" stroke-width="3.5" transform="rotate(-8 79 80)"'),
            rect(70, 40, 94, 80, WHITE, 10, f'stroke="{PETROL}" stroke-width="3.5"'), rect(82, 52, 70, 38, BLUE_S, 5), path("M82 90 l22 -22 16 14 10 -9 22 17 z", fill=EMERALD), rect(82, 100, 48, 6, LINE, 3), check_badge(160, 116, 15)),
        # Situaciones de aprendizaje
        "caso_banco": tile(BLUE_S, path("M44 62 L100 30 L156 62 Z", fill=PETROL), rect(50, 66, 100, 8, PETROL, 3),
            "".join(rect(60 + i * 24, 78, 12, 42, BLUE, 3) for i in range(4)), rect(46, 122, 108, 10, PETROL, 4), alert_badge(154, 108, 17)),
        "caso_familiar": tile(AMBER_S, phone(96, 30, 62, 108, WHITE, bubble(106, 48, 42, 30, AMBER_S, 2) + bubble(106, 92, 42, 26, MINT, 2, tail="right")), person(20, 54, 1.1, top=CORAL, style="bun", hair=HAIR_2), alert_badge(160, 34, 15, AMBER)),
        "caso_premio": tile(LAV, rect(56, 74, 88, 60, LAV_D, 8), rect(48, 60, 104, 22, "#8A72C4", 6), rect(92, 60, 16, 74, GOLD),
            path("M100 60 c-30 4 -34 -30 -12 -26 q10 4 12 26 c2 -22 12 -26 12 -26 c22 -4 18 30 -12 26 z", fill=GOLD), sparkle(38, 40, 9), sparkle(164, 46, 7), alert_badge(150, 122, 14)),
        "caso_empleo": tile(MINT, rect(40, 60, 120, 76, PETROL, 12), path("M78 60 v-12 q0 -8 8 -8 h28 q8 0 8 8 v12", stroke=PETROL, width=8), rect(40, 88, 120, 8, DEEP), rect(90, 82, 20, 20, GOLD, 5), alert_badge(158, 54, 15, AMBER), sparkle(44, 36, 8)),
        "caso_compra": tile(RED_S, path("M46 56 h70 l7 70 q1 8 -8 8 h-68 q-9 0 -8 -8 z", fill=CORAL), path("M64 66 v-16 a17 17 0 0 1 34 0 v16", stroke=PETROL, width=6),
            group(118, 64, 1, path("M0 0 h40 v60 l-7 -5 -7 5 -6 -5 -7 5 -6 -5 -7 5 z", fill=WHITE, stroke=PETROL, width=3), rect(8, 12, 24, 5, EMERALD, 2.5), rect(8, 24, 18, 5, LINE, 2.5), rect(8, 36, 24, 5, LINE, 2.5))),
        "caso_internacional": tile(BLUE_S, circle(72, 80, 44, "#A9C8F0"), path("M50 52 q20 -6 22 12 q-4 14 -20 10 q-12 -6 -2 -22 z M82 88 q22 2 14 20 q-12 12 -18 2 z", fill=EMERALD),
            path("M28 80 h88 M72 36 q-30 44 0 88 M72 36 q30 44 0 88", stroke=WHITE, width=2.5), envelope(96, 76, .82), alert_badge(172, 74, 13)),
    }


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for name, content in illustrations().items():
        (OUT / f"{name}.svg").write_text(content, "utf-8", newline="\n")
        total += len(content)
    print(f"{len(illustrations())} ilustraciones en {OUT.relative_to(OUT.parents[2])} ({total / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
