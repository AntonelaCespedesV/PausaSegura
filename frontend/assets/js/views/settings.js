import { prefs, setPref } from "../store.js";
import { backLink, button, h, note } from "../ui.js";

function segmented(label, name, options, root) {
  const current = prefs()[name];
  return h("div", { class: "surface" }, h("h3", { id: `l-${name}` }, label),
    h("div", { class: "actions", role: "group", "aria-labelledby": `l-${name}` }, options.map(([value, text]) =>
      button(text, { kind: "small", "aria-pressed": String(current === value), onclick: () => { setPref(name, value); root.replaceChildren(); settingsView(root); } }))));
}

export function settingsView(root) {
  const country = h("select", { id: "country", class: "field" }, [["PE", "Perú"], ["ES", "España"], ["XX", "Otro país"]].map(([v, t]) => h("option", { value: v }, t)));
  country.value = prefs().country;
  country.addEventListener("change", () => { setPref("country", country.value); setPref("bank", ""); });
  root.append(
    backLink(),
    h("h1", {}, "Ajustes"),
    segmented("Tamaño del texto", "text", [["normal", "Normal"], ["large", "Grande"], ["xlarge", "Muy grande"]], root),
    segmented("Contraste", "contrast", [["normal", "Normal"], ["high", "Alto contraste"]], root),
    h("div", { class: "surface" },
      h("label", { class: "label", for: "country" }, "Tu país", h("span", { class: "hint" }, "Cambia los canales de reporte y las entidades que mostramos.")),
      country,
      h("p", { class: "label mb-0" }, "Idioma: Español"),
      h("p", { class: "small-note mb-0" }, "Por ahora solo está disponible en español.")),
  );
}

export function privacyView(root) {
  root.append(
    backLink(),
    h("h1", {}, "Cómo cuidamos lo que escribes"),
    h("div", { class: "surface" }, h("h3", {}, "Qué pasa con tu texto o imagen"),
      h("ul", { class: "plain" },
        h("li", {}, "Se envía cifrado a nuestro servicio en AWS solo para analizarlo."),
        h("li", {}, "No lo guardamos en bases de datos ni en los registros."),
        h("li", {}, "Las imágenes se leen con Amazon Bedrock o Amazon Textract y no se almacenan."),
        h("li", {}, "Si la inteligencia artificial está activa, recibe el texto con los datos sensibles ocultos (Amazon Bedrock)."),
        h("li", {}, "Para comprobar un dominio se consulta el sistema de nombres de internet y, cuando existe, el registro público del dominio."))),
    h("div", { class: "surface" }, h("h3", {}, "Qué se guarda en tu dispositivo"),
      h("p", { class: "mb-0" }, "Tus ajustes, el avance de tu ruta y los casos completados. Puedes borrarlo en «Mi protección».")),
    note("triangle-alert", "Ocultar datos sensibles es una ayuda automática y puede fallar. En esta demostración usa solo datos ficticios o públicos.", "warn"),
  );
}
