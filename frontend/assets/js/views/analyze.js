import { api, staticJson } from "../api.js";
import { maskSensitive } from "../privacy.js";
import { prefs, state } from "../store.js";
import { backLink, button, confirmDialog, errorBox, h, icon, loading, note, optionLink } from "../ui.js";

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
      ...list.map((item) => h("button", { type: "button", class: "chip", onclick: () => fill(item) }, item.label)));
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
      title: "Ocultamos datos sensibles",
      content: h("div", {}, h("p", {}, `Detectamos: ${[...found].join(", ")}. No se enviarán.`),
        h("p", { class: "small-note" }, "Revisa que no quede otro dato personal: la detección automática no es perfecta.")),
      accept: "Revisar sin esos datos",
    });
    if (!ok) return;
  }
  const run = async () => {
    submitButton.disabled = true;
    status.replaceChildren(loading("Revisando señales y comprobando lo que se puede…"));
    try {
      state.result = await api(path, { ...safe, country: prefs().country });
      state.context = null;
      location.hash = "#/resultado";
    } catch (error) {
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

// ---------------- Mensaje ----------------
export function messageView(root) {
  const status = h("div");
  const text = field("Pega aquí el mensaje", { textarea: true, maxLength: 8000, placeholder: "Ejemplo: Hola, soy yo, este es mi nuevo número…" });
  text.input.value = state.draftText;
  state.draftText = "";
  const send = button("Revisar mensaje", { type: "submit", kind: "primary block", iconName: "scan-search" });
  root.append(
    backLink("#/analizar"),
    h("h1", {}, "Revisar un mensaje"),
    h("p", { class: "muted" }, "Sirve para WhatsApp, SMS, redes sociales y ventas en línea."),
    exampleChips("message", (item) => { text.input.value = item.text; text.input.focus(); }),
    form(() => {
      const value = text.input.value.trim();
      if (value.length < 3) return invalid(status, "Pega o escribe el mensaje que quieres revisar.", text.input);
      submit(status, send, "/api/analyze/message", { text: value }, ["text"]);
    }, text.wrap, send),
    status,
  );
}

// ---------------- Enlace ----------------
export function linkView(root) {
  const status = h("div");
  const url = field("Pega el enlace", { type: "text", inputMode: "url", maxLength: 2000, placeholder: "https://…", spellcheck: false });
  const context = field("¿Qué decía el mensaje que lo traía?", { textarea: true, maxLength: 4000, hint: "Opcional. Nos ayuda a comparar." });
  const send = button("Revisar enlace", { type: "submit", kind: "primary block", iconName: "scan-search" });
  root.append(
    backLink("#/analizar"),
    h("h1", {}, "Revisar un enlace"),
    note("shield-check", "No abriremos el enlace. Solo estudiamos cómo está escrito y consultamos si el dominio existe."),
    exampleChips("url", (item) => { url.input.value = item.url; context.input.value = item.context || ""; }),
    form(() => {
      const value = url.input.value.trim();
      if (!value) return invalid(status, "Pega el enlace que quieres revisar.", url.input);
      submit(status, send, "/api/analyze/url", { url: value, context: context.input.value.trim() }, ["context"]);
    }, url.wrap, context.wrap, send),
    status,
  );
}

// ---------------- Correo ----------------
function simpleEmail(panel, prefill = {}) {
  const status = h("div");
  const sender = field("Dirección de quien lo envía", { type: "email", maxLength: 254, placeholder: "nombre@empresa.com", hint: "La que aparece junto al nombre. Si no la ves, tócalo en tu aplicación de correo.", value: prefill.sender || "" });
  const name = field("Nombre que aparece", { type: "text", maxLength: 150, hint: "Opcional", value: prefill.display_name || "" });
  const subject = field("Asunto", { type: "text", maxLength: 300, hint: "Opcional", value: prefill.subject || "" });
  const body = field("Contenido del correo", { textarea: true, maxLength: 8000 });
  body.input.value = prefill.body || "";
  const send = button("Revisar correo", { type: "submit", kind: "primary block", iconName: "scan-search" });
  panel.append(
    exampleChips("email", (item) => { sender.input.value = item.sender; name.input.value = item.display_name; subject.input.value = item.subject; body.input.value = item.body; }),
    form(() => {
      if (body.input.value.trim().length < 3) return invalid(status, "Pega el contenido del correo.", body.input);
      submit(status, send, "/api/analyze/email", { mode: "simple", sender: sender.input.value.trim(), display_name: name.input.value.trim(), subject: subject.input.value.trim(), body: body.input.value.trim() }, ["subject", "body"]);
    }, sender.wrap, name.wrap, subject.wrap, body.wrap, send),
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
  return h("details", { class: "card-x" },
    h("summary", {}, icon("circle-help"), "¿Cómo consigo el archivo o los encabezados?"),
    h("h3", {}, "Gmail (en computadora)"),
    h("ol", {}, h("li", {}, "Abre el correo."), h("li", {}, "Junto a «Responder», toca los tres puntos y elige «Mostrar original»."), h("li", {}, "Pulsa «Copiar al portapapeles» y pégalo aquí.")),
    h("h3", {}, "Outlook (web o nuevo)"),
    h("ol", {}, h("li", {}, "Abre el correo y toca «Más acciones»."), h("li", {}, "Elige «Ver» y luego «Detalles del mensaje»."), h("li", {}, "Copia el texto y pégalo aquí.")),
    h("h3", {}, "Outlook clásico"),
    h("ol", {}, h("li", {}, "Abre el correo en su propia ventana."), h("li", {}, "Ve a «Archivo» y «Propiedades»."), h("li", {}, "Copia la caja «Encabezados de Internet».")),
    h("p", { class: "small-note" }, "En otros proveedores busca «ver original», «ver código fuente» o «encabezados»."));
}

function technicalEmail(panel) {
  const status = h("div");
  const file = field("Archivo .eml de prueba", { type: "file", accept: ".eml,message/rfc822,text/plain" });
  const headers = field("…o pega aquí los encabezados", { textarea: true, maxLength: 200000, spellcheck: false });
  const send = button("Revisar archivo", { type: "submit", kind: "primary block", iconName: "scan-search" });
  panel.append(
    note("info", "Leemos el archivo como texto. No abrimos adjuntos, no seguimos enlaces ni cargamos imágenes. Usa un correo de prueba.", "info"),
    howToHeaders(),
    exampleChips("headers", (item) => { headers.input.value = item.headers_text; }),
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
    }, file.wrap, headers.wrap, send),
    status,
  );
}

export function emailView(root) {
  const panel = h("div");
  const modes = [
    ["Escribir los datos", "keyboard", () => simpleEmail(panel)],
    ["Usar una captura", "image", () => imageTool(panel, "email")],
    ["Archivo original", "file-text", () => technicalEmail(panel)],
  ];
  const tabs = modes.map(([label, iconName, open], index) => {
    const tab = button(label, { iconName, kind: "small", "aria-pressed": index === 0 ? "true" : "false" });
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.setAttribute("aria-pressed", String(t === tab)));
      panel.replaceChildren();
      open();
    });
    return tab;
  });
  root.append(backLink("#/analizar"), h("h1", {}, "Revisar un correo electrónico"), h("p", { class: "muted" }, "Elige cómo quieres compartirlo."), h("div", { class: "tabs", role: "group", "aria-label": "Forma de revisar" }, tabs), panel);
  simpleEmail(panel);
}

