import { api, staticJson } from "../api.js";
import { currentIncident, focusIncident, knownSituations, listIncidents, recordAnswer } from "../incident.js";
import { prefs, save } from "../store.js";
import { add, backLink, button, emptyState, errorBox, h, icon, listenButton, loading, note, openSheet, stepper } from "../ui.js";
import { openRoute, startEmergency, startRoute } from "./plan.js";

const RISK = {
  high: { icon: "octagon-alert", lead: "Encontramos señales de una posible estafa.", cta: "Ayúdame a protegerme" },
  verify: { icon: "triangle-alert", lead: "Hay cosas que conviene comprobar antes de confiar.", cta: "Ayúdame a verificarlo" },
  none: { icon: "circle-check", lead: "No vimos señales conocidas de engaño.", cta: "Ver cómo confirmarlo" },
  incomplete: { icon: "circle-help", lead: "Nos faltó información para revisarlo bien.", cta: "Ver cómo confirmarlo" },
};
const SEVERITY = { strong: "Señal fuerte", moderate: "Conviene revisarlo", info: "Detalle a considerar" };
const SIGNAL_ICON = {
  S_OTP_REQUEST: "key-round", S_PASSWORD_REQUEST: "lock-keyhole", S_CARD_DATA: "credit-card", S_PERSONAL_DATA: "id-card",
  S_ADVANCE_FEE: "wallet", S_MONEY_REQUEST: "banknote", S_URGENCY: "clock", S_THREAT: "siren", S_ACCOUNT_BLOCK: "ban",
  S_UNEXPECTED_MONEY: "hand-coins", S_REWARD: "gift", S_NEW_NUMBER: "smartphone", S_AVOID_CONTACT: "phone-off", S_EMOTIONAL: "heart",
  S_REMOTE_ACCESS: "monitor-up", S_INSTALL_APP: "download", S_ATTACHMENT_OPEN: "paperclip", S_DANGEROUS_ATTACHMENT: "file-warning",
  S_CLICK_LINK: "mouse-pointer-click", S_INVESTMENT_PROMISE: "trending-up", S_EASY_JOB: "briefcase", S_OFF_PLATFORM: "arrow-left-right",
  S_TOO_GOOD: "sparkles", S_PAYMENT_PROOF: "receipt", S_REFUND_EXTRA: "undo-2", S_PROMPT_INJECTION: "bot", S_AI_SIGNAL: "sparkles",
  S_DOMAIN_NOT_FOUND: "globe", S_ENTITY_DOMAIN_MISMATCH: "mail-warning", S_BODY_ENTITY_MISMATCH: "mail-warning", S_LOOKALIKE: "copy",
  S_FREE_MAIL: "at-sign", S_REPLYTO_MISMATCH: "reply", S_RETURNPATH_MISMATCH: "reply", S_AUTH_FAIL: "shield-alert", S_NEW_DOMAIN: "calendar-clock",
  S_PUNYCODE: "languages", S_IP_HOST: "hash", S_SHORTENER: "scissors", S_BRAND_IN_SUBDOMAIN: "layers", S_AT_IN_URL: "at-sign",
  S_NO_HTTPS: "lock-open", S_DANGEROUS_SCHEME: "octagon-x", S_LINK_TEXT_MISMATCH: "link-2-off", S_TRACKING_PIXEL: "eye", S_INVISIBLE_CHARS: "eye-off",
};
const DOMAIN_MISMATCH = ["S_ENTITY_DOMAIN_MISMATCH", "S_LOOKALIKE", "S_FREE_MAIL", "S_BRAND_IN_SUBDOMAIN"];

export function channelCard(channel) {
  const checked = channel.status === "verificado_pagina"
    ? `Leído en su página oficial el ${channel.verified_at}.`
    : "Confirmado mediante búsqueda en su sitio oficial. Compruébalo en tu tarjeta o en su web antes de llamar.";
  return h("div", { class: "surface" },
    h("h3", {}, icon("badge-check"), " ", channel.title || channel.official_name),
    h("div", { class: "actions stack" },
      (channel.phones || []).map((p) => button(`${p.label}: ${p.number}`, { href: `tel:${p.tel}`, iconName: "phone", kind: "small soft" })),
      (channel.emails || []).map((e) => button(`${e.label}: ${e.address}`, { href: `mailto:${e.address}`, iconName: "mail", kind: "small" })),
      (channel.links || []).map((l) => button(l.label, { href: l.url, iconName: "external-link", kind: "small", target: "_blank", rel: "noopener noreferrer" }))),
    channel.notes && h("p", { class: "small-note" }, channel.notes),
    h("p", { class: "small-note mb-0" }, checked, channel.source && [" ", h("a", { href: channel.source, target: "_blank", rel: "noopener noreferrer" }, "Fuente")]));
}

