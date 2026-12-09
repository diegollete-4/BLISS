// Utilidades sin dependencias (por eso se pueden probar con "npm test")

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const TELEFONO = /^[0-9+() -]{7,20}$/; // igual que el CHECK de la tabla usuarios

/** Texto recortado; si no es texto o se pasa de `max`, devuelve "" */
export function texto(valor, max) {
  if (typeof valor !== "string") return "";
  const t = valor.trim();
  return t.length <= max ? t : "";
}

/** Fecha AAAA-MM-DD real (rechaza 2026-02-31) y de este siglo */
export function fechaValida(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s) || s < "2000-01-01") return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** "" (sin imagen), una imagen en base64 (png/jpg/webp/gif) o una URL https; máximo 400 000 caracteres */
export function imagenValida(s) {
  if (typeof s !== "string" || s.length > 400_000) return false;
  if (s === "") return true;
  return /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s) || /^https:\/\/\S+$/.test(s);
}

/** Límite de peticiones por IP, en memoria (suficiente para una sola instancia de la API) */
export function limitar({ max, ventanaMs }) {
  const golpes = new Map();
  setInterval(() => {
    const ahora = Date.now();
    for (const [clave, e] of golpes) if (e.reinicio <= ahora) golpes.delete(clave);
  }, ventanaMs).unref();

  return (req, res, next) => {
    const ahora = Date.now();
    const clave = req.ip ?? "desconocido";
    let e = golpes.get(clave);
    if (!e || e.reinicio <= ahora) {
      e = { cuenta: 0, reinicio: ahora + ventanaMs };
      golpes.set(clave, e);
    }
    e.cuenta += 1;
    if (e.cuenta > max) {
      res.set("Retry-After", String(Math.ceil((e.reinicio - ahora) / 1000)));
      return res.status(429).json({ error: "Demasiados intentos. Inténtalo de nuevo más tarde." });
    }
    next();
  };
}
