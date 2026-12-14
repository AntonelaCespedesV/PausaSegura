import { button, h, icon, illo, pageHead, stepper } from "../ui.js";

export const FEATURES = [
  { href: "#/analizar/mensaje", art: "mensaje", tone: "tone-mint", title: "Mensajes", text: "WhatsApp, SMS y redes", go: "Revisar" },
  { href: "#/analizar/correo", art: "correo", tone: "tone-blue", title: "Correos electrónicos", text: "Quién lo envía", go: "Revisar" },
  { href: "#/analizar/enlace", art: "enlace", tone: "tone-lav", title: "Enlaces", text: "Sin abrirlos", go: "Revisar" },
  { href: "#/analizar/imagen", art: "captura", tone: "tone-amber", title: "Capturas e imágenes", text: "Leemos el texto", go: "Subir" },
  { href: "#/analizar/compra", art: "compra", tone: "tone-red", title: "Compras y pagos", text: "Compras o vendes", go: "Verificar" },
];

export function featureCard({ href, art, tone, title, text, go, goIcon = "arrow-right" }) {
  return h("li", {}, h("a", { class: `feature ${tone}`, href },
    illo(art), h("strong", {}, title), text && h("small", {}, text), h("span", { class: "go" }, go, icon(goIcon))));
}

export function featureGrid() {
  return h("ul", { class: "features" }, FEATURES.map(featureCard));
}

export function home(root) {
  root.append(
    h("section", { class: "hero", "aria-labelledby": "hero-title" },
      h("div", {},
        h("h1", { id: "hero-title" }, "Tu tranquilidad comienza con una pausa."),
        h("p", {}, "Verifica mensajes, correos y pagos antes de confiar."),
        button("Analizar ahora", { href: "#/analizar", kind: "primary big", iconName: "scan-search" })),
      illo("hero", "hero-art")),
    h("h2", {}, "¿Qué necesitas revisar?"),
    featureGrid(),
    h("div", { class: "banners" },
      h("section", { class: "banner tone-red" }, illo("emergencia"),
        h("div", {}, h("h2", {}, "¿Crees que ya te estafaron?"), h("p", {}, "Te guiamos para protegerte."),
          button("Necesito ayuda", { href: "#/emergencia", kind: "primary", iconName: "life-buoy" }))),
      h("section", { class: "banner tone-lav" }, illo("aprender"),
        h("div", {}, h("h2", {}, "Aprende a reconocer estafas"), h("p", {}, "Practica con situaciones cotidianas."),
          button("Comenzar práctica", { href: "#/aprender", iconName: "graduation-cap" })))),
    h("p", { class: "privacy-line" }, icon("lock"),
      h("span", {}, h("strong", {}, "Nunca te pediremos claves, códigos ni acceso a tu banco. "), "Demostración: usa datos ficticios. ",
        h("a", { href: "#/privacidad" }, "Cómo cuidamos lo que escribes"))),
  );
}

export function analyzeHub(root) {
  root.append(
    pageHead("¿Qué quieres revisar?", "Elige una opción. No necesitas cuenta.", "analizando"),
    stepper(1),
    featureGrid(),
  );
}
