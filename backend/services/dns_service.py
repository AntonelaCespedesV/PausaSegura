"""Consultas DNS (A, AAAA, MX, SPF y DMARC publicados).

Consultar DNS no valida el correo recibido ni demuestra que exista un buzón.
No se envían correos ni se hacen sondeos SMTP.
"""
import logging
from concurrent.futures import ThreadPoolExecutor

import dns.exception
import dns.resolver

from config import flag

log = logging.getLogger("pausasegura")

RESERVED_SUFFIXES = (".example", ".test", ".invalid", ".localhost")


def _default_resolve(name: str, rtype: str) -> list[str]:
    resolver = dns.resolver.Resolver()
    resolver.timeout = 2.0
    resolver.lifetime = 3.0
    answer = resolver.resolve(name, rtype)
    if rtype == "TXT":
        return [b"".join(r.strings).decode("utf-8", "replace") for r in answer]
    if rtype == "MX":
        return [str(r.exchange).rstrip(".") for r in answer]
    return [r.to_text() for r in answer]


# Se sustituye en las pruebas para no depender de la red.
resolve_function = _default_resolve


def _query(name: str, rtype: str) -> tuple[str, list[str]]:
    """Estado: ok | no_answer | nxdomain | error."""
    try:
        return "ok", resolve_function(name, rtype)
    except dns.resolver.NXDOMAIN:
        return "nxdomain", []
    except dns.resolver.NoAnswer:
        return "no_answer", []
    except (dns.exception.DNSException, OSError) as exc:
        log.info("dns_temporary_error type=%s rtype=%s", type(exc).__name__, rtype)
        return "error", []


def check_domain(domain: str) -> dict:
    """Devuelve status: exists | not_found | unknown (error temporal) | skipped."""
    result = {
        "domain": domain, "status": "skipped", "a": [], "aaaa": [], "mx": [], "spf": None, "dmarc": None,
        "reserved": domain.endswith(RESERVED_SUFFIXES),
    }
    if not flag("ENABLE_DNS", True) or not domain:
        return result
    queries = {"a": (domain, "A"), "aaaa": (domain, "AAAA"), "mx": (domain, "MX"), "txt": (domain, "TXT"), "dmarc": (f"_dmarc.{domain}", "TXT")}
    with ThreadPoolExecutor(max_workers=len(queries)) as pool:
        futures = {k: pool.submit(_query, *v) for k, v in queries.items()}
        answers = {k: f.result() for k, f in futures.items()}

    main = [answers[k][0] for k in ("a", "aaaa", "mx", "txt")]
    if "ok" in main or "no_answer" in main:
        result["status"] = "exists"
    elif "nxdomain" in main:
        result["status"] = "not_found"
    else:
        result["status"] = "unknown"

    for key in ("a", "aaaa", "mx"):
        result[key] = answers[key][1][:5]
    if answers["txt"][0] != "error":
        result["spf"] = next((t[:300] for t in answers["txt"][1] if t.lower().startswith("v=spf1")), "")
    if answers["dmarc"][0] != "error":
        result["dmarc"] = next((t[:300] for t in answers["dmarc"][1] if t.lower().startswith("v=dmarc1")), "")
    return result
