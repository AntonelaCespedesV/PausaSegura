"""Clientes boto3 creados bajo demanda, con tiempos de espera cortos."""
from functools import lru_cache

from config import env


@lru_cache(maxsize=None)
def client(service: str, region: str | None = None, read_timeout: int = 15, attempts: int = 2):
    import boto3
    from botocore.config import Config

    cfg = Config(connect_timeout=3, read_timeout=read_timeout, retries={"max_attempts": attempts, "mode": "standard"})
    return boto3.client(service, region_name=region or env("AWS_REGION") or None, config=cfg)