// ---------------- Imagen ----------------
function imageTool(panel, purpose) {
  const status = h("div");
  const stage = h("div");
  const file = field("Elige la captura", { type: "file", accept: "image/png,image/jpeg", hint: "PNG o JPG ficticia. La imagen no se guarda." });
  panel.append(file.wrap, stage, status);

  file.input.addEventListener("change", async () => {
    status.replaceChildren();
    stage.replaceChildren();
    const chosen = file.input.files[0];
    if (!chosen) return;
    const head = new Uint8Array(await chosen.slice(0, 4).arrayBuffer());
    const isPng = head[0] === 0x89 && head[1] === 0x50;
    const isJpeg = head[0] === 0xff && head[1] === 0xd8;
    if (!isPng && !isJpeg) return invalid(status, "Ese archivo no es una imagen PNG o JPG.", file.input);
    if (chosen.size > 12 * 1024 * 1024) return invalid(status, "La imagen es demasiado grande.", file.input);
    let bitmap;
    try {
      bitmap = await createImageBitmap(chosen);
    } catch {
      return invalid(status, "No pudimos abrir la imagen. Prueba con otra captura.", file.input);
    }
    editor(stage, status, bitmap, purpose);
  });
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
  const read = button("Leer el texto", { iconName: "text-search", kind: "primary block" });
  const after = h("div");

  const extract = async () => {
    read.disabled = true;
    status.replaceChildren(loading("Leyendo el texto de la imagen…"));
    // Exportar desde el lienzo elimina los metadatos (ubicación, dispositivo).
    let quality = 0.92;
    let data = current.toDataURL("image/jpeg", quality);
    while (data.length > 5_300_000 && quality > 0.4) data = current.toDataURL("image/jpeg", (quality -= 0.15));
    try {
      const result = await api("/api/extract/image", { image_base64: data });
      status.replaceChildren();
      review(after, result, purpose);
    } catch (error) {
      status.replaceChildren(errorBox(error, error.kind === "input" ? null : extract));
      review(after, null, purpose);
    } finally {
      read.disabled = false;
    }
  };
  read.addEventListener("click", extract);

  stage.append(
    note("eye-off", "Antes de enviar, arrastra el dedo sobre lo que quieras tapar: claves, números de cuenta o nombres.", "info"),
    h("div", { class: "actions" }, hideButton, cropButton, undo),
    h("div", { class: "canvas-wrap" }, canvas),
    h("div", { class: "actions" }, read),
    after,
  );
  draw();
}

