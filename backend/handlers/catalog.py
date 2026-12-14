"""Lambda de consulta: directorio, casos de aprendizaje y estado."""
import json

from config import DATA_DIR, env
from core import action_engine, validators
from services import bedrock_service, directory_service

from .common import make_handler, stage_info


def entities(_body, query):
    code = validators.country({"country": query.get("country")}) if query.get("country") else None
    items = [directory_service.public(e) for e in directory_service.entities() if not code or e["country"] in (code, "GLOBAL")]
    countries = [{"code": c, "name": v["name"]} for c, v in directory_service.countries().items()]
    return {"entities": items, "countries": countries, "situations": action_engine.situations()}


def learning_cases(_body, _query):
    return json.loads((DATA_DIR / "learning_cases" / "cases.json").read_text("utf-8"))


def health(_body, _query):
    """Informa qué está configurado, sin revelar identificadores ni recursos."""
    return {
        "service": "PausaSegura", "stage": stage_info(), "status": "ok",
        "ai_configured": bedrock_service.enabled(),
        "catalog_origin": directory_service.origin(),
        "quota_control": bool(env("QUOTA_TABLE")),
    }


ROUTES = {
    ("GET", "/api/entities"): entities,
    ("GET", "/api/learning/cases"): learning_cases,
    ("GET", "/api/health"): health,
}
lambda_handler = make_handler(ROUTES)
