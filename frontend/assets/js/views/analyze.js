import { api, staticJson } from "../api.js";
import { incidentFromAnalysis } from "../incident.js";
import { maskSensitive } from "../privacy.js";
import { prefs, state } from "../store.js";
import { backLink, button, confirmDialog, errorBox, h, icon, illo, note, openSheet, optionLink, pageHead, scanner, stepper, toast } from "../ui.js";

let examplesCache = null;
async function examples(kind) {
  try {
    examplesCache ||= await staticJson("data/examples.json");
    return examplesCache[kind] || [];
  } catch {
    return [];
  }
}

function exampleChips(kind, fill) {
  const box = h("div", { class: "chips" });
  examples(kind).then((list) => {
    if (list.length) box.append(h("span", { class: "small-note w-100" }, "Prueba con un ejemplo ficticio:"),
      ...list.map((item) => h("button", { type: "button", class: "chip", onclick: () => fill(item) }, icon("flask-conical"), item.label)));
  });
  return box;
}

let fieldCount = 0;
function field(label, { textarea = false, hint, ...props } = {}) {
  const id = `f${++fieldCount}`;
  const input = h(textarea ? "textarea" : "input", { id, class: "field", autocomplete: "off", ...props });
  const wrap = h("div", {}, h("label", { class: "label", for: id }, label, hint && h("span", { class: "hint" }, hint)), input);
  return { wrap, input };
}

function pasteButton(input) {
  return button("Pegar", {
    iconName: "clipboard-paste", kind: "small soft", onclick: async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (!text.trim()) return toast("No hay texto copiado todavía");
        input.value = input.maxLength > 0 ? text.slice(0, input.maxLength) : text;
        input.focus();
      } catch {
        input.focus();
        toast("Mantén presionado el cuadro y elige «Pegar»");
      }
    },
  });
}

const CHECKS = {
  "/api/analyze/message": ["Revisando tu mensaje", [["message-circle", "Contenido"], ["triangle-alert", "Señales"], ["route", "Recomendaciones"]]],
  "/api/analyze/email": ["Revisando tu correo", [["at-sign", "Remitente"], ["triangle-alert", "Señales"], ["route", "Recomendaciones"]]],
  "/api/analyze/url": ["Revisando el enlace", [["globe", "Dominio"], ["triangle-alert", "Señales"], ["shield-check", "Sin abrirlo"]]],
};

/** Revisa datos sensibles, envía y muestra el resultado. */
async function submit(status, submitButton, path, body, textKeys) {
  const found = new Set();
  const safe = { ...body };
  for (const key of textKeys) {
    if (!safe[key]) continue;
    const masked = maskSensitive(safe[key]);
    safe[key] = masked.text;
    masked.found.forEach((f) => found.add(f));
  }
  if (found.size) {
    const ok = await confirmDialog({
      title: "Ocultamos datos sensibles", iconName: "eye-off",
      content: h("div", {}, h("p", {}, `Detectamos: ${[...found].join(", ")}. No se enviarán.`),
        h("p", { class: "small-note" }, "Revisa que no quede otro dato personal: la detección automática no es perfecta.")),
      accept: "Revisar sin esos datos",
    });
    if (!ok) return;
  }
  const form = submitButton.closest("form");
  const steps = document.querySelector("#main .stepper");
  const run = async () => {
    submitButton.disabled = true;
    form.hidden = true;
    let current = document.querySelector("#main .stepper");
    current?.replaceWith(stepper(2));
    status.replaceChildren(scanner(...CHECKS[path]));
    status.scrollIntoView({ block: "center" });
    try {
      const country = prefs().country;
      // Cada análisis abre un caso nuevo: sus datos no se mezclan con los de otro.
      incidentFromAnalysis(await api(path, { ...safe, country }), country);
      if (status.isConnected) location.hash = "#/resultado";
    } catch (error) {
      form.hidden = false;
      current = document.querySelector("#main .stepper");
      if (steps) current?.replaceWith(stepper(1));
      status.replaceChildren(errorBox(error, run));
    } finally {
      submitButton.disabled = false;
    }
  };
  await run();
}

