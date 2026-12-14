"""Antigüedad del dominio mediante RDAP.

Protección contra SSRF: el destino inicial es fijo (rdap.org), el único dato del
usuario es un nombre de dominio validado dentro de la ruta, y las redirecciones
solo se siguen si son https hacia una dirección pública.
No todas las terminaciones (por ejemplo .pe o .es) publican estos datos.
"""
import ipaddress
import json
import logging
import re
import socket
import urllib.error
import urllib.request
from datetime import datetime, timezone
from urllib.parse import urlsplit

from config import flag

log = logging.getLogger("pausasegura")

_DOMAIN_RE = re.compile(r"^(?=.{3,253}$)(?:[a-z0-9-]{1,63}\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$")


def _public_host(host: str) -> bool:
    try:
        infos = socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)
    except OSError:
        return False
    return bool(infos) and all(ipaddress.ip_address(i[4][0]).is_global for i in infos)


class _SafeRedirect(urllib.request.HTTPRedirectHandler):
    max_redirections = 2

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parts = urlsplit(newurl)
        if parts.scheme != "https" or parts.port not in (None, 443) or not _public_host(parts.hostname or ""):
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def domain_age_days(domain: str) -> dict:
    """{status: ok|unavailable|skipped, days, registered}"""
    result = {"status": "skipped", "days": None, "registered": None}
    if not flag("ENABLE_RDAP", True) or not _DOMAIN_RE.match(domain or ""):
        return result
    result["status"] = "unavailable"
    try:
        opener = urllib.request.build_opener(_SafeRedirect())
        req = urllib.request.Request(f"https://rdap.org/domain/{domain}", headers={"Accept": "application/rdap+json", "User-Agent": "PausaSegura/1.0"})
        with opener.open(req, timeout=3) as response:
            data = json.loads(response.read(200_000))
        for event in data.get("events", []):
            if event.get("eventAction") == "registration":
                when = datetime.fromisoformat(event["eventDate"].replace("Z", "+00:00"))
                if when.tzinfo is None:
                    when = when.replace(tzinfo=timezone.utc)
                result.update(status="ok", registered=when.date().isoformat(), days=(datetime.now(timezone.utc) - when).days)
    except (urllib.error.URLError, OSError, ValueError, KeyError) as exc:
        log.info("rdap_unavailable type=%s", type(exc).__name__)
    return result
