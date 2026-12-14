// «Mi reporte de incidente»: reúne lo que ya se sabe del caso, pregunta solo lo
// que falta y genera el documento en el dispositivo. No se envía a nadie.
import { api, getDirectory, staticJson } from "../api.js";
import {
  ACTIONS, confirmActions, createIncident, currentIncident, exposure, focusIncident, incidentFromProgress,
  listIncidents, recordAnswer, resetWizard, wizardDraft,
} from "../incident.js";
import { buildPdf } from "../pdf.js";
import { buildReport, CHANNELS, DISCLAIMER, EVIDENCE, incidentType, reportText, TYPES } from "../report-model.js";
import { load, prefs, save } from "../store.js";
import { backLink, button, copyText, errorBox, fill, h, icon, listenButton, loading, note, openSheet, pageHead, toast } from "../ui.js";
import { progressBar } from "./learn.js";
import { openRoute, refreshRoute, startEmergency, startRoute } from "./plan.js";
import { applyContext, channelCard } from "./result.js";

const RISK_TONE = { high: "tone-red", verify: "tone-amber", none: "tone-mint", incomplete: "tone-blue" };

let fieldCount = 0;
function labelled(label, control) {
  control.id ||= `r${++fieldCount}`;
  control.classList.add("field");
  return h("div", {}, h("label", { class: "label", for: control.id }, label), control);
}
const textInput = (value, max, placeholder = "") => h("input", { type: "text", maxLength: max, value, placeholder, autocomplete: "off" });
function textArea(value, max, rows = 4) {
  const area = h("textarea", { maxLength: max, rows });
  area.value = value;
  return area;
}
function select(value, options, empty) {
  const el = h("select", {}, empty && h("option", { value: "" }, empty), Object.entries(options).map(([v, t]) => h("option", { value: v }, t)));
  el.value = value;
  return el;
}
function checks(legend, options, selected) {
  const boxes = Object.entries(options).map(([value, label]) => ({ value, box: h("input", { type: "checkbox", value, checked: selected.includes(value) }), label }));
  return {
    node: h("fieldset", { class: "choices" }, h("legend", { class: "label" }, legend), boxes.map((b) => h("label", { class: "check" }, b.box, h("span", {}, b.label)))),
    boxes,
    values: () => boxes.filter((b) => b.box.checked).map((b) => b.value),
  };
}

export async function reportView(root, mode) {
  if (mode === "nuevo") return wizard(root);
  let incident = currentIncident();
  if (!incident) {
    const progress = load("progress", null);
    if (progress) {
      incident = incidentFromProgress(progress);
      save("progress", { ...progress, incident_id: incident.id });
    }
  }
  if (!incident) return wizard(root);

  fill(root, loading("Reuniendo la información de tu caso…"));
  let data;
  try {
    const [guides, directory] = await Promise.all([staticJson("data/guides.json"), getDirectory()]);
    data = { guides, directory, situationLabels: Object.fromEntries(directory.situations.map((s) => [s.id, s.label])) };
    // Tras recargar la página faltan los textos de las preguntas de la ruta.
    if (Object.values(incident.answers).some((a) => !a.text)) await refreshRoute(incident);
  } catch (error) {
    fill(root, backLink("#/proteccion"), errorBox(error, () => reportView(root)));
    return;
  }
  if (!root.isConnected) return;
  show(root, incident, data);
}

function show(root, incident, data) {
  if (!exposure(incident).settled && !incident.report.skipped) missing(root, incident, data);
  else preview(root, incident, data);
}

const rerender = (root, incident, data, focusId) => {
  const y = window.scrollY;
  show(root, incident, data);
  window.scrollTo(0, y);
  if (focusId) root.querySelector(`#${focusId}`)?.focus({ preventScroll: true });
};

function caseSwitcher(root, incident, data) {
  const all = listIncidents();
  return h("div", { class: "chips" },
    all.length > 1 && [h("span", { class: "small-note w-100" }, "Este reporte es de:"), all.map((item, i) => h("button", {
      type: "button", class: "chip", "aria-pressed": String(item.id === incident.id),
      onclick: () => { focusIncident(item.id); show(root, item, data); },
    }, `Caso ${i + 1} · ${incidentType(item).label}`))],
    h("a", { class: "back", href: "#/reporte/nuevo" }, icon("plus"), "Es otro caso: empezar de cero"));
}