function form(onSubmit, ...children) {
  return h("form", { novalidate: true, onsubmit: (e) => { e.preventDefault(); onSubmit(); } }, ...children);
}

function invalid(status, message, input) {
  status.replaceChildren(note("circle-alert", message, "error"));
  input?.focus();
}

const submitButtonFor = (label) => button(label, { type: "submit", kind: "primary block big", iconName: "scan-search" });

// ---------------- Mensaje ----------------
export function messageView(root) {
  const status = h("div");
  const text = field("Pega aquí el mensaje", { textarea: true, maxLength: 8000, placeholder: "Ejemplo: Hola, soy yo, este es mi nuevo número…" });
  text.input.value = state.draftText;
  state.draftText = "";
  const send = submitButtonFor("Revisar mensaje");
  root.append(
    backLink("#/analizar"),
    pageHead("Revisar un mensaje", "WhatsApp, SMS, redes o ventas.", "mensaje"),
    stepper(1),
    form(() => {
      const value = text.input.value.trim();
      if (value.length < 3) return invalid(status, "Pega o escribe el mensaje que quieres revisar.", text.input);
      submit(status, send, "/api/analyze/message", { text: value }, ["text"]);
    }, h("div", { class: "composer" },
      text.wrap,
      h("div", { class: "composer-tools" }, pasteButton(text.input)),
      exampleChips("message", (item) => { text.input.value = item.text; text.input.focus(); }),
      send)),
    status,
  );
}

// ---------------- Enlace ----------------
export function linkView(root) {
  const status = h("div");
  const url = field("Pega el enlace", { type: "text", inputMode: "url", maxLength: 2000, placeholder: "https://…", spellcheck: false });
  const context = field("¿Qué decía el mensaje que lo traía?", { textarea: true, maxLength: 4000 });
  const extra = h("details", {}, h("summary", {}, icon("message-square-plus"), "Añadir el mensaje que lo traía (opcional)"), context.wrap);
  const send = submitButtonFor("Revisar enlace");
  root.append(
    backLink("#/analizar"),
    pageHead("Revisar un enlace", "No lo abriremos.", "enlace"),
    stepper(1),
    form(() => {
      const value = url.input.value.trim();
      if (!value) return invalid(status, "Pega el enlace que quieres revisar.", url.input);
      submit(status, send, "/api/analyze/url", { url: value, context: context.input.value.trim() }, ["context"]);
    }, h("div", { class: "composer" },
      url.wrap,
      h("div", { class: "composer-tools" }, pasteButton(url.input)),
      extra,
      exampleChips("url", (item) => { url.input.value = item.url; context.input.value = item.context || ""; extra.open = Boolean(item.context); }),
      send)),
    status,
  );
}

// ---------------- Correo ----------------
function howToSender() {
  openSheet({
    title: "¿Dónde encuentro el remitente?", iconName: "at-sign", tone: "tone-blue",
    content: h("div", {},
      h("div", { class: "mail-demo" }, h("span", { class: "avatar", "aria-hidden": "true" }, "B"),
        h("div", {}, h("strong", {}, "Banco Ejemplo"), h("br"), h("span", { class: "address" }, "avisos@banco-ejemplo.example"))),
      h("p", {}, "El nombre lo elige quien envía. Lo importante es la dirección resaltada."),
      h("ol", {},
        h("li", {}, "Abre el correo."),
        h("li", {}, "Toca el nombre de quien lo envía (o la flecha junto a «para mí»)."),
        h("li", {}, "Copia la dirección completa, con la @."))),
    actions: [["Entendido", null, "primary"]],
  });
}

