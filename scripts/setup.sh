#!/usr/bin/env bash
# Instalación local en macOS, Linux o AWS CloudShell.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d .venv ] || python3 -m venv .venv
./.venv/bin/python -m pip install --disable-pip-version-check -r requirements-dev.txt
[ -f .env ] || cp .env.example .env
./.venv/bin/python -m pytest -q

echo
echo "Listo. Para iniciar:  ./.venv/bin/python scripts/dev_server.py"
