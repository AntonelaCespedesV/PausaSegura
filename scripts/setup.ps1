# Instalación local en Windows. Ejecutar desde cualquier carpeta:
#   powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Test-Path ".venv")) { python -m venv .venv }
& ".\.venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements-dev.txt
if ($LASTEXITCODE -ne 0) { throw "No se pudieron instalar las dependencias." }
if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env" }

& ".\.venv\Scripts\python.exe" -m pytest -q
if ($LASTEXITCODE -ne 0) { throw "Las pruebas fallaron." }

Write-Host ""
Write-Host "Listo. Para iniciar:  .\.venv\Scripts\python.exe scripts\dev_server.py"
