"""Detección y enmascaramiento de datos sensibles.

Es una protección de "mejor esfuerzo" basada en patrones: NO es anonimización
completa y la interfaz no debe afirmar que lo sea.
"""
import re

MASK = "••••"


def _luhn(digits: str) -> bool:
    total = 0
    for i, ch in enumerate(reversed(digits)):
        n = int(ch)
        if i % 2:
            n = n * 2 - 9 if n > 4 else n * 2
        total += n
    return total % 10 == 0


_CARD_RE = re.compile(r"(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)")
_IBAN_RE = re.compile(r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,4})?\b")
# "clave: 1234", "contraseña es Abc123", "mi pin 4455"
_SECRET_RE = re.compile(
    r"(?i)\b(contrase[nñ]a|password|clave(?: web| digital| secreta| de internet)?|pin|cvv|cvc)"
    r"(\s*(?::|=|es|sera|ser[aá])\s*|\s+)"
    r"((?=[^\s,;.]*\d)[^\s,;.]{3,32})"
)
_CODE_RE = re.compile(
    r"(?i)\b(c[oó]digo|otp|token)\b([^\d\n]{0,30}?)(?<!\d)(\d{3}[ -]?\d{3}|\d{4,8})(?!\d)"
)
_DNI_RE = re.compile(r"(?i)\b(dni|documento|nif|nie|carnet|c\.?e\.?)\b([^\d\n]{0,15}?)(?<!\d)([XYZ]?\d{7,9}[A-Z]?)(?!\w)")
_ACCOUNT_RE = re.compile(r"(?i)\b(cuenta|cci|cta\.?)\b([^\d\n]{0,25}?)(?<!\d)(\d(?:[ -]?\d){9,22})(?!\d)")
_PHONE_RE = re.compile(r"(?<![\w.])(?:\+?51[ -]?)?9\d{2}[ -]?\d{3}[ -]?\d{3}(?!\w)|(?<![\w.])\+34[ -]?[6-9]\d{2}[ -]?\d{3}[ -]?\d{3}(?!\w)")


def mask_sensitive(text: str) -> tuple[str, list[str]]:
    """Devuelve (texto_enmascarado, tipos_detectados)."""
    found: list[str] = []

    def note(kind):
        if kind not in found:
            found.append(kind)

    def card(m):
        digits = re.sub(r"\D", "", m.group(0))
        if 13 <= len(digits) <= 19 and _luhn(digits):
            note("número de tarjeta")
            return f"{MASK} {digits[-4:]}"
        return m.group(0)

    def grouped(kind):
        def repl(m):
            note(kind)
            return f"{m.group(1)}{m.group(2)}{MASK}"
        return repl

    def whole(kind):
        def repl(_):
            note(kind)
            return MASK
        return repl

    text = _CARD_RE.sub(card, text)
    text = _IBAN_RE.sub(whole("cuenta bancaria"), text)
    text = _ACCOUNT_RE.sub(grouped("cuenta bancaria"), text)
    text = _SECRET_RE.sub(grouped("contraseña o clave"), text)
    text = _CODE_RE.sub(grouped("código de verificación"), text)
    text = _DNI_RE.sub(grouped("documento de identidad"), text)
    text = _PHONE_RE.sub(whole("teléfono"), text)
    return text, found


def mask_email_address(address: str) -> str:
    """maria.lopez@dominio -> ma•••@dominio (para borradores y resúmenes)."""
    if "@" not in address:
        return address
    local, domain = address.rsplit("@", 1)
    return f"{local[:2]}{MASK}@{domain}"


_URL_ANY_RE = re.compile(r"(?i)\b(?:https?://|hxxps?://|www\.)\S+|\b[\w-]+(?:\.[\w-]+)+/\S*")
_EMAIL_ANY_RE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_LONG_DIGITS_RE = re.compile(r"(?<!\d)\d(?:[ -]?\d){5,}(?!\d)")


def scrub_for_speech(text: str) -> str:
    """Texto seguro para convertir en voz: sin enlaces, correos ni cifras largas."""
    text, _ = mask_sensitive(text)
    text = _URL_ANY_RE.sub("el enlace", text)
    text = _EMAIL_ANY_RE.sub("la dirección de correo", text)
    text = _LONG_DIGITS_RE.sub("un número", text)
    return text.replace(MASK, "dato oculto")