// ---------------- Solo lo que falta ----------------
function missing(root, incident, data) {
  const exp = exposure(incident);
  const options = Object.fromEntries(Object.entries(ACTIONS).filter(([key]) => exp.actions[key] !== "no"));
  const actions = checks("¿Llegaste a hacer algo de esto?", { ...options, ninguna: "No hice nada de esto" }, Object.keys(options).filter((k) => exp.actions[k] === "yes"));
  const none = actions.boxes.find((b) => b.value === "ninguna").box;
  actions.node.addEventListener("change", (e) => {
    if (e.target === none && none.checked) actions.boxes.forEach((b) => { if (b.box !== none) b.box.checked = false; });
    else if (e.target !== none && e.target.checked) none.checked = false;
  });
  const needsChannel = !incident.report.channel && incident.analysis?.input_type !== "email";
  const channel = needsChannel ? select("", CHANNELS, "Prefiero no indicarlo") : null;
  const when = incident.report.when ? null : textInput("", 80, "Ejemplo: ayer por la tarde");
  const status = h("div");
  fill(root,
    backLink("#/proteccion"),
    pageHead("Mi reporte de incidente", "Ya tenemos la información de tu caso. Solo necesitamos confirmar algunos detalles.", "mi_reporte"),
    caseSwitcher(root, incident, data),
    h("div", { class: "surface" }, actions.node,
      channel && labelled("¿Por dónde te contactaron? (opcional)", channel),
      when && labelled("¿Cuándo ocurrió? (opcional)", when),
      status,
      h("div", { class: "actions stack mb-0" },
        button("Ver mi reporte", {
          kind: "primary block big", iconName: "arrow-right", onclick: () => {
            const chosen = actions.values();
            if (!chosen.length) return status.replaceChildren(note("circle-alert", "Marca lo que hiciste o «No hice nada de esto».", "error"));
            confirmActions(incident, chosen.filter((v) => v !== "ninguna"));
            if (channel) incident.report.channel = channel.value;
            if (when) incident.report.when = when.value.trim();
            preview(root, incident, data);
            window.scrollTo(0, 0);
          },
        }),
        button("No estoy seguro: ver el reporte así", { kind: "ghost block", onclick: () => { incident.report.skipped = true; preview(root, incident, data); window.scrollTo(0, 0); } }))),
  );
}

// ---------------- Vista previa ----------------
function editSheet(root, incident, data, model) {
  const r = incident.report;
  const type = select(model.type.key, TYPES);
  const when = textInput(r.when, 80, "Ejemplo: ayer por la tarde");
  const channel = select(model.channel, CHANNELS, "No indicado");
  const entity = textInput(model.entity, 120);
  const declared = checks("Lo que hiciste", ACTIONS, model.actionsDeclared);
  const evidence = checks("Evidencias que tienes", EVIDENCE, r.evidence);
  const amount = textInput(r.amount, 40, "Ejemplo: S/ 100");
  const operation = textInput(r.operation, 40);
  const description = textArea(model.description, 1500, 6);
  const notes = textArea(r.notes, 600, 3);
  const money = h("div", {}, labelled("Monto (opcional)", amount), labelled("Número de operación (opcional)", operation));
  const showMoney = () => { money.hidden = !declared.values().includes("dinero"); };
  declared.node.addEventListener("change", showMoney);
  showMoney();

  openSheet({
    title: "Editar información", iconName: "pencil",
    content: h("div", {},
      h("p", { class: "small-note" }, "Escribe solo lo necesario. No incluyas claves, códigos ni números de tarjeta."),
      labelled("Tipo de incidente", type), labelled("¿Cuándo ocurrió?", when), labelled("Medio de comunicación", channel),
      labelled("Entidad mencionada", entity), declared.node, money, evidence.node,
      labelled("¿Qué ocurrió?", description), labelled("Otros detalles (opcional)", notes)),
    actions: [["Guardar cambios", () => {
      const chosen = declared.values();
      if (chosen.join() !== model.actionsDeclared.join()) { confirmActions(incident, chosen); r.skipped = false; }
      if (type.value !== model.type.key) r.type = type.value;
      if (channel.value !== model.channel) r.channel = channel.value;
      if (entity.value.trim() !== model.entity) r.entity = entity.value.trim();
      const text = description.value.trim();
      if (text !== model.description) r.description = text;
      r.when = when.value.trim();
      r.evidence = evidence.values();
      r.amount = chosen.includes("dinero") ? amount.value.trim() : "";
      r.operation = chosen.includes("dinero") ? operation.value.trim() : "";
      r.notes = notes.value.trim();
      // La ventana devuelve el foco a quien la abrió: se repinta después.
      setTimeout(() => { rerender(root, incident, data, "edit-report"); toast("Cambios guardados"); }, 200);
    }, "primary"], ["Cancelar", null]],
  });
}

