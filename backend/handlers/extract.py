"""Lambda de lectura de capturas (Amazon Bedrock o Textract). La imagen solo vive en memoria."""
from config import MAX_IMAGE_BYTES
from core import privacy, validators
from core.validators import ValidationError
from services import textract_service

from .common import make_handler


def extract_image(body, _query):
    data = validators.decode_base64(body.get("image_base64"), MAX_IMAGE_BYTES, "la imagen")
    image_format = validators.image_type(data)
    if image_format is None:
        raise ValidationError("Solo aceptamos imágenes PNG o JPG.", 415)
    result = textract_service.extract(data, image_format)
    fields = textract_service.visible_fields(result["text"])
    masked, kinds = privacy.mask_sensitive(result["text"])
    return {"text": masked, "masked_types": kinds, "legibility": result["legibility"], "reader": result["reader"], "fields": fields}


ROUTES = {("POST", "/api/extract/image"): extract_image}
lambda_handler = make_handler(ROUTES)