// ---------------- Señales ----------------
function openSignal(signal) {
  const read = () => `${signal.label}. ${signal.explanation} Qué hacer: ${signal.action}`;
  openSheet({
    title: signal.severity === "info" ? "Un detalle a tener en cuenta" : "¿Por qué debes desconfiar?",
    iconName: SIGNAL_ICON[signal.id] || "triangle-alert",
    tone: `sev-${signal.severity}`,
    content: h("div", { class: `sev-${signal.severity}` },
      h("h3", {}, signal.label),
      h("p", { class: "d-flex flex-wrap gap-2" }, h("span", { class: "tag" }, SEVERITY[signal.severity]), h("span", { class: "tag tone-blue" }, signal.kind === "comprobada" ? "Comprobado" : "Sospecha")),
      signal.evidence && h("p", { class: "quote" }, "«", signal.evidence, "»"),
      h("p", {}, signal.explanation),
      h("div", { class: "do-now" }, icon("shield-check"), h("div", {}, h("strong", {}, "Qué hacer"), h("br"), signal.action)),
      signal.limitation && h("p", { class: "small-note mb-0" }, "Límite de esta comprobación: ", signal.limitation)),
    actions: [listenButton("Escuchar", () => ({ text: read() }), read), ["Entendido", null, "primary"]],
  });
}

function signalCard(signal) {
  return h("li", {}, h("button", { type: "button", class: `signal-card sev-${signal.severity}`, "aria-haspopup": "dialog", onclick: () => openSignal(signal) },
    h("span", { class: "badge-icon" }, icon(SIGNAL_ICON[signal.id] || "triangle-alert")),
    h("span", {}, h("strong", {}, signal.label), h("small", {}, SEVERITY[signal.severity])),
    h("span", { class: "more" }, icon("chevron-right"), "Ver detalles")));
}

function signalSection(signals) {
  if (!signals.length) return null;
  const list = h("ul", { class: "signal-grid" }, signals.slice(0, 6).map(signalCard));
  const rest = signals.slice(6);
  const more = rest.length ? button(`Ver las ${signals.length} señales`, { kind: "small soft block", iconName: "chevron-down", onclick: () => { add(list, rest.map(signalCard)); more.remove(); } }) : null;
  return h("section", { "aria-label": "Señales encontradas" }, h("h2", {}, `Señales encontradas (${signals.length})`), list, more && h("div", { class: "actions" }, more));
}