function simpleEmail(panel) {
  const status = h("div");
  const sender = field("Dirección de quien lo envía", { type: "email", maxLength: 254, placeholder: "nombre@empresa.com" });
  const name = field("Nombre que aparece", { type: "text", maxLength: 150 });
  const subject = field("Asunto", { type: "text", maxLength: 300 });
  const body = field("Contenido del correo", { textarea: true, maxLength: 8000 });
  const more = h("details", {}, h("summary", {}, icon("list-plus"), "Añadir nombre y asunto (opcional)"), name.wrap, subject.wrap);
  const send = submitButtonFor("Revisar correo");
  panel.append(
    h("div", { class: "mail-demo" }, h("span", { class: "avatar", "aria-hidden": "true" }, "B"),
      h("div", {}, h("strong", {}, "Banco Ejemplo"), h("br"), h("span", { class: "address" }, "avisos@banco-ejemplo.example"))),
    button("¿Dónde encuentro el remitente?", { iconName: "circle-help", kind: "small ghost", onclick: howToSender }),
    form(() => {
      if (body.input.value.trim().length < 3) return invalid(status, "Pega el contenido del correo.", body.input);
      submit(status, send, "/api/analyze/email", { mode: "simple", sender: sender.input.value.trim(), display_name: name.input.value.trim(), subject: subject.input.value.trim(), body: body.input.value.trim() }, ["subject", "body"]);
    }, h("div", { class: "composer" },
      sender.wrap, body.wrap,
      h("div", { class: "composer-tools" }, pasteButton(body.input)),
      more,
      exampleChips("email", (item) => { sender.input.value = item.sender; name.input.value = item.display_name; subject.input.value = item.subject; body.input.value = item.body; more.open = true; }),
      send)),
    status,
  );
}

function toBase64(buffer) {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function howToHeaders() {
  openSheet({
    title: "¿Cómo consigo el archivo?", iconName: "file-code", tone: "tone-blue",
    content: h("div", {},
      h("h3", {}, "Gmail (en computadora)"),
      h("ol", {}, h("li", {}, "Abre el correo."), h("li", {}, "Junto a «Responder», toca los tres puntos y elige «Mostrar original»."), h("li", {}, "Pulsa «Copiar al portapapeles» y pégalo aquí.")),
      h("h3", {}, "Outlook (web o nuevo)"),
      h("ol", {}, h("li", {}, "Abre el correo y toca «Más acciones»."), h("li", {}, "Elige «Ver» y luego «Detalles del mensaje»."), h("li", {}, "Copia el texto y pégalo aquí.")),
      h("h3", {}, "Outlook clásico"),
      h("ol", {}, h("li", {}, "Abre el correo en su propia ventana."), h("li", {}, "Ve a «Archivo» y «Propiedades»."), h("li", {}, "Copia la caja «Encabezados de Internet».")),
      h("p", { class: "small-note" }, "En otros proveedores busca «ver original», «ver código fuente» o «encabezados».")),
    actions: [["Entendido", null, "primary"]],
  });
}

function technicalEmail(panel) {
  const status = h("div");
  const file = field("Archivo .eml de prueba", { type: "file", accept: ".eml,message/rfc822,text/plain" });
  const headers = field("…o pega aquí los encabezados", { textarea: true, maxLength: 200000, spellcheck: false });
  const send = submitButtonFor("Revisar archivo");
  panel.append(
    note("info", "Lo leemos como texto: no abrimos adjuntos, enlaces ni imágenes.", "info"),
    button("¿Cómo consigo el archivo?", { iconName: "circle-help", kind: "small ghost", onclick: howToHeaders }),
    form(async () => {
      const chosen = file.input.files[0];
      const body = { mode: "file" };
      if (chosen) {
        if (chosen.size > 200 * 1024) return invalid(status, "El archivo pesa más de 200 KB. Pega solo los encabezados.", file.input);
        body.eml_base64 = toBase64(await chosen.arrayBuffer());
      } else if (headers.input.value.trim()) {
        body.headers_text = headers.input.value;
      } else {
        return invalid(status, "Elige un archivo .eml o pega los encabezados.", headers.input);
      }
      submit(status, send, "/api/analyze/email", body, []);
    }, h("div", { class: "composer" }, file.wrap, headers.wrap,
      exampleChips("headers", (item) => { headers.input.value = item.headers_text; }),
      send)),
    status,
  );
}

export function emailView(root) {
  const panel = h("div");
  const modes = [
    ["Escribir datos", "keyboard", () => simpleEmail(panel)],
    ["Subir captura", "image", () => imageTool(panel, "email")],
    ["Avanzado", "file-code", () => technicalEmail(panel)],
  ];
  const tabs = modes.map(([label, iconName, open], index) => {
    const tab = h("button", { type: "button", "aria-pressed": index === 0 ? "true" : "false" }, icon(iconName), h("span", {}, label));
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.setAttribute("aria-pressed", String(t === tab)));
      panel.replaceChildren();
      open();
    });
    return tab;
  });
  root.append(backLink("#/analizar"), pageHead("Revisar un correo", "Miramos quién lo envía y qué pide.", "correo"), stepper(1),
    h("div", { class: "segmented", role: "group", "aria-label": "Forma de revisar" }, tabs), panel);
  simpleEmail(panel);
}

