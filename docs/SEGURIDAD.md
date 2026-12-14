# Seguridad y privacidad

## Datos

- Sin inicio de sesión. No se piden contraseñas, PIN, códigos, CVV, tarjetas ni documentos.
- Mensajes, correos, imágenes, resultados, respuestas del análisis y reportes viven en memoria; no se persisten. El PDF se genera en el dispositivo.
- En el navegador solo se guardan preferencias y progreso (país, tamaño de texto, contraste, casos completados y la ruta en curso: situaciones elegidas en la guía de emergencia, sus respuestas sí/no y los títulos de los pasos). Se borran desde «Mi protección».
- La caché sin conexión contiene archivos estáticos y guías generales, nunca respuestas de la API.
- Antes de enviar se ocultan datos sensibles detectados y se avisa. Es detección por patrones: **no es anonimización completa**.
- Las imágenes se vuelven a exportar en el navegador, lo que elimina sus metadatos, y se pueden tapar o recortar.

## Contenido analizado

| Riesgo | Medida |
|---|---|
| Abrir algo peligroso | Los enlaces no se visitan; los adjuntos no se abren; solo se leen sus nombres. |
| HTML malicioso | El HTML del correo se convierte en texto; no se cargan imágenes remotas. |
| XSS | El DOM se construye con `textContent`; CSP sin scripts en línea ni orígenes externos. |
| SSRF | Los dominios del usuario solo se consultan por DNS. RDAP usa un destino fijo y solo sigue redirecciones HTTPS a direcciones públicas. |
| Inyección de instrucciones | Contenido delimitado como no confiable, respuesta validada contra esquema, citas obligatoriamente literales, enlaces y teléfonos eliminados, y la IA no puede bajar el riesgo. |
| Canales inventados | Teléfonos y enlaces salen solo del directorio revisado. |

## Servicio

- CORS limitado al origen configurado, límite de velocidad y cupos diarios.
- Validación de tamaño y tipo real de archivo; solo se acepta JSON.
- Registros: método, ruta, estado, duración y tipo de error. Nunca contenido.
- IAM mínimo por función; bucket privado, cifrado y solo por TLS; sin claves en el código.

## Riesgos que quedan

- La API es pública: CORS no impide llamadas desde scripts. Los límites y cupos acotan el gasto, pero alguien podría agotar el cupo diario y dejar sin IA, imágenes o voz al resto. Para producción: AWS WAF u otra protección contra abuso.
- El enmascarado puede omitir datos.
- Textract, Bedrock (incluida la lectura de capturas: la imagen llega al modelo antes de ocultar datos sensibles del texto, así que conviene taparlos antes en la propia app) y Polly procesan el contenido en AWS; antes de usar datos reales hay que revisar región, políticas de datos y obligaciones legales de cada país.
- No hubo auditoría de seguridad externa ni pruebas con lectores de pantalla.