// ---------------- Mensaje analizado ----------------
function preview(result) {
  if (!result.message.length) return null;
  const byId = (ids) => result.signals.find((s) => ids.includes(s.id));
  const content = result.message.map((part) => {
    const signal = part.signals.length ? byId(part.signals) : null;
    if (!signal) return part.text;
    // Un span con rol de botón fluye dentro del texto; un <button> lo partiría en bloques.
    return h("span", {
      class: `hl ${signal.severity === "strong" ? "strong" : ""}`, role: "button", tabindex: "0", "aria-haspopup": "dialog", "aria-label": `${part.text} (ver señal: ${signal.label})`,
      onclick: (e) => { e.currentTarget.focus({ preventScroll: true }); openSignal(signal); },
      onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openSignal(signal); } },
    }, part.text);
  });
  const isMail = result.input_type === "email";
  const sender = result.sender;
  const head = isMail
    ? [h("span", { class: "avatar" }, icon("mail")), h("div", {}, h("strong", {}, sender?.display_name || "Correo analizado"), h("small", {}, sender?.address || "Sin dirección de remitente"))]
    : [h("span", { class: "avatar" }, icon(result.input_type === "url" ? "link" : "user-round")), h("div", {}, h("strong", {}, result.input_type === "url" ? "Enlace recibido" : "Mensaje recibido"), h("small", {}, "Los enlaces se muestran como texto: no se pueden abrir."))];
  const length = result.message.reduce((n, p) => n + p.text.length, 0);
  const body = h("div", { class: `preview-body ${isMail ? "" : "bubble-body"} ${length > 280 ? "clamp" : ""}` }, content);
  const toggle = length > 280 ? button("Ver mensaje completo", {
    kind: "small ghost", iconName: "chevron-down", "aria-expanded": "false", onclick: () => {
      const closed = body.classList.toggle("clamp");
      toggle.setAttribute("aria-expanded", String(!closed));
      toggle.querySelector("span:last-child").textContent = closed ? "Ver mensaje completo" : "Ver menos";
    },
  }) : null;
  // Con el texto recortado, el teclado puede llegar a una frase oculta: se despliega.
  body.addEventListener("focusin", () => { if (body.classList.contains("clamp")) toggle.click(); });
  return h("section", { "aria-label": "Mensaje analizado" }, h("h2", {}, "Lo que revisamos"),
    result.signals.some((s) => s.severity !== "info") && h("p", { class: "small-note" }, "Toca una frase resaltada para ver por qué."),
    h("div", { class: `preview ${isMail ? "tone-blue" : "tone-mint"}` }, h("div", { class: "preview-head" }, head), body, toggle && h("div", { class: "more-text" }, toggle)));
}

// ---------------- Remitente y enlaces ----------------
const STATE = {
  done: ["tone-mint", "circle-check", "Comprobación realizada"],
  review: ["tone-amber", "triangle-alert", "Necesita verificación"],
  missing: ["tone-blue", "circle-help", "Información insuficiente"],
  unavailable: ["tone-lav", "circle-slash", "Comprobación no disponible"],
};

function row(what, detail, key) {
  const [tone, iconName, label] = STATE[key];
  return h("li", {}, h("span", { class: "what" }, what, h("small", {}, detail)), h("span", { class: `tag ${tone}` }, icon(iconName), label));
}

function dnsRow(info) {
  const map = { exists: ["El dominio existe", "done"], not_found: ["El dominio no existe", "review"], unknown: ["No respondió la consulta", "unavailable"], skipped: ["No se consultó", "unavailable"] };
  const [detail, key] = map[info?.status] || map.skipped;
  return row("Dominio en internet", detail, key);
}

function senderChecks(result) {
  const sender = result.sender;
  const mismatch = result.signals.some((s) => DOMAIN_MISMATCH.includes(s.id));
  const names = result.entities.map((e) => e.official_name).join(", ");
  const match = mismatch ? row("Coincidencia con dominios conocidos", "No coincide con los que tenemos registrados", "review")
    : sender?.official_of ? row("Coincidencia con dominios conocidos", `Coincide con ${sender.official_of}. No certifica quién lo envió.`, "done")
      : row("Coincidencia con dominios conocidos", "No tenemos un dominio oficial para comparar", "missing");
  return h("ul", { class: "checks" },
    row("Dirección analizada", sender?.address || "No la incluiste", sender ? "done" : "missing"),
    row("Entidad mencionada", names || "No identificamos ninguna", names ? "review" : "missing"),
    sender && match,
    sender && dnsRow(sender.dns),
    result.headers?.auth?.present
      ? row("Autenticidad del envío", "Declarada en el archivo, no verificada por nosotros", "review")
      : row("Autenticidad del envío", "Hace falta el archivo original del correo", "unavailable"));
}

function linkBlock(link) {
  const p = link.parts;
  if (!p) return h("div", {}, h("p", { class: "url-parts" }, link.input), note("octagon-x", "No es una dirección web normal. No la abras.", "error"));
  return h("div", {},
    h("p", { class: "url-parts" }, h("span", { class: "dim" }, p.scheme, p.userinfo, p.subdomain), h("span", { class: "real" }, p.registered), h("span", { class: "dim" }, p.rest)),
    h("p", { class: "small-note mb-0" }, "Lo resaltado indica el dueño real de la página."),
    h("ul", { class: "checks" },
      link.official
        ? row("Coincidencia con dominios conocidos", `Coincide con ${link.official.official_name}. No confirma que el mensaje sea auténtico.`, "done")
        : row("Coincidencia con dominios conocidos", "No está entre los dominios oficiales que conocemos", "review"),
      dnsRow(link.dns)));
}

