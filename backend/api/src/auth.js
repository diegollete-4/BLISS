import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import { query } from "./db.js";

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 32) throw new Error("JWT_SECRET debe tener al menos 32 caracteres");

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
export const googleActivo = CLIENT_ID !== "";
const google = new OAuth2Client(CLIENT_ID);

const ADMINS = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

export const esCorreoAdmin = (correo) => ADMINS.includes(correo.toLowerCase());

// "v" es la versión de sesión: si cambia en la base (por ejemplo al vincular la cuenta con Google
// o al cambiar el rol), todos los tokens anteriores dejan de servir.
export const firmar = (usuario) =>
  jwt.sign({ uid: usuario.id, v: usuario.sesion }, SECRET, { algorithm: "HS256", expiresIn: "7d" });

// Verifica el "credential" (ID token) que entrega Google Identity Services en el navegador
export async function verificarGoogle(credential) {
  if (typeof credential !== "string" || !credential) throw new Error("Falta el credential de Google");
  const ticket = await google.verifyIdToken({ idToken: credential, audience: CLIENT_ID });
  const datos = ticket.getPayload();
  if (!datos?.email || !datos.email_verified) throw new Error("Correo de Google no verificado");
  return datos;
}

export async function requireAuth(req, res, next) {
  const cabecera = req.headers.authorization || "";
  const token = cabecera.startsWith("Bearer ") ? cabecera.slice(7) : "";
  if (!token) return res.status(401).json({ error: "No autenticado" });

  let datos;
  try {
    datos = jwt.verify(token, SECRET, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ error: "Sesión inválida o expirada" });
  }

  // Un fallo de la base aquí es un error 500 (lo atrapa el manejador de errores), no "sesión inválida"
  const { rows } = await query(
    `SELECT id, nombre, correo, telefono, rol, sesion, google_id IS NOT NULL AS verificado
       FROM usuarios WHERE id = $1`,
    [datos.uid]
  );
  const usuario = rows[0];
  if (!usuario || usuario.sesion !== datos.v) return res.status(401).json({ error: "Sesión inválida o expirada" });

  req.usuario = usuario;
  next();
}

function soloAdmin(req, res, next) {
  if (req.usuario.rol !== "admin") return res.status(403).json({ error: "Solo administración" });
  next();
}

// Es una lista de middlewares: Express la acepta tal cual, por ejemplo r.get("/x", requireAdmin, manejador)
export const requireAdmin = [requireAuth, soloAdmin];
