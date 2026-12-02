import express from "express";
import cors from "cors";
import routes from "./routes.js";
import { pool } from "./db.js";

const app = express();
app.disable("x-powered-by");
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
app.use((err, _req, res, _next) => {
  const estado = err.status && err.status < 500 ? err.status : 500;
  if (estado === 500) console.error(err);
  res.status(estado).json({ error: estado === 500 ? "Error interno" : "Solicitud inválida" });
});

const puerto = process.env.PORT || 3000;
app.listen(puerto, () => console.log(`API de Bliss Desserts escuchando en el puerto ${puerto}`));
