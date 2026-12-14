// Generador de PDF mínimo, en el dispositivo y sin librerías: A4, Helvetica
// (fuente estándar de PDF, con tildes y eñes) y el logotipo dibujado como vector.
import { DISCLAIMER, reportSections } from "./report-model.js";

const PAGE = { w: 595, h: 842, margin: 48 };
const COLOR = { primary: "0.067 0.298 0.263", mint: "0.867 0.953 0.914", text: "0.094 0.2 0.173", muted: "0.32 0.404 0.376", line: "0.871 0.91 0.894", white: "1 1 1" };

// Anchos (milésimas) de los caracteres 32 a 126, métricas estándar de Helvetica.
const WIDTHS = {
  regular: "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584".split(" ").map(Number),
  bold: "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584".split(" ").map(Number),
};
// Caracteres fuera de Latin-1 que sí existen en la codificación WinAnsi.
const WINANSI = { "€": 0x80, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97 };

const encodable = (ch) => {
  const code = ch.codePointAt(0);
  return (code >= 32 && code <= 126) || (code >= 160 && code <= 255) || ch in WINANSI;
};
/** Sin emojis ni símbolos que la fuente no puede dibujar. */
export const printable = (text) => [...String(text).normalize("NFC").replace(/→/g, "->").replace(/\t/g, " ")].filter((c) => c === "\n" || encodable(c)).join("");

function charWidth(ch, bold) {
  const table = bold ? WIDTHS.bold : WIDTHS.regular;
  const base = ch.normalize("NFD")[0];
  const code = base.codePointAt(0);
  return code >= 32 && code <= 126 ? table[code - 32] : 556;
}
const textWidth = (text, size, bold) => [...text].reduce((n, c) => n + charWidth(c, bold), 0) * size / 1000;

export function wrap(text, width, size, bold) {
  const lines = [];
  for (const paragraph of printable(text).split("\n")) {
    const indent = paragraph.match(/^ */)[0];
    let line = indent;
    for (let word of paragraph.trim().split(/ +/)) {
      const candidate = line.trim() ? `${line} ${word}` : line + word;
      if (textWidth(candidate, size, bold) <= width) { line = candidate; continue; }
      if (line.trim()) { lines.push(line); line = indent; }
      // Palabra más larga que la línea (una dirección, por ejemplo): se corta.
      while (textWidth(line + word, size, bold) > width) {
        let cut = word.length - 1;
        while (cut > 1 && textWidth(line + word.slice(0, cut), size, bold) > width) cut -= 1;
        lines.push(line + word.slice(0, cut));
        word = word.slice(cut);
        line = indent;
      }
      line += word;
    }
    lines.push(line);
  }
  return lines;
}

/** Cadena PDF en ASCII puro: así cada carácter del archivo es un byte. */
const literal = (text) => `(${[...printable(text)].map((c) => {
  if (c === "(" || c === ")" || c === "\\") return `\\${c}`;
  const code = WINANSI[c] ?? c.codePointAt(0);
  return code >= 32 && code <= 126 ? c : `\\${code.toString(8).padStart(3, "0")}`;
}).join("")})`;

// Escudo con las dos barras de pausa (mismas coordenadas que logo.svg, 64x64).
const logo = (x, y, size) => `q ${size / 64} 0 0 ${-size / 64} ${x} ${y} cm
${COLOR.white} rg 32 6 m 54 14 l 54 30 l 54 43 45 53 32 58 c 19 53 10 43 10 30 c 10 14 l h f
${COLOR.primary} rg 22 21 6 22 re f 36 21 6 22 re f Q`;

