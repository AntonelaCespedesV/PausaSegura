"""Lambda de voz (Amazon Polly)."""
from core import action_engine, validators
from services import polly_service

from .common import make_handler


def audio(body, _query):
    step_id = validators.string(body, "step_id", max_len=40, label="paso")
    if step_id:
        # El texto sale del catálogo revisado, por eso se puede guardar en caché.
        return polly_service.speak(action_engine.step_speech(step_id), cacheable=True)
    text = validators.string(body, "text", required=True, max_len=1500, label="texto")
    return polly_service.speak(text)


ROUTES = {("POST", "/api/audio"): audio}
lambda_handler = make_handler(ROUTES)
