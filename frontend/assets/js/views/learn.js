import { api, staticJson } from "../api.js";
import { load, save } from "../store.js";
import { backLink, button, h, icon, illo, listenButton, loading, note, pageHead } from "../ui.js";

let cache = null;
export async function cases() {
  if (cache) return cache;
  try {
    cache = (await api("/api/learning/cases")).cases;
  } catch {
    cache = (await staticJson("data/cases.json")).cases;
  }
  return cache;
}

// Categoría visible y dibujo de cada caso. La categoría no debe delatar la respuesta.
const LOOK = {
  familiar_numero: ["caso_familiar", "tone-amber", "Mensajes de familiares"],
  banco_extranjero: ["caso_internacional", "tone-blue", "Correos internacionales"],
  bloqueo_cuenta: ["caso_banco", "tone-blue", "Estafas bancarias"],
  comprobante_pago: ["billetera", "tone-mint", "Compras por internet"],
  compra_redes: ["caso_compra", "tone-red", "Compras por internet"],
  premio: ["caso_premio", "tone-lav", "Falsos premios"],
  oferta_laboral: ["caso_empleo", "tone-mint", "Ofertas laborales"],
  paquete: ["compra", "tone-red", "Paquetes y envíos"],
  notificacion_judicial: ["reporte", "tone-blue", "Avisos oficiales"],
  codigo_whatsapp: ["mensaje", "tone-mint", "Códigos y cuentas"],
  inversion: ["billetera", "tone-mint", "Inversiones"],
  soporte_tecnico: ["celular", "tone-blue", "Soporte técnico"],
  codigo_legitimo: ["candado", "tone-lav", "Códigos y cuentas"],
  mensaje_legitimo_urgente: ["aprender", "tone-lav", "Mensajes urgentes"],
};
const look = (id) => LOOK[id] || ["aprender", "tone-lav", "Situación cotidiana"];

export function progressBar(value, max, label) {
  const bar = h("div");
  requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = `${max ? (value / max) * 100 : 0}%`; }));
  return h("div", { class: "progress-x", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": max, "aria-valuenow": value, "aria-label": label }, bar);
}

export async function learnView(root) {
  root.append(pageHead("Aprende a protegerte", "Situaciones ficticias. Menos de un minuto cada una.", "aprender"));
  const holder = h("div", {}, loading("Cargando casos…"));
  root.append(holder);
  const all = await cases();
  const progress = load("learning", {});
  const recommended = load("lastCases", []);
  const done = all.filter((c) => progress[c.id]).length;
  const card = (c) => {
    const [art, tone, category] = look(c.id);
    return h("li", {}, h("a", { class: `feature ${tone}`, href: `#/aprender/${c.id}` },
      illo(art), h("small", {}, category), h("strong", {}, c.title),
      h("span", { class: "go" }, progress[c.id] ? [icon("circle-check"), "Completado"] : ["Comenzar", icon("arrow-right")])));
  };
  const suggested = all.filter((c) => recommended.includes(c.id));
  holder.replaceChildren(
    h("p", { class: "mb-0" }, h("strong", {}, `${done} de ${all.length}`), " casos completados"),
    progressBar(done, all.length, "Casos completados"),
    suggested.length ? h("div", {}, h("h2", {}, "Recomendado para ti"), h("ul", { class: "cases" }, suggested.map(card))) : "",
    h("h2", {}, "Todos los casos"),
    h("ul", { class: "cases" }, all.map(card)),
  );
}

export async function caseView(root, id) {
  root.append(loading("Cargando…"));
  const all = await cases();
  const index = all.findIndex((c) => c.id === id);
  if (index < 0) {
    root.replaceChildren(backLink("#/aprender"), h("h1", {}, "No encontramos ese caso"));
    return;
  }
  const current = all[index];
  const next = all[(index + 1) % all.length];
  const [art, tone] = look(current.id);
  const feedback = h("div", { "aria-live": "polite" });
  const read = () => `${current.title}. ${current.text} ${current.question} ${current.options.map((o, i) => `Opción ${i + 1}: ${o.text}.`).join(" ")}`;
  const buttons = current.options.map((option, i) => h("button", { type: "button", class: "choice" },
    h("span", { class: "tag", "aria-hidden": "true" }, "ABC"[i]), h("span", {}, option.text)));
  buttons.forEach((element, i) => element.addEventListener("click", () => {
    const option = current.options[i];
    buttons.forEach((b, j) => {
      b.classList.remove("correct", "wrong");
      if (current.options[j].correct && option.correct) b.classList.add("correct");
    });
    if (!option.correct) element.classList.add("wrong");
    if (option.correct) save("learning", { ...load("learning", {}), [current.id]: true });
    feedback.replaceChildren(
      note(option.correct ? "circle-check" : "circle-x", [h("p", {}, h("strong", {}, option.correct ? "¡Bien hecho! " : "Mejor de otra forma. "), option.feedback), option.correct ? h("p", {}, h("strong", {}, "Recuerda: "), current.tip) : h("p", {}, "Puedes elegir otra opción.")], option.correct ? "" : "warn"),
      option.correct ? h("div", { class: "actions stack" }, button("Siguiente caso", { href: `#/aprender/${next.id}`, kind: "primary", iconName: "arrow-right" }), button("Ver todos", { href: "#/aprender" })) : "",
    );
    feedback.scrollIntoView({ block: "nearest" });
  }));
  root.replaceChildren(
    backLink("#/aprender"),
    h("h1", {}, current.title),
    h("div", { class: `scene ${tone}` },
      illo(art),
      h("p", { class: "from" }, "Situación simulada · ", current.from),
      h("p", { class: "msg" }, current.text)),
    listenButton("Escuchar el caso", () => ({ text: read() }), read),
    h("h2", {}, current.question),
    h("div", {}, buttons),
    feedback,
  );
}