// ---------------- Imagen ----------------
function imageTool(panel, purpose) {
  const status = h("div");
  const stage = h("div");
  const picker = h("input", { type: "file", accept: "image/png,image/jpeg", hidden: true, "aria-label": "Elegir imagen" });
  const camera = h("input", { type: "file", accept: "image/png,image/jpeg", hidden: true, "aria-label": "Tomar foto" });
  camera.setAttribute("capture", "environment");

  const load = async (chosen) => {
    status.replaceChildren();
    stage.replaceChildren();
    panel.append(status);
    if (!chosen) return;
    const head = new Uint8Array(await chosen.slice(0, 4).arrayBuffer());
    const isPng = head[0] === 0x89 && head[1] === 0x50;
    const isJpeg = head[0] === 0xff && head[1] === 0xd8;
    if (!isPng && !isJpeg) return invalid(status, "Ese archivo no es una imagen PNG o JPG.");
    if (chosen.size > 12 * 1024 * 1024) return invalid(status, "La imagen es demasiado grande.");
    let bitmap;
    try {
      bitmap = await createImageBitmap(chosen);
    } catch {
      return invalid(status, "No pudimos abrir la imagen. Prueba con otra captura.");
    }
    editor(stage, status, bitmap, purpose);
    stage.scrollIntoView({ block: "start" });
  };
  picker.addEventListener("change", () => load(picker.files[0]));
  camera.addEventListener("change", () => load(camera.files[0]));

  const zone = h("div", { class: "dropzone" },
    illo(purpose === "proof" ? "billetera" : "captura"),
    h("strong", {}, purpose === "proof" ? "Sube el comprobante" : "Sube tu captura"),
    h("span", { class: "small-note" }, "Arrástrala aquí o elígela. PNG o JPG; no se guarda."),
    h("div", { class: "actions" },
      button("Elegir imagen", { iconName: "image-up", kind: "primary", onclick: () => picker.click() }),
      button("Tomar foto", { iconName: "camera", kind: "only-narrow", onclick: () => camera.click() })),
    picker, camera);
  zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("over"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("over"));
  zone.addEventListener("drop", (e) => { e.preventDefault(); zone.classList.remove("over"); load(e.dataTransfer.files[0]); });

  panel.append(zone, stage, status);
}