function answerSheet(root, incident, data, answer) {
  const choose = async (value) => {
    recordAnswer(incident, { id: answer.id, source: answer.source, text: answer.question, value });
    fill(root, loading("Actualizando tu reporte…"));
    try {
      if (answer.source === "context") await applyContext(incident);
      else if (incident.route) {
        incident.route.request = { ...incident.route.request, answers: { ...(incident.route.request.answers || {}), [answer.id]: value } };
        await refreshRoute(incident);
      }
    } catch {
      toast("Guardamos tu respuesta, pero no pudimos recalcular el riesgo ni los pasos.");
    }
    if (root.isConnected) show(root, incident, data);
  };
  const { close } = openSheet({
    title: "Cambiar respuesta", iconName: "message-circle-question",
    content: h("div", {}, h("p", {}, h("strong", {}, answer.question)),
      h("div", { class: "answers" }, [["yes", "Sí"], ["no", "No"], ["unsure", "No estoy seguro"]].map(([value, label]) =>
        button(label, { kind: "block", "aria-pressed": String(answer.value === value), onclick: () => { close(); setTimeout(() => choose(value), 200); } })))),
  });
}

function channelsSheet(model) {
  openSheet({
    title: "Canales oficiales", iconName: "badge-check",
    content: h("div", {},
      model.reportNote && h("p", {}, model.reportNote),
      model.channels.map((c) => h("div", {}, h("p", { class: "small-note mb-1" }, h("strong", {}, c.role)), channelCard(c))),
      !model.channels.length && h("p", {}, "No tenemos un canal verificado para tu país. Busca el número en tu tarjeta o contrato.")),
    actions: [["Cerrar", null, "primary"]],
  });
}

async function improve(root, incident, data, model, trigger) {
  trigger.disabled = true;
  const actions = model.actionsDeclared;
  const harm = actions.filter((a) => a !== "banco");
  let result = null;
  try {
    result = await api("/api/report/generate", {
      incident: harm.includes("dinero") ? "dinero" : harm.length ? "datos" : model.type.key === "cuenta" ? "cuenta" : model.settled ? "estafa_intento" : "otro",
      channel: model.channel, when: model.when, what: model.automatic.slice(0, 1500),
      actions: actions.length ? actions : model.settled ? ["ninguna"] : [],
      evidence: incident.report.evidence, country: incident.country, use_ai: true,
    });
  } catch { /* se mantiene la plantilla */ }
  trigger.disabled = false;
  if (!result?.ai_used) return toast("La IA no está disponible. Mantenemos la redacción estándar.");
  incident.report.ai = { basedOn: model.automatic, text: result.description };
  incident.report.description = "";
  if (root.isConnected) rerender(root, incident, data, "what-title");
}

function download(model) {
  const url = URL.createObjectURL(new Blob([buildPdf(model)], { type: "application/pdf" }));
  const a = h("a", { href: url, download: "reporte-pausasegura.pdf" });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast("Reporte en PDF descargado");
}

function section(title, iconName, ...children) {
  return h("section", { class: "surface" }, h("h2", { class: "section-title" }, icon(iconName), title), ...children);
}

