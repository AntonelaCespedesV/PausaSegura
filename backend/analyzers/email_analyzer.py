"""Análisis de correos: campos sueltos o archivo .eml/encabezados.

El HTML nunca se muestra ni se ejecuta: solo se lee como texto con html.parser.
No se cargan imágenes, no se siguen enlaces y no se abren adjuntos.
"""
import re
from email import policy
from email.parser import BytesParser
from email.utils import parseaddr
from html.parser import HTMLParser

from analyzers import url_analyzer
from core import validators
from services import directory_service, dns_service, rdap_service

DANGEROUS_EXT = {"exe", "scr", "js", "jse", "vbs", "vbe", "bat", "cmd", "com", "pif", "msi", "apk", "jar", "iso", "img", "hta", "lnk", "ps1", "html", "htm", "svg", "zip", "rar", "7z", "docm", "xlsm"}


class _Reader(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.text: list[str] = []
        self.links: list[tuple[str, str]] = []
        self.remote_images = 0
        self._skip = 0
        self._href = None
        self._anchor: list[str] = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ("script", "style", "head", "title"):
            self._skip += 1
        elif tag == "a" and attrs.get("href"):
            self._href, self._anchor = attrs["href"], []
        elif tag == "img" and str(attrs.get("src", "")).lower().startswith(("http:", "https:", "//")):
            self.remote_images += 1
        elif tag in ("br", "p", "div", "tr", "li", "h1", "h2", "h3"):
            self.text.append("\n")

    def handle_endtag(self, tag):
        if tag in ("script", "style", "head", "title") and self._skip:
            self._skip -= 1
        elif tag == "a" and self._href:
            self.links.append((self._href, "".join(self._anchor).strip()))
            self._href = None

    def handle_data(self, data):
        if not self._skip:
            self.text.append(data)
            if self._href:
                self._anchor.append(data)


def _header(message, name: str) -> str:
    try:
        value = message.get(name)
        return re.sub(r"\s+", " ", str(value)).strip()[:1000] if value else ""
    except Exception:  # noqa: BLE001 - cabeceras mal formadas
        return ""


def _auth_results(message) -> dict:
    try:
        values = [str(v) for v in message.get_all("Authentication-Results", [])]
        spf_header = [str(v) for v in message.get_all("Received-SPF", [])]
    except Exception:  # noqa: BLE001
        return {"present": False}
    found: dict = {"present": bool(values or spf_header), "server": "", "spf": None, "dkim": None, "dmarc": None}
    if values:
        found["server"] = values[0].split(";")[0].strip()[:100]
    joined = " ".join(values).lower()
    for key in ("spf", "dkim", "dmarc"):
        match = re.search(rf"\b{key}\s*=\s*([a-z]+)", joined)
        if match:
            found[key] = match.group(1)
    if not found["spf"] and spf_header:
        found["spf"] = spf_header[0].split()[0].lower()[:20]
    return found


def parse_eml(data: bytes) -> dict:
    message = BytesParser(policy=policy.default).parsebytes(data)
    name, address = parseaddr(_header(message, "From"))
    plain, html_text, links, attachments, remote_images = [], [], [], [], 0
    for index, part in enumerate(message.walk()):
        if index > 60:
            break
        if part.is_multipart():
            continue
        try:
            filename = part.get_filename()
            ctype = part.get_content_type()
        except Exception:  # noqa: BLE001
            continue
        if filename or part.get_content_disposition() == "attachment":
            attachments.append((filename or "(sin nombre)")[:150])
            continue
        if ctype not in ("text/plain", "text/html"):
            continue
        try:
            content = part.get_content()
        except Exception:  # noqa: BLE001 - codificación desconocida
            content = (part.get_payload(decode=True) or b"").decode("utf-8", "replace")
        content = content[:100_000]
        if ctype == "text/plain":
            plain.append(content)
        else:
            reader = _Reader()
            reader.feed(content)
            reader.close()
            html_text.append("".join(reader.text))
            links += reader.links[:30]
            remote_images += reader.remote_images
    body = "\n".join(plain).strip() or re.sub(r"\n\s*\n+", "\n\n", "".join(html_text)).strip()
    try:
        received = len(message.get_all("Received", []))
    except Exception:  # noqa: BLE001
        received = 0
    return {
        "sender": address.strip(), "display_name": name.strip()[:150], "subject": _header(message, "Subject")[:300],
        "body": body[: 7000], "reply_to": parseaddr(_header(message, "Reply-To"))[1], "return_path": parseaddr(_header(message, "Return-Path"))[1],
        "date": _header(message, "Date")[:80], "message_id": _header(message, "Message-ID")[:200], "received_hops": received,
        "auth": _auth_results(message), "html_links": links, "attachments": attachments[:20], "remote_images": remote_images,
    }


def _domain_of(address: str) -> str:
    return url_analyzer.to_ascii(address.rsplit("@", 1)[1].strip(" >.").lower()) if "@" in address else ""


def _registered(address: str) -> str:
    domain = _domain_of(address)
    return url_analyzer.split_domain(domain)[1] if domain else ""


def analyze_sender(mail: dict, user_country: str, *, network: bool = True) -> dict:
    """Señales y hechos sobre el remitente. mail usa las claves de parse_eml."""
    out = {"signals": [], "checked": [], "unavailable": [], "sender": None, "entities": []}
    address = mail.get("sender", "")
    display = mail.get("display_name", "")
    signals = out["signals"]

    if not address or not validators.is_email(address):
        out["unavailable"].append("Falta la dirección completa del remitente (algo como nombre@empresa.com), así que no pudimos comprobarla.")
        claimed = directory_service.find_mentions(f"{display} {mail.get('subject', '')}", user_country)
        out["entities"] = claimed
        return out

    local, _ = address.rsplit("@", 1)
    domain = _domain_of(address)
    registered = url_analyzer.split_domain(domain)[1]
    shown = url_analyzer.to_unicode(domain)
    claimed = directory_service.find_mentions(f"{display} | {re.sub(r'[._+-]+', ' ', local)} | {mail.get('subject', '')}", user_country)
    claimed = [e for e in claimed if e["category"] != "comunicacion" or e["_alias"] in display.lower()]
    out["entities"] = claimed

    owner = url_analyzer.official_owner(domain)
    imitated = None if owner else url_analyzer.lookalike_of(domain)
    sender = {"address": address[:200], "display_name": display, "domain": shown, "registered_domain": url_analyzer.to_unicode(registered), "official_of": owner["official_name"] if owner else None, "dns": None, "rdap": None}
    out["sender"] = sender

    matches_claim = bool(claimed) and url_analyzer.domain_matches(domain, set().union(*(directory_service.authorized_domains(e) for e in claimed)))
    if claimed and not matches_claim:
        name = claimed[0]["official_name"]
        if registered in url_analyzer.FREE_MAIL:
            signals.append(("S_FREE_MAIL", f"Dice ser {name} y escribe desde {registered}"))
        else:
            known = ", ".join(sorted(claimed[0]["domains"]))
            signals.append(("S_ENTITY_DOMAIN_MISMATCH", f"Dice ser {name} y escribe desde {shown}. Dominio oficial conocido: {known}"))
    elif matches_claim or owner:
        name = (owner or claimed[0])["official_name"]
        out["checked"].append(f"El dominio {shown} coincide con uno conocido de {name}. Eso no verifica al remitente: una dirección de correo puede falsificarse.")

    if imitated:
        signals.append(("S_LOOKALIKE", f"{shown} se parece a {imitated['official_name']} pero no es su dominio"))
        if imitated not in claimed:
            out["entities"] = claimed or [imitated]
    elif not owner and url_analyzer.brand_in_parts(url_analyzer.split_domain(domain)[0]):
        signals.append(("S_BRAND_IN_SUBDOMAIN", f"La dirección {shown} pertenece en realidad a {registered}"))

    if "xn--" in domain:
        signals.append(("S_PUNYCODE", f"{shown} se escribe en realidad {domain}"))

    reply = mail.get("reply_to", "")
    if reply and _registered(reply) and _registered(reply) != registered:
        signals.append(("S_REPLYTO_MISMATCH", f"Las respuestas irían a {_domain_of(reply)}, no a {shown}"))
    back = mail.get("return_path", "")
    if back and _registered(back) and _registered(back) != registered:
        signals.append(("S_RETURNPATH_MISMATCH", f"Dirección de devolución en {_domain_of(back)}"))

    if network:
        dns_info = dns_service.check_domain(domain)
        sender["dns"] = dns_info
        if dns_info["status"] == "not_found" and not owner:
            note = " (es un dominio de ejemplo reservado)" if dns_info["reserved"] else ""
            signals.append(("S_DOMAIN_NOT_FOUND", f"{shown} no existe en el sistema de nombres{note}"))
            out["checked"].append(f"Consultamos DNS: el dominio {shown} no existe{note}.")
        elif dns_info["status"] == "unknown":
            out["unavailable"].append(f"No pudimos comprobar el dominio {shown} en este momento. Puedes continuar con las demás señales.")
        elif dns_info["status"] == "exists":
            mail_note = "tiene servidores para recibir correo" if dns_info["mx"] else "no publica servidores para recibir correo (esto por sí solo no prueba nada)"
            out["checked"].append(f"Consultamos DNS: el dominio {shown} existe y {mail_note}.")
            if not owner:
                age = rdap_service.domain_age_days(registered)
                sender["rdap"] = age
                if age["status"] == "ok":
                    out["checked"].append(f"El dominio {registered} se registró el {age['registered']}.")
                    if age["days"] is not None and age["days"] < 90:
                        signals.append(("S_NEW_DOMAIN", f"Registrado hace {age['days']} días"))

    out["unavailable"].append("No comprobamos si ese buzón concreto existe; solo el dominio.")
    return out


def header_findings(mail: dict) -> dict:
    """Señales que solo existen cuando se entrega el .eml o los encabezados."""
    out = {"signals": [], "checked": [], "unavailable": []}
    auth = mail.get("auth") or {"present": False}
    if auth.get("present"):
        summary = ", ".join(f"{k.upper()}: {auth[k]}" for k in ("spf", "dkim", "dmarc") if auth.get(k))
        out["checked"].append(f"Las cabeceras declaran {summary or 'resultados de autenticación'}. Es información declarada en el archivo, no una verificación hecha por nosotros.")
        failed = [k.upper() for k in ("spf", "dkim", "dmarc") if auth.get(k) in ("fail", "softfail", "permerror")]
        if failed:
            out["signals"].append(("S_AUTH_FAIL", f"Resultado declarado como fallido: {', '.join(failed)}"))
        elif any(auth.get(k) == "pass" for k in ("spf", "dkim", "dmarc")):
            out["checked"].append("Un resultado satisfactorio no garantiza que el mensaje sea legítimo: un estafador puede autenticar su propio dominio.")
    else:
        out["unavailable"].append("El contenido no trae resultados de autenticación (SPF, DKIM o DMARC).")

    for filename in mail.get("attachments", []):
        pieces = filename.lower().split(".")
        if len(pieces) > 1 and pieces[-1] in DANGEROUS_EXT:
            double = " (usa doble extensión para disimular)" if len(pieces) > 2 and pieces[-2] in ("pdf", "doc", "docx", "jpg", "png", "xls", "xlsx") else ""
            out["signals"].append(("S_DANGEROUS_ATTACHMENT", f"{filename}{double}"))

    if mail.get("remote_images"):
        out["signals"].append(("S_TRACKING_PIXEL", f"{mail['remote_images']} imagen(es) externas, no cargadas"))

    for href, anchor in mail.get("html_links", []):
        shown = re.search(r"(?i)\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", anchor or "")
        if not shown or not href.lower().startswith(("http://", "https://")):
            continue
        real = url_analyzer.analyze(href, network=False)
        if not real["valid"]:
            continue
        text_domain = url_analyzer.split_domain(url_analyzer.to_ascii(shown.group(1).lower()))[1]
        real_domain = url_analyzer.split_domain(url_analyzer.to_ascii(real["host"]))[1]
        if text_domain != real_domain:
            out["signals"].append(("S_LINK_TEXT_MISMATCH", f"Muestra {shown.group(1)} y lleva a {real['registered_domain']}"))
    return out
