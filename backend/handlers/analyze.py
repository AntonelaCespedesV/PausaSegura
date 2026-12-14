"""Lambda de análisis: mensajes, correos, enlaces, contexto, rutas y reportes."""
from analyzers import contextual_analyzer, email_analyzer, message_analyzer, url_analyzer
from config import MAX_EML_BYTES, MAX_TEXT_CHARS
from core import action_engine, report, risk_engine, validators
from core.validators import ValidationError

from .common import make_handler


def analyze_message(body, _query):
    text = validators.string(body, "text", required=True, min_len=3, max_len=MAX_TEXT_CHARS, label="mensaje")
    return message_analyzer.run(input_type="message", text=text, country=validators.country(body))


def analyze_url(body, _query):
    url = validators.string(body, "url", required=True, max_len=2000, label="enlace")
    note = validators.string(body, "context", max_len=MAX_TEXT_CHARS, label="mensaje que lo acompañaba")
    probe = url_analyzer.analyze(url, network=False)
    if not probe["valid"] and not probe["signals"]:
        raise ValidationError("Eso no parece un enlace. Cópialo completo, por ejemplo: https://ejemplo.com/pagina")
    text = f"{note}\n{url}".strip() if url not in note else note
    return message_analyzer.run(input_type="url", text=text, link=url, country=validators.country(body), use_ai=bool(note))


def analyze_email(body, _query):
    country = validators.country(body)
    mode = validators.choice(body, "mode", ("simple", "file"), "simple")
    if mode == "file":
        if body.get("eml_base64"):
            data = validators.decode_base64(body["eml_base64"], MAX_EML_BYTES, "el archivo")
        else:
            data = validators.string(body, "headers_text", required=True, max_len=MAX_EML_BYTES, label="encabezados del correo").encode("utf-8", "replace")
        mail = email_analyzer.parse_eml(validators.eml_bytes(data))
        mail["from_file"] = True
    else:
        mail = {
            "sender": validators.string(body, "sender", max_len=254, label="dirección del remitente").strip("<> "),
            "display_name": validators.string(body, "display_name", max_len=150, label="nombre del remitente"),
            "subject": validators.string(body, "subject", max_len=300, label="asunto"),
            "body": validators.string(body, "body", required=True, min_len=3, max_len=MAX_TEXT_CHARS, label="contenido del correo"),
        }
        if mail["sender"] and not validators.is_email(mail["sender"]):
            raise ValidationError("La dirección del remitente no está completa. Debe verse así: nombre@empresa.com (o déjala vacía si no la ves).")
    text = "\n\n".join(p for p in (f"Asunto: {mail['subject']}" if mail["subject"] else "", mail["body"]) if p)
    result = message_analyzer.run(input_type="email", text=text or "(correo sin texto)", mail=mail, country=country)
    if mode == "file":
        result["headers"] = {k: mail.get(k) for k in ("sender", "display_name", "subject", "reply_to", "return_path", "date", "message_id", "received_hops", "auth", "attachments", "remote_images")}
    return result


def analyze_context(body, _query):
    category = validators.choice(body, "category", [c["id"] for c in contextual_analyzer.categories()], "desconocida")
    level = validators.choice(body, "level", risk_engine.ORDER, "verify")
    answers = body.get("answers")
    if not isinstance(answers, dict) or len(answers) > 20:
        raise ValidationError("Faltan las respuestas.")
    clean = {k: v for k, v in answers.items() if isinstance(k, str) and v in ("yes", "no", "unsure")}
    return contextual_analyzer.apply_answers(category, level, clean)


def _optional_id(body, key):
    return validators.string(body, key, max_len=40, label=key) or None


def protection_plan(body, _query):
    country = validators.country(body)
    bank, entity = _optional_id(body, "bank_id"), _optional_id(body, "entity_id")
    situations = body.get("situations")
    if isinstance(situations, list) and situations:
        answers = body.get("answers") if isinstance(body.get("answers"), dict) else {}
        return action_engine.build_emergency([s for s in situations[:12] if isinstance(s, str)], answers, country, bank, entity)
    plan_id = validators.string(body, "plan_id", required=True, max_len=40, label="ruta")
    return action_engine.build_plan(plan_id, country, bank, entity)


def report_generate(body, _query):
    return report.build(body)


ROUTES = {
    ("POST", "/api/analyze/message"): analyze_message,
    ("POST", "/api/analyze/email"): analyze_email,
    ("POST", "/api/analyze/url"): analyze_url,
    ("POST", "/api/analyze/context"): analyze_context,
    ("POST", "/api/protection/plan"): protection_plan,
    ("POST", "/api/report/generate"): report_generate,
}
lambda_handler = make_handler(ROUTES)
