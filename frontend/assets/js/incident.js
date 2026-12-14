// Contexto del incidente: una sola fuente de verdad para análisis, preguntas,
// ruta y reporte. Vive ÚNICAMENTE en memoria: no se escribe en localStorage,
// en la caché ni en direcciones URL, y desaparece al cerrar o recargar.
//
// Separa lo que la persona declaró (answers, situations, report) de lo que
// detectó la aplicación (analysis, context). Nada desconocido se rellena.

export const ACTIONS = {
  enlace: "Abrí un enlace",
  clave: "Entregué una contraseña",
  codigo: "Entregué un código de seguridad",
  dinero: "Envié dinero",
  app: "Instalé una aplicación",
  archivo: "Descargué un archivo",
  documentos: "Compartí documentos o datos personales",
  banco: "Avisé a mi entidad financiera",
};
const HARMFUL = ["enlace", "clave", "codigo", "dinero", "app", "archivo", "documentos"];

/** Lo que cada respuesta del análisis dice sobre lo que la persona hizo. */
const ANSWER_FACTS = {
  t_compartido: { no: ["clave", "codigo", "dinero", "documentos"], some: true },
  k_compartido: { no: ["clave", "codigo"], some: true },
  b_compartido: { no: ["clave", "codigo"], some: true },
  v_pagaste: { yes: ["dinero"], no: ["dinero"] },
  s_instalaste: { yes: ["app"], no: ["app"] },
  x_hiciste: { no: HARMFUL, some: true },
  // Preguntas de la guía de emergencia.
  "abri_enlace.escribi": { no: ["clave", "codigo"] },
  "abri_enlace.descargo": { yes: ["archivo"], no: ["archivo"] },
  "envie_dinero.datos": { yes: ["clave"], no: ["clave", "codigo"] },
  "no_se.dinero": { yes: ["dinero"], no: ["dinero"] },
  "no_se.clave": { yes: ["clave"], no: ["clave", "codigo"] },
  "no_se.instalo": { yes: ["app"], no: ["app"] },
};

/** Situaciones elegidas por la persona en la guía de emergencia. */
export const SITUATION_ACTION = {
  abri_enlace: "enlace", compartio_clave: "clave", compartio_codigo: "codigo", envie_dinero: "dinero",
  instale_app: "app", descargue_archivo: "archivo", compartio_documentos: "documentos",
};
export const ACCOUNT_SITUATIONS = ["movimientos", "perdi_acceso", "perdi_whatsapp"];

export const ANSWER_LABEL = { yes: "Sí", no: "No", unsure: "No estoy seguro" };

const incidents = new Map();
let currentId = null;

