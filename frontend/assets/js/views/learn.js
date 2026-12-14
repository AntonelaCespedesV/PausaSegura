import { api, staticJson } from "../api.js";
import { load, save } from "../store.js";
import { backLink, button, h, listenButton, loading, note, optionLink } from "../ui.js";

let cache = null;
async function cases() {
  if (cache) return cache;
  try {
    cache = (await api("/api/learning/cases")).cases;
  } catch {
    cache = (await staticJson("data/cases.json")).cases;
  }
  return cache;
}

export async function learnView(root) {
  root.append(h("h1", {}, "Aprende a protegerte"), h("p", { class: "muted" }, "Situaciones ficticias. Cada reto toma menos de un minuto."));
  const holder = h("div", {}, loading("Cargando casos…"));
  root.append(holder);
  const all = await cases();
  const progress = load("learning", {});
  const recommended = load("lastCases", []);
  const done = all.filter((c) => progress[c.id]).length;
  const item = (c) => optionLink({ href: `#/aprender/${c.id}`, iconName: c.icon, title: c.title, text: progress[c.id] ? "Completado" : null, kind: progress[c.id] ? "done" : "", end: progress[c.id] ? "circle-check" : "chevron-right" });
  const suggested = all.filter((c) => recommended.includes(c.id));
  const bar = h("div");
  bar.style.width = `${(done / all.length) * 100}%`;
  holder.replaceChildren(
    h("p", { class: "mb-0" }, `Llevas ${done} de ${all.length} casos.`),
    h("div", { class: "progress-x", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": all.length, "aria-valuenow": done, "aria-label": "Casos completados" }, bar),
    suggested.length ? h("div", {}, h("h2", {}, "Recomendado para ti"), h("ul", { class: "options two" }, suggested.map(item))) : "",
    h("h2", {}, "Todos los casos"),
    h("ul", { class: "options two" }, all.map(item)),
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
  const feedback = h("div", { "aria-live": "polite" });
  const read = () => `${current.title}. ${current.text} ${current.question} ${current.options.map((o, i) => `Opción ${i + 1}: ${o.text}.`).join(" ")}`;
  const buttons = current.options.map((option) => h("button", { type: "button", class: "choice" }, option.text));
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
      option.correct ? h("div", { class: "actions" }, button("Siguiente caso", { href: `#/aprender/${next.id}`, kind: "primary", iconName: "arrow-right" }), button("Ver todos", { href: "#/aprender" })) : "",
    );
  }));
  root.replaceChildren(
    backLink("#/aprender"),
    h("h1", {}, current.title),
    h("p", { class: "small-note mb-1" }, "Situación simulada · ", current.from),
    h("div", { class: "bubble-msg" }, current.text),
    h("div", { class: "actions" }, listenButton("Escuchar el caso", () => ({ text: read() }), read)),
    h("h2", {}, current.question),
    h("div", {}, buttons),
    feedback,
  );
}