function preview(root, incident, data) {
  const bankId = incident.route?.request.bank_id || incident.route?.request.entity_id || prefs().bank;
  const model = buildReport(incident, { ...data, bankId });
  const again = () => rerender(root, incident, data);
  const edit = () => editSheet(root, incident, data, model);
  const resume = () => { focusIncident(incident.id); if (incident.route) openRoute(incident); else startRoute(incident); };
  const canResume = model.pending.length > 0;
  const resumeLabel = model.routeStarted ? "Continuar mi protección" : "Comenzar mi ruta de protección";
  const needsGuide = model.emergencyAdvised && !incident.situations.length;

  const row = (label, ...value) => [h("dt", {}, label), h("dd", {}, ...value)];
  const unknownValue = (text) => h("span", { class: "muted" }, text);

  const summary = section("Resumen del incidente", "clipboard-list",
    h("dl", { class: "kv" },
      row("Tipo", h("strong", {}, model.type.label), model.type.suggested && [" ",
        h("span", { class: "tag tone-lav" }, "Sugerido"), " ",
        button("Confirmar", { kind: "small ghost", iconName: "check", "aria-label": `Confirmar el tipo: ${model.type.label}`, onclick: () => { incident.report.type = model.type.key; again(); toast("Tipo confirmado"); } })]),
      row("Situación", model.status),
      row("Fecha del incidente", model.when || unknownValue("No indicada")),
      row("Fecha del reporte", model.generatedLabel),
      row("Medio", model.channelLabel || unknownValue("No indicado")),
      row("Entidad", model.entity || unknownValue("Ninguna identificada")),
      row("Riesgo", model.risk ? h("span", { class: `tag ${RISK_TONE[model.risk.level]}` }, model.risk.title) : unknownValue("No evaluado")),
      model.extras.map(([k, v]) => row(k, v))));

  const aiButton = button("Redactar con ayuda de IA", { kind: "small soft", iconName: "sparkles" });
  aiButton.addEventListener("click", () => improve(root, incident, data, model, aiButton));
  const what = h("section", { class: "surface" }, h("h2", { class: "section-title", id: "what-title", tabIndex: -1 }, icon("book-open"), "¿Qué ocurrió?"),
    h("p", {}, model.description),
    model.descriptionSource === "ai" && h("p", { class: "small-note" }, "Redactado con inteligencia artificial a partir de tus datos. Comprueba que sea fiel."),
    model.descriptionSource === "manual" && h("p", { class: "small-note" }, "Texto editado por ti."),
    h("div", { class: "actions mb-0" },
      model.descriptionSource === "auto" ? aiButton
        : button("Volver a la redacción automática", { kind: "small ghost", iconName: "undo-2", onclick: () => { incident.report.description = ""; incident.report.ai = null; again(); } })));

  const answers = model.answers.length > 0 && section("Tus respuestas", "message-circle-question",
    h("ul", { class: "checks" }, model.answers.map((a) => h("li", {}, h("span", { class: "what" }, a.question),
      button(`${a.label} · Cambiar`, { kind: "small", iconName: "pencil", "aria-label": `${a.question} Respondiste ${a.label}. Cambiar`, onclick: () => answerSheet(root, incident, data, a) })))));

  const signals = model.signals.length > 0 && section("Señales encontradas", "triangle-alert",
    model.signals.map((s) => h("details", { class: `signal-line sev-${s.severity}` }, h("summary", {}, h("span", { class: "badge-icon" }, icon("triangle-alert")), h("span", {}, s.label)),
      h("p", { class: "d-flex flex-wrap gap-2" }, h("span", { class: "tag tone-blue" }, s.tag)),
      s.evidence && h("p", { class: "quote" }, "«", s.evidence, "»"),
      h("p", {}, s.explanation))),
    model.aiNote && h("details", {}, h("summary", {}, icon("sparkles"), "Observación de la IA"), h("p", {}, model.aiNote), h("p", { class: "small-note" }, "Es una inferencia y puede equivocarse.")));

  const technical = (model.checked.length > 0 || model.unknown.length > 0) && h("details", { class: "surface" },
    h("summary", {}, icon("search-check"), "Comprobaciones y lo que no se sabe"),
    model.checked.length > 0 && [h("h3", {}, "Comprobado"), h("ul", { class: "plain" }, model.checked.map((i) => h("li", {}, i)))],
    model.unknown.length > 0 && [h("h3", { class: "mt-2" }, "Sin verificar o desconocido"), h("ul", { class: "plain" }, model.unknown.map((i) => h("li", {}, i)))]);

  const stepList = (titles, done) => h("ul", { class: "checks" }, titles.map((t) => h("li", {}, h("span", { class: "what" }, t),
    h("span", { class: `tag ${done ? "tone-mint" : "tone-amber"}` }, icon(done ? "circle-check" : "circle"), done ? "Hecha" : "Pendiente"))));
  const completed = section("Acciones realizadas", "circle-check",
    model.completed.length ? stepList(model.completed, true) : h("p", { class: "muted mb-0" }, "Aún no marcaste ninguna."));
  const pending = section(model.routeStarted ? "Acciones pendientes" : "Acciones recomendadas", "route",
    model.pending.length ? [stepList(model.pending, false), h("div", { class: "actions mb-0" }, button(resumeLabel, { kind: "primary block", iconName: "arrow-right", onclick: resume }))]
      : h("p", { class: "muted mb-0" }, model.completed.length ? "No te quedan acciones pendientes. Eso no garantiza que tus cuentas estén completamente seguras." : "No hay una ruta iniciada para este caso."));

  const evidence = section("Evidencias disponibles", "folder-check",
    model.evidence.length ? h("ul", { class: "plain" }, model.evidence.map((e) => h("li", {}, e))) : h("p", { class: "muted" }, "Aún no indicaste cuáles tienes."),
    h("p", { class: "small-note" }, "PausaSegura no guarda tus archivos: consérvalos tú."),
    h("div", { class: "actions mb-0" }, button("Indicar mis evidencias", { kind: "small", iconName: "pencil", onclick: edit })));

  const content = model.content && h("details", { class: "surface" }, h("summary", {}, icon("file-text"), "Texto revisado (datos ocultos)"),
    h("p", { class: "quote pre" }, model.content),
    h("label", { class: "check" }, h("input", { type: "checkbox", checked: model.includeContent, onchange: (e) => { incident.report.includeContent = e.target.checked; again(); } }), h("span", {}, "Incluirlo en el reporte")));

  const downloadButton = () => button("Descargar reporte PDF", { kind: "primary block big", iconName: "download", onclick: () => download(model) });
  const speech = () => `Mi reporte de incidente. ${model.type.label}. ${model.status}. ${model.description}`.slice(0, 1400);

  fill(root,
    backLink("#/proteccion"),
    pageHead("Mi reporte de incidente", "Hemos reunido la información de tu caso.", "mi_reporte"),
    caseSwitcher(root, incident, data),
    !model.settled && note("circle-help", h("p", {}, "Aún no confirmaste si realizaste alguna acción. ", button("Confirmar ahora", { kind: "small", onclick: () => { incident.report.skipped = false; show(root, incident, data); } })), "warn"),
    needsGuide && note("life-buoy", h("div", {}, h("p", {}, h("strong", {}, "Lo que declaras conviene protegerlo ya.")),
      button("Abrir la guía de emergencia", { kind: "small", iconName: "siren", onclick: () => {
        const known = ["enlace", "clave", "codigo", "dinero", "app", "archivo", "documentos"].filter((k) => model.actionsDeclared.includes(k));
        const map = { enlace: "abri_enlace", clave: "compartio_clave", codigo: "compartio_codigo", dinero: "envie_dinero", app: "instale_app", archivo: "descargue_archivo", documentos: "compartio_documentos" };
        if (known.length) startEmergency(incident, known.map((k) => map[k])); else location.hash = "#/emergencia";
      } })), "error"),
    h("div", { class: "actions" }, downloadButton()),
    summary, what, answers,
    section("Lo que declaras que hiciste", "user-check",
      model.declared.length ? h("ul", { class: "plain" }, model.declared.map((d) => h("li", {}, d))) : h("p", { class: "muted" }, model.status),
      h("div", { class: "actions mb-0" }, button("Editar información", { kind: "small", iconName: "pencil", id: "edit-report", "aria-haspopup": "dialog", onclick: edit }))),
    signals, technical, completed, pending, evidence,
    section("Recomendaciones", "shield-check", h("ul", { class: "plain" }, model.recommendations.map((r) => h("li", {}, r)))),
    section("Canales oficiales", "badge-check",
      h("ul", { class: "plain" }, model.channels.map((c) => h("li", {}, h("strong", {}, `${c.role}: `), c.title))),
      !model.channels.length && h("p", {}, model.reportNote),
      h("div", { class: "actions mb-0" }, button("Consultar canales oficiales", { kind: "soft block", iconName: "phone", "aria-haspopup": "dialog", onclick: () => channelsSheet(model) }))),
    content,
    note("info", DISCLAIMER, "info"),
    h("div", { class: "actions stack" },
      downloadButton(),
      button("Editar información", { iconName: "pencil", "aria-haspopup": "dialog", onclick: edit }),
      button("Copiar reporte", { iconName: "copy", onclick: () => copyText(reportText(model)) }),
      canResume && button(resumeLabel, { iconName: "route", onclick: resume }),
      listenButton("Escuchar", () => ({ text: speech() }), speech),
      button("Volver al inicio", { href: "#/", iconName: "house" })),
  );
}

