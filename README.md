# PausaSegura

**Antes de confiar, verifica. Si algo sucede, te acompañamos.**

Asistente web de seguridad e inclusión digital para personas con poca experiencia tecnológica: ayuda a revisar un mensaje, correo, enlace o captura, explica en lenguaje sencillo por qué conviene desconfiar y acompaña paso a paso si ya pasó algo.

**Hackathon AWS desde Cero de Código Facilito (11–14 de diciembre de 2026) · Reto 3: Impacto social**

**URL pública:** <https://pausasegura.amplify.app>

**Equipo:** Lucia Antonela Cespedes Verona y Walter Jesus Altamirano Arredondo.

## Problema

Los engaños llegan por WhatsApp, SMS, correo y redes: falsos bancos, familiares que "cambiaron de número", premios, ofertas de trabajo, comprobantes de pago. Muchas personas no saben comprobar un dominio ni qué hacer después de haber entregado una clave.

## Propuesta de valor

No solo avisa de una posible estafa. Acompaña en cuatro pasos:

| Pilar | Qué hace |
|---|---|
| **Detectar** | Reglas explicables, análisis de remitente y enlaces, interpretación con Amazon Bedrock. |
| **Verificar** | Consultas DNS y RDAP reales, comparación con dominios oficiales, preguntas de contexto. |
| **Actuar** | Ruta de protección de una acción por pantalla, canales oficiales y reporte del incidente en PDF. |
| **Aprender** | Retos cortos con casos ficticios, incluidos mensajes legítimos. |

## Arquitectura

```mermaid
flowchart LR
  U[Persona<br/>celular o computadora] --> A[AWS Amplify Hosting<br/>PWA estática]
  U --> G[Amazon API Gateway<br/>HTTP API]
  G --> L1[Lambda análisis]
  G --> L2[Lambda imágenes]
  G --> L3[Lambda voz]
  G --> L4[Lambda catálogo]
  L1 --> B[Amazon Bedrock]
  L2 --> B
  L2 -.respaldo.-> T[Amazon Textract]
  L3 --> P[Amazon Polly]
  L1 & L3 & L4 --> S[(Amazon S3)]
  L1 & L2 & L3 --> D[(DynamoDB<br/>cupo diario)]
  L1 & L2 & L3 & L4 --> C[Amazon CloudWatch]
```

Detalle en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Servicios AWS

| Servicio | Para qué |
|---|---|
| Amplify Hosting | Publicar la aplicación web con HTTPS. |
| API Gateway | Entrada única, CORS restringido y límite de velocidad. |
| Lambda (Python 3.13) | Motor de análisis; 4 funciones con permisos separados. |
| Bedrock | Interpretar el mensaje y explicarlo en lenguaje sencillo. |
| Textract | Respaldo para leer capturas (la lectura principal la hace Bedrock con un modelo con visión, como Nova Lite). No está incluido en el plan gratuito con el que se publicó la demo. |
| Polly | Leer en voz alta resultados e instrucciones. |
| S3 | Catálogo de entidades y audio de las guías fijas (bucket privado). |
| DynamoDB | Contadores diarios para limitar el gasto de una URL pública. |
| CloudWatch | Registros sin contenido, métricas agregadas y alarma de errores. |
| IAM y SAM | Privilegios mínimos e infraestructura reproducible. |

Si Bedrock no responde, se usan las reglas; si la lectura de capturas falla, se escribe el texto a mano; si Polly falla, se usa la voz del dispositivo o queda el texto.

## Tecnologías

HTML5, CSS3, JavaScript (módulos, sin frameworks), Bootstrap 5, Lucide, Nunito Sans, PWA · Python, boto3, dnspython, tldextract, idna · AWS SAM.

## Funcionalidades disponibles

- Revisión de mensajes, correos (datos sencillos, captura o archivo `.eml`/encabezados), enlaces y capturas.
- Comprobación de dominios: imitaciones, caracteres parecidos, punycode, acortadores, IP, DNS, MX, SPF/DMARC publicados y antigüedad (RDAP) cuando existe.
- Resultado explicado que separa lo comprobado, las sospechas, lo que tú contaste y lo que no se pudo verificar. Sin porcentajes ni "100 % seguro".
- "Creo que ya me estafaron": 11 situaciones con ruta personalizada y progreso reanudable.
- Módulo de compras para quien compra y quien vende.
- Reporte del incidente en PDF, generado en el dispositivo: reutiliza lo ya respondido y solo pregunta lo que falta. Se puede editar y copiar.
- Resumen seguro para pedir una segunda opinión.
- Directorio de canales de Perú y España ([cómo se verificaron](docs/CANALES_VERIFICADOS.md)).
- Retos de aprendizaje.
- Accesibilidad: tamaño de texto, alto contraste, lectura en voz alta, teclado y movimiento reducido.
- Guías de emergencia sin conexión.

