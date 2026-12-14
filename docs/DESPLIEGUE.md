# Despliegue en AWS

Tiempo orientativo: entre 20 y 40 minutos la primera vez. La forma más sencilla es **AWS CloudShell** (terminal en el navegador, con AWS CLI y SAM CLI ya instalados), sin instalar nada en tu equipo ni crear claves.

Región: `us-east-1` (Norte de Virginia) si tu cuenta deja elegirla. Los comandos de esta guía la usan: cámbiala por la tuya en todos.

Las cuentas creadas con el registro nuevo de AWS trabajan en **una sola región asignada según el país** (para Perú y el resto de Sudamérica, `us-east-2`, Ohio). Publicar en otra da `AccessDenied ... explicit deny in a service control policy`. [Cómo saber tu región](https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html).

## Con el plan gratuito de AWS

Las cuentas nuevas pueden elegir el **plan gratuito**: trae créditos, dura 6 meses o hasta gastarlos y no cobra mientras no lo cambies al plan de pago ([condiciones](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html)).

- No pulses **Plan de actualización** ni actives AWS Organizations: ambas cosas pasan la cuenta al plan de pago.
- En Bedrock usa un modelo **Amazon Nova** (Lite también lee las capturas; Micro no). Los modelos de otras empresas se contratan por AWS Marketplace y exigen un medio de pago.
- Si algún servicio no está disponible en tu plan, la app sigue funcionando: sin Bedrock usa las reglas, sin Textract las capturas las lee el modelo de Bedrock y sin Polly habla la voz del dispositivo.

## 0. Antes de empezar

- Una cuenta de AWS y un usuario con permisos para CloudFormation, IAM, Lambda, API Gateway, S3, DynamoDB, CloudWatch, Bedrock y Amplify. Evita trabajar con el usuario raíz y, en cualquier caso, protégelo con verificación en dos pasos (MFA).
- Crea un **presupuesto** en *Billing > Budgets* con alerta por correo.

## 1. Subir el código a GitHub

En tu equipo, desde la carpeta del proyecto (crea antes un repositorio público vacío en GitHub):

```powershell
git init -b main
```

```powershell
git add .
```

```powershell
git status
```

Revisa que no aparezcan `.env`, claves ni datos personales.

```powershell
git commit -m "PausaSegura: MVP"
```

```powershell
git remote add origin https://github.com/TU_USUARIO/pausasegura.git
```

```powershell
git push -u origin main
```

## 2. Habilitar y probar Bedrock

1. Consola de **Amazon Bedrock** > catálogo de modelos. Elige **Amazon Nova Lite** (lee texto e imágenes) y pruébalo en el *Playground*.
2. En CloudShell, busca el identificador que se usa para invocarlo (muchos modelos exigen un *perfil de inferencia*):

```bash
aws bedrock list-inference-profiles --region us-east-1 --query "inferenceProfileSummaries[?contains(inferenceProfileId, 'nova')].inferenceProfileId" --output text
```

3. Pruébalo:

```bash
aws bedrock-runtime converse --region us-east-1 --model-id TU_MODEL_ID \
  --messages '[{"role":"user","content":[{"text":"Responde solo: OK"}]}]'
```

Sin Bedrock puedes desplegar igual dejando el modelo vacío: funcionan las reglas.

## 3. Probar Polly

```bash
aws polly synthesize-speech --region us-east-1 --voice-id Lupe --engine neural \
  --output-format mp3 --text "Antes de confiar, verifica." prueba.mp3
```

La lectura de capturas usa el modelo de Bedrock; Textract queda de respaldo si tu plan lo incluye. Se prueba desde la app en el paso 8.

## 4. Desplegar el backend

En CloudShell:

```bash
git clone https://github.com/AntonelaCespedesV/PausaSegura.git pausasegura
cd pausasegura
python3 scripts/build_lambda.py
sam deploy --guided --template-file infrastructure/template.yaml --capabilities CAPABILITY_IAM
```

Respuestas sugeridas:

| Pregunta | Respuesta |
|---|---|
| Stack Name | `pausasegura` |
| AWS Region | `us-east-1` |
| AllowedOrigin | deja el valor por defecto (se cambia en el paso 7) |
| BedrockModelId | el identificador del paso 2, o vacío |
| Resto de parámetros | por defecto |
| `... has no authentication. Is this okay?` | `y` en todas (es una app pública sin inicio de sesión) |
| Save arguments to configuration file | `y` |

Anota las salidas `ApiUrl` y `BucketName`. Comprueba:

```bash
curl https://TU_API.execute-api.us-east-1.amazonaws.com/api/health
```

