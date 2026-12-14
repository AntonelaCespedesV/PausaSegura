"""Categoría probable y preguntas según la situación."""
import json
import re
from functools import lru_cache

from config import DATA_DIR
from core import risk_engine
from core.text import fold


@lru_cache(maxsize=1)
def categories() -> list[dict]:
    return json.loads((DATA_DIR / "rules" / "categories.json").read_text("utf-8"))["categories"]


@lru_cache(maxsize=1)
def question_sets() -> dict:
    return json.loads((DATA_DIR / "rules" / "questions.json").read_text("utf-8"))["sets"]


def category_by_id(category_id: str) -> dict:
    return next((c for c in categories() if c["id"] == category_id), categories()[-1])


def classify(text: str, signals: list[dict]) -> dict:
    folded = fold(text)
    ids = {s["id"] for s in signals}
    best, best_score = None, 0
    # Las categorías genéricas ("fallback") solo se usan si ninguna específica encaja.
    for category in sorted(categories(), key=lambda c: bool(c.get("fallback"))):
        # Palabras distintas del tema, con tope para que no opaquen a las señales.
        topic_hits = min(3, len({m.group(0) for p in category["topics"] for m in re.finditer(p, folded)}))
        score = 2 * len(ids & set(category["signals"])) + topic_hits
        if score > best_score and not (category.get("fallback") and best):
            best, best_score = category, score
    return best or category_by_id("desconocida")


def questions_for(category: dict) -> list[dict]:
    items = question_sets().get(category.get("question_set", "general"), question_sets()["general"])
    return [{"id": q["id"], "text": q["text"]} for q in items]


def apply_answers(category_id: str, level: str, answers: dict) -> dict:
    category = category_by_id(category_id)
    questions = {q["id"]: q for q in question_sets().get(category["question_set"], question_sets()["general"])}
    notes, emergency, new_level = [], False, level
    for question_id, value in answers.items():
        effect = questions.get(question_id, {}).get("answers", {}).get(value)
        if not effect:
            continue
        # Las respuestas pueden subir el nivel, nunca bajarlo.
        if "raise" in effect:
            new_level = risk_engine.highest(new_level, effect["raise"])
        if effect.get("note"):
            notes.append(effect["note"])
        emergency = emergency or effect.get("plan") == "emergencia"
    return {
        "risk": {"level": new_level, **risk_engine.LEVELS[new_level]},
        "changed": new_level != level,
        "user_information": notes,
        "emergency": emergency,
        "plan_ids": [category["plan"]],
    }
