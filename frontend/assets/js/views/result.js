import { api } from "../api.js";
import { prefs, save, state } from "../store.js";
import { add, backLink, button, errorBox, h, icon, listenButton, loading, note } from "../ui.js";

const RISK_ICON = { high: "octagon-alert", verify: "triangle-alert", none: "circle-check", incomplete: "circle-help" };
const SEVERITY = { strong: "Señal fuerte", moderate: "Señal a revisar", info: "Detalle" };

function banner(risk) {
  return h("div", { class: `risk ${risk.level}` },
    h("div", { class: "risk-head" }, icon(RISK_ICON[risk.level]), h("div", {}, h("span", { class: "level-tag" }, "Resultado"), h("h1", {}, risk.title))),
    h("p", { class: "recommendation" }, risk.recommendation));
}

export function channelCard(channel) {
  const checked = channel.status === "verificado_pagina"
    ? `Leído en su página oficial el ${channel.verified_at}.`
    : "Confirmado mediante búsqueda en su sitio oficial. Compruébalo en tu tarjeta o en su web antes de llamar.";
  return h("div", { class: "card-x" },
    h("h3", {}, icon("badge-check"), " ", channel.title || channel.official_name),
    h("div", { class: "actions" },
      (channel.phones || []).map((p) => button(`${p.label}: ${p.number}`, { href: `tel:${p.tel}`, iconName: "phone", kind: "small" })),
      (channel.emails || []).map((e) => button(`${e.label}: ${e.address}`, { href: `mailto:${e.address}`, iconName: "mail", kind: "small" })),
      (channel.links || []).map((l) => button(l.label, { href: l.url, iconName: "external-link", kind: "small", target: "_blank", rel: "noopener noreferrer" }))),
    channel.notes && h("p", { class: "small-note" }, channel.notes),
    h("p", { class: "small-note" }, checked, channel.source && [" ", h("a", { href: channel.source, target: "_blank", rel: "noopener noreferrer" }, "Fuente")]));
}

function highlighted(result, numbers) {
  const strength = new Map(result.signals.map((s) => [s.id, s.severity]));
  return h("div", { class: "card-x message-box" }, result.message.map((part) => {
    const known = part.signals.filter((id) => numbers.has(id));
    if (!known.length) return part.text;
    const strong = known.some((id) => strength.get(id) === "strong");
    const labels = known.map((id) => numbers.get(id));
    return h("mark", { class: `hl ${strong ? "strong" : ""}` }, part.text, h("sup", { "aria-label": `señal ${labels.join(" y ")}` }, labels.join(",")));
  }));
}

function signalCard(signal, number) {
  return h("li", { class: `card-x signal ${signal.severity}` },
    h("span", { class: "num", "aria-hidden": "true" }, number),
    h("div", {},
      h("h3", {}, signal.label),
      h("span", { class: "tag" }, SEVERITY[signal.severity]),
      h("span", { class: "tag" }, signal.kind === "comprobada" ? "Comprobado" : "Sospecha"),
      h("p", { class: "mt-2 mb-1" }, signal.explanation),
      h("p", { class: "mb-1" }, h("strong", {}, "Qué hacer: "), signal.action),
      (signal.evidence || signal.limitation) && h("details", {}, h("summary", {}, "Más sobre esta señal"),
        signal.evidence && h("p", { class: "small-note" }, "Encontrado: «", signal.evidence, "»"),
        signal.limitation && h("p", { class: "small-note" }, "Límite: ", signal.limitation))));
}

function urlBreakdown(link) {
  const p = link.parts;
  if (!p) return h("div", { class: "card-x" }, h("p", { class: "url-parts" }, link.input), h("p", {}, "No es una dirección web normal. No la abras."));
  return h("div", { class: "card-x" },
    h("h3", {}, "¿De quién es esta página?"),
    h("p", { class: "url-parts" },
      h("span", { class: "dim" }, p.scheme, p.userinfo, p.subdomain),
      h("span", { class: "real" }, p.registered),
      h("span", { class: "dim" }, p.rest)),
    h("p", {}, "La parte resaltada, ", h("strong", {}, p.registered), ", es la que indica el dueño real."),
    link.official
      ? h("p", { class: "small-note" }, `Coincide con un dominio conocido de ${link.official.official_name}. Aun así, no confirma que el mensaje sea auténtico.`)
      : p.subdomain && h("p", { class: "small-note" }, "Un nombre conocido antes del dominio no significa que esa entidad controle la página."));
}

function senderCard(sender) {
  return h("div", { class: "card-x" },
    h("h3", {}, "Quién lo envía"),
    sender.display_name && h("p", { class: "mb-1" }, "Nombre que muestra: ", h("strong", {}, sender.display_name)),
    h("p", { class: "url-parts" }, h("span", { class: "dim" }, sender.address.split("@")[0], "@"), h("span", { class: "real" }, sender.domain)),
    h("p", { class: "small-note" }, "El nombre visible lo elige quien envía. Lo importante es lo que va después de la @."));
}

function technical(result) {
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
  if (!blocks.length) return null;
  return h("details", { class: "card-x" }, h("summary", {}, icon("wrench"), "Ver detalles técnicos"), blocks,
    h("p", { class: "small-note mt-2" }, "Las políticas publicadas en DNS no validan el mensaje que recibiste."));
}

