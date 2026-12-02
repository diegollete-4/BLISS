import { Router } from "express";
import { pool, query } from "./db.js";
import { esCorreoAdmin, firmar, requireAdmin, requireAuth, verificarGoogle } from "./auth.js";

const r = Router();

/* ---------- Utilidades de validación ---------- */
const ESTADOS = ["pendiente_pago", "pagado", "en_preparacion", "listo_para_entrega", "entregado", "cancelado"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const TELEFONO = /^[0-9+() -]{7,20}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

const texto = (v, max) => {
  if (typeof v !== "string") return "";
  const t = v.trim();
  return t.length <= max ? t : "";
};
const error = (res, estado, mensaje) => res.status(estado).json({ error: mensaje });

const COLUMNAS_USUARIO = "id, nombre, correo, telefono, rol";

/* ---------- Autenticación ---------- */
// Registro/ingreso con el formulario (nombre, correo, teléfono).
// OJO: este método NO verifica el correo; sirve para tomar datos de contacto de clientes.
r.post("/auth/registro", async (req, res) => {
  const nombre = texto(req.body.nombre, 80);
  const correo = texto(req.body.correo, 120).toLowerCase();
  const telefono = texto(req.body.telefono, 20);
  if (!nombre || !CORREO.test(correo) || !TELEFONO.test(telefono)) return error(res, 400, "Datos inválidos");

  const { rows } = await query(
    `INSERT INTO usuarios (nombre, correo, telefono) VALUES ($1, $2, $3)
     ON CONFLICT (correo) DO UPDATE SET nombre = EXCLUDED.nombre, telefono = EXCLUDED.telefono
     WHERE usuarios.google_id IS NULL AND usuarios.rol = 'cliente'
     RETURNING ${COLUMNAS_USUARIO}`,
    [nombre, correo, telefono]
  );
  if (!rows[0]) return error(res, 409, "Ese correo está vinculado a Google. Usa «Acceder con Google».");
  res.json({ token: firmar(rows[0]), usuario: rows[0] });
});

// Ingreso con Google: el navegador manda el "credential" y aquí se verifica con Google.
r.post("/auth/google", async (req, res) => {
  let datos;
  try {
    datos = await verificarGoogle(req.body.credential);
  } catch {
    return error(res, 401, "No se pudo verificar la cuenta de Google");
  }
  const correo = datos.email.toLowerCase();
  const rol = esCorreoAdmin(correo) ? "admin" : "cliente";
  const { rows } = await query(
    `INSERT INTO usuarios (nombre, correo, google_id, rol) VALUES ($1, $2, $3, $4)
     ON CONFLICT (correo) DO UPDATE SET google_id = EXCLUDED.google_id, rol = EXCLUDED.rol
     RETURNING ${COLUMNAS_USUARIO}`,
    [(datos.name || correo).slice(0, 80), correo, datos.sub, rol]
  );
  res.json({ token: firmar(rows[0]), usuario: rows[0] });
});

r.get("/yo", requireAuth, (req, res) => res.json(req.usuario));

/* ---------- Postres ---------- */
function leerPostre(body) {
  const nombre = texto(body.nombre, 120);
  const descripcion = typeof body.descripcion === "string" ? body.descripcion.trim().slice(0, 500) : "";
  const precio = Number(body.precio);
  const imagen = typeof body.imagen === "string" && body.imagen.length <= 400_000 ? body.imagen : "";
  const visible = body.visible !== false;
  if (!nombre || !Number.isFinite(precio) || precio < 0 || precio > 100_000) return null;
  return { nombre, descripcion, precio: precio.toFixed(2), imagen, visible };
}

r.get("/postres", async (_req, res) => {
  const { rows } = await query(
    "SELECT id, nombre, descripcion, precio, imagen, visible FROM postres WHERE visible ORDER BY creado_en"
  );
  res.json(rows);
});

r.get("/admin/postres", requireAdmin, async (_req, res) => {
  const { rows } = await query("SELECT id, nombre, descripcion, precio, imagen, visible FROM postres ORDER BY creado_en");
  res.json(rows);
});

r.post("/postres", requireAdmin, async (req, res) => {
  const p = leerPostre(req.body);
  if (!p) return error(res, 400, "Datos del postre inválidos");
  const { rows } = await query(
    `INSERT INTO postres (nombre, descripcion, precio, imagen, visible) VALUES ($1,$2,$3,$4,$5)
     RETURNING id, nombre, descripcion, precio, imagen, visible`,
    [p.nombre, p.descripcion, p.precio, p.imagen, p.visible]
  );
  res.status(201).json(rows[0]);
});

r.put("/postres/:id", requireAdmin, async (req, res) => {
  const p = leerPostre(req.body);
  if (!UUID.test(req.params.id) || !p) return error(res, 400, "Datos inválidos");
  const { rows } = await query(
    `UPDATE postres SET nombre=$2, descripcion=$3, precio=$4, imagen=$5, visible=$6 WHERE id=$1
     RETURNING id, nombre, descripcion, precio, imagen, visible`,
    [req.params.id, p.nombre, p.descripcion, p.precio, p.imagen, p.visible]
  );
  if (!rows[0]) return error(res, 404, "Postre no encontrado");
  res.json(rows[0]);
});

r.delete("/postres/:id", requireAdmin, async (req, res) => {
  if (!UUID.test(req.params.id)) return error(res, 400, "Id inválido");
  const { rowCount } = await query("DELETE FROM postres WHERE id = $1", [req.params.id]);
  if (!rowCount) return error(res, 404, "Postre no encontrado");
  res.status(204).end();
});

/* ---------- Postre de temporada (banner) ---------- */
r.get("/temporada", async (_req, res) => {
  const { rows } = await query("SELECT valor FROM config WHERE clave = 'temporada'");
  res.json({ temporada: rows[0]?.valor ?? "" });
});

r.put("/temporada", requireAdmin, async (req, res) => {
  const valor = typeof req.body.temporada === "string" ? req.body.temporada.trim().slice(0, 80) : "";
  await query(
    `INSERT INTO config (clave, valor) VALUES ('temporada', $1)
     ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`,
    [valor]
  );
  res.json({ temporada: valor });
});

/* ---------- Pedidos ---------- */
const SELECT_PEDIDOS = `
  SELECT p.id, p.nombre_cliente, p.telefono, p.fecha_entrega::text AS fecha_entrega, p.punto_entrega,
         p.notas, p.estado, p.total, p.creado_en,
         COALESCE((SELECT json_agg(json_build_object(
                     'id', i.id, 'postre_id', i.postre_id, 'nombre', i.nombre,
                     'precio', i.precio_unitario, 'cantidad', i.cantidad) ORDER BY i.id)
                   FROM pedido_items i WHERE i.pedido_id = p.id), '[]') AS items
  FROM pedidos p`;

// El cliente crea su reservación. El total se calcula aquí con los precios de la BD (nunca con los del navegador).
r.post("/pedidos", requireAuth, async (req, res) => {
  const nombre = texto(req.body.nombre, 80) || req.usuario.nombre;
  const telefono = texto(req.body.telefono, 20) || req.usuario.telefono || "";
  const punto = texto(req.body.punto_entrega, 200);
  const notas = typeof req.body.notas === "string" ? req.body.notas.trim().slice(0, 300) : "";
  const fecha = req.body.fecha_entrega;
  const entrada = Array.isArray(req.body.items) ? req.body.items : [];

  if (!nombre || !TELEFONO.test(telefono) || !punto || !FECHA.test(String(fecha))) return error(res, 400, "Datos inválidos");
  if (entrada.length < 1 || entrada.length > 50) return error(res, 400, "El pedido debe tener entre 1 y 50 postres");

  // Junta cantidades si el mismo postre viene repetido
  const cantidades = new Map();
  for (const it of entrada) {
    const cant = Number(it?.cantidad);
    if (!UUID.test(String(it?.postre_id)) || !Number.isInteger(cant) || cant < 1 || cant > 50) {
      return error(res, 400, "Postres inválidos");
    }
    cantidades.set(it.postre_id, (cantidades.get(it.postre_id) || 0) + cant);
  }

  const cliente = await pool.connect();
  try {
    await cliente.query("BEGIN");

    const { rows: fechaOk } = await cliente.query("SELECT $1::date >= CURRENT_DATE + 2 AS ok", [fecha]);
    if (!fechaOk[0].ok) {
      await cliente.query("ROLLBACK");
      return error(res, 400, "La fecha de entrega debe ser al menos 2 días después de hoy");
    }

    const { rows: postres } = await cliente.query(
      "SELECT id, nombre, precio FROM postres WHERE visible AND id = ANY($1::uuid[])",
      [[...cantidades.keys()]]
    );
    if (postres.length !== cantidades.size) {
      await cliente.query("ROLLBACK");
      return error(res, 400, "Alguno de los postres ya no está disponible");
    }

    const centavos = postres.reduce((a, p) => a + Math.round(Number(p.precio) * 100) * cantidades.get(p.id), 0);
    const { rows: pedido } = await cliente.query(
      `INSERT INTO pedidos (usuario_id, nombre_cliente, telefono, fecha_entrega, punto_entrega, notas, total)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [req.usuario.id, nombre, telefono, fecha, punto, notas, (centavos / 100).toFixed(2)]
    );
    for (const p of postres) {
      await cliente.query(
        "INSERT INTO pedido_items (pedido_id, postre_id, nombre, precio_unitario, cantidad) VALUES ($1,$2,$3,$4,$5)",
        [pedido[0].id, p.id, p.nombre, p.precio, cantidades.get(p.id)]
      );
    }
    // Si el usuario aún no tenía teléfono guardado, lo conservamos para la próxima
    if (!req.usuario.telefono) await cliente.query("UPDATE usuarios SET telefono = $2 WHERE id = $1", [req.usuario.id, telefono]);

    await cliente.query("COMMIT");
    const { rows } = await query(`${SELECT_PEDIDOS} WHERE p.id = $1`, [pedido[0].id]);
    res.status(201).json(rows[0]);
  } catch (e) {
    await cliente.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    cliente.release();
  }
});

r.get("/pedidos/mios", requireAuth, async (req, res) => {
  const { rows } = await query(`${SELECT_PEDIDOS} WHERE p.usuario_id = $1 ORDER BY p.creado_en DESC`, [req.usuario.id]);
  res.json(rows);
});

r.get("/pedidos", requireAdmin, async (_req, res) => {
  const { rows } = await query(`${SELECT_PEDIDOS} ORDER BY p.creado_en DESC`);
  res.json(rows);
});

r.patch("/pedidos/:id", requireAdmin, async (req, res) => {
  const { estado, fecha_entrega, punto_entrega } = req.body;
  if (!UUID.test(req.params.id)) return error(res, 400, "Id inválido");
  if (estado !== undefined && !ESTADOS.includes(estado)) return error(res, 400, "Estado inválido");
  if (fecha_entrega !== undefined && !FECHA.test(String(fecha_entrega))) return error(res, 400, "Fecha inválida");
  const punto = punto_entrega === undefined ? null : texto(punto_entrega, 200) || null;

  const { rowCount } = await query(
    `UPDATE pedidos SET estado = COALESCE($2::estado_pedido, estado),
                        fecha_entrega = COALESCE($3::date, fecha_entrega),
                        punto_entrega = COALESCE($4, punto_entrega)
     WHERE id = $1`,
    [req.params.id, estado ?? null, fecha_entrega ?? null, punto]
  );
  if (!rowCount) return error(res, 404, "Pedido no encontrado");
  const { rows } = await query(`${SELECT_PEDIDOS} WHERE p.id = $1`, [req.params.id]);
  res.json(rows[0]);
});

r.delete("/pedidos/:id", requireAdmin, async (req, res) => {
  if (!UUID.test(req.params.id)) return error(res, 400, "Id inválido");
  const { rowCount } = await query("DELETE FROM pedidos WHERE id = $1", [req.params.id]);
  if (!rowCount) return error(res, 404, "Pedido no encontrado");
  res.status(204).end();
});

export default r;