const newId = () => `inc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function createIncident(source, { country = "PE", id } = {}) {
  const incident = {
    id: id || newId(),
    createdAt: new Date().toISOString(),
    source,
    country,
    analysis: null,
    context: null,
    answers: {},
    situations: [],
    route: null,
    completed: {}, // id -> título de cada acción que la persona marcó como hecha
    report: {
      type: "", typeConfirmed: false, when: "", channel: "", entity: null, description: "",
      what: "", asked: "", notes: "", amount: "", operation: "",
      actions: {}, confirmed: false, skipped: false, evidence: [], includeContent: true, ai: null,
    },
  };
  incidents.set(incident.id, incident);
  currentId = incident.id;
  return incident;
}

export const getIncident = (id) => incidents.get(id) || null;
export const currentIncident = () => getIncident(currentId);
export const listIncidents = () => [...incidents.values()];
export function focusIncident(id) {
  if (incidents.has(id)) currentId = id;
  return currentIncident();
}
/** Cuestionario desde cero a medio llenar: no se pierde al cambiar de pantalla. */
export const wizardDraft = { answers: null, index: 0 };
export function resetWizard() {
  wizardDraft.answers = null;
  wizardDraft.index = 0;
}

export function clearIncidents() {
  incidents.clear();
  currentId = null;
  resetWizard();
}

export function incidentFromAnalysis(result, country) {
  const incident = createIncident("analysis", { country });
  incident.analysis = result;
  return incident;
}

export function recordAnswer(incident, { id, source, text, value }) {
  incident.answers[id] = { id, source, text, value };
  // Una respuesta nueva manda sobre lo que se hubiera confirmado antes a mano.
  const effect = ANSWER_FACTS[id];
  if (effect) [...(effect.yes || []), ...(effect.no || [])].forEach((key) => { delete incident.report.actions[key]; });
  if (effect?.some && value !== "no") incident.report.confirmed = false;
  incident.report.skipped = false;
}

/** La persona confirma a mano todo lo que hizo: sustituye a lo deducido. */
export function confirmActions(incident, selected) {
  incident.report.actions = Object.fromEntries(Object.keys(ACTIONS).map((key) => [key, selected.includes(key)]));
  incident.report.confirmed = true;
}

/** Qué sabemos de lo que hizo la persona. Cada acción: "yes", "no" o "unknown". */
export function exposure(incident) {
  const actions = Object.fromEntries(Object.keys(ACTIONS).map((key) => [key, "unknown"]));
  const yes = new Set();
  let unspecified = false;
  let nothing = false;
  let movements = false;
  for (const { id, value } of Object.values(incident.answers)) {
    if (id.endsWith(".movimientos") && value === "yes") movements = true;
    const effect = ANSWER_FACTS[id];
    if (!effect) continue;
    if (value === "yes") {
      (effect.yes || []).forEach((key) => yes.add(key));
      if (effect.some && !effect.yes) unspecified = true;
    } else if (value === "no") {
      (effect.no || []).forEach((key) => { actions[key] = "no"; });
      if (id === "x_hiciste") nothing = true;
    }
  }
  incident.situations.forEach((s) => { if (SITUATION_ACTION[s]) yes.add(SITUATION_ACTION[s]); });
  yes.forEach((key) => { actions[key] = "yes"; });

  for (const [key, done] of Object.entries(incident.report.actions)) actions[key] = done ? "yes" : "no";
  const anyYes = Object.values(actions).includes("yes");
  const anyHarm = HARMFUL.some((key) => actions[key] === "yes");
  if (anyHarm) unspecified = false;
  if (incident.report.confirmed) {
    unspecified = false;
    nothing = !anyHarm;
  }
  const account = movements || incident.situations.some((s) => ACCOUNT_SITUATIONS.includes(s));
  const settled = incident.report.confirmed || (!unspecified && (anyYes || account || Object.values(actions).includes("no")));
  return { actions, unspecified, nothing: nothing && !anyHarm, anyHarm, account, settled };
}

/** Para no repetir en la guía de emergencia algo que ya se respondió. */
export function knownFollowup(incident, key) {
  const effect = ANSWER_FACTS[key];
  if (!effect) return null;
  const { actions } = exposure(incident);
  if ((effect.yes || []).some((a) => actions[a] === "yes")) return "yes";
  return effect.no?.length && effect.no.every((a) => actions[a] === "no") ? "no" : null;
}

/** Situaciones de emergencia que ya se deducen sin preguntar. */
export function knownSituations(incident) {
  const { actions } = exposure(incident);
  return Object.entries(SITUATION_ACTION).filter(([, action]) => ["dinero", "app"].includes(action) && actions[action] === "yes").map(([s]) => s);
}

export function markSteps(incident, steps, done) {
  // Lo marcado en una ruta anterior del mismo caso se conserva aunque cambien los pasos.
  for (const step of steps) {
    if (done.includes(step.id)) incident.completed[step.id] = step.title;
    else delete incident.completed[step.id];
  }
}

/** Reconstruye lo poco que hay de una ruta guardada (tras recargar la página). */
export function incidentFromProgress(progress) {
  const existing = getIncident(progress.incident_id);
  if (existing) return focusIncident(existing.id);
  const incident = createIncident("restored", { country: progress.request.country, id: progress.incident_id });
  incident.situations = [...(progress.request.situations || [])];
  for (const [id, value] of Object.entries(progress.request.answers || {})) {
    incident.answers[id] = { id, source: "route", text: "", value };
  }
  incident.route = { request: progress.request, title: progress.title || "Ruta de protección", steps: progress.steps || [], done: [...(progress.done || [])] };
  Object.assign(incident.completed, progress.completed || {});
  markSteps(incident, incident.route.steps, incident.route.done);
  return incident;
}
