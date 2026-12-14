"""Capa 3: reglas deterministas configuradas en data/rules/signals.json."""
import json
import re
from functools import lru_cache

from config import DATA_DIR

from .text import fold

_NEGATION = re.compile(r"\b(no|nunca|jamas|ni)\b")
_CLAUSE_BREAK = re.compile(r"[.!?;,:\n]")


@lru_cache(maxsize=1)
def catalog() -> dict:
    raw = json.loads((DATA_DIR / "rules" / "signals.json").read_text("utf-8"))
    rules = {r["id"]: {**r, "kind": r.get("kind", "sospecha"), "compiled": [re.compile(p) for p in r["patterns"]]} for r in raw["signals"]}
    technical = {k: {**v, "id": k} for k, v in raw["technical"].items()}
    return {"text": rules, "technical": technical}


def _negated(folded: str, start: int) -> bool:
    """Evita marcar «nunca compartas tu código», típico de avisos legítimos."""
    before = folded[max(0, start - 60):start]
    clause = _CLAUSE_BREAK.split(before)[-1]
    return bool(_NEGATION.search(clause[-45:]))


def new_signal(signal_id: str, evidence: str = "", spans=None) -> dict:
    cat = catalog()
    meta = cat["text"].get(signal_id) or cat["technical"][signal_id]
    return {
        "id": signal_id,
        "label": meta["label"],
        "severity": meta["severity"],
        "kind": meta["kind"],
        "group": meta["group"],
        "request": bool(meta.get("request")),
        "escalate": bool(meta.get("escalate")),
        "explanation": meta["explanation"],
        "action": meta["action"],
        "limitation": meta["limitation"],
        "evidence": evidence,
        "spans": list(spans or []),
    }


def detect(text: str) -> list[dict]:
    folded = fold(text)
    found = []
    for rule_id, rule in catalog()["text"].items():
        spans = []
        for pattern in rule["compiled"]:
            for match in pattern.finditer(folded):
                if rule.get("request") and _negated(folded, match.start()):
                    continue
                spans.append((match.start(), match.end()))
                if len(spans) >= 5:
                    break
        if spans:
            start, end = min(spans)
            found.append(new_signal(rule_id, text[start:end].strip()[:200], sorted(set(spans))))
    return found


def merge(signals: list[dict]) -> list[dict]:
    """Una tarjeta por señal; acumula las posiciones a resaltar."""
    merged: dict[str, dict] = {}
    for signal in signals:
        key = signal["id"] if signal["id"] != "S_AI_SIGNAL" else f"{signal['id']}:{signal['label']}"
        if key in merged:
            merged[key]["spans"] = sorted(set(merged[key]["spans"] + signal["spans"]))
        else:
            merged[key] = signal
    return list(merged.values())


def escalate(signals: list[dict]) -> list[dict]:
    """La prisa o la emoción pesan solo cuando acompañan a una petición."""
    has_request = any(s["request"] for s in signals)
    if has_request:
        for signal in signals:
            if signal["escalate"] and signal["severity"] == "info":
                signal["severity"] = "moderate"
    return signals
