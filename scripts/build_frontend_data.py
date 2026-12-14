"""Genera las copias que la PWA usa sin conexión (guías, casos y directorio).

Ejecutar cada vez que cambie data/:  python scripts/build_frontend_data.py
"""
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
os.environ.pop("CATALOG_BUCKET", None)

from core import action_engine  # noqa: E402
from services import directory_service  # noqa: E402

OUT = ROOT / "frontend" / "data"


def guides() -> dict:
    lib = action_engine.library()
    result = {}
    for country in directory_service.countries():
        plans = {p: action_engine.build_plan(p, country) for p in lib["plans"]}
        situations = {}
        for key, definition in lib["situations"].items():
            steps = sorted(definition["steps"], key=lambda s: lib["steps"][s]["priority"])
            resolved = action_engine._resolve_steps(steps, country, None, None)
            for step in resolved:
                step["priority"] = lib["steps"][step["id"]]["priority"]
            situations[key] = {
                "title": definition["label"],
                "intro": "Vamos una acción a la vez. Puedes parar y retomar cuando quieras.",
                "followups": [{"key": f["id"], "text": f["text"], "yes": f["yes"]} for f in definition["followups"]],
                "steps": resolved,
                **action_engine._footer(country),
            }
        result[country] = {"plans": plans, "situations": situations}
    return result


def write(name: str, data) -> None:
    (OUT / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8", newline="\n")
    print(f"frontend/data/{name}")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    write("guides.json", guides())
    write("cases.json", json.loads((ROOT / "data" / "learning_cases" / "cases.json").read_text("utf-8")))
    write("directory.json", {
        "entities": [directory_service.public(e) for e in directory_service.entities()],
        "countries": [{"code": c, "name": v["name"]} for c, v in directory_service.countries().items()],
        "situations": action_engine.situations(),
    })


if __name__ == "__main__":
    main()