### Empaquetado de dependencias

`scripts/build_lambda.py` copia `backend/` y `data/` a `infrastructure/build/` e instala las dependencias como paquetes para Linux x86_64 y Python 3.13. No usa Docker ni `sam build`.

## 5. Subir el catálogo a S3

```bash
aws s3 cp data/entities/entities.json s3://TU_BUCKET/catalog/entities.json
```

Es opcional: si falta, se usa la copia empaquetada. Permite actualizar canales sin volver a desplegar.

## 6. Publicar el frontend en Amplify

### Opción A: subir un zip

```bash
python3 scripts/package_frontend.py --api https://TU_API.execute-api.us-east-1.amazonaws.com
```

1. En CloudShell: *Actions > Download file* y escribe `pausasegura/dist/pausasegura-frontend.zip`.
2. Consola de **AWS Amplify** > *Create new app* > *Deploy without Git* > sube el zip.
3. En *Hosting > Custom headers*, pega el contenido de `customHttp.yml`.

### Opción B: conectar GitHub

En Amplify elige tu repositorio (usará `amplify.yml`) y crea la variable de entorno `API_URL` con el valor de `ApiUrl`.

Anota la URL, por ejemplo `https://main.d1234abcd.amplifyapp.com`.

## 7. Restringir CORS a tu URL

```bash
sam deploy --guided --template-file infrastructure/template.yaml --capabilities CAPABILITY_IAM
```

Mantén los valores anteriores y cambia `AllowedOrigin` por la URL de Amplify, **sin barra final**. Hasta completar este paso, el navegador bloqueará las llamadas desde Amplify.

Después añade la URL pública al `README.md`.

## 8. Lista de comprobación

- [ ] `/api/health` responde y `ai_configured` es `true` si configuraste Bedrock.
- [ ] Analizar el ejemplo "Un hijo pide dinero" muestra "Alto riesgo" y la explicación de la IA.
- [ ] Subir una captura **ficticia** devuelve su texto (Bedrock).
- [ ] "Escuchar explicación" suena sin decir "Usando la voz de tu dispositivo" (Polly).
- [ ] En el celular, la app se puede instalar y las guías de emergencia abren sin conexión.

Si la IA no aparece, revisa en CloudWatch Logs la línea `bedrock_unavailable error=...`: `AccessDeniedException` indica permisos o acceso al modelo; `ValidationException`, un identificador incorrecto.

## Permisos IAM

Los crea la plantilla ([infrastructure/template.yaml](../infrastructure/template.yaml)):

| Función | Permisos |
|---|---|
| Análisis | `bedrock:InvokeModel` (solo con modelo), `s3:GetObject` en `catalog/*`, `dynamodb:UpdateItem` |
| Imágenes | `bedrock:InvokeModel` (solo con modelo), `textract:DetectDocumentText`, `dynamodb:UpdateItem` |
| Voz | `polly:SynthesizeSpeech`, `s3:GetObject/PutObject` en `audio/*`, `dynamodb:UpdateItem` |
| Catálogo | `s3:GetObject` en `catalog/*` |

Por defecto `BedrockResourceArns` permite cualquier modelo. Para reducirlo, pon el ARN del perfil de inferencia y los de los modelos que enruta:

```bash
aws bedrock get-inference-profile --inference-profile-identifier TU_PERFIL \
  --query "[inferenceProfileArn, models[].modelArn]" --output text
```

## Costos y cómo evitar gastos

Los servicios **pueden generar cargos**; no des por hecho que sean gratuitos. Consulta las páginas de precios vigentes. Principales motores de costo: tokens de Bedrock, páginas de Textract y caracteres de Polly. El resto suele ser pequeño con poco tráfico.

Protecciones incluidas: límite de 5 solicitudes por segundo (ráfaga 10), cupos diarios por servicio, registros con 7 días de retención y audio en caché con 30 días de vida.

Recomendaciones: presupuesto con alertas, cupos bajos fuera de la demo (`DailyLimit... = 0` apaga un servicio) y eliminar todo al terminar. Los límites de velocidad y cupos propios de tu cuenta se ven en *Service Quotas*.

## Eliminar los recursos

```bash
aws s3 rm s3://TU_BUCKET --recursive
sam delete --stack-name pausasegura
```

Además:

1. En Amplify, elimina la aplicación.
2. En CloudFormation, el stack `aws-sam-cli-managed-default` guarda los paquetes subidos por SAM: vacía su bucket y elimínalo si no lo usas para otros proyectos.
3. Revisa *Billing* al día siguiente.
