// Utilidades de interfaz. Todo el contenido se inserta como texto (nunca HTML),
// así que un mensaje analizado no puede ejecutar nada.
import { api } from "./api.js";

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key in el && !key.startsWith("aria") && key !== "list") el[key] = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  return add(el, ...children);
}

/** Añade hijos aplanando listas e ignorando vacíos (append nativo no lo hace). */
export function add(el, ...children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false || child === "") continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function fill(el, ...children) {
  el.replaceChildren();
  return add(el, ...children);
}

const pascal = (name) => name.split("-").map((p) => p[0].toUpperCase() + p.slice(1)).join("");

export function icon(name) {
  const node = window.lucide?.icons?.[pascal(name)];
  if (!node) return h("span", { "aria-hidden": "true" });
  const svg = window.lucide.createElement(node);
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("lucide");
  return svg;
}

export function note(iconName, content, kind = "") {
  return h("div", { class: `note ${kind}`, role: kind === "error" ? "alert" : null }, icon(iconName), h("div", {}, content));
}

export function optionLink({ href, onclick, iconName, title, text, kind = "", end = "chevron-right" }) {
  const inner = [
    h("span", { class: "bubble" }, icon(iconName)),
    h("span", {}, h("strong", {}, title), text && h("small", {}, text)),
    h("span", { class: "go" }, icon(end)),
  ];
  return h("li", {}, href ? h("a", { class: `option ${kind}`, href }, inner) : h("button", { class: `option ${kind}`, type: "button", onclick }, inner));
}

export function button(label, { onclick, iconName, kind = "", type = "button", href, ...rest } = {}) {
  const inner = [iconName && icon(iconName), h("span", {}, label)];
  return href ? h("a", { class: `btn-x ${kind}`, href, ...rest }, inner) : h("button", { class: `btn-x ${kind}`, type, onclick, ...rest }, inner);
}

export function backLink(href = "#/", label = "Volver") {
  return h("a", { class: "back", href }, icon("arrow-left"), label);
}

export function toast(message) {
  const area = document.getElementById("toast");
  const item = h("div", { class: "toast-x" }, icon("circle-check"), message);
  area.replaceChildren(item);
  setTimeout(() => item.remove(), 3500);
}

/** Ilustración decorativa: el texto que la acompaña ya dice lo mismo. */
export function illo(name, className = "art") {
  return h("div", { class: className, "aria-hidden": "true" }, h("img", { class: "illo", src: `assets/illustrations/${name}.svg`, alt: "", width: 200, height: 160 }));
}

export function loading(text) {
  return h("div", { class: "surface loading", role: "status" }, h("span", { class: "spinner", "aria-hidden": "true" }), text);
}

/** Espera del análisis. No muestra porcentajes: el servidor no informa avance parcial. */
export function scanner(title, checks) {
  return h("div", { class: "surface scanner", role: "status" },
    illo("analizando", "stage"),
    h("h2", {}, title, h("span", { class: "dots", "aria-hidden": "true" }, h("span"), h("span"), h("span"))),
    h("ul", { "aria-label": "Qué incluye la revisión" }, checks.map((c) => h("li", { class: "tag" }, icon(c[0]), c[1]))));
}

export function errorBox(error, retry) {
  return h("div", { class: "surface state", role: "alert" }, illo("error"),
    h("h3", {}, error.kind === "offline" ? "Estás sin conexión" : error.kind === "input" ? "Revisa lo que enviaste" : "No pudimos completar esta comprobación"),
    h("p", {}, error.message),
    retry && button("Reintentar", { onclick: retry, iconName: "rotate-ccw", kind: "primary" }));
}

export function emptyState(illustration, title, text, ...actions) {
  return h("div", { class: "surface state" }, illo(illustration), h("h2", { class: "mt-1" }, title), text && h("p", { class: "muted" }, text), h("div", { class: "actions justify-content-center" }, actions));
}

export function pageHead(title, text, illustration) {
  return h("div", { class: "page-head" }, h("div", {}, h("h1", {}, title), text && h("p", {}, text)), illustration && illo(illustration));
}

