"""Capa 1: normalización de texto y extracción de elementos.

`fold` devuelve una versión sin tildes y en minúsculas con EXACTAMENTE la misma
longitud que el original, para que las posiciones halladas sirvan para resaltar.
"""
import re
import unicodedata

INVISIBLE = "​‌‍‎‏⁠‪‫‬‭‮﻿­"
_INVISIBLE_RE = re.compile("[" + INVISIBLE + "]")
_CONTROL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

# URL con esquema, www. o dominio.tld/ruta. No captura direcciones de correo.
URL_RE = re.compile(
    r"(?<![@\w.-])("
    r"(?:https?://|hxxps?://|www\.)[^\s<>\"'()\[\]{}]+"
    r"|(?:[a-z0-9à-ɏЀ-ӿ](?:[a-z0-9à-ɏЀ-ӿ-]{0,61}[a-z0-9à-ɏЀ-ӿ])?\.)+"
    r"(?:com|net|org|pe|es|info|xyz|top|online|site|shop|club|live|click|link|app|io|co|me|ly|gl|gd|at|cc|ru|cn|biz|pw|tk|ml|ga|cf|example|test|invalid)"
    r"(?![\w-])(?!\.[a-z0-9])(?:/[^\s<>\"'()\[\]{}]*)?"
    r")",
    re.IGNORECASE,
)

EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", re.UNICODE)


def clean(text: str) -> tuple[str, bool]:
    """Normaliza a NFC, quita caracteres de control e invisibles.

    Devuelve (texto, había_caracteres_invisibles).
    """
    text = unicodedata.normalize("NFC", text or "")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    had_invisible = bool(_INVISIBLE_RE.search(text))
    text = _INVISIBLE_RE.sub("", text)
    text = _CONTROL_RE.sub("", text)
    return text.strip(), had_invisible


def fold(text: str) -> str:
    out = []
    for ch in text:
        base = unicodedata.normalize("NFKD", ch)[0]
        low = base.lower()
        out.append(low if len(low) == 1 else ch)
    return "".join(out)


def extract_urls(text: str) -> list[tuple[str, int, int]]:
    found = []
    for match in URL_RE.finditer(text):
        url = match.group(1).rstrip(".,;:!?»”")
        found.append((url, match.start(1), match.start(1) + len(url)))
    return found


def segments(text: str, spans: list[tuple[int, int, str]]) -> list[dict]:
    """Parte el texto en trozos con las señales que cubren cada trozo.

    Evita enviar índices (que en JavaScript cambian con los emojis) y evita
    construir HTML en el servidor.
    """
    cuts = {0, len(text)}
    for start, end, _ in spans:
        cuts.add(max(0, start))
        cuts.add(min(len(text), end))
    points = sorted(cuts)
    result = []
    for a, b in zip(points, points[1:]):
        ids = sorted({sid for s, e, sid in spans if s <= a and e >= b})
        if result and result[-1]["signals"] == ids:
            result[-1]["text"] += text[a:b]
        else:
            result.append({"text": text[a:b], "signals": ids})
    return result