/** Revisión manual del texto leído (o escrito a mano si la lectura falla). */
function review(container, result, purpose) {
  container.replaceChildren();
  const status = h("div");
  const fields = result?.fields;
  if (result?.legibility === "dudosa") container.append(note("triangle-alert", "La imagen se lee con dificultad. Revisa bien el texto antes de continuar.", "warn"));

  if (purpose === "proof") {
    container.append(note("triangle-alert", h("p", {}, h("strong", {}, "Una captura de pantalla no demuestra que el dinero haya ingresado a tu cuenta.")), "warn"));
    if (fields) {
      container.append(h("div", { class: "card-x" }, h("h3", {}, "Datos visibles en la imagen"),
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
  const send = button("Revisar", { type: "submit", kind: "primary block", iconName: "scan-search" });
  container.append(form(() => {
    const value = text.input.value.trim();
    if (value.length < 3) return invalid(status, "Falta el texto para revisar.", text.input);
    if (purpose === "email") submit(status, send, "/api/analyze/email", { mode: "simple", sender: sender.input.value.trim(), body: value }, ["body"]);
    else submit(status, send, "/api/analyze/message", { text: value }, ["text"]);
  }, sender?.wrap, text.wrap, send), status);
  text.input.scrollIntoView({ block: "nearest" });
}

export function imageView(root) {
  const panel = h("div");
  root.append(backLink("#/analizar"), h("h1", {}, "Revisar una captura"), h("p", { class: "muted" }, "Leeremos el texto, lo corriges si hace falta y lo revisamos."), panel);
  imageTool(panel, "message");
}

// ---------------- Compras y pagos ----------------
function checklist(title, items) {
  return h("div", { class: "card-x" }, h("h3", {}, title), items.map((item) => h("label", { class: "check" }, h("input", { type: "checkbox" }), h("span", {}, item))));
}

export function purchaseView(root) {
  const panel = h("div");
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
        h("ul", { class: "options" },
          optionLink({ href: "#/analizar/mensaje", iconName: "message-circle", title: "Revisar el mensaje del vendedor" }),
          optionLink({ href: "#/analizar/enlace", iconName: "link", title: "Revisar el enlace de la tienda" })),
      );
    } else {
      panel.append(
        h("h2", {}, "Recibí un comprobante"),
        note("triangle-alert", h("p", {}, h("strong", {}, "Abre tu propia aplicación bancaria o billetera y busca el ingreso. "), "Entrega el producto solo si aparece."), "warn"),
      );
      imageTool(panel, "proof");
    }
  };
  root.append(backLink("#/analizar"), h("h1", {}, "Compras y pagos seguros"), h("p", { class: "muted" }, "¿En qué lado estás?"),
    h("ul", { class: "options two" },
      optionLink({ onclick: () => open("buyer"), iconName: "shopping-bag", title: "Voy a comprar", text: "Vendedores, tiendas y ofertas" }),
      optionLink({ onclick: () => open("seller"), iconName: "store", title: "Vendo y me enviaron un comprobante", text: "Comerciantes y emprendedores" })),
    panel);
}
