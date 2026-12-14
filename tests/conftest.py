import json
import os
import sys
from pathlib import Path

import dns.exception
import dns.resolver
import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

# Las pruebas nunca usan la red ni AWS.
os.environ["ENABLE_DNS"] = "true"  # con un resolvedor simulado
os.environ["ENABLE_RDAP"] = "false"
for name in ("BEDROCK_MODEL_ID", "CATALOG_BUCKET", "QUOTA_TABLE"):
    os.environ.pop(name, None)

from handlers import analyze, audio, catalog, extract  # noqa: E402
from handlers.common import make_handler  # noqa: E402
from services import dns_service  # noqa: E402

_HANDLER = make_handler({**analyze.ROUTES, **extract.ROUTES, **audio.ROUTES, **catalog.ROUTES})


def fake_resolver(mode: str):
    def resolve(name, rtype):
        if mode == "not_found":
            raise dns.resolver.NXDOMAIN()
        if mode == "error":
            raise dns.exception.Timeout()
        if rtype == "A":
            return ["192.0.2.10"]
        if rtype == "MX":
            return ["mail.example.net"]
        raise dns.resolver.NoAnswer()

    return resolve


@pytest.fixture(autouse=True)
def fake_dns(monkeypatch):
    def use(mode="exists"):
        monkeypatch.setattr(dns_service, "resolve_function", fake_resolver(mode))

    use()
    return use


def call(method, path, body=None, query=None, content_type="application/json"):
    event = {
        "rawPath": path,
        "requestContext": {"http": {"method": method}},
        "headers": {"content-type": content_type},
        "queryStringParameters": query or {},
        "body": body if isinstance(body, str) else json.dumps(body) if body is not None else "",
    }
    response = _HANDLER(event, None)
    return response["statusCode"], json.loads(response["body"])


@pytest.fixture
def api():
    return call
