"""Directorio de entidades y países.

Si existe CATALOG_BUCKET, el catálogo se lee de Amazon S3 (permite actualizarlo
sin volver a desplegar). Si S3 falla, se usa la copia empaquetada.
"""
import json
import logging
import re
import time

from config import DATA_DIR, env
from core.text import fold

from .aws_clients import client

log = logging.getLogger("pausasegura")

_CACHE: dict = {"at": 0.0, "data": None, "origin": "local"}
_TTL = 300


def _local() -> list[dict]:
    return json.loads((DATA_DIR / "entities" / "entities.json").read_text("utf-8"))["entities"]


def _valid(entities) -> bool:
    keys = {"id", "official_name", "country", "category", "domains", "channel", "status"}
    return isinstance(entities, list) and bool(entities) and all(isinstance(e, dict) and keys <= e.keys() for e in entities)


def entities() -> list[dict]:
    if _CACHE["data"] is not None and time.time() - _CACHE["at"] < _TTL:
        return _CACHE["data"]
    data, origin = None, "local"
    bucket = env("CATALOG_BUCKET")
    if bucket:
        try:
            obj = client("s3").get_object(Bucket=bucket, Key="catalog/entities.json")
            candidate = json.loads(obj["Body"].read())["entities"]
            if _valid(candidate):
                data, origin = candidate, "s3"
        except Exception as exc:  # noqa: BLE001
            log.warning("catalog_s3_unavailable error=%s", type(exc).__name__)
    if data is None:
        data = _local()
    _CACHE.update(at=time.time(), data=data, origin=origin)
    return data


def origin() -> str:
    entities()
    return _CACHE["origin"]


def countries() -> dict:
    return json.loads((DATA_DIR / "countries" / "countries.json").read_text("utf-8"))["countries"]


def country_info(code: str) -> dict:
    all_countries = countries()
    return all_countries.get(code, all_countries["XX"])


def get(entity_id: str) -> dict | None:
    return next((e for e in entities() if e["id"] == entity_id), None)


def public(entity: dict) -> dict:
    keys = ("id", "official_name", "country", "category", "domains", "website", "security_page", "channel", "source", "verified_at", "status")
    return {k: entity[k] for k in keys if k in entity}


def find_mentions(text: str, user_country: str) -> list[dict]:
    """Entidades mencionadas en un texto. Si un alias es compartido (BBVA),
    se prefiere la entidad del país del usuario."""
    folded = fold(text or "")
    matches = []
    for entity in entities():
        best = None
        for alias in entity.get("aliases", []):
            m = re.search(r"(?<![a-z0-9])" + re.escape(fold(alias)) + r"(?![a-z0-9])", folded)
            if m and (best is None or len(alias) > len(best[0])):
                best = (fold(alias), m.start(), m.end())
        if best:
            matches.append((entity, best))
    chosen: dict[str, tuple] = {}
    for entity, best in matches:
        current = chosen.get(best[0])
        if current is None or (entity["country"] == user_country and current[0]["country"] != user_country):
            chosen[best[0]] = (entity, best)
    result, seen = [], set()
    for entity, (alias, start, end) in sorted(chosen.values(), key=lambda x: x[1][1]):
        if entity["id"] not in seen:
            seen.add(entity["id"])
            result.append({**entity, "_alias": alias, "_span": (start, end)})
    return result


def authorized_domains(entity: dict) -> set[str]:
    """Incluye los dominios de entidades homónimas (BBVA Perú y BBVA España)."""
    names = set(entity.get("brand_tokens", []))
    domains = set(entity.get("domains", []))
    for other in entities():
        if names & set(other.get("brand_tokens", [])):
            domains |= set(other.get("domains", []))
    return domains


def is_official_domain(registered: str) -> dict | None:
    # gob.pe es un sufijo compartido por muchas instituciones: no identifica a una sola.
    if registered in ("gob.pe",):
        return None
    return next((e for e in entities() if registered in e.get("domains", [])), None)
