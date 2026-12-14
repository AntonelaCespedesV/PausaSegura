# Guion de la demostración (máximo 5 minutos)

Presentan: Lucia Antonela Cespedes Verona y Walter Jesus Altamirano Arredondo.

Aplicación publicada: <https://pausasegura.amplify.app>

## Antes de presentar

- Despliegue hecho y lista de comprobación de [DESPLIEGUE.md](DESPLIEGUE.md) completada, con Bedrock activo.
- En Ajustes: país Perú, texto normal.
- Haz una pasada completa unos minutos antes (evita la primera respuesta lenta de Lambda).
- Ten a mano una captura **ficticia** y la consola de AWS en CloudWatch.
- Plan B: servidor local, que funciona con las reglas si falla la red hacia AWS.

## 0:00 – 0:30 · Problema

"Antes de confiar, verifica. Si algo sucede, te acompañamos." Una persona mayor recibe un mensaje urgente: no sabe si es real ni qué hacer. Muestra el inicio: «Analizar ahora», cinco tarjetas ilustradas y la ayuda de emergencia.

## 0:30 – 1:45 · Escenario 1: transferencia desde España

*Analizar > correo > ejemplo "Transferencia desde España" > Revisar correo.*

- "Alto riesgo" y las tarjetas de señales: abre una con *Ver detalles*.
- En *Lo que revisamos*, toca una frase resaltada.
- *Verificación del remitente*: comparación con dominios conocidos, consulta DNS y *Ver detalles técnicos*. **No se abrió nada.**
- Abre *Lo que sabemos y lo que no*: comprobado frente a sospechas.
- Responde las preguntas y pulsa *Comenzar mi ruta de protección*.

## 1:45 – 2:45 · Escenario 2: "Mamá, este es mi nuevo número"

*Analizar > mensaje > "Un hijo pide dinero" > Revisar mensaje.*

- Presión emocional, urgencia y "no puedo hablar": explicación de la IA (Bedrock).
- Pulsa **Escuchar** en la tarjeta del resultado (Polly).
- Ruta: llamar al número de siempre.

## 2:45 – 4:00 · Escenario 3: "Ya compartí mi clave"

*Creo que ya me estafaron > "Compartí mi contraseña".*

- Pregunta sencilla, ruta personalizada, elige el BCP: aparece su canal oficial.
- *Consultar canal oficial*, luego *Ya realicé este paso*: avanza la barra de progreso.
- *Preparar un reporte*: ya trae lo que respondiste; como mucho confirma qué llegaste a hacer. Muestra *Descargar reporte PDF* y *Editar información*. No se envía nada solo.

## 4:00 – 4:40 · AWS (35 % de la nota)

| Momento de la demo | Servicio |
|---|---|
| Abrir la app | Amplify Hosting |
| Cada consulta | API Gateway y Lambda |
| Explicación sencilla | Bedrock |
| Leer una captura | Bedrock (Nova Lite) |
| Escuchar | Polly |
| Catálogo y audio | S3 |
| Proteger el gasto | DynamoDB y límites de API Gateway |
| Operar | CloudWatch: registros sin contenido |

Frase clave: "Las reglas deciden, la IA explica y nunca baja el riesgo. Si un servicio falla, la app sigue ayudando."

## 4:40 – 5:00 · Cierre

Qué sigue: pruebas con personas voluntarias, más países, análisis de archivos PDF, códigos QR y audios. No presentes cifras de impacto: todavía no se han medido.

## Si te preguntan

- **¿Es infalible?** No. Muestra señales y ayuda a verificar; nunca dice "100 % seguro".
- **¿Guarda mis mensajes?** No.
- **¿Qué pasa si alguien escribe instrucciones para engañar a la IA?** Se trata como dato y la IA no puede bajar el riesgo.
- **¿Es la primera solución de este tipo?** No afirmamos eso. El aporte es unir detección, verificación, acompañamiento y aprendizaje en lenguaje sencillo.
