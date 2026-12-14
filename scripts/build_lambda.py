"""Arma infrastructure/build/ con el código, los datos y las dependencias de Lambda.

    python scripts/build_lambda.py

Las dependencias se descargan como paquetes para Linux x86_64 y Python 3.13
(el entorno de Lambda), así que funciona igual en Windows, macOS o CloudShell.
No hace falta Docker. boto3 ya viene incluido en Lambda.
"""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "infrastructure" / "build"


def main() -> None:
    if BUILD.exists():
        shutil.rmtree(BUILD)
    skip = shutil.ignore_patterns("__pycache__", "*.pyc")
    shutil.copytree(ROOT / "backend", BUILD, ignore=skip)
    shutil.copytree(ROOT / "data", BUILD / "data", ignore=shutil.ignore_patterns("test_cases"))
    subprocess.run([
        sys.executable, "-m", "pip", "install", "--disable-pip-version-check", "--quiet",
        "--requirement", str(ROOT / "backend" / "requirements.txt"),
        "--target", str(BUILD),
        "--platform", "manylinux2014_x86_64", "--python-version", "3.13",
        "--implementation", "cp", "--only-binary=:all:",
    ], check=True)
    size = sum(f.stat().st_size for f in BUILD.rglob("*") if f.is_file()) / 1_048_576
    print(f"Listo: {BUILD.relative_to(ROOT)} ({size:.1f} MB)")


if __name__ == "__main__":
    main()
