"""Lectura de capturas con Amazon Bedrock (modelo con visión) o Amazon Textract. La imagen no se guarda.

Si hay un modelo configurado se usa primero (Textract no está en todos los planes de AWS);
si no puede leer, se intenta con Textract y, si tampoco, la persona escribe el texto.
"""
import logging
import re

from core.validators import ValidationError

from . import bedrock_service, quota_service
from .aws_clients import client

log = logging.getLogger("pausasegura")

UNAVAILABLE = "La lectura de imágenes no está disponible ahora. Puedes escribir o pegar el texto a mano."
NO_TEXT = "No pudimos leer texto en la imagen. Prueba con una captura más nítida o escribe el texto."


def extract(data: bytes, image_format: str) -> dict:
    # Un solo cupo diario de lecturas de imagen, sea cual sea el servicio.
    if not quota_service.allow("textract"):
        raise ValidationError(UNAVAILABLE, 503)
    if bedrock_service.enabled():
        text = bedrock_service.read_image(data, image_format)
        if text == "":
            raise ValidationError(NO_TEXT, 422)
        if text:
            return {"text": text, "legibility": "dudosa" if "[ilegible]" in text else "buena", "reader": "ai"}
    try:
        response = client("textract").detect_document_text(Document={"Bytes": data})
    except Exception as exc:  # noqa: BLE001
        log.warning("textract_unavailable error=%s", type(exc).__name__)
        raise ValidationError(UNAVAILABLE, 503)
    lines = [b for b in response.get("Blocks", []) if b.get("BlockType") == "LINE" and b.get("Text")]
    if not lines:
        raise ValidationError(NO_TEXT, 422)
    text = "\n".join(b["Text"] for b in lines)[:8000]
    confidence = sum(b.get("Confidence", 0) for b in lines) / len(lines)
    return {"text": text, "legibility": "buena" if confidence >= 85 else "dudosa", "reader": "ocr"}


_AMOUNT_RE = re.compile(r"(?i)(?:S/\.?\s?|US\$\s?|€\s?|\$\s?)\d{1,3}(?:[.,]?\d{3})*(?:[.,]\d{1,2})?|\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?\s?(?:€|soles|euros|PEN|EUR)")
_DATE_RE = re.compile(r"(?i)\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|\b\d{1,2}\s+(?:de\s+)?(?:ene|feb|mar|abr|may|jun|jul|ago|set|sep|oct|nov|dic)[a-z]*\.?\s*(?:de\s+)?\d{4}\b")
_OPERATION_RE = re.compile(r"(?i)(?:n(?:ro|úmero|°|º)\.?\s*(?:de\s*)?operaci[oó]n|operaci[oó]n\s*(?:n(?:ro|°|º)\.?)?)\s*[:#]?\s*(\d{4,14})")
_SENDER_RE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")


def visible_fields(text: str) -> dict:
    """Datos visibles de la captura. No indica si la imagen es auténtica."""
    operation = _OPERATION_RE.search(text)
    sender = _SENDER_RE.search(text)
    return {
        "amounts": list(dict.fromkeys(m.group(0).strip() for m in _AMOUNT_RE.finditer(text)))[:4],
        "dates": list(dict.fromkeys(m.group(0) for m in _DATE_RE.finditer(text)))[:3],
        "operation": operation.group(1) if operation else None,
        "sender_address": sender.group(0) if sender else None,
    }