// ---------------- Cuestionario desde cero ----------------
const QUESTIONS = [
  { key: "incident", title: "¿Qué tipo de problema fue?", type: "one", options: { intento: "Intentaron estafarme", dinero: "Envié dinero", datos: "Entregué claves, códigos o datos", cuenta: "Entraron a una cuenta mía", suplantacion: "Se hicieron pasar por mí o por alguien", otro: "Otra cosa" } },
  { key: "when", title: "¿Cuándo ocurrió?", type: "text", placeholder: "Ejemplo: ayer por la tarde", max: 80 },
  { key: "channel", title: "¿Cómo te contactaron?", type: "one", options: CHANNELS },
  { key: "what", title: "Cuenta qué ocurrió", type: "area", hint: "Usa datos ficticios en esta demostración. No escribas claves ni números de tarjeta.", max: 1500, min: 10 },
  { key: "asked", title: "¿Qué te pidieron?", type: "text", placeholder: "Ejemplo: pagar una comisión", max: 400 },
  { key: "actions", title: "¿Qué hiciste?", type: "many", options: { ninguna: "Nada todavía", ...ACTIONS } },
  { key: "evidence", title: "¿Qué evidencias conservas?", type: "many", options: EVIDENCE },
];

function finishWizard(answers) {
  const incident = createIncident("manual", { country: prefs().country });
  Object.assign(incident.report, {
    type: answers.incident, typeConfirmed: true, when: answers.when || "", channel: answers.channel || "",
    what: answers.what || "", asked: answers.asked || "", evidence: answers.evidence,
  });
  if (answers.actions.length) confirmActions(incident, answers.actions.filter((a) => a !== "ninguna"));
  resetWizard();
}

