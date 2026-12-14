import { API_BASE } from "./config.js";

export class ApiError extends Error {
  constructor(message, kind, status = 0) {
    super(message);
    this.kind = kind; // "offline" | "network" | "server" | "input"
    this.status = status;
  }
}

export async function api(path, body) {
  if (!navigator.onLine) {
    throw new ApiError("No hay conexión a internet. El análisis en la nube no está disponible sin conexión.", "offline");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  let response;
  try {
    response = await fetch(API_BASE + path, body === undefined
      ? { signal: controller.signal, credentials: "omit" }
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: controller.signal, credentials: "omit" });
  } catch {
    throw new ApiError("No pudimos conectarnos. Revisa tu internet e inténtalo otra vez.", "network");
  } finally {
    clearTimeout(timer);
  }
  let payload = null;
  try { payload = await response.json(); } catch { /* respuesta no JSON */ }
  if (response.status === 429) throw new ApiError("Hay muchas solicitudes a la vez. Espera unos segundos y reintenta.", "server", 429);
  if (!response.ok || !payload?.ok) {
    const message = payload?.error?.message || "El servicio no respondió como esperábamos. Inténtalo otra vez.";
    throw new ApiError(message, response.status >= 500 ? "server" : "input", response.status);
  }
  return payload.data;
}

export async function staticJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new ApiError("No pudimos cargar esta sección.", "network");
  return response.json();
}

let directory = null;
export async function getDirectory() {
  if (directory) return directory;
  try {
    directory = await api("/api/entities");
  } catch {
    directory = await staticJson("data/directory.json"); // copia para usar sin conexión
  }
  return directory;
}
