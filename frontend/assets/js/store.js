// Solo se guardan preferencias y progreso no sensibles. Los mensajes, correos,
// imágenes y resultados viven únicamente en memoria y desaparecen al cerrar.
const PREFIX = "pausasegura.";

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* modo privado: la app sigue funcionando sin guardar */
  }
}

export function clearAll() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
  } catch { /* sin almacenamiento */ }
  state.result = null;
  state.context = null;
}

export const prefs = () => ({ country: "PE", text: "normal", contrast: "normal", bank: "", ...load("prefs", {}) });

export function setPref(name, value) {
  save("prefs", { ...prefs(), [name]: value });
  applyPrefs();
}

export function applyPrefs() {
  const p = prefs();
  document.documentElement.dataset.text = p.text;
  document.documentElement.dataset.contrast = p.contrast;
}

// Estado en memoria (no se persiste).
export const state = { result: null, context: null, draftText: "" };