function wizard(root) {
  wizardDraft.answers ||= { actions: [], evidence: [] };
  const answers = wizardDraft.answers;

  const show = (focus) => {
    const index = wizardDraft.index;
    const q = QUESTIONS[index];
    const status = h("div");
    let input = null;
    let body;
    const advance = () => {
      if (index + 1 < QUESTIONS.length) { wizardDraft.index += 1; show(true); return; }
      finishWizard(answers);
      if (location.hash === "#/reporte") reportView(root);
      else location.hash = "#/reporte";
    };
    const id = `q-${q.key}`;
    if (q.type === "one") {
      body = h("div", {}, Object.entries(q.options).map(([value, label]) => h("button", { type: "button", class: "choice", "aria-pressed": String(answers[q.key] === value), onclick: () => { answers[q.key] = value; advance(); } }, label)));
    } else if (q.type === "many") {
      body = h("div", { class: "surface", role: "group" }, Object.entries(q.options).map(([value, label]) => {
        const box = h("input", { type: "checkbox", checked: answers[q.key].includes(value) });
        box.addEventListener("change", () => { answers[q.key] = box.checked ? [...answers[q.key], value] : answers[q.key].filter((v) => v !== value); });
        return h("label", { class: "check" }, box, h("span", {}, label));
      }));
    } else {
      input = h(q.type === "area" ? "textarea" : "input", { id, class: "field", maxLength: q.max, placeholder: q.placeholder || "", autocomplete: "off" });
      input.value = answers[q.key] || "";
      input.addEventListener("input", () => { answers[q.key] = input.value; });
      body = h("div", {}, h("label", { class: "label", for: id }, h("span", { class: "sr-only" }, q.title), h("span", { class: "hint" }, q.hint || "Opcional")), input);
    }
    const next = q.type === "one" ? null : button(index === QUESTIONS.length - 1 ? "Ver mi reporte" : "Siguiente", {
      kind: "primary", iconName: "arrow-right", onclick: () => {
        if (input) {
          const value = input.value.trim();
          if (q.min && value.length < q.min) { status.replaceChildren(note("circle-alert", "Cuéntanos un poco más (al menos una frase).", "error")); input.focus(); return; }
          answers[q.key] = value;
        }
        advance();
      },
    });
    fill(root,
      index === 0 ? backLink("#/proteccion") : h("button", { type: "button", class: "back", onclick: () => { wizardDraft.index -= 1; show(true); } }, "← Pregunta anterior"),
      h("p", { class: "small-note mb-0" }, `Reporte · pregunta ${index + 1} de ${QUESTIONS.length}`),
      progressBar(index + 1, QUESTIONS.length, "Avance del reporte"),
      h("h1", { tabIndex: -1 }, q.title),
      body, status, h("div", { class: "actions" }, next),
    );
    if (focus) root.querySelector("h1").focus({ preventScroll: true });
  };
  show(false);
}
