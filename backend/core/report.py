"""Borrador de reporte: solo contiene lo que la persona respondió."""
from core import privacy, validators
from services import bedrock_service, directory_service

CHANNELS = {"whatsapp": "WhatsApp", "sms": "Mensaje de texto (SMS)", "correo": "Correo electrónico", "llamada": "Llamada telefónica", "redes": "Redes sociales", "web": "Página web o enlace", "otro": "Otro medio"}
INCIDENTS = {"estafa_intento": "Intento de estafa (sin pérdida)", "dinero": "Envío de dinero bajo engaño", "datos": "Entrega de claves, códigos o datos", "cuenta": "Acceso no autorizado a una cuenta", "suplantacion": "Suplantación de identidad", "otro": "Otro incidente digital"}
ACTIONS = {"ninguna": "No realicé ninguna acción", "enlace": "Abrí un enlace", "clave": "Entregué una contraseña", "codigo": "Entregué un código de seguridad", "dinero": "Envié dinero", "app": "Instalé una aplicación", "archivo": "Descargué un archivo", "documentos": "Compartí documentos", "banco": "Avisé a mi entidad financiera"}
EVIDENCE = {"captura": "Capturas de pantalla", "mensaje": "El mensaje o correo original", "comprobante": "Comprobante de la operación", "numero": "Número o dirección del remitente", "enlace": "El enlace recibido", "constancia": "Constancia de reclamo"}


def _clean(value: str) -> str:
    return privacy.mask_sensitive(value)[0]


def build(body: dict) -> dict:
    country = validators.country(body)
    incident = INCIDENTS[validators.choice(body, "incident", INCIDENTS, "otro")]
    channel = CHANNELS[validators.choice(body, "channel", CHANNELS, "otro")] if body.get("channel") else "No indicado"
    when = _clean(validators.string(body, "when", max_len=80, label="cuándo ocurrió"))
    what = _clean(validators.string(body, "what", required=True, min_len=10, max_len=1500, label="qué ocurrió"))
    asked = _clean(validators.string(body, "asked", max_len=400, label="qué te pidieron"))
    notes = _clean(validators.string(body, "notes", max_len=600, label="detalles"))

    def picked(key, labels):
        values = body.get(key) if isinstance(body.get(key), list) else []
        return [labels[v] for v in dict.fromkeys(v for v in values if isinstance(v, str)) if v in labels]

    actions, evidence = picked("actions", ACTIONS), picked("evidence", EVIDENCE)
    description, ai_used = what, False
    if body.get("use_ai"):
        facts = f"Tipo: {incident}\nFecha: {when or 'no indicada'}\nMedio: {channel}\nRelato: {what}\nLe pidieron: {asked or 'no indicado'}\nAcciones: {'; '.join(actions) or 'no indicadas'}"
        drafted = bedrock_service.draft_report(facts)
        if drafted:
            description, ai_used = drafted, True

    def bullets(items):
        return "\n".join(f"- {i}" for i in items) if items else "- No indicado"

    text = "\n".join([
        "BORRADOR DE REPORTE (preparado con PausaSegura)",
        "Revísalo antes de usarlo. No ha sido enviado a ninguna autoridad.",
        "",
        f"Tipo de incidente: {incident}",
        f"Fecha aproximada: {when or 'No indicada'}",
        f"Medio utilizado: {channel}",
        "",
        "Descripción de los hechos:",
        description,
        "",
        f"Qué me solicitaron: {asked or 'No indicado'}",
        "",
        "Acciones que realicé:",
        bullets(actions),
        "",
        "Evidencias que conservo:",
        bullets(evidence),
    ] + (["", "Otros detalles:", notes] if notes else []))

    info = directory_service.country_info(country)
    authorities = [directory_service.public(e) for e in (directory_service.get(i) for i in info.get("authorities", [])) if e]
    return {"draft": text, "description": description, "ai_used": ai_used, "authorities": authorities, "report_note": info.get("report_note", "")}
