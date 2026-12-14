import { api, getDirectory, staticJson } from "../api.js";
import { createIncident, currentIncident, incidentFromProgress, knownFollowup, markSteps, recordAnswer } from "../incident.js";
import { incidentType } from "../report-model.js";
import { load, prefs, save, setPref } from "../store.js";
import { backLink, button, emptyState, errorBox, fill, h, icon, illo, listenButton, loading, note, openSheet, optionLink } from "../ui.js";
import { progressBar } from "./learn.js";
import { channelCard } from "./result.js";

/** Sin conexión, combina las guías generales descargadas previamente. */
async function offlinePlan(request) {
  const guides = await staticJson("data/guides.json");
  const set = guides[request.country] || guides.XX;
  if (request.plan_id) return { ...set.plans[request.plan_id], offline: true };
  const queue = [...request.situations];
  const followups = [];
  for (let i = 0; i < queue.length; i += 1) {
    for (const f of set.situations[queue[i]].followups) {
      const key = `${queue[i]}.${f.key}`;
      const answer = request.answers?.[key] || null;
      const extra = f.yes.filter((s) => !queue.includes(s));
      if (answer === null && !extra.length) continue;
      followups.push({ key, text: f.text, answer });
      if (answer === "yes") queue.push(...extra);
    }
  }
  const steps = new Map();
  queue.forEach((s) => set.situations[s].steps.forEach((step) => steps.set(step.id, step)));
  const base = set.situations[queue[0]];
  return { ...base, title: "Tu ruta de protección", followups, steps: [...steps.values()].sort((a, b) => a.priority - b.priority), offline: true };
}

async function fetchPlan(request) {
  try {
    return await api("/api/protection/plan", request);
  } catch (error) {
    if (error.kind === "input") throw error;
    return offlinePlan(request);
  }
}

const STEP_ART = {
  pausa: "pausa", cerrar_pagina: "celular", no_ingresar: "candado", llamar_banco: "billetera", bloquear: "candado", reportar_operacion: "reporte",
  constancia: "reporte", dispositivo_seguro: "celular", cambiar_clave_otros: "candado", guardar_evidencias: "evidencias", revisar_movimientos: "billetera",
  denunciar: "reporte", desconectar: "celular", otro_dispositivo: "celular", asistencia_tecnica: "confianza", no_abrir_mas: "celular", documentos: "reporte",
  wa_recuperar: "mensaje", wa_avisar: "confianza", wa_proteger: "candado", no_mas_codigos: "candado", verificar_fuera: "confianza", llamar_familiar: "confianza",
  revisar_banco_propio: "billetera", verificar_comprobante_propio: "billetera", verificar_vendedor: "compra", pago_protegido: "compra",
  verificar_oferta: "caso_empleo", regulador: "caso_banco", consultar_alguien: "confianza", bloquear_contacto: "candado",
};

/** Empieza (o retoma) la ruta que corresponde al resultado de un análisis. */
export function startRoute(incident) {
  if (incident.route) return openRoute(incident);
  const plan_id = incident.context?.plan_ids?.[0] || incident.analysis?.plan_id || "verificar_general";
  const entity_id = incident.analysis?.entities?.[0]?.id || "";
  save("progress", { incident_id: incident.id, request: { plan_id, country: prefs().country, entity_id }, done: Object.keys(incident.completed), index: 0 });
  location.hash = "#/ruta";
}

/** Vuelve a la ruta de este incidente, aunque después se haya empezado otra. */
export function openRoute(incident) {
  if (!incident.route) return startRoute(incident);
  const progress = load("progress", null);
  if (progress?.incident_id !== incident.id) {
    const { request, title, steps, done } = incident.route;
    const next = steps.findIndex((s) => !done.includes(s.id));
    save("progress", { incident_id: incident.id, request, title, steps, done, index: next < 0 ? steps.length : next });
  } else {
    const next = (progress.steps || []).findIndex((s) => !progress.done.includes(s.id));
    save("progress", { ...progress, index: next < 0 ? (progress.steps || []).length : next });
  }
  location.hash = "#/ruta";
}

