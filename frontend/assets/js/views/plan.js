import { api, getDirectory, staticJson } from "../api.js";
import { load, prefs, save, setPref } from "../store.js";
import { backLink, button, errorBox, fill, h, icon, listenButton, loading, note, optionLink } from "../ui.js";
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

export function planView(root) {
  const progress = load("progress", null);
  if (!progress) {
    root.append(backLink("#/proteccion"), h("h1", {}, "Aún no tienes una ruta en curso"), h("div", { class: "actions" }, button("Analizar algo", { href: "#/analizar", kind: "primary" }), button("Creo que ya me estafaron", { href: "#/emergencia" })));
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
  const persist = () => save("progress", { ...progress, title: plan.title });
  persist();

  // Preguntas de la emergencia, una por pantalla.
  const pending = (plan.followups || []).find((f) => !f.answer);
  if (pending) {
    const answer = (value) => {
      progress.request.answers = { ...(progress.request.answers || {}), [pending.key]: value };
      runPlan(root, progress);
    };
    fill(root, backLink("#/emergencia"), h("p", { class: "eyebrow" }, "Para darte los pasos correctos"), h("h1", { tabIndex: -1 }, pending.text),
      h("div", { class: "answers mt-3" }, button("Sí", { onclick: () => answer("yes") }), button("No", { onclick: () => answer("no") }), button("No estoy seguro", { onclick: () => answer("unsure") })));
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
    return h("div", {}, h("label", { class: "label", for: "bank" }, "¿Con qué entidad?"), select);
  };

  function finalScreen() {
    const completed = plan.steps.filter((s) => done.has(s.id)).length;
    fill(root, 
      backLink("#/proteccion", "Mi protección"),
      h("h1", { tabIndex: -1 }, completed === total ? "Completaste tu lista de acciones" : "Resumen de tu ruta"),
      h("p", {}, `Marcaste ${completed} de ${total} acciones como realizadas. Son acciones que tú indicas; el sistema no las verifica.`),
      h("ul", { class: "options" }, plan.steps.map((s, i) => optionLink({ onclick: () => go(i), iconName: done.has(s.id) ? "circle-check" : "circle", title: s.title, text: done.has(s.id) ? "Marcada como hecha" : "Pendiente", kind: done.has(s.id) ? "done" : "" }))),
      note("shield", plan.closing, "info"),
      plan.financial_note && h("p", {}, plan.financial_note),
      plan.report_note && h("p", {}, plan.report_note),
      h("div", { class: "actions" }, button("Preparar un reporte", { href: "#/reporte", kind: "primary", iconName: "file-pen" }), button("Volver al inicio", { href: "#/" })),
    );
  }

  function show() {
    const index = Math.min(progress.index, total);
    if (index >= total) return finalScreen();
    const step = plan.steps[index];
    fill(root, 
      backLink("#/proteccion", "Guardar y salir"),
      h("p", { class: "eyebrow" }, plan.title),
      index === 0 && h("p", { class: "muted" }, plan.intro),
      plan.offline && note("wifi-off", "Estás viendo la guía general descargada en tu dispositivo.", "warn"),
      h("p", { class: "small-note mb-0" }, `Paso ${index + 1} de ${total}`),
      h("div", { class: "progress-x", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": index + 1, "aria-label": "Avance de la ruta" }, h("div", { ref: "bar" })),
      h("div", { class: "card-x step-card" },
        h("h1", { tabIndex: -1 }, step.title),
        h("p", { class: "big" }, step.text),
        h("p", { class: "muted" }, h("strong", {}, "Por qué: "), step.why),
        listenButton("Escuchar", () => ({ step_id: step.id }), () => `${step.title}. ${step.text} ${step.why}`)),
      step.channel_kind === "bank" && bankPicker(),
      step.channels.map(channelCard),
      step.channel_message && note("info", step.channel_message, "info"),
      h("div", { class: "actions" },
        button(done.has(step.id) ? "Hecha · continuar" : "Ya lo hice", { kind: "primary block", iconName: "check", onclick: () => { done.add(step.id); go(index + 1); } }),
        button("Atrás", { iconName: "arrow-left", onclick: () => go(Math.max(0, index - 1)), disabled: index === 0 }),
        button("Seguir sin marcar", { kind: "ghost", onclick: () => go(index + 1) })),
    );
    root.querySelector(".progress-x > div").style.width = `${((index + 1) / total) * 100}%`;
  }
  show();
}

export async function emergencyView(root) {
  const start = (situation) => {
    save("progress", { request: { situations: [situation], answers: {}, country: prefs().country, bank_id: prefs().bank }, done: [], index: 0 });
    location.hash = "#/ruta";
  };
  root.append(
    backLink(),
    h("h1", {}, "Vamos a ayudarte"),
    h("p", { class: "fs-5" }, "Vamos a ayudarte a proteger tus cuentas y reducir los riesgos. Cuéntanos qué ocurrió."),
  );
  const list = h("ul", { class: "options two" });
  root.append(list, h("p", { class: "small-note" }, icon("lock"), " No te pediremos claves, códigos ni números de tarjeta."));
  list.append(h("li", {}, loading("Cargando opciones…")));
  const directory = await getDirectory();
  list.replaceChildren(...directory.situations.map((s) => optionLink({ onclick: () => start(s.id), iconName: s.icon, title: s.label })));
}
