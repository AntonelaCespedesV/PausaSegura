"""Rutas de protección. Los pasos son contenido revisado (data/action_plans);
ni la IA ni el usuario pueden crear procedimientos ni canales."""
import json
from functools import lru_cache

from config import DATA_DIR
from core.validators import ValidationError
from services import directory_service


@lru_cache(maxsize=1)
def library() -> dict:
    return json.loads((DATA_DIR / "action_plans" / "plans.json").read_text("utf-8"))


def _from_entity(entity: dict) -> dict:
    channel = entity["channel"]
    return {
        "title": entity["official_name"],
        "phones": channel.get("phones", []),
        "emails": channel.get("emails", []),
        "links": channel.get("links", []),
        "notes": channel.get("notes", ""),
        "status": entity["status"],
        "verified_at": entity.get("verified_at"),
        "source": entity.get("source", {}).get("url"),
    }


def _channels(kind: str, country: str, bank_id: str | None, entity_id: str | None) -> tuple[list[dict], str]:
    """(canales, mensaje cuando no hay un canal verificado)."""
    info = directory_service.country_info(country)
    if kind == "bank":
        bank = directory_service.get(bank_id) if bank_id else None
        if bank:
            return [_from_entity(bank)], ""
        line = info.get("emergency_line")
        generic = [{"title": line["label"], "phones": [{"label": line["label"], "number": line["number"], "tel": line["tel"]}], "emails": [], "links": [], "notes": "", "status": "verificado_buscador", "source": line["source"]}] if line else []
        return generic, "Elige tu entidad para ver su número, o usa el que está al reverso de tu tarjeta."
    if kind == "entity":
        entity = directory_service.get(entity_id or bank_id) if (entity_id or bank_id) else None
        if entity:
            return [_from_entity(entity)], ""
        return [], "No contamos con información oficial verificada sobre esta entidad. Busca su número en tu contrato, tarjeta o recibo."
    if kind == "authority":
        found = [_from_entity(e) for e in (directory_service.get(i) for i in info.get("authorities", [])) if e]
        return found, info.get("report_note", "")
    if kind == "whatsapp":
        entity = directory_service.get("gl_whatsapp")
        return ([_from_entity(entity)] if entity else []), ""
    return [], ""


def _resolve_steps(step_ids: list[str], country: str, bank_id, entity_id) -> list[dict]:
    steps = library()["steps"]
    result = []
    for step_id in step_ids:
        step = steps[step_id]
        channels, missing = _channels(step["channel"], country, bank_id, entity_id)
        result.append({
            "id": step_id, "title": step["title"], "text": step["text"], "why": step["why"],
            "channel_kind": step["channel"], "channels": channels, "channel_message": missing,
        })
    return result


def _footer(country: str) -> dict:
    info = directory_service.country_info(country)
    return {
        "report_note": info.get("report_note", ""),
        "financial_note": info.get("financial_note", ""),
        "closing": "Completaste tu lista de acciones. Eso no garantiza que tus cuentas estén completamente seguras: sigue revisando tus movimientos y avisos.",
    }


def build_plan(plan_id: str, country: str, bank_id: str | None = None, entity_id: str | None = None) -> dict:
    plan = library()["plans"].get(plan_id)
    if not plan:
        raise ValidationError("No conocemos esa ruta de protección.", 404)
    return {"id": plan_id, "title": plan["title"], "intro": plan["intro"], "steps": _resolve_steps(plan["steps"], country, bank_id, entity_id), "followups": [], **_footer(country)}


def build_emergency(situations: list[str], answers: dict, country: str, bank_id: str | None = None, entity_id: str | None = None) -> dict:
    """Combina las situaciones elegidas y las que revelan las preguntas."""
    catalog = library()["situations"]
    chosen = [s for s in dict.fromkeys(situations) if s in catalog]
    if not chosen:
        raise ValidationError("Elige al menos una situación.")
    queue, followups = list(chosen), []
    index = 0
    while index < len(queue):
        situation = queue[index]
        for item in catalog[situation]["followups"]:
            key = f"{situation}.{item['id']}"
            answer = answers.get(key) if isinstance(answers.get(key), str) else None
            # No preguntar lo que ya sabemos por otra elección.
            if answer is None and all(extra in queue for extra in item["yes"]):
                continue
            followups.append({"key": key, "text": item["text"], "answer": answer})
            if answer == "yes":
                queue += [extra for extra in item["yes"] if extra not in queue]
        index += 1

    steps = library()["steps"]
    ids = sorted(dict.fromkeys(s for situation in queue for s in catalog[situation]["steps"]), key=lambda s: steps[s]["priority"])
    title = catalog[chosen[0]]["label"] if len(chosen) == 1 else "Tu ruta de protección"
    return {
        "id": "emergencia:" + "+".join(queue), "title": title,
        "intro": "Vamos una acción a la vez. Puedes parar y retomar cuando quieras.",
        "situations": queue, "followups": followups,
        "steps": _resolve_steps(ids, country, bank_id, entity_id), **_footer(country),
    }


def situations() -> list[dict]:
    lib = library()
    return [{"id": s, "label": lib["situations"][s]["label"], "icon": lib["situations"][s]["icon"]} for s in lib["situation_order"]]


def step_speech(step_id: str) -> str:
    step = library()["steps"].get(step_id)
    if not step:
        raise ValidationError("Paso desconocido.", 404)
    return f"{step['title']}. {step['text']} {step['why']}"
