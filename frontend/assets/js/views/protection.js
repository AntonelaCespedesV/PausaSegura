import { getDirectory } from "../api.js";
import { currentIncident, incidentFromProgress } from "../incident.js";
import { clearAll, load, prefs, save } from "../store.js";
import { add, backLink, button, confirmDialog, copyText, emptyState, h, icon, loading, note, optionLink, pageHead, toast } from "../ui.js";
import { cases, progressBar } from "./learn.js";
import { channelCard } from "./result.js";

const TIPS = [
  ["pause", "Haz una pausa antes de pagar o responder."],
  ["key-round", "No compartas códigos que te lleguen al celular."],
  ["phone", "Confirma por un número que tú busques."],
];

export function protectionView(root) {
  const progress = load("progress", null);
  const steps = progress?.steps || [];
  const done = new Set(progress?.done || []);
  const pending = steps.filter((s) => !done.has(s.id));
  const learned = Object.keys(load("learning", {})).length;

  let route;
  if (progress && (pending.length || !steps.length)) {
    route = h("section", { class: "surface", "aria-label": "Ruta de protección en curso" },
      h("span", { class: "tag" }, icon("route"), "Ruta iniciada"),
      h("h2", { class: "mt-2 mb-1" }, progress.title || "Ruta en curso"),
      steps.length > 0 && [h("p", { class: "mb-0 small-note" }, `${steps.length - pending.length} completadas · ${pending.length} pendientes`), progressBar(steps.length - pending.length, steps.length, "Acciones completadas")],
      h("ul", { class: "checks" }, pending.slice(0, 3).map((s) => h("li", {}, h("span", { class: "what" }, s.title), h("span", { class: "tag tone-amber" }, icon("circle"), "Pendiente")))),
      h("div", { class: "actions mb-0" }, button("Continuar mi ruta", { href: "#/ruta", kind: "primary block", iconName: "arrow-right" }), // El reporte es el de esta ruta, aunque después se haya revisado otra cosa.
        button("Preparar un reporte", { kind: "block", iconName: "file-pen", onclick: () => { save("progress", { ...progress, incident_id: incidentFromProgress(progress).id }); location.hash = "#/reporte"; } })));
  } else {
    route = emptyState("vacio", progress ? "Completaste tus acciones" : "No tienes acciones pendientes",
      progress ? "Sigue atento a tus movimientos y avisos." : "Cuando empieces una ruta de protección, la verás aquí.",
      progress && button("Ver el resumen", { href: "#/ruta" }), button("Analizar algo", { href: "#/analizar", kind: "primary" }));
  }

  const learning = h("section", { class: "surface" });
  cases().then((all) => add(learning,
    h("span", { class: "tag tone-lav" }, icon("graduation-cap"), "Aprendizaje"),
    h("p", { class: "mt-2 mb-0" }, h("strong", {}, `${Math.min(learned, all.length)} de ${all.length}`), " casos completados"),
    progressBar(Math.min(learned, all.length), all.length, "Casos completados"),
    button("Practicar", { href: "#/aprender", kind: "small soft", iconName: "arrow-right" })));

  root.append(
    pageHead("Mi protección", "Tus pasos y herramientas. Sin crear una cuenta.", "confianza"),
    route,
    h("h2", {}, "Herramientas"),
    h("ul", { class: "options two" },
      optionLink({ href: "#/reporte", iconName: "file-pen", title: "Preparar un reporte", text: "Ordena los hechos" }),
      optionLink({ href: "#/confianza", iconName: "users", title: "Segunda opinión", text: "Comparte un resumen seguro" }),
      optionLink({ href: "#/canales", iconName: "badge-check", title: "Canales oficiales", text: "Con su fuente" }),
      optionLink({ href: "#/emergencia", iconName: "life-buoy", title: "Me ocurrió algo", text: "Guía paso a paso" })),
    learning,
    h("h2", {}, "Recomendaciones"),
    h("ul", { class: "options" }, TIPS.map(([iconName, text]) => h("li", { class: "note m-0" }, icon(iconName), h("strong", {}, text)))),
    h("div", { class: "actions" }, button("Borrar mis datos de este dispositivo", {
      iconName: "trash-2", kind: "ghost", onclick: async () => {
        if (await confirmDialog({ title: "¿Borrar tus datos?", iconName: "trash-2", content: h("p", {}, "Se borrarán tus preferencias, tu ruta y tu avance de este dispositivo."), accept: "Borrar" })) {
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
  root.append(backLink("#/proteccion"), pageHead("Canales oficiales", "Contactos con su fuente.", "billetera"), loading("Cargando directorio…"));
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

// ---------------- Círculo de confianza ----------------
function summaryFor(acted) {
  const result = currentIncident()?.analysis;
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
    backLink(currentIncident()?.analysis ? "#/resultado" : "#/proteccion"),
    pageHead("Pide una segunda opinión", "Sin enlaces, números ni datos personales. Tú decides a quién enviarlo.", "confianza"),
    h("label", { class: "check" }, acted, h("span", {}, "Ya hice algo de lo que pedía")),
    h("label", { class: "label", for: "trust" }, "Mensaje para tu persona de confianza"), text,
    h("div", { class: "actions" },
      navigator.share && button("Compartir", { iconName: "share-2", kind: "primary", onclick: () => navigator.share({ text: text.value }).catch(() => {}) }),
      button("Copiar", { iconName: "copy", kind: navigator.share ? "" : "primary", onclick: () => copyText(text.value) })),
  );
}
