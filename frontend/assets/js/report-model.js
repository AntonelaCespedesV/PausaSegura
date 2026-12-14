// Arma el reporte con una plantilla determinista, sin red y sin inventar datos:
// lo que la persona declaró, lo que detectó la aplicación y lo que falta saber
// se mantienen separados.
import { ACCOUNT_SITUATIONS, ACTIONS, ANSWER_LABEL, exposure, SITUATION_ACTION } from "./incident.js";
import { maskSensitive } from "./privacy.js";

export const TYPES = {
  banco: "Posible fraude bancario",
  transferencia: "Posible falsa transferencia",
  internacional: "Posible falsa transferencia internacional",
  compra: "Compra sospechosa",
  comprobante: "Comprobante de pago sospechoso",
  empleo: "Posible falsa oferta laboral",
  familiar: "Posible suplantación de un familiar",
  cuenta: "Posible robo o acceso no autorizado a una cuenta",
  codigos: "Solicitud de códigos de seguridad",
  legal: "Posible falsa notificación judicial o de una institución",
  enlace: "Enlace sospechoso",
  premio: "Premio o beca inesperados",
  paquete: "Aviso de paquete sospechoso",
  inversion: "Inversión dudosa",
  soporte: "Falso soporte técnico",
  dinero: "Envío de dinero bajo engaño",
  datos: "Entrega de claves o datos",
  intento: "Intento de estafa",
  suplantacion: "Suplantación de identidad",
  otro: "Otro incidente digital",
};
export const CHANNELS = { whatsapp: "WhatsApp", sms: "Mensaje de texto (SMS)", correo: "Correo electrónico", llamada: "Llamada telefónica", redes: "Redes sociales", web: "Página web o enlace", otro: "Otro medio" };
const VIA = { whatsapp: " por WhatsApp", sms: " por SMS", correo: " por correo electrónico", llamada: " en una llamada telefónica", redes: " por redes sociales", web: " desde una página web", otro: "" };
export const EVIDENCE = { captura: "Capturas de pantalla", mensaje: "El mensaje o correo original", comprobante: "Comprobante de la operación", numero: "Número o dirección del remitente", enlace: "El enlace recibido", constancia: "Constancia de reclamo" };

export const DISCLAIMER = "Este documento es un reporte orientativo generado a partir de la información proporcionada por el usuario y las señales identificadas por PausaSegura. No constituye una denuncia oficial ni una confirmación definitiva de fraude.";

const FROM_CATEGORY = { banco: "banco", transferencia: "transferencia", compra: "compra", alquiler: "compra", comprobante: "comprobante", empleo: "empleo", familiar: "familiar", codigos: "codigos", legal: "legal", enlace: "enlace", premio: "premio", paquete: "paquete", inversion: "inversion", soporte: "soporte" };
const NEGATIVE = { enlace: "abrí ningún enlace", clave: "entregué ninguna contraseña", codigo: "entregué ningún código", dinero: "envié dinero", app: "instalé ninguna aplicación", archivo: "descargué ningún archivo", documentos: "compartí documentos ni datos" };
const RECEIVED = { email: "un correo electrónico", url: "un enlace", message: "un mensaje" };

/** Los enlaces se escriben inservibles para que nadie los abra por error. */
export function defang(text) {
  return String(text || "").replace(
    /(?:https?:\/\/|www\.)[^\s<>"]+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|pe|es|info|xyz|ly|me|io|co|app|top|online|site|shop|link|click|example|test)(?![a-z0-9-])[^\s<>"]*/gi,
    (m) => m.replace(/^http/i, "hxxp").replace(/\.(?=[a-z0-9])/gi, "[.]"),
  );
}

/** Texto escrito por la persona: se vuelve a ocultar lo sensible. */
const clean = (text) => defang(maskSensitive(String(text || "").trim()).text);