function editor(stage, status, bitmap, purpose) {
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const base = document.createElement("canvas");
  base.width = Math.round(bitmap.width * scale);
  base.height = Math.round(bitmap.height * scale);
  base.getContext("2d").drawImage(bitmap, 0, 0, base.width, base.height);

  const canvas = h("canvas", { "aria-label": "Vista previa de tu captura. Arrastra para ocultar o recortar." });
  const history = [];
  let current = base;
  let mode = "hide";
  let start = null;

  const draw = (rect) => {
    canvas.width = current.width;
    canvas.height = current.height;
    const g = canvas.getContext("2d");
    g.drawImage(current, 0, 0);
    if (rect) {
      g.lineWidth = Math.max(2, current.width / 300);
      g.strokeStyle = "#C0393B";
      g.setLineDash([12, 8]);
      g.strokeRect(rect.x, rect.y, rect.w, rect.h);
    }
  };
  const point = (event) => {
    const box = canvas.getBoundingClientRect();
    return { x: (event.clientX - box.left) * (canvas.width / box.width), y: (event.clientY - box.top) * (canvas.height / box.height) };
  };
  const rectTo = (end) => ({ x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y) });

  canvas.addEventListener("pointerdown", (e) => { start = point(e); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (start) draw(rectTo(point(e))); });
  canvas.addEventListener("pointerup", (e) => {
    if (!start) return;
    const r = rectTo(point(e));
    start = null;
    if (r.w < 8 || r.h < 8) return draw();
    const next = document.createElement("canvas");
    if (mode === "hide") {
      next.width = current.width;
      next.height = current.height;
      const g = next.getContext("2d");
      g.drawImage(current, 0, 0);
      g.fillStyle = "#111";
      g.fillRect(r.x, r.y, r.w, r.h);
    } else {
      next.width = Math.round(r.w);
      next.height = Math.round(r.h);
      next.getContext("2d").drawImage(current, r.x, r.y, r.w, r.h, 0, 0, next.width, next.height);
    }
    history.push(current);
    current = next;
    draw();
  });

  const hideButton = button("Ocultar datos", { iconName: "eye-off", kind: "small", "aria-pressed": "true" });
  const cropButton = button("Recortar", { iconName: "crop", kind: "small", "aria-pressed": "false" });
  const setMode = (value) => { mode = value; hideButton.setAttribute("aria-pressed", String(value === "hide")); cropButton.setAttribute("aria-pressed", String(value === "crop")); };
  hideButton.addEventListener("click", () => setMode("hide"));
  cropButton.addEventListener("click", () => setMode("crop"));
  const undo = button("Deshacer", { iconName: "undo-2", kind: "small", onclick: () => { current = history.pop() || base; draw(); } });
  const read = button("Leer el texto", { iconName: "text-search", kind: "primary block big" });
  const after = h("div");
  const frame = h("div", { class: "canvas-wrap" }, canvas);

  const extract = async () => {
    read.disabled = true;
    frame.classList.add("scanning");
    status.replaceChildren(h("div", { class: "surface loading", role: "status" }, h("span", { class: "spinner", "aria-hidden": "true" }), "Leyendo el texto de la imagen…"));
    // Exportar desde el lienzo elimina los metadatos (ubicación, dispositivo).
    let quality = 0.92;
    let data = current.toDataURL("image/jpeg", quality);
    while (data.length > 4_900_000 && quality > 0.4) data = current.toDataURL("image/jpeg", (quality -= 0.15));
    try {
      const result = await api("/api/extract/image", { image_base64: data });
      status.replaceChildren();
      review(after, result, purpose);
    } catch (error) {
      status.replaceChildren(errorBox(error, error.kind === "input" ? null : extract));
      review(after, null, purpose);
    } finally {
      read.disabled = false;
      frame.classList.remove("scanning");
    }
  };
  read.addEventListener("click", extract);

  stage.append(
    note("eye-off", "Arrastra el dedo sobre lo que quieras tapar: claves, cuentas o nombres.", "info"),
    h("div", { class: "actions" }, hideButton, cropButton, undo),
    frame,
    h("div", { class: "actions" }, read),
    status,
    after,
  );
  draw();
}

