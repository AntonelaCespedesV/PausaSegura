"""Lectura en voz alta con Amazon Polly.

El audio de las guías fijas (sin datos personales) se guarda en S3 para no
sintetizarlo dos veces. El audio de textos del usuario nunca se guarda.
"""
import base64
import hashlib
import logging

from config import env
from core.privacy import scrub_for_speech
from core.validators import ValidationError

from . import quota_service
from .aws_clients import client

log = logging.getLogger("pausasegura")

UNAVAILABLE = "La voz no está disponible ahora. Las instrucciones escritas siguen aquí."


def speak(text: str, *, cacheable: bool = False) -> dict:
    text = scrub_for_speech(text)[:1500]
    if not text:
        raise ValidationError("No hay texto para leer.")
    voice = env("POLLY_VOICE", "Lupe")
    engine = env("POLLY_ENGINE", "neural")
    bucket = env("CATALOG_BUCKET") if cacheable else ""
    key = f"audio/{voice}-{engine}-{hashlib.sha256(text.encode()).hexdigest()[:32]}.mp3"

    if bucket:
        try:
            obj = client("s3").get_object(Bucket=bucket, Key=key)
            return {"audio_base64": base64.b64encode(obj["Body"].read()).decode(), "content_type": "audio/mpeg", "cached": True}
        except Exception:  # noqa: BLE001 - aún no existe
            pass

    if not quota_service.allow("polly"):
        raise ValidationError(UNAVAILABLE, 503)
    audio = None
    # No todas las regiones tienen voces neurales (Ohio, por ejemplo): se cae a la estándar.
    for option in dict.fromkeys((engine, "standard")):
        try:
            response = client("polly").synthesize_speech(Text=text, OutputFormat="mp3", VoiceId=voice, Engine=option)
            audio = response["AudioStream"].read()
            break
        except Exception as exc:  # noqa: BLE001
            log.warning("polly_unavailable engine=%s error=%s", option, type(exc).__name__)
    if audio is None:
        raise ValidationError(UNAVAILABLE, 503)

    if bucket:
        try:
            client("s3").put_object(Bucket=bucket, Key=key, Body=audio, ContentType="audio/mpeg")
        except Exception as exc:  # noqa: BLE001
            log.warning("audio_cache_failed error=%s", type(exc).__name__)
    return {"audio_base64": base64.b64encode(audio).decode(), "content_type": "audio/mpeg", "cached": False}