const STEPS = ["Comparte lo que recibiste", "Revisamos la información", "Te ayudamos a actuar"];
export function stepper(current) {
  return h("ol", { class: "stepper", "aria-label": "Avance" }, STEPS.map((label, i) =>
    h("li", { class: i + 1 < current ? "done" : i + 1 === current ? "current" : "", "aria-current": i + 1 === current ? "step" : null }, label)));
}

/** Ventana accesible: hoja inferior en celular, centrada en escritorio. Solo una a la vez.
 *  Devuelve { close, dialog }. `actions` son [etiqueta, alPulsar, clase] o nodos. */
export function openSheet({ title, content, actions = [], iconName, tone = "tone-mint", illustration, onClose }) {
  const opener = document.activeElement;
  document.querySelectorAll("dialog").forEach((d) => d.close("no"));
  const titleId = `sheet-${Math.random().toString(36).slice(2, 8)}`;
  const body = h("div", { class: "sheet-body", tabIndex: -1 }, illustration && illo(illustration), content);
  const dialog = h("dialog", { class: "sheet", "aria-labelledby": titleId });
  let closing = false;
  const close = (value = "no") => {
    if (closing || !dialog.open) return;
    closing = true;
    dialog.classList.add("closing");
    setTimeout(() => dialog.close(value), 180);
  };
  add(dialog,
    h("div", { class: "sheet-head" },
      iconName && h("span", { class: `badge-icon ${tone}` }, icon(iconName)),
      h("h2", { id: titleId }, title),
      h("button", { type: "button", class: "icon-button", "aria-label": "Cerrar", onclick: () => close() }, icon("x"))),
    body,
    actions.length > 0 && h("div", { class: "sheet-foot" }, actions.map((a) => Array.isArray(a) ? button(a[0], { kind: a[2] || "", onclick: () => { if (a[1]?.() !== false) close("yes"); } }) : a)));
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) close(); });
  dialog.addEventListener("close", () => {
    stopSpeaking();
    dialog.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    onClose?.(dialog.returnValue);
  });
  document.body.append(dialog);
  dialog.showModal();
  return { close, dialog };
}

export function confirmDialog({ title, content, accept = "Continuar", cancel = "Cancelar", iconName = "shield-check" }) {
  return new Promise((resolve) => {
    openSheet({ title, content, iconName, actions: [[accept, null, "primary"], [cancel, () => { resolve(false); }]], onClose: (value) => resolve(value === "yes") });
  });
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copiado");
  } catch {
    toast("No se pudo copiar. Selecciona el texto y cópialo a mano.");
  }
}

// --- Lectura en voz alta: Amazon Polly, con la voz del dispositivo como respaldo ---
let audio = null;
let audioUrl = null;
const listeners = new Set();

export function stopSpeaking() {
  audio?.pause();
  audio = null;
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = null;
  window.speechSynthesis?.cancel();
  listeners.forEach((reset) => reset());
  listeners.clear();
}

function deviceVoice(text, done) {
  if (!window.speechSynthesis) { toast("La voz no está disponible. Las instrucciones escritas siguen aquí."); done(); return; }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "es-ES";
  utterance.rate = 0.95;
  utterance.onend = utterance.onerror = done;
  toast("Usando la voz de tu dispositivo");
  window.speechSynthesis.speak(utterance);
}

export function listenButton(label, getRequest, getText) {
  const text = h("span", {}, label);
  const element = h("button", { class: "btn-x small", type: "button", "aria-pressed": "false" }, icon("volume-2"), text);
  const reset = () => { element.setAttribute("aria-pressed", "false"); text.textContent = label; element.disabled = false; };
  element.addEventListener("click", async () => {
    if (element.getAttribute("aria-pressed") === "true") return stopSpeaking();
    stopSpeaking();
    element.disabled = true;
    listeners.add(reset);
    try {
      const data = await api("/api/audio", getRequest());
      const bytes = Uint8Array.from(atob(data.audio_base64), (c) => c.charCodeAt(0));
      audioUrl = URL.createObjectURL(new Blob([bytes], { type: data.content_type }));
      audio = new Audio(audioUrl);
      audio.onended = stopSpeaking;
      await audio.play();
    } catch {
      deviceVoice(getText(), reset);
    }
    element.disabled = false;
    element.setAttribute("aria-pressed", "true");
    text.textContent = "Detener";
  });
  return element;
}