const join = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join("; ")} y ${items[items.length - 1]}`);
const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);

export function incidentType(incident) {
  const { analysis, report, situations } = incident;
  if (report.type) return { key: report.type, label: TYPES[report.type], suggested: false };
  if (situations.some((s) => ACCOUNT_SITUATIONS.includes(s))) return { key: "cuenta", label: TYPES.cuenta, suggested: false };
  if (analysis) {
    let key = FROM_CATEGORY[analysis.category.id] || "otro";
    const entity = analysis.entities?.[0];
    if (key === "transferencia" && entity && ![incident.country, "GLOBAL"].includes(entity.country)) key = "internacional";
    const label = key === "otro" && analysis.category.id !== "desconocida" ? analysis.category.label : TYPES[key];
    return { key, label, suggested: true };
  }
  const { actions } = exposure(incident);
  const key = actions.dinero === "yes" ? "dinero" : actions.codigo === "yes" ? "codigos"
    : actions.clave === "yes" || actions.documentos === "yes" ? "datos" : actions.enlace === "yes" ? "enlace" : "otro";
  return { key, label: TYPES[key], suggested: key === "otro" };
}

function statusLine(exp) {
  if (!exp.settled) return "Falta confirmar si realizaste alguna acción";
  if (exp.actions.dinero === "yes") return "Declaro haber enviado dinero";
  if (exp.anyHarm) return "Declaro haber hecho algo que conviene proteger";
  if (exp.account) return "Declaro un problema con una cuenta";
  const no = Object.keys(NEGATIVE).filter((k) => exp.actions[k] === "no");
  if (exp.nothing || !no.length) return "Intento de fraude: declaro que no realicé ninguna acción";
  if (["clave", "codigo", "dinero", "documentos"].every((k) => no.includes(k))) return "Intento de fraude: declaro que no compartí datos ni hice pagos";
  return `Intento de fraude: declaro que no ${no.map((k) => NEGATIVE[k]).join(", no ")}`;
}

function describe(incident, exp, situationLabels, channel, entity) {
  const { analysis, report } = incident;
  const parts = [];
  if (report.what) parts.push(clean(report.what));
  else if (analysis) {
    const via = analysis.input_type !== "email" ? VIA[channel] || "" : "";
    const sender = analysis.sender?.address ? `, enviado desde la dirección ${defang(analysis.sender.address)}` : "";
    parts.push(`Recibí ${RECEIVED[analysis.input_type] || "un mensaje"}${via}${entity ? ` que menciona a ${entity}` : ""}${sender}.`);
    const signals = analysis.signals.filter((s) => s.severity !== "info").slice(0, 3).map((s) => lower(s.label));
    if (signals.length) parts.push(`PausaSegura identificó estas señales: ${join(signals)}.`);
  }
  if (incident.situations.length && !report.what) {
    // Las que ya se cuentan como acción declarada no se repiten.
    const labels = incident.situations.filter((s) => !SITUATION_ACTION[s]).map((s) => situationLabels[s]).filter(Boolean).map(lower);
    if (labels.length) parts.push(`Indiqué lo siguiente: ${join(labels)}.`);
  }
  const done = Object.keys(ACTIONS).filter((k) => exp.actions[k] === "yes").map((k) => lower(ACTIONS[k]));
  if (done.length) parts.push(`Declaro que ${join(done)}.`);
  else if (exp.settled && !exp.account) parts.push(`${statusLine(exp).replace("Intento de fraude: declaro", "Declaro")}.`);
  if (report.asked) parts.push(`Me pidieron: ${clean(report.asked)}.`);
  return parts.join(" ") || "Todavía no hay información suficiente para describir lo ocurrido.";
}

function fromEntity(entity, role) {
  return { role, title: entity.official_name, ...entity.channel, status: entity.status, verified_at: entity.verified_at, source: entity.source?.url };
}

/** Solo canales que ya están en el catálogo verificado. */
function officialChannels(incident, exp, { guides, directory, bankId }) {
  const steps = (guides[incident.country] || guides.XX).situations.envie_dinero.steps;
  const step = (id) => steps.find((s) => s.id === id);
  const mentioned = incident.analysis?.entities || [];
  const list = [];
  const used = new Set();
  const addEntity = (entity, role) => {
    if (entity && !used.has(entity.id)) { used.add(entity.id); list.push(fromEntity(entity, role)); }
  };
  const financial = exp.account || ["dinero", "clave", "codigo", "documentos"].some((k) => exp.actions[k] === "yes");
  if (financial) {
    const isBank = (e) => ["banco", "billetera"].includes(e.category) && e.country === incident.country;
    const bank = directory.entities.find((e) => e.id === bankId && isBank(e)) || mentioned.find(isBank);
    if (bank) addEntity(bank, "Tu entidad financiera");
    else (step("llamar_banco")?.channels || []).forEach((c) => list.push({ role: "Tu entidad financiera", ...c }));
  }
  mentioned.slice(0, 2).forEach((e) => addEntity(e, "Entidad mencionada: confírmalo con ella"));
  if (incident.situations.includes("perdi_whatsapp")) addEntity(directory.entities.find((e) => e.id === "gl_whatsapp"), "Recuperar la cuenta");
  (step("denunciar")?.channels || []).forEach((c) => list.push({ role: financial ? "Para denunciar" : "Si quieres reportarlo", ...c }));
  return list;
}

function recommendations(incident, exp) {
  const { actions } = exp;
  const list = [];
  if (actions.dinero === "yes") list.push("Comunícate cuanto antes con tu entidad financiera, pide registrar el reclamo y guarda el número de constancia.");
  if (actions.clave === "yes") list.push("Cambia esa contraseña desde un dispositivo seguro, también donde la repitas.");
  if (actions.codigo === "yes") list.push("Avisa al servicio o entidad de ese código y no compartas ninguno más.");
  if (actions.app === "yes") list.push("Desconecta el dispositivo de internet y pide ayuda técnica de confianza.");
  if (actions.documentos === "yes") list.push("Anota qué datos compartiste y vigila avisos o cuentas a tu nombre.");
  if (actions.enlace === "yes" || actions.archivo === "yes") list.push("No vuelvas a abrirlo ni escribas datos en esa página.");
  if (exp.account) list.push("Recupera el acceso por los canales oficiales y revisa tus movimientos.");
  if (!exp.settled) list.push("Confirma si llegaste a hacer algo para completar las recomendaciones.");
  else if (!list.length) list.push(incident.context?.risk?.recommendation || incident.analysis?.risk?.recommendation || "No respondas ni pagues. Confirma por un canal que tú busques.");
  list.push("Guarda las evidencias sin editarlas.");
  return list;
}

/**
 * @param incident contexto en memoria
 * @param data {guides, directory, situationLabels, bankId, now}
 */
export function buildReport(incident, { guides, directory, situationLabels = {}, bankId = "", now = new Date() }) {
  const { analysis, report, route } = incident;
  const exp = exposure(incident);
  const type = incidentType(incident);
  const channel = report.channel || (analysis?.input_type === "email" ? "correo" : "");
  const entity = report.entity ?? (analysis?.entities || []).map((e) => e.official_name).join(", ");
  const risk = incident.context?.risk || analysis?.risk || null;

  const automatic = describe(incident, exp, situationLabels, channel, entity);
  let description = automatic;
  let descriptionSource = "auto";
  if (report.description) { description = clean(report.description); descriptionSource = "manual"; }
  else if (report.ai?.basedOn === automatic) { description = clean(report.ai.text); descriptionSource = "ai"; }

  const planSteps = route?.steps?.length ? route.steps
    : analysis ? (guides[incident.country] || guides.XX).plans[incident.context?.plan_ids?.[0] || analysis.plan_id]?.steps || [] : [];
  const completed = Object.values(incident.completed);
  const pending = planSteps.filter((s) => !(s.id in incident.completed)).map((s) => s.title);

  const answers = Object.values(incident.answers).filter((a) => a.text)
    .map((a) => ({ id: a.id, source: a.source, question: a.text, value: a.value, label: ANSWER_LABEL[a.value] }));
  const signals = (analysis?.signals || []).map((s) => ({
    id: s.id, label: s.label, severity: s.severity, explanation: s.explanation, evidence: defang(s.evidence),
    tag: s.id === "S_AI_SIGNAL" ? "Sugerido por IA" : s.kind === "comprobada" ? "Comprobado" : "Sospecha",
  }));
  const extras = [["Monto que declaro", report.amount], ["Número de operación", report.operation], ["Otros detalles", report.notes]]
    .filter(([, v]) => v).map(([k, v]) => [k, clean(v)]);
  const unknown = [
    !exp.settled && "Si realizaste alguna acción",
    !report.when && "La fecha del incidente",
    !channel && "El medio por el que te contactaron",
    ...(analysis?.evidence?.no_disponibles || []),
  ].filter(Boolean);

  return {
    id: incident.id,
    generatedAt: now,
    generatedLabel: now.toLocaleDateString("es-PE", { day: "numeric", month: "long", year: "numeric" }),
    type,
    status: statusLine(exp),
    settled: exp.settled,
    when: report.when ? clean(report.when) : "",
    channel,
    channelLabel: CHANNELS[channel] || "",
    entity: entity ? clean(entity) : "",
    risk: risk && { level: risk.level, title: risk.title },
    description,
    automatic,
    descriptionSource,
    content: analysis?.message?.length ? defang(analysis.message.map((p) => p.text).join("")) : "",
    includeContent: report.includeContent,
    sender: defang(analysis?.sender?.address || ""),
    links: (analysis?.links || []).map((l) => defang(l.input)),
    answers,
    actionsDeclared: Object.keys(ACTIONS).filter((k) => exp.actions[k] === "yes"),
    declared: Object.keys(ACTIONS).filter((k) => exp.actions[k] === "yes").map((k) => ACTIONS[k]),
    emergencyAdvised: exp.anyHarm || exp.account,
    signals,
    aiNote: analysis?.ai?.status === "ok" ? analysis.ai.explanation || "" : "",
    checked: (analysis?.evidence?.comprobadas || []).map(defang),
    unknown: unknown.map(defang),
    routeStarted: Boolean(route?.steps?.length),
    completed,
    pending,
    evidence: report.evidence.filter((k) => EVIDENCE[k]).map((k) => EVIDENCE[k]),
    extras,
    recommendations: recommendations(incident, exp),
    channels: officialChannels(incident, exp, { guides, directory, bankId }),
    reportNote: (guides[incident.country] || guides.XX).situations.envie_dinero.report_note,
  };
}

const channelLines = (c) => [
  `${c.role}: ${c.title}`,
  ...(c.phones || []).map((p) => `   ${p.label}: ${p.number}`),
  ...(c.emails || []).map((e) => `   ${e.label}: ${e.address}`),
  ...(c.links || []).map((l) => `   ${l.label}: ${l.url}`),
];

/** Secciones comunes para copiar y para el PDF. */
export function reportSections(model) {
  const none = (items, text) => (items.length ? items : [text]);
  return [
    { title: "Resumen del incidente", rows: [
      ["Tipo de incidente", model.type.label + (model.type.suggested ? " (categoría sugerida)" : "")],
      ["Situación", model.status],
      ["Fecha del incidente", model.when || "No indicada"],
      ["Fecha del reporte", model.generatedLabel],
      ["Medio de comunicación", model.channelLabel || "No indicado"],
      ["Entidad mencionada", model.entity || "Ninguna identificada"],
      ["Nivel de riesgo", model.risk?.title || "No evaluado (no se analizó contenido)"],
      ...(model.sender ? [["Remitente", model.sender]] : []),
      ...model.extras,
    ] },
    { title: "Qué ocurrió", text: [model.description] },
    model.answers.length && { title: "Mis respuestas", rows: model.answers.map((a) => [a.question, a.label]) },
    model.signals.length && { title: "Señales identificadas por PausaSegura", items: model.signals.map((s) => `${s.label} (${s.tag}). ${s.explanation}`) },
    model.aiNote && { title: "Observación de la inteligencia artificial (puede equivocarse)", text: [model.aiNote] },
    model.checked.length && { title: "Comprobaciones realizadas", items: model.checked },
    model.unknown.length && { title: "No verificado o desconocido", items: model.unknown },
    { title: "Acciones que confirmé haber completado", items: none(model.completed, "Ninguna marcada todavía.") },
    { title: model.routeStarted ? "Acciones pendientes" : "Acciones recomendadas (ruta aún no iniciada)", items: none(model.pending, "Ninguna.") },
    { title: "Evidencias que declaro tener", items: none(model.evidence, "No indicadas.") },
    { title: "Recomendaciones", items: model.recommendations },
    { title: "Canales oficiales", items: model.channels.length ? model.channels.map((c) => channelLines(c).join("\n")) : [model.reportNote] },
    model.includeContent && model.content && { title: "Contenido revisado (datos sensibles ocultos)", text: [model.content], quote: true },
  ].filter(Boolean);
}

export function reportText(model) {
  const lines = ["MI REPORTE DE INCIDENTE (preparado con PausaSegura)", "No ha sido enviado a ninguna autoridad ni entidad.", ""];
  for (const section of reportSections(model)) {
    lines.push(section.title.toUpperCase());
    (section.rows || []).forEach(([k, v]) => lines.push(`${k}: ${v}`));
    (section.text || []).forEach((t) => lines.push(t));
    (section.items || []).forEach((i) => lines.push(`- ${i}`));
    lines.push("");
  }
  lines.push(DISCLAIMER);
  if (model.content || model.sender || model.links.length) lines.push("Los enlaces se escriben como hxxp y [.] para que nadie los abra por error.");
  return lines.join("\n");
}
