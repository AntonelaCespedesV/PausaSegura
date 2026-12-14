"""Servidor local: sirve frontend/ y ejecuta los mismos handlers que AWS Lambda.

    python scripts/dev_server.py            # http://localhost:8000
Lee variables de un archivo .env si existe. Sin credenciales AWS, Bedrock,
Textract y Polly se muestran como no disponibles y el resto funciona.
"""
import mimetypes
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qsl, urlsplit

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

env_file = ROOT / ".env"
if env_file.is_file():
    for line in env_file.read_text("utf-8").splitlines():
        if line.strip() and not line.lstrip().startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            if value.strip():
                os.environ.setdefault(key.strip(), value.strip())

from handlers import analyze, audio, catalog, extract  # noqa: E402
from handlers.common import make_handler  # noqa: E402

handler = make_handler({**analyze.ROUTES, **extract.ROUTES, **audio.ROUTES, **catalog.ROUTES})
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("font/woff2", ".woff2")


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "frontend"), **kwargs)

    def _api(self, method: str):
        parts = urlsplit(self.path)
        length = int(self.headers.get("Content-Length") or 0)
        if length > 9_000_000:
            self.send_error(413)
            return
        event = {
            "rawPath": parts.path,
            "requestContext": {"http": {"method": method}},
            "headers": dict(self.headers.items()),
            "queryStringParameters": dict(parse_qsl(parts.query)),
            "body": self.rfile.read(length).decode("utf-8", "replace") if length else "",
        }
        response = handler(event, None)
        payload = response["body"].encode()
        self.send_response(response["statusCode"])
        for key, value in response["headers"].items():
            self.send_header(key, value)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path.startswith("/api/"):
            return self._api("GET")
        return super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api/"):
            return self._api("POST")
        self.send_error(405)

    def end_headers(self):
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
            self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    port = int(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("PORT") or 8000)
    print(f"PausaSegura en http://localhost:{port}")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
