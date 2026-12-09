import express from "express";
import cors from "cors";
import routes from "./routes.js";
import { pool } from "./db.js";

const app = express();
app.disable("x-powered-by");

// Detrás de un proxy (nginx, Cloudflare…) indica cuántos saltos hay para que el límite por IP use la IP real
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

app.use((_req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  next();
});
app.use(cors({ origin: (process.env.CORS_ORIGIN || "http://localhost:5173").split(",").map((s) => s.trim()) }));
app.use(express.json({ limit: "1mb" }));
app.use((req, _res, next) => {
  req.body ??= {}; // Express 5 deja body sin definir cuando no viene JSON
  next();
});

app.get("/salud", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true });
});

app.use("/api", routes);

app.use((_req, res) => res.status(404).json({ error: "No encontrado" }));

// Express reconoce un manejador de errores por sus 4 parámetros, aunque "_next" no se use
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  // 22xxx y 23xxx son errores de datos/restricciones de PostgreSQL: dato inválido del cliente, no fallo del servidor
  const esDatoInvalido = typeof err.code === "string" && /^2[23]/.test(err.code);
  const estado = esDatoInvalido ? 400 : err.status && err.status < 500 ? err.status : 500;
  if (estado === 500 || esDatoInvalido) console.error(err);
  res.status(estado).json({ error: estado === 500 ? "Error interno" : "Solicitud inválida" });
});

const puerto = process.env.PORT || 3000;
const servidor = app.listen(puerto, () => console.log(`API de Bliss Desserts escuchando en el puerto ${puerto}`));

// Apagado ordenado: "docker compose down" envía SIGTERM
function cerrar(senal) {
  console.log(`${senal}: cerrando…`);
  servidor.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 8000).unref();
}
process.on("SIGTERM", () => cerrar("SIGTERM"));
process.on("SIGINT", () => cerrar("SIGINT"));
