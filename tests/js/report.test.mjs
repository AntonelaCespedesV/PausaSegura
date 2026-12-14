// Continuidad entre análisis, preguntas, ruta y reporte. Datos ficticios.
//   node --test tests/js/
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";

import {
  clearIncidents, confirmActions, createIncident, exposure, incidentFromAnalysis, incidentFromProgress,
  knownFollowup, knownSituations, listIncidents, markSteps, recordAnswer,
} from "../../frontend/assets/js/incident.js";
import { buildPdf } from "../../frontend/assets/js/pdf.js";
import { buildReport, defang, DISCLAIMER, reportText } from "../../frontend/assets/js/report-model.js";

const json = (name) => JSON.parse(readFileSync(new URL(`../../frontend/data/${name}`, import.meta.url), "utf-8"));
const guides = json("guides.json");
const directory = json("directory.json");
const data = { guides, directory, situationLabels: Object.fromEntries(directory.situations.map((s) => [s.id, s.label])), now: new Date("2026-12-13T12:00:00") };

beforeEach(clearIncidents);

const analysis = (category = "banco", extra = {}) => ({
  input_type: "email",
  category: { id: category, label: "Posible suplantación de un banco o billetera" },
  risk: { level: "high", title: "Alto riesgo", recommendation: "No respondas ni pagues." },
  signals: [{ id: "S_PASSWORD_REQUEST", label: "Pide tu clave", severity: "strong", kind: "sospecha", explanation: "Ninguna entidad la pide.", evidence: "envía tu clave en www.banco-falso.example/entrar" }],
  message: [{ text: "Entra a https://banco-falso.example/entrar o perderás tu cuenta.", signals: [] }],
  sender: { address: "avisos@banco-falso.example" },
  links: [], entities: [directory.entities.find((e) => e.id === "pe_bcp")],
  evidence: { comprobadas: ["Formato del remitente"], no_disponibles: ["No se comprobó la autenticidad del envío."] },
  ai: { status: "disabled" }, plan_id: "verificar_banco",
  ...extra,
});

const answer = (incident, id, value, text = `Pregunta ${id}`) => recordAnswer(incident, { id, source: "context", text, value });
const route = (incident, planId, done) => {
  const steps = guides.PE.plans[planId].steps.map((s) => ({ id: s.id, title: s.title }));
  incident.route = { request: { plan_id: planId }, title: "Ruta", steps, done };
  markSteps(incident, steps, done);
  return steps;
};

test("1. tras analizar y responder, el reporte no necesita preguntar de nuevo", () => {
  const incident = incidentFromAnalysis(analysis(), "PE");
  answer(incident, "b_cliente", "yes", "¿Tienes una cuenta en esa entidad?");
  answer(incident, "b_compartido", "no", "¿Ya escribiste alguna clave o código desde este mensaje?");
  const model = buildReport(incident, data);
  assert.equal(exposure(incident).settled, true);
  assert.equal(model.answers.length, 2);
  assert.equal(model.type.label, "Posible fraude bancario");
  assert.equal(model.type.suggested, true);
  assert.equal(model.channelLabel, "Correo electrónico");
  assert.match(model.status, /no entregué ninguna contraseña/);
  assert.deepEqual(model.declared, []);
});

test("una señal detectada no se convierte en algo que la persona hizo", () => {
  const incident = incidentFromAnalysis(analysis("transferencia"), "PE");
  const model = buildReport(incident, data);
  assert.equal(model.settled, false);
  assert.deepEqual(model.declared, []);
  assert.doesNotMatch(model.description, /envié|entregué|perdí/i);
  assert.match(model.status, /Falta confirmar/);
});

test("2. con acciones pendientes distingue hechas y pendientes", () => {
  const incident = incidentFromAnalysis(analysis(), "PE");
  answer(incident, "b_compartido", "no");
  const steps = route(incident, "verificar_banco", ["pausa", "revisar_banco_propio"]);
  const model = buildReport(incident, data);
  assert.equal(model.completed.length, 2);
  assert.equal(model.pending.length, steps.length - 2);
  assert.match(reportText(model), /ACCIONES PENDIENTES/);
});

test("3. con todas las acciones completas no quedan pendientes", () => {
  const incident = incidentFromAnalysis(analysis(), "PE");
  route(incident, "verificar_banco", guides.PE.plans.verificar_banco.steps.map((s) => s.id));
  assert.deepEqual(buildReport(incident, data).pending, []);
});

test("4. un caso desde cero usa solo lo que la persona escribió", () => {
  const incident = createIncident("manual", { country: "PE" });
  Object.assign(incident.report, { type: "dinero", channel: "whatsapp", what: "Me pidieron un adelanto y lo pagué." });
  confirmActions(incident, ["dinero"]);
  const model = buildReport(incident, data);
  assert.match(model.description, /Me pidieron un adelanto/);
  assert.equal(model.status, "Declaro haber enviado dinero");
  assert.equal(model.risk, null);
  assert.ok(model.channels.some((c) => c.role === "Para denunciar"));
});