export function buildPdf(model) {
  const pages = [];
  let ops = [];
  let y = 0;
  const width = PAGE.w - PAGE.margin * 2;

  const text = (value, x, size, { bold = false, color = COLOR.text, at = y } = {}) =>
    ops.push(`BT /${bold ? "F2" : "F1"} ${size} Tf ${color} rg ${x.toFixed(2)} ${at.toFixed(2)} Td ${literal(value)} Tj ET`);
  const newPage = () => {
    if (ops.length) pages.push(ops);
    ops = [];
    y = PAGE.h - PAGE.margin;
  };
  const need = (height) => { if (y - height < PAGE.margin + 34) newPage(); };
  const lines = (value, { x = PAGE.margin, w = width, size = 10.5, bold = false, color, leading = size * 1.42, bar = false } = {}) => {
    for (const line of wrap(value, w, size, bold)) {
      need(leading);
      y -= leading;
      if (bar) ops.push(`${COLOR.mint} rg ${PAGE.margin} ${(y - 4).toFixed(2)} 3 ${leading.toFixed(2)} re f`);
      text(line, x, size, { bold, color });
    }
  };

  newPage();
  ops.push(`${COLOR.primary} rg 0 ${PAGE.h - 108} ${PAGE.w} 108 re f`);
  ops.push(logo(PAGE.margin - 6, PAGE.h - 24, 60));
  text("PausaSegura", PAGE.margin + 62, 12, { bold: true, color: COLOR.mint, at: PAGE.h - 44 });
  text("Mi reporte de incidente", PAGE.margin + 62, 21, { bold: true, color: COLOR.white, at: PAGE.h - 68 });
  text(`Generado el ${model.generatedLabel}. No enviado a ninguna entidad.`, PAGE.margin + 62, 9.5, { color: COLOR.mint, at: PAGE.h - 85 });
  y = PAGE.h - 122;

  for (const section of reportSections(model)) {
    need(54);
    y -= 24;
    text(section.title, PAGE.margin, 12.5, { bold: true, color: COLOR.primary });
    ops.push(`${COLOR.line} RG 1 w ${PAGE.margin} ${(y - 6).toFixed(2)} m ${PAGE.w - PAGE.margin} ${(y - 6).toFixed(2)} l S`);
    y -= 7;
    for (const [key, value] of section.rows || []) {
      const left = wrap(key, 150, 10, true);
      const right = wrap(String(value), width - 164, 10.5, false);
      need(Math.max(left.length, right.length) * 14 + 4);
      const top = y;
      left.forEach((line, i) => text(line, PAGE.margin, 10, { bold: true, color: COLOR.muted, at: top - 14 * (i + 1) }));
      right.forEach((line, i) => text(line, PAGE.margin + 164, 10.5, { at: top - 14 * (i + 1) }));
      y = top - 14 * Math.max(left.length, right.length) - 3;
    }
    (section.text || []).forEach((t) => lines(t, section.quote ? { x: PAGE.margin + 12, w: width - 12, bar: true, color: COLOR.muted } : {}));
    for (const item of section.items || []) {
      const [first, ...rest] = String(item).split("\n");
      need(18);
      y -= 3;
      text("•", PAGE.margin + 2, 10.5, { color: COLOR.primary, at: y - 14.9 });
      lines(first, { x: PAGE.margin + 14, w: width - 14 });
      rest.forEach((r) => lines(r.trim(), { x: PAGE.margin + 24, w: width - 24, size: 10, color: COLOR.muted }));
    }
  }

  const note = wrap(DISCLAIMER + (model.content || model.sender ? "" : ""), width - 24, 9.5, false);
  const boxHeight = note.length * 13.5 + 18;
  need(boxHeight + 16);
  y -= 16;
  ops.push(`${COLOR.mint} rg ${PAGE.margin} ${(y - boxHeight).toFixed(2)} ${width} ${boxHeight.toFixed(2)} re f`);
  y -= 8;
  note.forEach((line) => { y -= 13.5; text(line, PAGE.margin + 12, 9.5); });
  pages.push(ops);

  pages.forEach((page, i) => {
    ops = page;
    text("PausaSegura · Reporte orientativo, no es una denuncia oficial.", PAGE.margin, 8, { color: COLOR.muted, at: 28 });
    text(`Página ${i + 1} de ${pages.length}`, PAGE.w - PAGE.margin - 56, 8, { color: COLOR.muted, at: 28 });
  });

  // Objetos: 1 catálogo, 2 páginas, 3 y 4 fuentes, luego página + contenido.
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R /Lang (es) >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  ];
  pages.forEach((page, i) => {
    const stream = page.join("\n");
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  });
  objects.push(`<< /Title ${literal("Mi reporte de incidente - PausaSegura")} /Producer (PausaSegura) >>`);
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${objects.length} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Uint8Array.from(pdf, (c) => c.charCodeAt(0));
}
