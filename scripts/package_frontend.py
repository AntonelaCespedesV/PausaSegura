"""Prepara el zip del frontend para AWS Amplify Hosting.

    python scripts/package_frontend.py --api https://abc123.execute-api.us-east-1.amazonaws.com

No modifica los archivos fuente: escribe la URL de la API y la autoriza en la
política de seguridad (CSP) solo dentro del zip.
"""
import argparse
import hashlib
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "frontend"
OUT = ROOT / "dist" / "pausasegura-frontend.zip"

API_PATTERN = re.compile(r"^https://[a-z0-9-]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com$")


def configured(path: Path, api: str) -> str:
    text = path.read_text("utf-8")
    if path.name == "config.js":
        old, new = 'export const API_BASE = "";', f'export const API_BASE = "{api}";'
    else:
        old, new = "connect-src 'self'", f"connect-src 'self' {api}"
    if text.count(old) != 1:
        sys.exit(f"No encontré «{old}» en {path}. Revisa el archivo.")
    return text.replace(old, new)


def main() -> None:
    parser = argparse.ArgumentParser(description="Empaqueta el frontend para Amplify.")
    parser.add_argument("--api", required=True, help="Valor ApiUrl de la salida de sam deploy")
    api = parser.parse_args().api.rstrip("/")
    if not API_PATTERN.match(api):
        sys.exit("La URL debe verse como https://abc123.execute-api.<region>.amazonaws.com")

    files = sorted(p for p in SOURCE.rglob("*") if p.is_file())
    rewritten = {
        "index.html": configured(SOURCE / "index.html", api),
        "assets/js/config.js": configured(SOURCE / "assets" / "js" / "config.js", api),
    }
    # Cada versión publicada estrena caché para que nadie quede con archivos viejos.
    digest = hashlib.sha256(api.encode())
    for path in files:
        digest.update(path.read_bytes())
    worker = (SOURCE / "service-worker.js").read_text("utf-8")
    rewritten["service-worker.js"] = re.sub(r'const CACHE = "[^"]+";', f'const CACHE = "pausasegura-{digest.hexdigest()[:10]}";', worker, count=1)

    OUT.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in files:
            name = path.relative_to(SOURCE).as_posix()
            if name in rewritten:
                archive.writestr(name, rewritten[name])
            else:
                archive.write(path, name)
    print(f"Listo: {OUT.relative_to(ROOT)} ({len(files)} archivos, API {api})")


if __name__ == "__main__":
    main()