export function startEmergency(incident, situations) {
  incident.situations = [...situations];
  Object.values(incident.answers).filter((a) => a.source === "route").forEach((a) => { delete incident.answers[a.id]; });
  incident.route = null;
  incident.report.skipped = false;
  save("progress", { incident_id: incident.id, request: { situations, answers: {}, country: prefs().country, bank_id: prefs().bank }, done: Object.keys(incident.completed), index: 0 });
  location.hash = "#/ruta";
}

/** Tras cambiar una respuesta en el reporte, los pasos se recalculan. */
export async function refreshRoute(incident) {
  if (!incident.route) return;
  const plan = await fetchPlan(incident.route.request);
  incident.route.title = plan.title;
  incident.route.steps = plan.steps.map((s) => ({ id: s.id, title: s.title }));
  for (const f of plan.followups || []) {
    if (incident.answers[f.key]) incident.answers[f.key].text = f.text;
  }
  const progress = load("progress", null);
  if (progress?.incident_id === incident.id) {
    save("progress", { ...progress, request: incident.route.request, title: incident.route.title, steps: incident.route.steps });
  }
}

export function planView(root) {
  const progress = load("progress", null);
  if (!progress) {
    root.append(backLink("#/proteccion"), emptyState("vacio", "Aún no tienes una ruta en curso", "Empieza analizando algo o cuéntanos qué ocurrió.",
      button("Analizar algo", { href: "#/analizar", kind: "primary" }), button("Creo que ya me estafaron", { href: "#/emergencia" })));
    return;
  }
  runPlan(root, progress);
}

