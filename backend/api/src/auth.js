import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import { query } from "./db.js";

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 32) throw new Error("JWT_SECRET debe tener al menos 32 caracteres");

const google = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const ADMINS = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

export const esCorreoAdmin = (correo) => ADMINS.includes(correo.toLowerCase());
export const firmar = (usuario) => jwt.sign({ uid: usuario.id }, SECRET, { expiresIn: "7d" });

// Verifica el "credential" (ID token) que entrega Google Identity Services en el navegador
export async function verificarGoogle(credential) {
  const ticket = await google.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
  const datos = ticket.getPayload();
  if (!datos?.email || !datos.email_verified) throw new Error("Correo de Google no verificado");
  return datos;
}

export async function requireAuth(req, res, next) {
  const cabecera = req.headers.authorization || "";
  const token = cabecera.startsWith("Bearer ") ? cabecera.slice(7) : null;
  if (!token) return res.status(401).json({ error: "No autenticado" });
  try {
    const { uid } = jwt.verify(token, SECRET);
    const { rows } = await query("SELECT id, nombre, correo, telefono, rol FROM usuarios WHERE id = $1", [uid]);
    if (!rows[0]) return res.status(401).json({ error: "Sesión inválida" });
    req.usuario = rows[0];
    next();
  } catch {
    res.status(401).json({ error: "Sesión inválida o expirada" });
  }
}

export function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.usuario.rol !== "admin") return res.status(403).json({ error: "Solo administración" });
    next();
  });
}