/** Revisión manual del texto leído (o escrito a mano si la lectura falla). */
function review(container, result, purpose) {
  container.replaceChildren();
  const status = h("div");
  const fields = result?.fields;
  if (result?.reader === "ai") container.append(note("sparkles", "El texto lo leyó una inteligencia artificial y puede equivocarse. Compáralo con tu imagen.", "info"));
  if (result?.legibility === "dudosa") container.append(note("triangle-alert", "La imagen se lee con dificultad. Revisa bien el texto antes de continuar.", "warn"));

  if (purpose === "proof") {
    container.append(note("triangle-alert", h("p", {}, h("strong", {}, "Una captura de pantalla no demuestra que el dinero haya ingresado a tu cuenta.")), "warn"));
    if (fields) {
      container.append(h("div", { class: "surface" }, h("h3", {}, "Datos visibles en la imagen"),
        h("dl", { class: "kv" },
          h("dt", {}, "Monto"), h("dd", {}, fields.amounts.join(", ") || "No se distingue"),
          h("dt", {}, "Fecha"), h("dd", {}, fields.dates.join(", ") || "No se distingue"),
          h("dt", {}, "N.º de operación"), h("dd", {}, fields.operation || "No se distingue")),
        h("p", { class: "small-note" }, "Solo leemos lo que se ve. No podemos saber si la imagen fue modificada.")));
    }
  }

  const sender = purpose === "email" ? field("Dirección de quien lo envía", { type: "email", maxLength: 254, value: fields?.sender_address || "", hint: fields?.sender_address ? "La leímos en la imagen. Revísala letra por letra." : "La captura no la muestra completa. Si puedes verla en tu correo, escríbela." }) : null;
  const text = field(result ? "Revisa y corrige el texto" : "Escribe el texto a mano", { textarea: true, maxLength: 8000 });
  text.input.value = result?.text || "";
  const send = submitButtonFor("Revisar");
  container.append(form(() => {
    const value = text.input.value.trim();
    if (value.length < 3) return invalid(status, "Falta el texto para revisar.", text.input);
    if (purpose === "email") submit(status, send, "/api/analyze/email", { mode: "simple", sender: sender.input.value.trim(), body: value }, ["body"]);
    else submit(status, send, "/api/analyze/message", { text: value }, ["text"]);
  }, h("div", { class: "composer" }, sender?.wrap, text.wrap, send)), status);
  text.input.scrollIntoView({ block: "nearest" });
}

export function imageView(root) {
  const panel = h("div");
  root.append(backLink("#/analizar"), pageHead("Revisar una captura", "Leemos el texto y tú lo corriges."), stepper(1), panel);
  imageTool(panel, "message");
}

// ---------------- Compras y pagos ----------------
function checklist(title, items) {
  return h("div", { class: "surface" }, h("h3", {}, title), items.map((item) => h("label", { class: "check" }, h("input", { type: "checkbox" }), h("span", {}, item))));
}

export function purchaseView(root) {
  const panel = h("div");
  const tiles = [
    ["buyer", "compra", "tone-red", "Voy a comprar", "Tiendas y ofertas"],
    ["seller", "billetera", "tone-mint", "Vendo", "Me enviaron un comprobante"],
  ].map(([kind, art, tone, title, text]) => {
    const tile = h("button", { type: "button", class: `tile ${tone}`, "aria-pressed": "false" }, illo(art), h("strong", {}, title), h("small", {}, text));
    tile.addEventListener("click", () => {
      tiles.forEach((t) => t.setAttribute("aria-pressed", String(t === tile)));
      open(kind);
    });
    return tile;
  });
  const open = (kind) => {
    panel.replaceChildren();
    if (kind === "buyer") {
      panel.append(
        h("h2", {}, "Antes de pagar"),
        checklist("Marca lo que ya hiciste", [
          "Comprobé quién vende, fuera del chat o del perfil.",
          "Busqué opiniones en otro sitio.",
          "Leí la política de devolución.",
          "Pagaré con un medio que permita reclamar.",
          "Guardaré el comprobante y la conversación.",
        ]),
        note("info", "Completar la lista reduce riesgos, pero no garantiza que una tienda sea legítima.", "info"),
        h("ul", { class: "options two" },
          optionLink({ href: "#/analizar/mensaje", iconName: "message-circle", title: "Revisar el mensaje del vendedor" }),
          optionLink({ href: "#/analizar/enlace", iconName: "link", title: "Revisar el enlace de la tienda" })),
      );
    } else {
      panel.append(
        note("triangle-alert", h("p", {}, h("strong", {}, "Abre tu propia app bancaria o billetera y busca el ingreso. "), "Entrega el producto solo si aparece."), "warn"),
      );
      imageTool(panel, "proof");
    }
    panel.scrollIntoView({ block: "start" });
  };
  root.append(backLink("#/analizar"), pageHead("Compras y pagos", "¿En qué lado estás?"), h("div", { class: "tiles" }, tiles), panel);
}
