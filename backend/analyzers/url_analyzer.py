"""Capa 2: análisis de enlaces y dominios SIN visitarlos (no hay riesgo SSRF:
nunca se abre una conexión hacia la dirección que escribe el usuario)."""
import ipaddress
import re
from functools import lru_cache
from urllib.parse import unquote, urlsplit

import idna
import tldextract

from core.text import fold
from services import directory_service, dns_service, rdap_service

# Lista de sufijos públicos incluida en la biblioteca: no descarga nada.
_extract = tldextract.TLDExtract(suffix_list_urls=(), cache_dir=None)

SHORTENERS = {"bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "cutt.ly", "rb.gy", "s.id", "shorturl.at", "rebrand.ly", "tiny.cc", "t.ly", "lnkd.in", "acortar.link", "n9.cl", "wa.link"}
FREE_MAIL = {"gmail.com", "hotmail.com", "outlook.com", "live.com", "yahoo.com", "yahoo.es", "outlook.es", "hotmail.es", "icloud.com", "proton.me", "protonmail.com", "aol.com", "gmx.com", "mail.com", "yandex.com"}
DANGEROUS_SCHEMES = {"javascript", "data", "vbscript", "file"}

_CONFUSABLES = str.maketrans({
    "0": "o", "1": "l", "3": "e", "5": "s",
    "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "у": "y", "і": "i", "ѕ": "s", "ԁ": "d", "ӏ": "l",
    "ο": "o", "α": "a", "ν": "v", "ı": "i", "ɡ": "g",
})


def skeleton(label: str) -> str:
    return fold(label).translate(_CONFUSABLES).replace("rn", "m").replace("vv", "w")


def _distance(a: str, b: str) -> int:
    if abs(len(a) - len(b)) > 2:
        return 3
    previous = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        current = [i]
        for j, cb in enumerate(b, 1):
            current.append(min(previous[j] + 1, current[-1] + 1, previous[j - 1] + (ca != cb)))
        previous = current
    return previous[-1]


def to_unicode(host: str) -> str:
    labels = []
    for label in host.split("."):
        if label.startswith("xn--"):
            try:
                label = idna.decode(label)
            except (idna.IDNAError, UnicodeError):
                pass
        labels.append(label)
    return ".".join(labels)


def to_ascii(host: str) -> str:
    try:
        return host.encode("ascii").decode()
    except UnicodeError:
        pass
    try:
        return idna.encode(host, uts46=True).decode()
    except (idna.IDNAError, UnicodeError):
        return ".".join(l if l.isascii() else "xn--" + l.encode("punycode").decode() for l in host.split("."))


@lru_cache(maxsize=256)
def split_domain(host: str) -> tuple[str, str]:
    """(subdominio, dominio registrado)."""
    parts = _extract(host)
    if parts.suffix and parts.domain:
        registered = f"{parts.domain}.{parts.suffix}"
        return parts.subdomain, registered
    labels = host.split(".")
    if len(labels) <= 2:
        return "", host
    return ".".join(labels[:-2]), ".".join(labels[-2:])


def domain_matches(host: str, domains) -> bool:
    for domain in domains:
        if domain == "gob.pe":
            if host in ("gob.pe", "www.gob.pe"):
                return True
        elif host == domain or host.endswith("." + domain):
            return True
    return False


def official_owner(host: str) -> dict | None:
    return next((e for e in directory_service.entities() if domain_matches(host, e["domains"])), None)


def lookalike_of(host: str) -> dict | None:
    """Entidad del directorio a la que este dominio (no oficial) parece imitar."""
    if not host or official_owner(host):
        return None
    registered = split_domain(host)[1]
    if registered in FREE_MAIL:
        return None
    label = skeleton(to_unicode(registered).split(".")[0])
    compact, pieces = label.replace("-", ""), label.split("-")
    for entity in directory_service.entities():
        for domain in entity["domains"]:
            if domain == "gob.pe":
                continue
            official = skeleton(domain.split(".")[0])
            if label == official and len(official) >= 3:
                return entity
            if len(official) >= 5 and _distance(label, official) <= (2 if len(official) >= 10 else 1):
                return entity
        for token in entity.get("brand_tokens", []):
            token = skeleton(token)
            if (len(token) >= 5 and token in compact) or token in pieces:
                return entity
    return None


def brand_in_parts(text: str) -> dict | None:
    """Marca presente en subdominio o ruta."""
    pieces = re.split(r"[^a-z0-9]+", skeleton(text))
    compact = "".join(pieces)
    for entity in directory_service.entities():
        for token in entity.get("brand_tokens", []):
            token = skeleton(token)
            if token in pieces or (len(token) >= 6 and token in compact):
                return entity
    return None


def _looks_like_ip(host: str) -> ipaddress._BaseAddress | None:
    try:
        return ipaddress.ip_address(host.strip("[]"))
    except ValueError:
        pass
    # Formas disfrazadas: 2130706433, 0x7f.0.0.1, 127.1
    if re.fullmatch(r"(0x[0-9a-f]+|\d+)(\.(0x[0-9a-f]+|\d+)){0,3}", host):
        try:
            nums = [int(p, 16) if p.startswith("0x") else int(p) for p in host.split(".")]
            value = 0
            for i, n in enumerate(nums[:-1]):
                value |= n << (8 * (3 - i))
            return ipaddress.ip_address(value | nums[-1])
        except (ValueError, OverflowError):
            return None
    return None


def analyze(raw: str, mentioned: list[dict] | None = None, *, network: bool = True) -> dict:
    """Devuelve partes del enlace, señales [(id, evidencia)] y datos verificados."""
    mentioned = mentioned or []
    raw = raw.strip()
    result = {
        "input": raw[:300], "valid": False, "host": "", "registered_domain": "", "parts": None,
        "signals": [], "checked": [], "unavailable": [], "official": None, "dns": None, "rdap": None,
    }
    text = re.sub(r"(?i)^hxxp", "http", raw).replace("[.]", ".")
    scheme_match = re.match(r"^([a-zA-Z][a-zA-Z0-9+.-]*):", text)
    scheme = scheme_match.group(1).lower() if scheme_match else ""
    if scheme in DANGEROUS_SCHEMES:
        result["signals"].append(("S_DANGEROUS_SCHEME", f"{scheme}:"))
        return result
    had_scheme = scheme in ("http", "https")
    if not had_scheme:
        text = "http://" + text
    try:
        parts = urlsplit(text.replace("\\", "/"))
        host = (parts.hostname or "").rstrip(".")
        port = parts.port
    except ValueError:
        return result
    ip = _looks_like_ip(host)
    if not host or (not ip and ("." not in host or re.search(r"[\s%/]", host))):
        return result

    ascii_host = host if ip else to_ascii(host)
    subdomain, registered = ("", host) if ip else split_domain(ascii_host)
    result.update(valid=True, host=to_unicode(ascii_host), registered_domain=to_unicode(registered))

    userinfo = parts.netloc.rsplit("@", 1)[0] + "@" if "@" in parts.netloc else ""
    path = parts.path[:60] + ("…" if len(parts.path) > 60 else "")
    result["parts"] = {
        "scheme": f"{parts.scheme}://" if had_scheme else "",
        "userinfo": userinfo[:60],
        "subdomain": to_unicode(subdomain) + "." if subdomain else "",
        "registered": to_unicode(registered) if not ip else host,
        "rest": (f":{port}" if port else "") + path + ("?…" if parts.query else ""),
    }
    signals = result["signals"]
    if userinfo:
        signals.append(("S_AT_IN_URL", userinfo))
    if had_scheme and parts.scheme == "http":
        signals.append(("S_NO_HTTPS", "http://"))

    if ip:
        signals.append(("S_IP_HOST", host))
        if not ip.is_global:
            result["checked"].append("La dirección numérica es de una red interna o reservada. No se consultó.")
        return result

    if any(l.startswith("xn--") for l in ascii_host.split(".")):
        signals.append(("S_PUNYCODE", f"{to_unicode(ascii_host)} se escribe en realidad {ascii_host}"))
    if registered in SHORTENERS:
        signals.append(("S_SHORTENER", registered))
        result["unavailable"].append("No seguimos el enlace acortado, así que no sabemos el destino final.")

    owner = official_owner(ascii_host)
    if owner:
        result["official"] = directory_service.public(owner)
        result["checked"].append(f"El dominio {registered} está registrado en nuestro directorio como de {owner['official_name']}. Eso no garantiza que el mensaje sea auténtico.")
    else:
        imitated = lookalike_of(ascii_host)
        if imitated:
            signals.append(("S_LOOKALIKE", f"{result['registered_domain']} no es un dominio conocido de {imitated['official_name']}"))
        else:
            inner = brand_in_parts(f"{to_unicode(subdomain)}/{unquote(parts.path)}")
            if inner:
                signals.append(("S_BRAND_IN_SUBDOMAIN", f"Aparece «{inner['official_name']}», pero el dueño de la página es {result['registered_domain']}"))
            elif mentioned and registered not in SHORTENERS:
                allowed = set().union(*(directory_service.authorized_domains(e) for e in mentioned))
                relevant = [e for e in mentioned if e["category"] != "comunicacion"]
                if relevant and not domain_matches(ascii_host, allowed):
                    signals.append(("S_BODY_ENTITY_MISMATCH", f"Se nombra a {relevant[0]['official_name']} y el enlace es de {result['registered_domain']}"))

    if network:
        _network_checks(result, registered, owner is not None)
    return result


def _network_checks(result: dict, registered: str, official: bool) -> None:
    dns_info = dns_service.check_domain(registered)
    result["dns"] = dns_info
    shown = to_unicode(registered)
    if dns_info["status"] == "not_found" and not official:
        note = " (es un dominio de ejemplo reservado)" if dns_info["reserved"] else ""
        result["signals"].append(("S_DOMAIN_NOT_FOUND", f"{shown} no existe en el sistema de nombres{note}"))
        result["checked"].append(f"Consultamos DNS: el dominio {shown} no existe{note}.")
        return
    if dns_info["status"] == "unknown":
        result["unavailable"].append(f"No pudimos comprobar el dominio {shown} en este momento. Puedes continuar con las demás señales.")
        return
    if dns_info["status"] == "exists":
        result["checked"].append(f"Consultamos DNS: el dominio {shown} existe. Que exista no significa que sea confiable.")
        if not official and registered not in SHORTENERS:
            age = rdap_service.domain_age_days(registered)
            result["rdap"] = age
            if age["status"] == "ok":
                result["checked"].append(f"El dominio {shown} se registró el {age['registered']}.")
                if age["days"] is not None and age["days"] < 90:
                    result["signals"].append(("S_NEW_DOMAIN", f"Registrado hace {age['days']} días"))
            elif age["status"] == "unavailable":
                result["unavailable"].append(f"No hay datos públicos sobre la antigüedad de {shown}.")
