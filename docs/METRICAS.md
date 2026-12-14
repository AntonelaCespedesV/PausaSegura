# Metodología de impacto

**Todavía no hay resultados con personas.** Las metas de la tabla son objetivos propuestos, no mediciones.

## Qué medir

| Métrica | Cómo | Meta propuesta | Resultado |
|---|---|---|---|
| Tiempo para comprender el mensaje | Cronómetro hasta que explica con sus palabras qué le piden | menos de 60 s | sin medir |
| Tiempo para saber qué hacer | Cronómetro hasta que nombra la siguiente acción | menos de 90 s | sin medir |
| Señales identificadas | Cuántas reconoce antes y después de usar la app | +2 | sin medir |
| Encontrar un canal oficial | Éxito sin ayuda | 80 % | sin medir |
| Completar una ruta | Pasos terminados / pasos de la ruta | 80 % | sin medir |
| Decisión segura | Elige no pagar ni compartir en el escenario | 90 % | sin medir |
| Facilidad de uso | Escala de 1 a 5 (o SUS) | 4 o más | sin medir |
| Accesibilidad | Tarea completada con texto grande, voz, teclado | sin bloqueos | sin medir |
| Falsos positivos | Legítimos marcados como alto riesgo / legítimos | menos de 5 % | sin medir |
| Falsos negativos | Fraudes sin señales / fraudes | menos de 10 % | sin medir |
| Indeterminados | Resultados "no fue posible verificar" / total | observar | sin medir |
| Latencia | Métrica `LatenciaAnalisis` en CloudWatch (p50 y p95) | p95 menor de 8 s | sin medir |

## Qué sí se ha comprobado

25 escenarios sintéticos y pruebas unitarias pasan en local. Como sirvieron para ajustar las reglas, **no estiman** falsos positivos ni negativos. Para eso hace falta un conjunto nuevo, escrito por personas que no conozcan las reglas, con mensajes legítimos y fraudulentos.

## Guía de pruebas con voluntarios

**Participantes:** 5 a 8 personas adultas, priorizando mayores y personas con poca experiencia digital.

**Antes:** explica que se prueba la app y no a la persona, que pueden parar cuando quieran y que no deben usar datos propios. Pide consentimiento. No grabes rostros ni nombres; usa códigos (P1, P2).

**Escenarios, todos ficticios:**

1. "Te llega este mensaje de un supuesto hijo pidiendo dinero. ¿Qué harías?" Primero sin la app, luego con ella.
2. "Recibiste un correo sobre una transferencia desde otro país. Averigua si conviene confiar."
3. "Imagina que ya escribiste tu clave en una página. Usa la app para protegerte." (No escribir ninguna clave.)
4. "Te avisan que la reunión escolar cambió de hora." Caso legítimo: observa si la app o la persona desconfían de más.

**Registrar:** tiempos, aciertos, dónde se atascaron, palabras que no entendieron.

**Después:** ¿qué fue confuso?, ¿qué harías distinto la próxima vez?, facilidad de 1 a 5.