test("5. si falta lo indispensable se sabe qué preguntar y qué no", () => {
  const incident = incidentFromAnalysis(analysis("compra"), "PE");
  answer(incident, "v_pagaste", "no", "¿Ya enviaste dinero?");
  assert.equal(exposure(incident).actions.dinero, "no");
  assert.equal(exposure(incident).settled, true);

  const unsure = incidentFromAnalysis(analysis("desconocida"), "PE");
  answer(unsure, "x_hiciste", "yes", "¿Ya hiciste algo que te pedía?");
  assert.equal(exposure(unsure).settled, false, "hizo algo, pero no sabemos qué");
  confirmActions(unsure, ["clave"]);
  assert.equal(exposure(unsure).settled, true);
});

test("6. editar una respuesta actualiza lo que dependía de ella", () => {
  const incident = incidentFromAnalysis(analysis("compra"), "PE");
  answer(incident, "v_pagaste", "no");
  confirmActions(incident, []);
  answer(incident, "v_pagaste", "yes");
  const model = buildReport(incident, data);
  assert.deepEqual(model.declared, ["Envié dinero"]);
  assert.ok(model.recommendations.some((r) => r.includes("número de constancia")));
  answer(incident, "v_pagaste", "no");
  assert.deepEqual(buildReport(incident, data).declared, []);
});

test("7. dos incidentes no mezclan datos", () => {
  const first = incidentFromAnalysis(analysis("banco"), "PE");
  answer(first, "b_compartido", "no");
  const second = incidentFromAnalysis(analysis("compra", { entities: [], sender: null }), "PE");
  answer(second, "v_pagaste", "yes");
  assert.equal(listIncidents().length, 2);
  assert.notEqual(first.id, second.id);
  assert.deepEqual(buildReport(first, data).declared, []);
  assert.deepEqual(buildReport(second, data).answers.map((a) => a.id), ["v_pagaste"]);
  assert.equal(buildReport(second, data).entity, "");
});

test("8. sin inteligencia artificial hay reporte, y una redacción vieja no se reutiliza", () => {
  const incident = incidentFromAnalysis(analysis(), "PE");
  const before = buildReport(incident, data);
  assert.equal(before.descriptionSource, "auto");
  assert.ok(before.description.length > 40);
  incident.report.ai = { basedOn: before.automatic, text: "Recibí un correo sospechoso." };
  assert.equal(buildReport(incident, data).descriptionSource, "ai");
  confirmActions(incident, ["clave"]);
  assert.equal(buildReport(incident, data).descriptionSource, "auto");
});

test("la guía de emergencia no repite lo ya respondido", () => {
  const incident = incidentFromAnalysis(analysis("compra"), "PE");
  answer(incident, "v_pagaste", "yes");
  assert.deepEqual(knownSituations(incident), ["envie_dinero"]);
  assert.equal(knownFollowup(incident, "no_se.dinero"), "yes");
  assert.equal(knownFollowup(incident, "abri_enlace.escribi"), null);
});

test("tras recargar, la ruta guardada conserva lo declarado", () => {
  const incident = incidentFromProgress({
    incident_id: "inc-prueba", title: "Envié dinero", done: ["constancia"], completed: { pausa: "Haz una pausa" },
    request: { situations: ["envie_dinero"], answers: { "envie_dinero.datos": "no" }, country: "PE" },
    steps: [{ id: "constancia", title: "Pide tu constancia" }, { id: "denunciar", title: "Denuncia" }],
  });
  const model = buildReport(incident, data);
  assert.equal(incident.id, "inc-prueba");
  assert.deepEqual(model.declared, ["Envié dinero"]);
  assert.deepEqual(model.completed, ["Haz una pausa", "Pide tu constancia"]);
  assert.deepEqual(model.pending, ["Denuncia"]);
});

test("los enlaces quedan inservibles y los datos sensibles ocultos", () => {
  const incident = incidentFromAnalysis(analysis(), "PE");
  incident.report.notes = "Mi clave es abc123 y el enlace era http://malo.example/x";
  const text = reportText(buildReport(incident, data));
  assert.doesNotMatch(text.split("CANALES OFICIALES")[0], /https?:\/\/|abc123|banco-falso\.example/);
  assert.equal(defang("Llegó a las 3.30 p.m."), "Llegó a las 3.30 p.m.");
  assert.ok(text.includes(DISCLAIMER));
});

test("los canales salen del catálogo y no se inventan para otros países", () => {
  const incident = createIncident("manual", { country: "XX" });
  confirmActions(incident, ["dinero"]);
  const model = buildReport(incident, data);
  assert.deepEqual(model.channels, []);
  assert.match(model.reportNote, /No contamos/);
});

test("9. el PDF es válido, pagina textos largos y escapa caracteres", () => {
  const incident = incidentFromAnalysis(analysis("banco", { message: [{ text: "Línea (con) paréntesis \\ año 🚀 ".repeat(250), signals: [] }] }), "PE");
  const bytes = buildPdf(buildReport(incident, data));
  const pdf = Buffer.from(bytes).toString("latin1");
  assert.ok(pdf.startsWith("%PDF-1.4") && pdf.endsWith("%%EOF"));
  assert.ok(Number(pdf.match(/\/Type \/Pages \/Count (\d+)/)[1]) > 1);
  const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(xref, xref + 4), "xref");
  [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].forEach(([, offset], i) => {
    assert.ok(pdf.slice(Number(offset)).startsWith(`${i + 1} 0 obj`));
  });
  assert.ok([...bytes].every((b) => b < 128));
});
