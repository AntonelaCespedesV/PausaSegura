"""Cupo diario de llamadas a servicios de pago, guardado en DynamoDB.

La URL es pública y sin inicio de sesión: API Gateway limita la velocidad y esta
tabla limita el total diario para evitar un gasto inesperado. Solo guarda
"servicio#fecha" y un contador; ningún dato del usuario.
"""
import logging
import time
from datetime import datetime, timezone

from config import env, integer

from .aws_clients import client

log = logging.getLogger("pausasegura")

DEFAULT_LIMITS = {"bedrock": 400, "textract": 100, "polly": 300}


def allow(service: str) -> bool:
    table = env("QUOTA_TABLE")
    if not table:
        return True  # desarrollo local
    limit = integer(f"DAILY_LIMIT_{service.upper()}", DEFAULT_LIMITS.get(service, 100))
    if limit <= 0:
        return False
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    try:
        client("dynamodb").update_item(
            TableName=table,
            Key={"pk": {"S": f"{service}#{day}"}},
            UpdateExpression="ADD used :one SET expires_at = :ttl",
            ConditionExpression="attribute_not_exists(used) OR used < :max",
            ExpressionAttributeValues={
                ":one": {"N": "1"},
                ":max": {"N": str(limit)},
                ":ttl": {"N": str(int(time.time()) + 3 * 86400)},
            },
        )
        return True
    except Exception as exc:  # noqa: BLE001
        name = type(exc).__name__
        if name != "ConditionalCheckFailedException":
            log.warning("quota_check_failed service=%s error=%s", service, name)
        # Ante la duda no se gasta: el motor de reglas sigue funcionando.
        return False
