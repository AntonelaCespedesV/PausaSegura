import { api, getDirectory } from "../api.js";
import { clearAll, load, prefs, state } from "../store.js";
import { backLink, button, confirmDialog, copyText, errorBox, h, loading, note, optionLink, toast } from "../ui.js";
import { channelCard } from "./result.js";

export function protectionView(root) {
  const progress = load("progress", null);
  root.append(
    h("h1", {}, "Mi protección"),
    h("p", { class: "muted" }, "Retoma tus pasos y pide ayuda. Todo sin crear una cuenta."),
    h("ul", { class: "options" },
      progress && optionLink({ href: "#/ruta", iconName: "route", title: "Continuar mi ruta", text: `${progress.title || "Ruta en curso"} · ${progress.done.length} acción(es) marcadas` }),
      optionLink({ href: "#/reporte", iconName: "file-pen", title: "Preparar un reporte", text: "Ordena los hechos para denunciar" }),
      optionLink({ href: "#/confianza", iconName: "users", title: "Pedir una segunda opinión", text: "Comparte un resumen seguro con alguien de confianza" }),
      optionLink({ href: "#/canales", iconName: "badge-check", title: "Canales oficiales", text: "Teléfonos y páginas con su fuente" })),
    h("div", { class: "actions" }, button("Borrar mis datos de este dispositivo", {
      iconName: "trash-2", kind: "ghost", onclick: async () => {
        if (await confirmDialog({ title: "¿Borrar tus datos?", content: h("p", {}, "Se borrarán tus preferencias, tu ruta y tu avance de este dispositivo."), accept: "Borrar" })) {
          clearAll();
          root.replaceChildren();
          protectionView(root);
          toast("Datos borrados");
        }
      },
    })),
  );
}

export async function directoryView(root) {
  root.append(backLink("#/proteccion"), h("h1", {}, "Canales oficiales"), loading("Cargando directorio…"));
  const directory = await getDirectory();
  const country = prefs().country;
  const list = directory.entities.filter((e) => e.country === country || e.country === "GLOBAL");
  root.lastChild.remove();
  root.append(
    h("p", { class: "muted" }, "Mostramos el país de tus ajustes. ", h("a", { href: "#/ajustes" }, "Cambiar país")),
    list.filter((e) => e.country !== "GLOBAL").length === 0 ? note("info", "No contamos con información oficial verificada para este país.", "info") : "",
    ...list.map((e) => channelCard({ ...e.channel, title: e.official_name, status: e.status, verified_at: e.verified_at, source: e.source?.url })),
    h("p", { class: "small-note" }, "Que una entidad no aparezca aquí no significa que no exista."),
  );
}

// ---------------- Reporte guiado ----------------
const QUESTIONS = [
  { key: "incident", title: "¿Qué tipo de problema fue?", type: "one", options: { estafa_intento: "Intentaron estafarme (no perdí nada)", dinero: "Envié dinero", datos: "Entregué claves, códigos o datos", cuenta: "Entraron a una cuenta mía", suplantacion: "Se hicieron pasar por mí o por alguien", otro: "Otra cosa" } },
  { key: "when", title: "¿Cuándo ocurrió?", type: "text", placeholder: "Ejemplo: ayer por la tarde", max: 80, optional: true },
  { key: "channel", title: "¿Cómo te contactaron?", type: "one", options: { whatsapp: "WhatsApp", sms: "SMS", correo: "Correo electrónico", llamada: "Llamada", redes: "Redes sociales", web: "Una página o enlace", otro: "Otro" } },
  { key: "what", title: "Cuenta qué ocurrió", type: "area", hint: "Usa datos ficticios en esta demostración. No escribas claves ni números de tarjeta.", max: 1500, min: 10 },
  { key: "asked", title: "¿Qué te pidieron?", type: "text", placeholder: "Ejemplo: pagar una comisión", max: 400, optional: true },
  { key: "actions", title: "¿Qué hiciste?", type: "many", options: { ninguna: "Nada todavía", enlace: "Abrí un enlace", clave: "Entregué una contraseña", codigo: "Entregué un código", dinero: "Envié dinero", app: "Instalé una aplicación", archivo: "Descargué un archivo", documentos: "Compartí documentos", banco: "Avisé a mi entidad" } },
  { key: "evidence", title: "¿Qué evidencias conservas?", type: "many", options: { captura: "Capturas de pantalla", mensaje: "El mensaje o correo original", comprobante: "Comprobante de la operación", numero: "Número o dirección del remitente", enlace: "El enlace", constancia: "Constancia de reclamo" } },
];

