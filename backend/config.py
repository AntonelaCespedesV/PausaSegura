"""Configuración central. Todo lo sensible o variable llega por variables de entorno."""
import os
from pathlib import Path

_HERE = Path(__file__).resolve().parent


def _data_dir() -> Path:
    # En Lambda el empaquetado copia data/ junto al código; en local está un nivel arriba.
    for candidate in (os.environ.get("DATA_DIR"), _HERE / "data", _HERE.parent / "data"):
        if candidate and Path(candidate).is_dir():
            return Path(candidate)
    raise RuntimeError("No se encontró la carpeta de datos")


DATA_DIR = _data_dir()


def env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def flag(name: str, default: bool) -> bool:
    value = env(name)
    if not value:
        return default
    return value.lower() in ("1", "true", "yes", "si")


def integer(name: str, default: int) -> int:
    try:
        return int(env(name) or default)
    except ValueError:
        return default


MAX_TEXT_CHARS = 8000
MAX_EML_BYTES = 200 * 1024
MAX_IMAGE_BYTES = 4 * 1024 * 1024
MAX_BODY_BYTES = 6 * 1024 * 1024
