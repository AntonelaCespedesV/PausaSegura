import { h, icon, note, optionLink } from "../ui.js";

const CHOICES = [
  { href: "#/analizar/mensaje", iconName: "message-circle", title: "Recibí un mensaje sospechoso", text: "WhatsApp, SMS o redes sociales" },
  { href: "#/analizar/correo", iconName: "mail", title: "Recibí un correo electrónico", text: "Revisamos quién lo envía" },
  { href: "#/analizar/enlace", iconName: "link", title: "Quiero revisar un enlace", text: "Sin abrirlo" },
  { href: "#/analizar/imagen", iconName: "image", title: "Tengo una captura o imagen", text: "Leemos el texto contigo" },
  { href: "#/analizar/compra", iconName: "shopping-bag", title: "Quiero verificar una compra o pago", text: "Para quien compra y quien vende" },
];

export function home(root) {
  root.append(
    h("p", { class: "eyebrow" }, "Tu tranquilidad comienza con una pausa."),
    h("h1", {}, "¿Qué necesitas verificar hoy?"),
    h("ul", { class: "options two" }, CHOICES.map(optionLink)),
    h("ul", { class: "options two" },
      optionLink({ href: "#/emergencia", iconName: "life-buoy", title: "Creo que ya me estafaron", text: "Te acompañaremos paso a paso para protegerte.", kind: "danger" }),
      optionLink({ href: "#/aprender", iconName: "book-open", title: "Practicar con casos", text: "Retos cortos con situaciones ficticias" })),
    note("lock", [
      h("p", {}, h("strong", {}, "Nunca te pediremos tus contraseñas, códigos de seguridad ni acceso a tus cuentas bancarias.")),
      h("p", {}, "Esta es una versión de demostración: usa solo datos ficticios o públicos. ", h("a", { href: "#/privacidad" }, "Cómo cuidamos lo que escribes")),
    ]),
  );
}

export function analyzeHub(root) {
  root.append(
    h("h1", {}, "¿Qué quieres revisar?"),
    h("p", { class: "muted" }, "Elige una opción. No necesitas crear una cuenta."),
    h("ul", { class: "options" }, CHOICES.map(optionLink)),
    h("p", { class: "small-note" }, icon("shield-check"), " Antes de confiar, verifica."),
  );
}