function technicalContent(result) {
  const blocks = [];
  const dnsBlock = (title, info, rdap) => {
    if (!info) return;
    const status = { exists: "El dominio existe", not_found: "El dominio no existe", unknown: "No se pudo consultar (error temporal)", skipped: "No consultado" }[info.status];
    const published = (v) => (v === null ? "No consultado" : v || "No publica");
    blocks.push(h("h3", { class: "mt-3" }, title), h("dl", { class: "kv" },
      h("dt", {}, "DNS"), h("dd", {}, status),
      h("dt", {}, "A / AAAA"), h("dd", {}, [...info.a, ...info.aaaa].join(", ") || "—"),
      h("dt", {}, "Servidores MX"), h("dd", {}, info.mx.join(", ") || "—"),
      h("dt", {}, "Política SPF publicada"), h("dd", {}, published(info.spf)),
      h("dt", {}, "Política DMARC publicada"), h("dd", {}, published(info.dmarc)),
      rdap?.status === "ok" && [h("dt", {}, "Registrado"), h("dd", {}, rdap.registered)]));
  };
  if (result.sender) dnsBlock(`Dominio del remitente: ${result.sender.domain}`, result.sender.dns, result.sender.rdap);
  result.links.forEach((l) => dnsBlock(`Dominio del enlace: ${l.registered_domain}`, l.dns, l.rdap));
  if (result.headers) {
    const x = result.headers;
    const auth = x.auth?.present ? ["spf", "dkim", "dmarc"].map((k) => `${k.toUpperCase()}: ${x.auth[k] || "sin dato"}`).join(" · ") : "No incluidos";
    blocks.push(h("h3", { class: "mt-3" }, "Encabezados del correo"), h("dl", { class: "kv" },
      [["From", x.sender], ["Reply-To", x.reply_to], ["Return-Path", x.return_path], ["Subject", x.subject], ["Date", x.date], ["Message-ID", x.message_id], ["Received", `${x.received_hops} salto(s)`], ["Autenticación declarada", auth], ["Adjuntos (no abiertos)", x.attachments.join(", ")]]
        .map(([k, v]) => [h("dt", {}, k), h("dd", {}, v || "—")])));
  }
  if (!blocks.length) blocks.push(h("p", {}, "No hay datos técnicos para este análisis."));
  return h("div", {}, blocks, h("p", { class: "small-note mt-3 mb-0" }, "Las políticas publicadas en DNS no validan el mensaje que recibiste."));
}

function howToVerify() {
  openSheet({
    title: "¿Cómo verifico un remitente?", iconName: "user-check", tone: "tone-blue",
    content: h("div", {},
      h("ol", {},
        h("li", {}, "Mira lo que va después de la @, no el nombre visible."),
        h("li", {}, "No respondas al mensaje ni uses sus enlaces o teléfonos."),
        h("li", {}, "Busca tú el número en tu tarjeta, contrato o la web oficial."),
        h("li", {}, "Pregunta allí si ese mensaje es suyo.")),
      h("p", { class: "small-note mb-0" }, "Ni siquiera una dirección correcta garantiza quién envió el mensaje: puede falsificarse.")),
    actions: [["Entendido", null, "primary"]],
  });
}

function verification(result) {
  const hasMail = result.input_type === "email";
  if (!hasMail && !result.links.length && !result.entities.length && !result.entity_notice) return null;
  const title = hasMail ? "Verificación del remitente" : result.links.length ? "Verificación del enlace" : "Entidad mencionada";
  return h("section", { "aria-label": title }, h("h2", {}, title),
    (hasMail || result.links.length > 0) && h("div", { class: "surface" },
      hasMail && senderChecks(result),
      result.links.map(linkBlock),
      h("div", { class: "actions mb-0" },
        button("Ver detalles técnicos", { iconName: "wrench", kind: "small", "aria-haspopup": "dialog", onclick: () => openSheet({ title: "Detalles técnicos", iconName: "wrench", tone: "tone-blue", content: technicalContent(result), actions: [["Cerrar", null, "primary"]] }) }),
        hasMail && button("¿Cómo verificarlo?", { iconName: "circle-help", kind: "small ghost", "aria-haspopup": "dialog", onclick: howToVerify }))),
    result.entities.length > 0 && h("p", { class: "small-note mb-1" }, "Compruébalo tú por el canal oficial, no con los datos del mensaje:"),
    result.entities.map((e) => channelCard({ ...e.channel, title: e.official_name, status: e.status, verified_at: e.verified_at, source: e.source?.url })),
    result.entity_notice && note("info", result.entity_notice, "info"));
}

