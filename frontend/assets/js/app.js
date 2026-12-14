import { applyPrefs } from "./store.js";
import { errorBox, h, icon, stopSpeaking } from "./ui.js";
import { home, analyzeHub } from "./views/home.js";
import { messageView, emailView, linkView, imageView, purchaseView } from "./views/analyze.js";
import { resultView } from "./views/result.js";
import { planView, emergencyView } from "./views/plan.js";
import { learnView, caseView } from "./views/learn.js";
import { protectionView, trustView, directoryView } from "./views/protection.js";
import { reportView } from "./views/report.js";
import { settingsView, privacyView } from "./views/settings.js";

const routes = [
  [/^$/, home, "inicio", "Inicio", true],
  [/^analizar$/, analyzeHub, "analizar", "Analizar", true],
  [/^analizar\/mensaje$/, messageView, "analizar", "Revisar un mensaje"],
  [/^analizar\/correo$/, emailView, "analizar", "Revisar un correo electrónico"],
  [/^analizar\/enlace$/, linkView, "analizar", "Revisar un enlace"],
  [/^analizar\/imagen$/, imageView, "analizar", "Revisar una captura"],
  [/^analizar\/compra$/, purchaseView, "analizar", "Compras y pagos"],
  [/^resultado$/, resultView, "analizar", "Resultado", true],
  [/^emergencia$/, emergencyView, "", "Creo que ya me estafaron"],
  [/^ruta$/, planView, "proteccion", "Ruta de protección"],
  [/^aprender$/, learnView, "aprender", "Aprende a protegerte", true],
  [/^aprender\/([a-z_]+)$/, caseView, "aprender", "Practicar"],
  [/^proteccion$/, protectionView, "proteccion", "Mi protección"],
  [/^reporte(?:\/(nuevo))?$/, reportView, "proteccion", "Mi reporte de incidente"],
  [/^confianza$/, trustView, "proteccion", "Segunda opinión"],
  [/^canales$/, directoryView, "proteccion", "Canales oficiales"],
  [/^ajustes$/, settingsView, "", "Ajustes"],
  [/^privacidad$/, privacyView, "", "Privacidad"],
];

let first = true;

async function render() {
  stopSpeaking();
  document.querySelectorAll("dialog").forEach((d) => d.close("no"));
  const path = location.hash.replace(/^#\/?/, "").split("?")[0];
  if (path === "main") { document.getElementById("main").focus(); return; }
  const match = routes.find(([regex]) => regex.test(path)) || routes[0];
  const [regex, view, section, title, wide] = match;
  const main = document.getElementById("main");
  main.classList.toggle("wide", Boolean(wide));
  document.title = `${title} · PausaSegura`;
  document.querySelectorAll("[data-nav]").forEach((a) => {
    if (a.dataset.nav === section) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  // Cada vista recibe un contenedor propio: si la persona navega antes de que
  // termine una carga, la vista anterior ya no puede pintar sobre la nueva.
  const root = h("div", { class: "view" });
  main.replaceChildren(root);
  window.scrollTo(0, 0);
  try {
    await view(root, ...(path.match(regex) || []).slice(1));
  } catch (error) {
    console.error(error);
    root.replaceChildren(errorBox({ message: "No pudimos mostrar esta sección. Recarga la página." }));
  }
  if (!first) {
    const heading = root.querySelector("h1");
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); } else main.focus({ preventScroll: true });
  }
  first = false;
}

function connectivity() {
  document.getElementById("offline-banner").hidden = navigator.onLine;
}

applyPrefs();
document.querySelectorAll("[data-icon]").forEach((el) => el.replaceWith(icon(el.dataset.icon)));
window.addEventListener("hashchange", render);
window.addEventListener("online", connectivity);
window.addEventListener("offline", connectivity);
connectivity();
render();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("service-worker.js").catch(() => { /* la app funciona sin él */ });
}
