"""Métricas agregadas en CloudWatch mediante Embedded Metric Format.

Solo se registran contadores y categorías. Nunca contenido del usuario.
"""
import json
import time

from config import env


def emit(name: str, value: float = 1, unit: str = "Count", **dimensions: str) -> None:
    if not env("AWS_LAMBDA_FUNCTION_NAME"):
        return
    dims = {k: str(v)[:40] for k, v in dimensions.items()}
    print(json.dumps({
        "_aws": {
            "Timestamp": int(time.time() * 1000),
            "CloudWatchMetrics": [{
                "Namespace": "PausaSegura",
                "Dimensions": [list(dims.keys())],
                "Metrics": [{"Name": name, "Unit": unit}],
            }],
        },
        name: value,
        **dims,
    }))