async function runPlan(root, progress) {
  fill(root, loading("Preparando tus pasos…"));
  let plan;
  try {
    plan = await fetchPlan(progress.request);
  } catch (error) {
    fill(root, backLink(), errorBox(error, () => runPlan(root, progress)));
    return;
  }
  const incident = incidentFromProgress(progress);
  progress.incident_id = incident.id;
  // En el dispositivo se guardan solo títulos genéricos de los pasos, para mostrar pendientes
  // en «Mi protección». El contexto del incidente se queda en memoria.
  const persist = () => {
    const steps = plan.steps.map((s) => ({ id: s.id, title: s.title }));
    incident.route = { request: progress.request, title: plan.title, steps, done: [...progress.done] };
    markSteps(incident, steps, progress.done);
    save("progress", { ...progress, title: plan.title, steps, completed: incident.completed });
  };
  persist();
  for (const f of plan.followups || []) {
    if (incident.answers[f.key]) incident.answers[f.key].text = f.text;
  }

  // Lo que ya se respondió en el análisis no se vuelve a preguntar.
  const known = (plan.followups || []).filter((f) => !f.answer && knownFollowup(incident, f.key));
  if (known.length) {
    const answers = { ...(progress.request.answers || {}) };
    known.forEach((f) => { answers[f.key] = knownFollowup(incident, f.key); });
    progress.request.answers = answers;
    return runPlan(root, progress);
  }

  // Preguntas de la emergencia, una por pantalla.
  const pending = (plan.followups || []).find((f) => !f.answer);
  if (pending) {
    const answer = (value) => {
      recordAnswer(incident, { id: pending.key, source: "route", text: pending.text, value });
      progress.request.answers = { ...(progress.request.answers || {}), [pending.key]: value };
      runPlan(root, progress);
    };
    fill(root, backLink("#/emergencia"), h("div", { class: "surface step-card" },
      illo("pausa"),
      h("p", { class: "small-note mb-1" }, "Para darte los pasos correctos"),
      h("h1", { tabIndex: -1 }, pending.text),
      h("div", { class: "answers mt-3" }, button("Sí", { kind: "block big", onclick: () => answer("yes") }), button("No", { kind: "block big", onclick: () => answer("no") }), button("No estoy seguro", { kind: "block big", onclick: () => answer("unsure") }))));
    root.querySelector("h1").focus({ preventScroll: true });
    return;
  }

  const directory = plan.steps.some((s) => s.channel_kind === "bank") ? await getDirectory().catch(() => null) : null;
  const done = new Set(progress.done);
  const total = plan.steps.length;

  const go = (index) => {
    progress.index = index;
    progress.done = [...done];
    persist();
    show();
    window.scrollTo(0, 0);
    root.querySelector("h1")?.focus({ preventScroll: true });
  };

  const bankPicker = () => {
    const banks = (directory?.entities || []).filter((e) => e.country === prefs().country && ["banco", "billetera"].includes(e.category));
    if (!banks.length) return null;
    const select = h("select", { id: "bank", class: "field" }, h("option", { value: "" }, "Elige tu entidad…"), banks.map((b) => h("option", { value: b.id }, b.official_name)));
    select.value = progress.request.bank_id || "";
    select.addEventListener("change", () => {
      progress.request.bank_id = select.value;
      setPref("bank", select.value);
      runPlan(root, progress);
    });
    return h("div", { class: "text-start" }, h("label", { class: "label", for: "bank" }, "¿Con qué entidad?"), select);
  };

  function finalScreen() {
    const completed = plan.steps.filter((s) => done.has(s.id)).length;
    const left = total - completed;
    const count = (n) => `${n} ${n === 1 ? "acción" : "acciones"}`;
    const message = completed === 0 ? "Tu ruta de protección está lista. Comienza con la primera acción."
      : left ? `Has completado ${completed} de ${count(total)}. Todavía tienes ${count(left)} ${left === 1 ? "pendiente" : "pendientes"}.`
        : "Completaste todas las acciones de tu ruta de protección.";
    const firstPending = plan.steps.findIndex((s) => !done.has(s.id));
    fill(root,
      backLink("#/proteccion", "Mi protección"),
      h("div", { class: "surface step-card" },
        illo(left ? "pausa" : "listo", "art pop"),
        h("h1", { tabIndex: -1 }, "Resumen de tu ruta"),
        h("p", { class: "big" }, message),
        progressBar(completed, total, "Acciones completadas"),
        h("p", { class: "small-note" }, "Son acciones que tú indicas; no las podemos verificar."),
        h("div", { class: "actions justify-content-center" },
          left > 0 && button("Continuar mi protección", { kind: "primary block big", iconName: "arrow-right", onclick: () => go(firstPending) }),
          button("Preparar un reporte", { href: "#/reporte", kind: left ? "" : "primary", iconName: "file-pen" }),
          button("Volver al inicio", { href: "#/" }))),
      !left && note("triangle-alert", "Esto no garantiza que tus cuentas estén completamente seguras: sigue revisando tus movimientos y avisos.", "warn"),
      h("ul", { class: "options" }, plan.steps.map((s, i) => optionLink({ onclick: () => go(i), iconName: done.has(s.id) ? "circle-check" : "circle", title: s.title, text: done.has(s.id) ? "Marcada como hecha" : "Pendiente", kind: done.has(s.id) ? "done" : "" }))),
      (plan.financial_note || plan.report_note) && h("details", { class: "surface" }, h("summary", {}, icon("info"), "Reclamos y denuncia"), plan.financial_note && h("p", {}, plan.financial_note), plan.report_note && h("p", { class: "mb-0" }, plan.report_note)),
    );
  }

  function show() {
    const index = Math.min(progress.index, total);
    if (index >= total) return finalScreen();
    const step = plan.steps[index];
    const hasChannel = step.channels.length > 0;
    const complete = () => { done.add(step.id); go(index + 1); };
    const showChannels = () => openSheet({
      title: "Canal oficial", iconName: "badge-check",
      content: h("div", {}, step.channel_message && h("p", {}, step.channel_message), step.channels.map(channelCard)),
      actions: [["Ya realicé este paso", complete, "primary"], ["Cerrar", null]],
    });
    fill(root,
      backLink("#/proteccion", "Guardar y salir"),
      h("p", { class: "small-note mb-0" }, h("strong", {}, `Paso ${index + 1} de ${total}`), ` · ${plan.title}`),
      h("div", { class: "dots-progress", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": index + 1, "aria-label": "Avance de la ruta" },
        plan.steps.map((s, i) => h("span", { class: i === index ? "current" : done.has(s.id) ? "done" : "" }))),
      plan.offline && note("wifi-off", "Estás viendo la guía general descargada en tu dispositivo.", "warn"),
      h("div", { class: "surface step-card" },
        illo(STEP_ART[step.id] || "pausa"),
        h("h1", { tabIndex: -1 }, step.title),
        h("p", { class: "big" }, step.text),
        step.channel_kind === "bank" && bankPicker(),
        !hasChannel && step.channel_message && note("info", step.channel_message, "info"),
        h("div", { class: "actions stack justify-content-center" },
          hasChannel && button("Consultar canal oficial", { kind: "primary block big", iconName: "phone", "aria-haspopup": "dialog", onclick: showChannels }),
          button(done.has(step.id) ? "Hecho · continuar" : "Ya realicé este paso", { kind: hasChannel ? "block" : "primary block big", iconName: "check", onclick: complete })),
        listenButton("Escuchar", () => ({ step_id: step.id }), () => `${step.title}. ${step.text} ${step.why}`),
        h("details", {}, h("summary", {}, icon("circle-help"), "¿Por qué?"), h("p", { class: "mb-0" }, step.why))),
      h("div", { class: "d-flex justify-content-between gap-2" },
        button("Atrás", { iconName: "arrow-left", kind: "small ghost", onclick: () => go(Math.max(0, index - 1)), disabled: index === 0 }),
        button("Seguir sin marcar", { kind: "small ghost", onclick: () => go(index + 1) })),
      h("p", { class: "text-center mb-0" }, button("Preparar un reporte", { href: "#/reporte", kind: "small ghost", iconName: "file-pen" })),
    );
  }
  show();
}

const MAIN = ["abri_enlace", "compartio_clave", "envie_dinero", "perdi_acceso", "instale_app", "compartio_documentos"];
const TONES = ["tone-blue", "tone-lav", "tone-red", "tone-amber", "tone-mint", "tone-blue"];
const SHORT = { abri_enlace: "Abrí un enlace", compartio_clave: "Compartí mi contraseña", envie_dinero: "Envié dinero", perdi_acceso: "Perdí mi cuenta", instale_app: "Instalé una aplicación", compartio_documentos: "Compartí información personal" };

export async function emergencyView(root) {
  // Si ya hay un caso en curso, la guía lo continúa salvo que sea otro distinto.
  const base = currentIncident();
  let attach = Boolean(base);
  const start = (situation) => {
    const incident = attach ? base : createIncident("emergency", { country: prefs().country });
    startEmergency(incident, [situation]);
  };
  const related = h("div", {});
  const showRelated = () => fill(related, base && h("div", { class: "note info" }, icon("link"), h("div", {},
    h("p", {}, attach ? ["Lo uniremos con tu caso actual: ", h("strong", {}, incidentType(base).label), "."] : "Empezaremos un caso nuevo, sin datos del anterior."),
    button(attach ? "Es otro caso" : "Es el mismo caso", { kind: "small", onclick: () => { attach = !attach; showRelated(); related.querySelector("button").focus(); } }))));
  showRelated();
  const holder = h("div", {}, loading("Cargando opciones…"));
  root.append(
    backLink(),
    h("div", { class: "page-head" }, h("div", {}, h("h1", {}, "Estamos aquí para ayudarte."), h("p", {}, "Cuéntanos qué ocurrió.")), illo("emergencia")),
    related,
    holder,
    h("p", { class: "privacy-line" }, icon("lock"), "No te pediremos claves, códigos ni números de tarjeta."),
  );
  const directory = await getDirectory();
  const byId = new Map(directory.situations.map((s) => [s.id, s]));
  const main = MAIN.map((id) => byId.get(id)).filter(Boolean);
  const others = directory.situations.filter((s) => !MAIN.includes(s.id));
  holder.replaceChildren(
    h("ul", { class: "situations" }, main.map((s, i) => h("li", {}, h("button", { type: "button", class: `tile ${TONES[i]}`, onclick: () => start(s.id) }, icon(s.icon), h("strong", {}, SHORT[s.id] || s.label))))),
    h("h2", {}, "Otra situación"),
    h("ul", { class: "options two" }, others.map((s) => optionLink({ onclick: () => start(s.id), iconName: s.icon, title: s.label }))),
  );
}