export function reportView(root) {
  const answers = { actions: [], evidence: [] };
  let index = 0;

  const show = () => {
    const q = QUESTIONS[index];
    const status = h("div");
    let input = null;
    let body;
    const advance = () => { index += 1; index < QUESTIONS.length ? show() : generate(); };
    const id = `q-${q.key}`;
    if (q.type === "one") {
      body = h("div", {}, Object.entries(q.options).map(([value, label]) => h("button", { type: "button", class: "choice", "aria-pressed": String(answers[q.key] === value), onclick: () => { answers[q.key] = value; advance(); } }, label)));
    } else if (q.type === "many") {
      body = h("div", { class: "card-x", role: "group" }, Object.entries(q.options).map(([value, label]) => {
        const box = h("input", { type: "checkbox", checked: answers[q.key].includes(value) });
        box.addEventListener("change", () => { answers[q.key] = box.checked ? [...answers[q.key], value] : answers[q.key].filter((v) => v !== value); });
        return h("label", { class: "check" }, box, h("span", {}, label));
      }));
    } else {
      input = h(q.type === "area" ? "textarea" : "input", { id, class: "field", maxLength: q.max, placeholder: q.placeholder || "", autocomplete: "off" });
      input.value = answers[q.key] || "";
      body = h("div", {}, h("label", { class: "label", for: id }, h("span", { class: "sr-only" }, q.title), h("span", { class: "hint" }, q.hint || (q.optional ? "Opcional" : ""))), input);
    }
    const next = q.type === "one" ? null : button(index === QUESTIONS.length - 1 ? "Crear borrador" : "Siguiente", {
      kind: "primary", iconName: "arrow-right", onclick: () => {
        if (input) {
          const value = input.value.trim();
          if (q.min && value.length < q.min) { status.replaceChildren(note("circle-alert", "Cuéntanos un poco más (al menos una frase).", "error")); input.focus(); return; }
          answers[q.key] = value;
        }
        advance();
      },
    });
    const bar = h("div");
    bar.style.width = `${((index + 1) / QUESTIONS.length) * 100}%`;
    root.replaceChildren(
      index === 0 ? backLink("#/proteccion") : h("button", { type: "button", class: "back", onclick: () => { index -= 1; show(); } }, "← Pregunta anterior"),
      h("p", { class: "small-note mb-0" }, `Reporte · pregunta ${index + 1} de ${QUESTIONS.length}`),
      h("div", { class: "progress-x" }, bar),
      h("h1", { tabIndex: -1 }, q.title),
      body, status, h("div", { class: "actions" }, next),
    );
    if (index > 0) root.querySelector("h1").focus({ preventScroll: true });
  };

  const generate = async () => {
    root.replaceChildren(loading("Ordenando los hechos…"));
    let data;
    try {
      data = await api("/api/report/generate", { ...answers, country: prefs().country, use_ai: true });
    } catch (error) {
      root.replaceChildren(backLink("#/proteccion"), errorBox(error, generate));
      return;
    }
    const draft = h("textarea", { id: "draft", class: "field", rows: 18 });
    draft.value = data.draft;
    const download = () => {
      const url = URL.createObjectURL(new Blob([draft.value], { type: "text/plain;charset=utf-8" }));
      const a = h("a", { href: url, download: "reporte-pausasegura.txt" });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    root.replaceChildren(
      backLink("#/proteccion"),
      h("h1", {}, "Tu borrador"),
      note("pencil", "Revísalo y cámbialo como quieras. No lo hemos enviado a nadie.", "info"),
      data.ai_used ? note("sparkles", "La inteligencia artificial redactó la descripción solo con tus respuestas. Comprueba que sea fiel.", "warn") : "",
      h("label", { class: "label", for: "draft" }, "Borrador editable"), draft,
      h("div", { class: "actions" }, button("Copiar", { iconName: "copy", kind: "primary", onclick: () => copyText(draft.value) }), button("Descargar (.txt)", { iconName: "download", onclick: download })),
      h("h2", {}, "Dónde presentarlo"),
      h("p", {}, data.report_note),
      ...data.authorities.map((e) => channelCard({ ...e.channel, title: e.official_name, status: e.status, verified_at: e.verified_at, source: e.source?.url })),
    );
  };
  show();
}

// ---------------- Círculo de confianza ----------------
function summaryFor(acted) {
  const result = state.result;
  const asks = result?.signals.filter((s) => s.severity !== "info").slice(0, 3).map((s) => s.label.charAt(0).toLowerCase() + s.label.slice(1)) || [];
  const about = result ? `Recibí un ${result.input_type === "email" ? "correo" : result.input_type === "url" ? "enlace" : "mensaje"} que podría ser una estafa.` : "Recibí algo que podría ser una estafa.";
  const detail = asks.length ? ` Tiene estas señales: ${asks.join("; ")}.` : "";
  const done = acted ? " Ya hice algo de lo que pedía." : " Todavía no he realizado ninguna operación.";
  return `Hola, ${about.charAt(0).toLowerCase()}${about.slice(1)}${detail}${done} ¿Puedes ayudarme a verificarlo?`;
}

export function trustView(root) {
  const text = h("textarea", { id: "trust", class: "field", rows: 7 });
  text.value = summaryFor(false);
  const acted = h("input", { type: "checkbox" });
  acted.addEventListener("change", () => { text.value = summaryFor(acted.checked); });
  root.append(
    backLink(state.result ? "#/resultado" : "#/proteccion"),
    h("h1", {}, "Pide una segunda opinión"),
    h("p", { class: "muted" }, "Este resumen no incluye enlaces, números ni datos personales. Tú decides a quién enviarlo."),
    h("label", { class: "check" }, acted, h("span", {}, "Ya hice algo de lo que pedía")),
    h("label", { class: "label", for: "trust" }, "Mensaje para tu persona de confianza"), text,
    h("div", { class: "actions" },
      navigator.share && button("Compartir", { iconName: "share-2", kind: "primary", onclick: () => navigator.share({ text: text.value }).catch(() => {}) }),
      button("Copiar", { iconName: "copy", kind: navigator.share ? "" : "primary", onclick: () => copyText(text.value) })),
  );
}
