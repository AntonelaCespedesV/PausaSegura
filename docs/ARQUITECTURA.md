# Arquitectura

## Flujo de un análisis

```mermaid
sequenceDiagram
  participant P as Navegador
  participant G as API Gateway
  participant L as Lambda análisis
  participant N as DNS / RDAP
  participant B as Bedrock
  P->>P: Oculta datos sensibles y pide confirmación
  P->>G: POST /api/analyze/...
  G->>L: límite de velocidad y CORS
  L->>L: normaliza y enmascara
  L->>L: reglas deterministas
  L->>N: comprueba dominios (nunca abre la página)
  L->>L: nivel de riesgo explicable
  L->>B: texto enmascarado como contenido no confiable
  B-->>L: JSON
  L->>L: valida; la IA puede subir el riesgo, nunca bajarlo
  L-->>P: resultado y evidencias separadas
```

## Motor híbrido en seis capas

| Capa | Dónde | Qué hace |
|---|---|---|
| 1. Normalización | `core/text.py`, `core/privacy.py` | Limpia caracteres invisibles y enmascara datos sensibles. |
| 2. Verificación técnica | `analyzers/`, `services/dns_service.py`, `rdap_service.py` | Remitente, encabezados, dominios y enlaces. |
| 3. Reglas | `core/rules_engine.py`, `data/rules/` | Señales con explicación, acción y limitación. |
| 4. Interpretación | `services/bedrock_service.py` | Explicación sencilla y señales adicionales citadas literalmente. |
| 5. Decisión | `core/risk_engine.py`, `core/action_engine.py` | Nivel y ruta predefinida. |
| 6. Presentación | `frontend/` | Lenguaje sencillo, voz y accesibilidad. |

### Cómo se decide el nivel

- Una señal fuerte: **Alto riesgo**.
- "Familiar con otro número" más petición de dinero: **Alto riesgo**.
- Tres o más señales moderadas de al menos dos grupos, con una petición: **Alto riesgo**.
- Alguna señal moderada: **Necesita verificación**.
- Falta información o falla una comprobación, sin señales: **No fue posible verificar toda la información**.
- Nada de lo anterior: **Sin señales evidentes** (con la advertencia de que no es garantía).

Las preguntas de contexto y la IA pueden subir el nivel, nunca bajarlo.

## Las 30 modalidades

Se cubren con 19 categorías reutilizables (`data/rules/categories.json`), no con 30 pantallas.

| Categoría | Modalidades |
|---|---|
| banco | 1 bancos, 4 bloqueos de cuentas |
| transferencia | 2 transferencias internacionales, 3 pagos pendientes |
| codigos | 5 claves o códigos, 21 robo de WhatsApp |
| familiar | 6 familiares |
| empleo | 7 ofertas laborales |
| compra | 8 compras, 22 suscripciones o cobros, 27 ventas en redes |
| comprobante | 9 comprobantes de pago |
| premio | 10 premios y sorteos, 17 becas y subsidios |
| legal | 11 judiciales, 12 multas, 13 deudas tributarias, 18 instituciones públicas |
| paquete | 14 paquetes retenidos |
| romance | 15 estafas románticas |
| inversion | 16 inversiones |
| soporte | 19 falso soporte, 20 instalación de aplicaciones |
| archivo | 23 adjuntos |
| enlace | 24 enlaces engañosos, 25 códigos QR (pegando el enlace; la lectura del QR es futura) |
| empresa | 26 empresas |
| donacion | 28 donaciones |
| alquiler | 29 alquileres o reservas |
| desconocida | 30 otras con señales de manipulación |

## API

| Método y ruta | Función |
|---|---|
| `POST /api/analyze/message`, `/email`, `/url`, `/context` | análisis |
| `POST /api/protection/plan`, `/api/report/generate` | análisis |
| `POST /api/extract/image` | imágenes |
| `POST /api/audio` | voz |
| `GET /api/entities`, `/api/learning/cases`, `/api/health` | catálogo |

Respuestas: `{"ok": true, "data": ...}` o `{"ok": false, "error": {"message": ...}}`.

## Decisiones

- **HTTP API** en lugar de REST API: cubre CORS y límites de velocidad con menos configuración.
- **Cuatro Lambdas** para que cada una tenga solo sus permisos.
- **DynamoDB solo para cupos**: la app no tiene usuarios ni guarda contenido. Si la tabla falla, no se gasta y sigue el motor de reglas.
- **S3** para el catálogo (actualizable sin redesplegar) y para audio de guías fijas; el audio de textos de la persona no se guarda.
- **Sin SageMaker ni base relacional**: no aportan al MVP.

## Ampliar a otro país

Añade el país en `data/countries/countries.json` y sus entidades **verificadas** en `data/entities/entities.json`; ejecuta `python scripts/build_frontend_data.py` y las pruebas. El núcleo no cambia. Las reglas de texto están en español.
