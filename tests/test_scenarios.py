"""Los 25 escenarios sintéticos pasan por el mismo motor que la aplicación."""
import base64
import json
from pathlib import Path

import pytest

CASES = json.loads((Path(__file__).resolve().parent.parent / "data" / "test_cases" / "cases.json").read_text("utf-8"))["cases"]


def request_for(case):
    data, country = case["input"], case["country"]
    if case["type"] == "message":
        return "/api/analyze/message", {"text": data["text"], "country": country}
    if case["type"] == "url":
        return "/api/analyze/url", {"url": data["url"], "country": country}
    if case["type"] == "eml":
        return "/api/analyze/email", {"mode": "file", "eml_base64": base64.b64encode(data["eml"].encode()).decode(), "country": country}
    return "/api/analyze/email", {"mode": "simple", "country": country, **data}


def test_there_are_25_cases():
    assert len(CASES) == 25


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_scenario(case, api, fake_dns):
    fake_dns(case.get("dns", "exists"))
    expected = case["expected"]
    status, payload = api("POST", *request_for(case))
    if "rejected" in expected:
        assert status == expected["rejected"] and payload["ok"] is False
        return
    assert status == 200, payload
    result = payload["data"]
    found = {s["id"] for s in result["signals"]}
    assert result["risk"]["level"] == expected["level"], (result["risk"], found)
    assert set(expected.get("signals", [])) <= found, found
    assert not set(expected.get("signals_absent", [])) & found, found
    if "category" in expected:
        assert result["category"]["id"] == expected["category"]
    if "plan" in expected:
        assert result["plan_id"] == expected["plan"]
    assert len(result["questions"]) >= expected.get("questions_min", 0)
    # La ruta recomendada debe existir.
    status, plan = api("POST", "/api/protection/plan", {"plan_id": result["plan_id"], "country": case["country"]})
    assert status == 200 and plan["data"]["steps"]