// ---------------- Preguntas y próximos pasos ----------------
/** Las respuestas se guardan en el caso al momento: se puede salir y volver sin repetir. */
function questions(incident, container, onDone) {
  const result = incident.analysis;
  const next = () => result.questions.find((q) => !incident.answers[q.id]);
  const show = () => {
    const q = next();
    const index = result.questions.indexOf(q);
    container.replaceChildren(h("div", { class: "surface" },
      h("span", { class: "tag tone-lav" }, icon("message-circle-question"), `Pregunta ${index + 1} de ${result.questions.length}`),
      h("h3", { tabIndex: -1, class: "mt-2" }, q.text),
      h("div", { class: "answers mt-2" }, [["yes", "Sí"], ["no", "No"], ["unsure", "No estoy seguro"]].map(([value, label]) =>
        button(label, { kind: "block", onclick: () => {
          recordAnswer(incident, { id: q.id, source: "context", text: q.text, value });
          if (next()) { show(); container.querySelector("h3").focus({ preventScroll: true }); } else finish();
        } })))));
  };
  const finish = async () => {
    container.replaceChildren(loading("Ajustando el resultado con tus respuestas…"));
    try {
      await applyContext(incident);
      onDone();
    } catch (error) {
      container.replaceChildren(errorBox(error, finish));
    }
  };
  if (next()) show(); else finish();
}

/** Recalcula riesgo y avisos a partir de todas las respuestas del análisis. */
export async function applyContext(incident) {
  const result = incident.analysis;
  const answers = Object.fromEntries(Object.values(incident.answers).filter((a) => a.source === "context").map((a) => [a.id, a.value]));
  incident.context = await api("/api/analyze/context", { category: result.category.id, level: result.risk.level, answers });
}

function nextSteps(planId, emergency, fallback, openPlan) {
  const list = h("ol", {});
  const fillList = (titles) => list.replaceChildren(...titles.slice(0, 3).map((t, i) => h("li", {}, h("b", { "aria-hidden": "true" }, i + 1), h("span", {}, t))));
  if (emergency) fillList(["Abre la guía de emergencia", "Protege tus cuentas paso a paso", "Guarda las evidencias"]);
  else {
    fillList([fallback]);
    // Los títulos salen de las mismas rutas revisadas que usa la guía.
    staticJson("data/guides.json").then((guides) => {
      const plan = (guides[prefs().country] || guides.XX).plans[planId];
      if (plan) fillList(plan.steps.map((s) => s.title));
    }).catch(() => {});
  }
  return h("section", { class: "next", "aria-labelledby": "next-title" }, h("h2", { id: "next-title" }, "¿Qué debes hacer ahora?"), list,
    button(emergency ? "Abrir la guía de emergencia" : "Comenzar mi ruta de protección", { onclick: openPlan, kind: "block big", iconName: "arrow-right" }));
}

function speechText(result, context) {
  const risk = context?.risk || result.risk;
  const signals = result.signals.filter((s) => s.severity !== "info").slice(0, 3);
  return [`${risk.title}. ${risk.recommendation}`, result.summary, ...signals.map((s) => `${s.label}. ${s.explanation}`)].join(" ").slice(0, 1400);
}

function evidence(result, context) {
  const groups = [
    ["Comprobamos", "circle-check", result.evidence.comprobadas],
    ["Nos parece sospechoso", "triangle-alert", result.evidence.sospechas],
    ["Lo que tú nos contaste", "user", context?.user_information || []],
    ["No pudimos verificar", "circle-help", [...result.evidence.no_disponibles, ...(result.ai.limitations || [])]],
  ].filter(([, , items]) => items.length);
  if (!groups.length) return null;
  return h("details", { class: "surface mt-3" }, h("summary", {}, icon("list-checks"), "Lo que sabemos y lo que no"),
    groups.map(([title, iconName, items]) => [h("h3", { class: "mt-2" }, icon(iconName), ` ${title} (${items.length})`), h("ul", { class: "plain" }, items.map((i) => h("li", {}, i)))]));
}