function questions(result, container, onDone) {
  const answers = {};
  let index = 0;
  const show = () => {
    const q = result.questions[index];
    container.replaceChildren(h("div", { class: "card-x" },
      h("p", { class: "small-note" }, `Pregunta ${index + 1} de ${result.questions.length}`),
      h("h3", { tabIndex: -1 }, q.text),
      h("div", { class: "answers mt-3" }, [["yes", "Sí"], ["no", "No"], ["unsure", "No estoy seguro"]].map(([value, label]) =>
        button(label, { onclick: () => { answers[q.id] = value; index += 1; index < result.questions.length ? next() : finish(); } })))));
  };
  const next = () => { show(); container.querySelector("h3").focus({ preventScroll: true }); };
  const finish = async () => {
    container.replaceChildren(loading("Ajustando el resultado con tus respuestas…"));
    try {
      onDone(await api("/api/analyze/context", { category: result.category.id, level: result.risk.level, answers }));
    } catch (error) {
      container.replaceChildren(errorBox(error, finish));
    }
  };
  show();
}

function speechText(result, context) {
  const risk = context?.risk || result.risk;
  const signals = result.signals.filter((s) => s.severity !== "info").slice(0, 3);
  return [`${risk.title}. ${risk.recommendation}`, result.summary, ...signals.map((s) => `${s.label}. ${s.explanation}`)].join(" ").slice(0, 1400);
}

function evidenceList(title, iconName, items) {
  return items.length ? h("div", { class: "card-x" }, h("h3", {}, icon(iconName), " ", title), h("ul", { class: "plain" }, items.map((i) => h("li", {}, i)))) : null;
}

export function resultView(root) {
  const result = state.result;
  if (!result) {
    root.append(backLink("#/analizar"), h("h1", {}, "Todavía no hay un resultado"), h("p", {}, "Por privacidad, los resultados no se guardan al cerrar o recargar."), button("Analizar algo", { href: "#/analizar", kind: "primary" }));
    return;
  }
  const context = state.context;
  const risk = context?.risk || result.risk;
  const numbers = new Map();
  result.signals.forEach((s, i) => { if (!numbers.has(s.id)) numbers.set(s.id, i + 1); });
  save("lastCases", result.learning_case_ids);

  const qbox = h("div");
  if (!context && result.questions.length) {
    questions(result, qbox, (data) => {
      state.context = data;
      root.replaceChildren();
      resultView(root);
      window.scrollTo(0, 0);
    });
  }

  const openPlan = () => {
    if (!context?.emergency) {
      const entity = result.entities[0]?.id || "";
      save("progress", { request: { plan_id: context?.plan_ids?.[0] || result.plan_id, country: prefs().country, entity_id: entity }, done: [], index: 0 });
    }
    location.hash = context?.emergency ? "#/emergencia" : "#/ruta";
  };

  const ai = result.ai;
  add(root,
    backLink("#/analizar", "Revisar otra cosa"),
    h("div", { "aria-live": "polite" }, banner(risk), context?.changed && note("refresh-cw", "Subimos el nivel con lo que nos contaste.", "info")),
    h("p", { class: "fs-5" }, result.summary),
    h("p", { class: "small-note" }, "Tema detectado: ", result.category.label, ". ", risk.reason || result.risk.reason),
    h("div", { class: "actions" }, listenButton("Escuchar explicación", () => ({ text: speechText(result, context) }), () => speechText(result, context))),
    result.masked_types.length > 0 && note("eye-off", `Ocultamos: ${result.masked_types.join(", ")}.`, "info"),
    context?.emergency && note("life-buoy", h("p", {}, h("strong", {}, "Ya compartiste o hiciste algo. "), "Sigue la guía de emergencia para proteger tus cuentas."), "error"),

    result.message.length > 0 && [h("h2", {}, "Lo que revisamos"), highlighted(result, numbers)],
    result.signals.length > 0 && [h("h2", {}, "Señales encontradas"), h("ol", { class: "list-unstyled" }, result.signals.map((s, i) => signalCard(s, i + 1)))],

    ai.status === "ok" && ai.explanation && h("div", { class: "note info" }, icon("sparkles"), h("div", {}, h("h3", {}, "Explicación con inteligencia artificial"), h("p", {}, ai.explanation), h("p", { class: "small-note" }, "Puede equivocarse. No cambia los canales oficiales ni las recomendaciones."))),
    ai.status === "unavailable" && note("info", "La explicación con inteligencia artificial no respondió. El resultado usa nuestras reglas de seguridad.", "info"),

    (result.sender || result.links.length > 0 || result.entities.length > 0 || result.entity_notice) && h("h2", {}, result.sender ? "Sobre el remitente" : "Sobre el enlace o la entidad"),
    result.sender && senderCard(result.sender),
    result.links.map(urlBreakdown),
    result.entities.map((e) => [h("p", { class: "mb-1" }, "Canal oficial para comprobarlo tú (no uses los datos del mensaje):"), channelCard({ ...e.channel, title: e.official_name, status: e.status, verified_at: e.verified_at, source: e.source?.url })]),
    result.entity_notice && note("info", result.entity_notice, "info"),

    !context && result.questions.length > 0 && [h("h2", {}, "Ayúdanos con tu situación"), qbox],

    h("h2", {}, "Lo que sabemos y lo que no"),
    evidenceList("Comprobamos", "circle-check", result.evidence.comprobadas),
    evidenceList("Nos parece sospechoso", "triangle-alert", result.evidence.sospechas),
    evidenceList("Lo que tú nos contaste", "user", context?.user_information || []),
    evidenceList("No pudimos verificar", "circle-help", [...result.evidence.no_disponibles, ...(ai.limitations || [])]),
    technical(result),

    h("div", { class: "actions" },
      button(context?.emergency ? "Abrir la guía de emergencia" : "Continuar con mi ruta de protección", { onclick: openPlan, kind: "primary block", iconName: "arrow-right" }),
      button("Pedir una segunda opinión", { href: "#/confianza", iconName: "users" }),
      result.learning_case_ids[0] && button("Practicar un caso parecido", { href: `#/aprender/${result.learning_case_ids[0]}`, iconName: "book-open" })),
  );
}
