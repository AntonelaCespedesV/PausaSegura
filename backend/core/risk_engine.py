"""Capa 5: nivel de riesgo explicable. Sin porcentajes."""

ORDER = {"none": 0, "incomplete": 1, "verify": 2, "high": 3}

LEVELS = {
    "high": {"title": "Alto riesgo", "recommendation": "No realices pagos, no compartas información y verifica mediante un canal independiente."},
    "verify": {"title": "Necesita verificación", "recommendation": "Antes de continuar, confirma la identidad de la entidad o persona mediante un canal conocido."},
    "none": {"title": "Sin señales evidentes", "recommendation": "Esto no garantiza que el mensaje sea legítimo. Verifica antes de realizar pagos o compartir información."},
    "incomplete": {"title": "No fue posible verificar toda la información", "recommendation": "Trátalo con precaución hasta que puedas confirmarlo por un canal que conozcas."},
}


# Parejas de señales que juntas describen un engaño conocido.
COMBINATIONS = [
    ({"S_NEW_NUMBER", "S_MONEY_REQUEST"}, "Dice ser un familiar con otro número y pide dinero: es un engaño muy conocido."),
]


def evaluate(signals: list[dict], *, has_link: bool = False, incomplete: bool = False) -> dict:
    strong = [s for s in signals if s["severity"] == "strong"]
    moderate = [s for s in signals if s["severity"] == "moderate"]
    info = [s for s in signals if s["severity"] == "info"]
    groups = {s["group"] for s in moderate}
    request = any(s["request"] for s in signals)
    present = {s.get("id") for s in signals}
    combination = next((why for needed, why in COMBINATIONS if needed <= present), None)

    if strong:
        level, reason = "high", f"Hay al menos una señal fuerte: {strong[0]['label'].lower()}."
    elif combination:
        level, reason = "high", combination
    elif len(moderate) >= 3 and len(groups) >= 2 and request:
        level, reason = "high", "Se combinan varias señales: una petición junto con otras formas de presión o engaño."
    elif moderate:
        level, reason = "verify", f"Hay señales que conviene comprobar: {moderate[0]['label'].lower()}."
    elif info and (has_link or request):
        level, reason = "verify", "El mensaje pide hacer algo y todavía no hay forma de saber quién lo envía."
    elif incomplete:
        level, reason = "incomplete", "Faltó información o una verificación no respondió."
    else:
        level, reason = "none", "No encontramos señales conocidas con la información disponible."
    return {"level": level, "reason": reason, **LEVELS[level]}


def highest(a: str, b: str) -> str:
    return a if ORDER[a] >= ORDER[b] else b
