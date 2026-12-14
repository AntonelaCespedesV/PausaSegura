"""Validación de entradas. Los mensajes de error se muestran tal cual al usuario."""
import base64
import binascii
import re


class ValidationError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


def string(body: dict, key: str, *, required=False, max_len=500, min_len=0, label=None) -> str:
    label = label or key
    value = body.get(key, "")
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise ValidationError(f"El campo «{label}» debe ser texto.")
    value = value.strip()
    if required and not value:
        raise ValidationError(f"Falta completar «{label}».")
    if len(value) > max_len:
        raise ValidationError(f"El campo «{label}» es demasiado largo (máximo {max_len} caracteres).", 413)
    if value and len(value) < min_len:
        raise ValidationError(f"El campo «{label}» es demasiado corto para analizarlo.")
    return value


def choice(body: dict, key: str, allowed, default: str) -> str:
    value = body.get(key)
    return value if isinstance(value, str) and value in allowed else default


def country(body: dict) -> str:
    value = body.get("country")
    if isinstance(value, str) and re.fullmatch(r"[A-Za-z]{2}", value):
        return value.upper()
    return "PE"


_EMAIL_RE = re.compile(r"^[^\s@<>\"(),:;\\]{1,64}@[^\s@<>\"(),:;\\]{1,253}$")


def is_email(address: str) -> bool:
    if not _EMAIL_RE.match(address or ""):
        return False
    domain = address.rsplit("@", 1)[1]
    labels = domain.split(".")
    return len(labels) >= 2 and all(0 < len(l) <= 63 and not l.startswith("-") and not l.endswith("-") for l in labels)


def image_type(data: bytes) -> str | None:
    """Reconoce el tipo real por los primeros bytes, no por la extensión."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    return None


def decode_base64(value: str, max_bytes: int, label: str) -> bytes:
    if not isinstance(value, str) or not value:
        raise ValidationError(f"No recibimos {label}.")
    if value.startswith("data:"):
        value = value.split(",", 1)[-1]
    if len(value) > max_bytes * 4 // 3 + 16:
        raise ValidationError(f"El archivo es demasiado grande (máximo {max_bytes // 1024} KB).", 413)
    try:
        data = base64.b64decode(value, validate=True)
    except (binascii.Error, ValueError):
        raise ValidationError("El archivo llegó dañado. Vuelve a seleccionarlo.")
    if len(data) > max_bytes:
        raise ValidationError(f"El archivo es demasiado grande (máximo {max_bytes // 1024} KB).", 413)
    return data


def eml_bytes(data: bytes) -> bytes:
    """Acepta solo texto con forma de correo; rechaza binarios (ejecutables, ZIP, PDF...)."""
    head = data[:8]
    if head.startswith((b"MZ", b"PK\x03\x04", b"%PDF", b"\x7fELF", b"\x89PNG", b"\xff\xd8\xff", b"\xd0\xcf\x11\xe0")):
        raise ValidationError("Ese archivo no es un correo. Solo aceptamos archivos .eml o el texto de los encabezados.", 415)
    if b"\x00" in data[:4096]:
        raise ValidationError("Ese archivo no es un correo de texto. Solo aceptamos archivos .eml.", 415)
    sample = data[:16384].decode("utf-8", "replace")
    if not re.search(r"(?im)^(from|subject|to|date|received|reply-to|return-path|authentication-results|message-id|mime-version|delivered-to):", sample):
        raise ValidationError("No encontramos encabezados de correo en ese contenido.", 415)
    return data
