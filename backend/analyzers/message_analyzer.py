"""Flujo común de las seis capas para mensajes, correos y enlaces."""
import secrets
import time

from analyzers import contextual_analyzer, email_analyzer, url_analyzer
from core import privacy, risk_engine, rules_engine
from core.text import clean, extract_urls, segments
from services import bedrock_service, directory_service, metrics

MAX_LINKS = 3
SEVERITY_ORDER = {"strong": 0, "moderate": 1, "info": 2}


def _join(items: list[str]) -> str:
    if len(items) < 2:
        return "".join(items)
    return ", ".join(items[:-1]) + " y " + items[-1]


def _summary(signals: list[dict], level: str) -> str:
    main = [s["label"].lower() for s in signals if s["severity"] != "info"][:3]
    if main:
        return f"Lo más importante: {_join(main)}."
    if signals:
        return "Solo encontramos detalles menores, sin una petición claramente riesgosa."
    if level == "incomplete":
        return "No tenemos suficiente información para revisarlo bien."
    return "No encontramos señales conocidas de engaño en lo que nos compartiste."


def _add(signals: list, pairs, text: str) -> None:
    for signal_id, evidence in pairs:
        start = text.find(evidence)
        spans = [(start, start + len(evidence))] if evidence and start >= 0 else []
        signals.append(rules_engine.new_signal(signal_id, evidence[:220], spans))


def run(*, input_type: str, text: str, country: str = "PE", mail: dict | None = None, link: str | None = None, use_ai: bool = True, network: bool = True) -> dict:
    started = time.time()
    cleaned, invisible = clean(text)
    masked, masked_kinds = privacy.mask_sensitive(cleaned)

    signals = rules_engine.detect(masked)
    if invisible:
        signals.append(rules_engine.new_signal("S_INVISIBLE_CHARS"))
    checked, unavailable, links, sender = [], [], [], None
    mentioned = directory_service.find_mentions(masked, country)

    if mail is not None:
        found = email_analyzer.analyze_sender(mail, country, network=network)
        _add(signals, found["signals"], masked)
        checked += found["checked"]
        unavailable += found["unavailable"]
        sender = found["sender"]
        for entity in found["entities"]:
            if entity["id"] not in {m["id"] for m in mentioned}:
                mentioned.insert(0, entity)
        if mail.get("from_file"):
            extra = email_analyzer.header_findings(mail)
            _add(signals, extra["signals"], masked)
            checked += extra["checked"]
            unavailable += extra["unavailable"]
        else:
            unavailable.append("No se comprobó la autenticidad del envío (SPF, DKIM, DMARC): para eso hace falta el archivo original del correo.")

    # --- Enlaces (nunca se visitan) ---
    targets = [link] if link else []
    targets += [u for u, _, _ in extract_urls(cleaned)]
    if mail:
        targets += [href for href, _ in mail.get("html_links", []) if href.lower().startswith(("http://", "https://"))]
    targets = list(dict.fromkeys(t for t in targets if t))
    for target in targets[:MAX_LINKS]:
        info = url_analyzer.analyze(target, mentioned, network=network)
        if not info["valid"] and not info["signals"]:
            continue
        for signal_id, evidence in info["signals"]:
            position = masked.find(target)
            spans = [(position, position + len(target))] if position >= 0 else []
            signals.append(rules_engine.new_signal(signal_id, evidence[:220], spans))
        checked += info["checked"]
        unavailable += info["unavailable"]
        links.append({k: info[k] for k in ("input", "valid", "host", "registered_domain", "parts", "official", "dns", "rdap")})
    if len(targets) > MAX_LINKS:
        unavailable.append(f"Solo revisamos los primeros {MAX_LINKS} enlaces.")
    if links:
        unavailable.append("No abrimos ningún enlace ni consultamos listas de reputación: que no haya alertas no significa que sea seguro.")

    signals = rules_engine.escalate(rules_engine.merge(signals))
    category = contextual_analyzer.classify(masked, signals)
    category_ids = {c["id"] for c in contextual_analyzer.categories()}

    too_short = len(masked) < 15 and not links and not sender
    dns_failed = any((l.get("dns") or {}).get("status") == "unknown" for l in links) or bool(sender and (sender.get("dns") or {}).get("status") == "unknown")
    missing_sender = mail is not None and sender is None
    incomplete = too_short or dns_failed or missing_sender
    risk = risk_engine.evaluate(signals, has_link=bool(links), incomplete=incomplete)

    # --- IA: explica y puede añadir sospechas; jamás baja el riesgo ---
    ai = {"status": "disabled"}
    if use_ai and masked:
        context = {"nivel_por_reglas": risk["level"], "senales": [s["label"] for s in signals], "entidades_del_directorio": [m["official_name"] for m in mentioned]}
        ai = bedrock_service.interpret(masked, context, category_ids)
    if ai["status"] == "ok":
        known = [s["evidence"].lower() for s in signals if s["evidence"]]
        for item in ai["signals"]:
            quote = item["evidence"].lower()
            if any(quote in k or k in quote for k in known):
                continue
            signal = rules_engine.new_signal("S_AI_SIGNAL", item["evidence"])
            signal.update(label=item["title"], explanation=item["explanation"])
            position = masked.lower().find(quote)
            signal["spans"] = [(position, position + len(quote))] if position >= 0 else []
            signals.append(signal)
        if any(s["id"] == "S_AI_SIGNAL" for s in signals) and risk["level"] in ("none", "incomplete"):
            risk = {"level": "verify", "reason": "El análisis inteligente observó algo que conviene comprobar.", **risk_engine.LEVELS["verify"]}
        if category["id"] == "desconocida" and ai["category"]:
            category = contextual_analyzer.category_by_id(ai["category"])

    signals.sort(key=lambda s: SEVERITY_ORDER[s["severity"]])
    spans = [(a, b, s["id"]) for s in signals for a, b in s["spans"]]
    plan_id = category["plan"] if risk["level"] in ("high", "verify") else "verificar_general"
    official = []
    for entity in mentioned[:3]:
        official.append(directory_service.public(entity))

    result = {
        "analysis_id": secrets.token_hex(8),
        "input_type": input_type,
        "risk": risk,
        "summary": _summary(signals, risk["level"]),
        "category": {"id": category["id"], "label": category["label"]},
        "message": segments(masked, spans) if masked else [],
        "masked_types": masked_kinds,
        "signals": [{k: s[k] for k in ("id", "label", "severity", "kind", "explanation", "evidence", "action", "limitation")} for s in signals],
        "sender": sender,
        "links": links,
        "entities": official,
        "entity_notice": None if official or not (mail or links) else "No contamos con información oficial verificada sobre esta entidad. Eso no significa que no exista.",
        "evidence": {
            "comprobadas": list(dict.fromkeys(checked)),
            "sospechas": [s["label"] for s in signals if s["kind"] == "sospecha"],
            "no_disponibles": list(dict.fromkeys(unavailable)),
        },
        "questions": contextual_analyzer.questions_for(category),
        "plan_id": plan_id,
        "learning_case_ids": category["cases"],
        "ai": {
            "status": ai["status"],
            "explanation": ai.get("explanation", ""),
            "summary": ai.get("summary", ""),
            "limitations": ai.get("limitations", []),
        },
    }
    metrics.emit("Analisis", InputType=input_type, RiskLevel=risk["level"])
    metrics.emit("LatenciaAnalisis", round((time.time() - started) * 1000), "Milliseconds", InputType=input_type)
    metrics.emit("Interpretacion", AiStatus=ai["status"])
    return result
