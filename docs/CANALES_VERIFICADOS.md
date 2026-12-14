# Canales oficiales: cómo se verificaron

Revisión del 13 de diciembre de 2026. **Vuelve a comprobarlos a mano antes de usar la app fuera de la demostración**: los teléfonos y páginas cambian.

- **Página leída**: se obtuvo el contenido de la página oficial de forma automatizada.
- **Buscador**: el sitio bloqueó la lectura automatizada; se confirmó con un buscador limitado al dominio oficial. Falta abrir la página y revisarla.

| Entidad | País | Teléfonos y correos | Método | Fuente | Revisado a mano |
|---|---|---|---|---|---|
| Banco de Crédito del Perú (BCP) | PE | (01) 311-9898 | Buscador | [fuente](https://www.viabcp.com/seguridad) | [ ] |
| Yape | PE | 1820 | Buscador | [fuente](https://www.yape.com.pe/seguridad) | [ ] |
| BBVA Perú | PE | (01) 595-0000<br>bbvaseguridadl.pe@bbva.com | Buscador | [fuente](https://www.bbva.pe/personas/seguridad/fraude-por-internet.html) | [ ] |
| Interbank | PE | (01) 311-9000<br>0801-00802<br>correos-sospechosos@intercorp.com.pe | Buscador | [fuente](https://interbank.pe/centro-de-ayuda/protegete-de-los-fraudes/una-llamada-del-311-9000) | [ ] |
| Scotiabank Perú | PE | (01) 311-6000 | Buscador | [fuente](https://www.scotiabank.com.pe/Personas/Canales-digitales/seguridad/seguridad) | [ ] |
| Banco de la Nación | PE | 0800-10700 | Página leída | [fuente](https://www.bn.com.pe/altoalfraude/seguridad-actua-inmediato.asp) | [ ] |
| SUNAT | PE | (01) 315-0730<br>0-801-12-100 | Página leída | [fuente](https://www.sunat.gob.pe) | [ ] |
| Serpost | PE | (01) 511-5110<br>servicioalcliente@serpost.com.pe | Buscador | [fuente](https://www.gob.pe/institucion/mtc/noticias/523440-serpost-alerta-sobre-modalidad-de-fraude-por-correo-electronico-mensajes-de-texto-y-whatsapp) | [ ] |
| Policía Nacional del Perú – DIVINDAT (delitos de alta tecnología) | PE | (01) 431-8898<br>1818<br>divindat.depcpi@policia.gob.pe | Buscador | [fuente](https://www.gob.pe/12801-como-actuar-frente-a-un-caso-de-grooming) | [ ] |
| Banco de España | ES | +34 91 338 50 00 | Página leída | [fuente](https://www.bde.es/wbe/es/punto-informacion/contenidos/advertencias-publico/correos-fraudulentos/) | [ ] |
| Banco Santander | ES | +34 915 123 123<br>phishing@gruposantander.es | Página leída | [fuente](https://www.bancosantander.es/particulares/banca-online/seguridad-online) | [ ] |
| BBVA España | ES | +34 900 102 801 | Buscador | [fuente](https://www.bbva.es/general/ayuda-urgente.html) | [ ] |
| Correos (España) | ES | +34 915 197 197 | Buscador | [fuente](https://www.correos.es/es/es/atencion-al-cliente/seguridad-de-la-informacion) | [ ] |
| INCIBE – Línea de ayuda en ciberseguridad | ES | 017 | Página leída | [fuente](https://www.incibe.es/ciudadania/ayuda/reporte-de-fraude) | [ ] |
| WhatsApp | GLOBAL | solo enlace | Página leída | [fuente](https://faq.whatsapp.com/1131652977717250) | [ ] |

## Otros datos

- Línea 1820 (Perú, bloqueo de tarjetas y accesos): [El Peruano](https://elperuano.pe/noticia/308172--te-robaron-bloquea-tus-tarjetas-y-apps-con-el-1820-desde-cualquier-parte-del-mundo).

## Puntos a revisar primero

- **SUNAT:** la página obtenida podría ser una copia antigua (su contenido era de 2019).
- **Banco de España e INCIBE:** los teléfonos provienen de un resumen automático de la página, no de una cita textual.
- **España:** los teléfonos se guardaron con el prefijo +34.
- Las entidades marcadas como "Buscador".

Para corregir un dato edita `data/entities/entities.json`, ejecuta `python scripts/build_frontend_data.py` y, si ya desplegaste, sube el archivo a `s3://TU_BUCKET/catalog/entities.json`.