## Instalación local

Requiere Python 3 reciente (probado con 3.13). No necesita cuenta de AWS: sin ella, Bedrock, Textract y Polly aparecen como no disponibles y el resto funciona.

Windows (PowerShell):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
```

```powershell
.\.venv\Scripts\python.exe scripts\dev_server.py
```

macOS o Linux: `bash scripts/setup.sh` y luego `./.venv/bin/python scripts/dev_server.py`.

Abre <http://localhost:8000>.

## Variables de entorno

Plantilla en [.env.example](.env.example). En AWS las define la plantilla SAM.

| Variable | Uso | Por defecto |
|---|---|---|
| `BEDROCK_MODEL_ID` | Modelo o perfil de inferencia. Vacío = sin IA. | vacío |
| `BEDROCK_REGION` | Región de Bedrock si es distinta. | región actual |
| `POLLY_VOICE`, `POLLY_ENGINE` | Voz en español. Si la región no tiene voces neurales, se usa la estándar. | `Lupe`, `neural` |
| `CATALOG_BUCKET` | Catálogo y caché de audio en S3. | vacío (copia local) |
| `QUOTA_TABLE` | Tabla de cupos. Vacío = sin límite (solo local). | vacío |
| `DAILY_LIMIT_BEDROCK` / `TEXTRACT` / `POLLY` | Llamadas máximas por día (`TEXTRACT` cuenta las lecturas de imagen). | 400 / 100 / 50 |
| `ENABLE_DNS`, `ENABLE_RDAP` | Comprobaciones de red. | `true` |

Nunca pongas claves de AWS en el repositorio ni en `.env`.

## Pruebas

```powershell
.\.venv\Scripts\python.exe -m pytest -q
node --test tests/js/report.test.mjs
```

Incluyen 25 escenarios sintéticos ([data/test_cases/cases.json](data/test_cases/cases.json)) y pruebas unitarias. No usan red ni AWS. Los escenarios se usaron para ajustar las reglas: comprueban que no haya regresiones, **no miden la precisión** ante mensajes reales ([docs/METRICAS.md](docs/METRICAS.md)).

## Despliegue

Guía paso a paso, costos, cuotas y eliminación de recursos: [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md). Guion de la demostración: [docs/DEMO.md](docs/DEMO.md).

## Seguridad y privacidad

Sin inicio de sesión. No se guardan mensajes, correos, imágenes ni resultados. No se abren enlaces ni adjuntos. Los datos sensibles detectados se ocultan antes de enviar, aunque esa detección **no es perfecta**. Detalle en [docs/SEGURIDAD.md](docs/SEGURIDAD.md).

Versión de demostración: usa únicamente datos ficticios, sintéticos o públicos.

## Limitaciones

- Ningún resultado garantiza que un mensaje sea legítimo o fraudulento.
- Sin listas externas de reputación de enlaces.
- No verifica SPF, DKIM ni DMARC por sí misma: muestra lo que declara el encabezado, que puede falsificarse.
- No detecta imágenes manipuladas ni confirma que un pago exista.
- El ocultamiento de datos sensibles se basa en patrones.
- Las reglas están en español y pueden fallar con redacciones nuevas.
- Algunos canales oficiales se confirmaron mediante buscador y falta revisarlos a mano.
- La versión publicada (región `us-east-2`) se probó con datos ficticios usando Bedrock (explicación y lectura de capturas) y Polly; Textract no se ha probado en AWS.

## Próximas mejoras

Análisis de PDF, lectura de códigos QR (hoy se puede pegar el enlace que muestran), Amazon Transcribe para audios, reputación de enlaces, integraciones con mensajería, más países e idiomas, y pruebas con usuarios.

## Estructura

```
backend/         handlers, services, analyzers, core
data/            reglas, países, entidades, rutas, casos
frontend/        PWA
infrastructure/  plantilla AWS SAM
scripts/         servidor local, empaquetado, instalación, generación de iconos e ilustraciones
tests/           escenarios y unitarias
docs/            documentación
```

## Integrantes del equipo

- Lucia Antonela Cespedes Verona
- Walter Jesus Altamirano Arredondo

## Licencias de terceros

Bootstrap (MIT), Lucide (ISC) y Nunito Sans (SIL OFL); las licencias están en `frontend/assets/vendor/`.
