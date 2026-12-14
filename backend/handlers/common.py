"""Adaptador API Gateway (HTTP API, formato 2.0): validación, errores y registro
sin contenido del usuario."""
import base64
import json
import logging
import time

from config import MAX_BODY_BYTES, env
from core.validators import ValidationError

log = logging.getLogger("pausasegura")
log.setLevel(logging.INFO)
if not logging.getLogger().handlers:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

SECURITY_HEADERS = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
}


def respond(status: int, payload: dict) -> dict:
    return {"statusCode": status, "headers": dict(SECURITY_HEADERS), "body": json.dumps(payload, ensure_ascii=False)}


def error(status: int, message: str) -> dict:
    return respond(status, {"ok": False, "error": {"message": message}})


def _body(event: dict) -> dict:
    raw = event.get("body") or ""
    if len(raw) > MAX_BODY_BYTES * 4 // 3:
        raise ValidationError("El contenido es demasiado grande.", 413)
    if event.get("isBase64Encoded"):
        raw = base64.b64decode(raw).decode("utf-8", "replace")
    if len(raw.encode()) > MAX_BODY_BYTES:
        raise ValidationError("El contenido es demasiado grande.", 413)
    headers = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    # Exigir JSON obliga a los navegadores de otros sitios a pasar por CORS.
    if "application/json" not in headers.get("content-type", ""):
        raise ValidationError("La solicitud debe enviarse como JSON.", 415)
    try:
        data = json.loads(raw or "{}")
    except (ValueError, RecursionError):
        raise ValidationError("No entendimos la solicitud.")
    if not isinstance(data, dict):
        raise ValidationError("No entendimos la solicitud.")
    return data


def make_handler(routes: dict):
    """routes: {(método, ruta): función(body, query) -> dict}."""

    def handler(event, context):
        started = time.time()
        http = event.get("requestContext", {}).get("http", {})
        method = http.get("method", "GET")
        path = (event.get("rawPath") or http.get("path") or "/").rstrip("/") or "/"
        status = 200
        try:
            function = routes.get((method, path))
            if not function:
                status = 405 if any(p == path for _, p in routes) else 404
                return error(status, "Esa dirección no existe en este servicio.")
            body = _body(event) if method == "POST" else {}
            query = event.get("queryStringParameters") or {}
            return respond(200, {"ok": True, "data": function(body, query)})
        except ValidationError as exc:
            status = exc.status
            return error(status, exc.message)
        except Exception as exc:  # noqa: BLE001 - nunca exponer trazas
            status = 500
            # Solo el tipo y la línea: el mensaje de la excepción podría incluir datos.
            frame = exc.__traceback__
            while frame and frame.tb_next:
                frame = frame.tb_next
            where = f"{frame.tb_frame.f_code.co_name}:{frame.tb_lineno}" if frame else "?"
            log.error("unhandled route=%s error=%s at=%s", path, type(exc).__name__, where)
            return error(status, "Algo falló de nuestro lado. Inténtalo otra vez en un momento.")
        finally:
            log.info("request method=%s route=%s status=%s ms=%d id=%s", method, path if (method, path) in routes else "unknown", status, (time.time() - started) * 1000, getattr(context, "aws_request_id", "local"))

    return handler


def stage_info() -> str:
    return env("STAGE", "local")