export function resultView(root) {
  const current = currentIncident();
  const incident = current?.analysis ? current : listIncidents().filter((i) => i.analysis).pop();
  if (!incident) {
    root.append(backLink("#/analizar"), h("h1", {}, "Resultado"),
      emptyState("vacio", "Todavía no hay un resultado", "Por privacidad, los resultados no se guardan al cerrar o recargar.", button("Analizar algo", { href: "#/analizar", kind: "primary", iconName: "scan-search" })));
    return;
  }
  const result = incident.analysis;
  const context = incident.context;
  const risk = context?.risk || result.risk;
  const style = RISK[risk.level];
  save("lastCases", result.learning_case_ids);
  const planId = context?.plan_ids?.[0] || result.plan_id;

  const openPlan = () => {
    focusIncident(incident.id);
    if (!context?.emergency) return incident.route ? openRoute(incident) : startRoute(incident);
    if (incident.situations.length && incident.route) return openRoute(incident);
    // Si ya sabemos qué pasó, no se vuelve a preguntar.
    const known = knownSituations(incident);
    if (known.length) return startEmergency(incident, known);
    location.hash = "#/emergencia";
  };
  const openReport = () => { focusIncident(incident.id); location.hash = "#/reporte"; };

  const qbox = h("div");
  if (!context && result.questions.length) {
    questions(incident, qbox, () => {
      if (!root.isConnected) return;
      root.replaceChildren();
      resultView(root);
      window.scrollTo(0, 0);
    });
  }

  const ai = result.ai;
  const view = h("div", { class: "reveal" });
  root.append(view);
  add(view,
    h("div", {}, backLink("#/analizar", "Revisar otra cosa"), stepper(3)),
    h("section", { class: `result-hero risk-${risk.level}`, "aria-live": "polite" },
      h("div", { class: "seal" }, icon(style.icon)),
      h("h1", {}, risk.title),
      h("p", { class: "lead-line" }, style.lead, context?.changed && " Subimos el nivel con lo que nos contaste."),
      h("p", { class: "recommendation" }, risk.recommendation),
      h("div", { class: "actions" },
        button(context?.emergency ? "Abrir la guía de emergencia" : style.cta, { onclick: openPlan, kind: "primary big", iconName: "shield-check" }),
        listenButton("Escuchar", () => ({ text: speechText(result, context) }), () => speechText(result, context)))),
    context?.emergency && note("life-buoy", h("p", {}, h("strong", {}, "Ya compartiste o hiciste algo. "), "Sigue la guía de emergencia para proteger tus cuentas."), "error"),
    result.masked_types.length > 0 && note("eye-off", `Ocultamos: ${result.masked_types.join(", ")}.`, "info"),

    signalSection(result.signals) || note("search-check", result.summary, "info"),

    ai.status === "ok" && ai.explanation && h("div", { class: "surface mt-3" }, h("span", { class: "tag tone-lav" }, icon("sparkles"), "Explicado con inteligencia artificial"),
      h("p", { class: "mt-2 mb-1" }, ai.explanation), h("p", { class: "small-note mb-0" }, "Puede equivocarse. No cambia las recomendaciones.")),
    ai.status === "unavailable" && note("info", "La explicación con inteligencia artificial no respondió. El resultado usa nuestras reglas de seguridad.", "info"),

    !context && result.questions.length > 0 && h("section", { "aria-label": "Preguntas sobre tu situación" }, h("h2", {}, "Ayúdanos con tu situación"), qbox),
    nextSteps(planId, context?.emergency, risk.recommendation, openPlan),
    preview(result),
    verification(result),
    evidence(result, context),
    h("p", { class: "small-note" }, "Tema detectado: ", result.category.label, ". ", risk.reason || result.risk.reason),
    h("div", { class: "actions stack" },
      button("Preparar un reporte", { iconName: "file-pen", onclick: openReport }),
      button("Pedir una segunda opinión", { href: "#/confianza", iconName: "users" }),
      result.learning_case_ids[0] && button("Practicar un caso parecido", { href: `#/aprender/${result.learning_case_ids[0]}`, iconName: "graduation-cap" })),
  );
}
