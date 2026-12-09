import { Router } from "express";
import { pool, query } from "./db.js";
import { esCorreoAdmin, firmar, googleActivo, requireAdmin, requireAuth, verificarGoogle } from "./auth.js";
import { CORREO, TELEFONO, UUID, fechaValida, imagenValida, limitar, texto } from "./util.js";

const r = Router();

const ESTADOS = ["pendiente_pago", "pagado", "en_preparacion", "listo_para_entrega", "entregado", "cancelado"];
const error = (res, estado, mensaje) => res.status(estado).json({ error: mensaje });

// La columna "sesion" solo sirve para firmar el token; no se manda al navegador
const COLUMNAS_USUARIO = "id, nombre, correo, telefono, rol, sesion";
const publico = ({ id, nombre, correo, telefono, rol }) => ({ id, nombre, correo, telefono, rol });

const limitarAuth = limitar({ max: 20, ventanaMs: 15 * 60 * 1000 });
const limitarPedidos = limitar({ max: 15, ventanaMs: 60 * 60 * 1000 });

/* ---------- Autenticación ---------- */
const MENSAJE_GOOGLE = "Ese correo está vinculado a Google. Usa «Acceder con Google».";

// Registro/ingreso con el formulario (nombre, correo, teléfono).
// OJO: este método NO verifica el correo; sirve para tomar datos de contacto de clientes.
r.post("/auth/registro", limitarAuth, async (req, res) => {
  const nombre = texto(req.body.nombre, 80);
  const correo = texto(req.body.correo, 120).toLowerCase();
  const telefono = texto(req.body.telefono, 20);
  if (!nombre) return error(res, 400, "Escribe tu nombre");
  if (!CORREO.test(correo)) return error(res, 400, "El correo no es válido");
  if (!TELEFONO.test(telefono)) return error(res, 400, "El teléfono no es válido");

  // Los correos de administración solo entran con Google verificado
  if (esCorreoAdmin(correo)) return error(res, 409, MENSAJE_GOOGLE);

  const { rows } = await query(
    `INSERT INTO usuarios (nombre, correo, telefono) VALUES ($1, $2, $3)
     ON CONFLICT (correo) DO UPDATE SET nombre = EXCLUDED.nombre, telefono = EXCLUDED.telefono
     WHERE usuarios.google_id IS NULL AND usuarios.rol = 'cliente'
     RETURNING ${COLUMNAS_USUARIO}`,
    [nombre, correo, telefono]
  );
  if (!rows[0]) return error(res, 409, MENSAJE_GOOGLE);
  res.json({ token: firmar(rows[0]), usuario: publico(rows[0]) });
});

// Ingreso con Google: el navegador manda el "credential" y aquí se verifica con Google.
r.post("/auth/google", limitarAuth, async (req, res) => {
  if (!googleActivo) return error(res, 503, "El acceso con Google no está configurado en el servidor");

  let datos;
  try {
    datos = await verificarGoogle(req.body.credential);
  } catch {
    return error(res, 401, "No se pudo verificar la cuenta de Google");
  }

  const correo = datos.email.toLowerCase();
  const rol = esCorreoAdmin(correo) ? "admin" : "cliente";
  const nombre = (datos.name || correo).slice(0, 80);
  try {
    // Si la cuenta existía sin Google, o cambia de rol, "sesion" sube y los tokens anteriores dejan de valer
    // (así nadie que se haya registrado antes con ese correo conserva acceso, y menos como administrador).
    const { rows } = await query(
      `INSERT INTO usuarios (nombre, correo, google_id, rol) VALUES ($1, $2, $3, $4)
       ON CONFLICT (correo) DO UPDATE SET
         sesion = usuarios.sesion + CASE WHEN usuarios.google_id IS NULL OR usuarios.rol <> EXCLUDED.rol THEN 1 ELSE 0 END,
         google_id = EXCLUDED.google_id,
         rol = EXCLUDED.rol
       RETURNING ${COLUMNAS_USUARIO}`,
      [nombre, correo, datos.sub, rol]
    );
    res.json({ token: firmar(rows[0]), usuario: publico(rows[0]) });
  } catch (e) {
    if (e.code === "23505") return error(res, 409, "Esa cuenta de Google ya está vinculada a otro correo");
    throw e;
  }
});

r.get("/yo", requireAuth, (req, res) => res.json(publico(req.usuario)));

/* ---------- Postres ---------- */
function leerPostre(b) {
  const nombre = texto(b.nombre, 120);
  const descripcion = typeof b.descripcion === "string" ? b.descripcion.trim() : "";
  const imagen = b.imagen ?? "";
  // Number("") y Number(null) valen 0: se exige un número de verdad
  const precio =
    typeof b.precio === "number" ? b.precio : typeof b.precio === "string" && b.precio.trim() !== "" ? Number(b.precio) : NaN;

  if (!nombre) return { error: "El nombre es obligatorio (máximo 120 caracteres)" };
  if (descripcion.length > 500) return { error: "La descripción no puede pasar de 500 caracteres" };
  if (!Number.isFinite(precio) || precio < 0 || precio > 100_000) return { error: "El precio no es válido" };
  if (!imagenValida(imagen)) return { error: "La imagen no es válida o pesa demasiado" };
  return { datos: { nombre, descripcion, precio: precio.toFixed(2), imagen, visible: b.visible !== false } };
}

const COLUMNAS_POSTRE = "id, nombre, descripcion, precio, imagen, visible";

r.get("/postres", async (_req, res) => {
  const { rows } = await query(`SELECT ${COLUMNAS_POSTRE} FROM postres WHERE visible ORDER BY creado_en`);
  res.json(rows);
});

r.get("/admin/postres", requireAdmin, async (_req, res) => {
  const { rows } = await query(`SELECT ${COLUMNAS_POSTRE} FROM postres ORDER BY creado_en`);
  res.json(rows);
});

r.post("/postres", requireAdmin, async (req, res) => {
  const { datos, error: mensaje } = leerPostre(req.body);
  if (mensaje) return error(res, 400, mensaje);
  const { rows } = await query(
    `INSERT INTO postres (nombre, descripcion, precio, imagen, visible) VALUES ($1,$2,$3,$4,$5)
     RETURNING ${COLUMNAS_POSTRE}`,
    [datos.nombre, datos.descripcion, datos.precio, datos.imagen, datos.visible]
  );
  res.status(201).json(rows[0]);
});

r.put("/postres/:id", requireAdmin, async (req, res) => {
  if (!UUID.test(req.params.id)) return error(res, 400, "Id inválido");
  const { datos, error: mensaje } = leerPostre(req.body);
  if (mensaje) return error(res, 400, mensaje);
  const { rows } = await query(
    `UPDATE postres SET nombre=$2, descripcion=$3, precio=$4, imagen=$5, visible=$6 WHERE id=$1
     RETURNING ${COLUMNAS_POSTRE}`,
    [req.params.id, datos.nombre, datos.descripcion, datos.precio, datos.imagen, datos.visible]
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
r.post("/pedidos", limitarPedidos, requireAuth, async (req, res) => {
  const nombre = texto(req.body.nombre, 80) || req.usuario.nombre;
  const telefono = texto(req.body.telefono, 20) || req.usuario.telefono || "";
  const punto = texto(req.body.punto_entrega, 200);
  const notas = typeof req.body.notas === "string" ? req.body.notas.trim().slice(0, 300) : "";
  const fecha = req.body.fecha_entrega;
  const entrada = Array.isArray(req.body.items) ? req.body.items : [];

  if (!TELEFONO.test(telefono)) return error(res, 400, "El teléfono no es válido");
  if (!punto) return error(res, 400, "Indica el punto de entrega (máximo 200 caracteres)");
  if (!fechaValida(fecha)) return error(res, 400, "La fecha de entrega no es válida");
  if (entrada.length < 1 || entrada.length > 50) return error(res, 400, "El pedido debe tener entre 1 y 50 postres");

  // Junta cantidades si el mismo postre viene repetido (los ids se normalizan a minúsculas, como los devuelve PostgreSQL)
  const cantidades = new Map();
  for (const it of entrada) {
    const id = typeof it?.postre_id === "string" ? it.postre_id.toLowerCase() : "";
    const cant = it?.cantidad;
    if (!UUID.test(id) || !Number.isInteger(cant) || cant < 1) return error(res, 400, "Alguno de los postres no es válido");
    cantidades.set(id, (cantidades.get(id) || 0) + cant);
  }
  for (const cant of cantidades.values()) {
    if (cant > 50) return error(res, 400, "El máximo es 50 piezas de cada postre");
  }

  const cliente = await pool.connect();
  const abortar = async (estado, mensaje) => {
    await cliente.query("ROLLBACK");
    return error(res, estado, mensaje);
  };
  try {
    await cliente.query("BEGIN");

    const { rows: rango } = await cliente.query(
      "SELECT $1::date >= CURRENT_DATE + 2 AS desde, $1::date <= CURRENT_DATE + 365 AS hasta",
      [fecha]
    );
    if (!rango[0].desde) return await abortar(400, "La fecha de entrega debe ser al menos 2 días después de hoy");
    if (!rango[0].hasta) return await abortar(400, "La fecha de entrega no puede ser a más de un año");

    const { rows: pendientes } = await cliente.query(
      "SELECT count(*)::int AS n FROM pedidos WHERE usuario_id = $1 AND estado = 'pendiente_pago'",
      [req.usuario.id]
    );
    if (pendientes[0].n >= 10) {
      return await abortar(429, "Tienes muchos pedidos pendientes de pago. Paga o cancela alguno antes de reservar otro.");
    }

    const { rows: postres } = await cliente.query(
      "SELECT id, nombre, precio FROM postres WHERE visible AND id = ANY($1::uuid[])",
      [[...cantidades.keys()]]
    );
    if (postres.length !== cantidades.size) return await abortar(400, "Alguno de los postres ya no está disponible");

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

// Solo para cuentas verificadas con Google: el ingreso por formulario no comprueba el correo,
// así que cualquiera que conozca un correo podría ver ahí los datos de otra persona.
r.get("/pedidos/mios", requireAuth, async (req, res) => {
  if (!req.usuario.verificado) return error(res, 403, "Disponible solo con una cuenta de Google");
  const { rows } = await query(`${SELECT_PEDIDOS} WHERE p.usuario_id = $1 ORDER BY p.creado_en DESC LIMIT 100`, [req.usuario.id]);
  res.json(rows);
});

// Más recientes primero. Paginación opcional: ?limite=200&desde=0 (máximo 500 por página)
r.get("/pedidos", requireAdmin, async (req, res) => {
  const limite = Math.min(Math.max(parseInt(req.query.limite, 10) || 200, 1), 500);
  const desde = Math.max(parseInt(req.query.desde, 10) || 0, 0);
  const { rows } = await query(`${SELECT_PEDIDOS} ORDER BY p.creado_en DESC LIMIT $1 OFFSET $2`, [limite, desde]);
  res.json(rows);
});

r.patch("/pedidos/:id", requireAdmin, async (req, res) => {
  const { estado, fecha_entrega, punto_entrega } = req.body;
  if (!UUID.test(req.params.id)) return error(res, 400, "Id inválido");
  if (estado === undefined && fecha_entrega === undefined && punto_entrega === undefined) {
    return error(res, 400, "No hay nada que actualizar");
  }
  if (estado !== undefined && !ESTADOS.includes(estado)) return error(res, 400, "Estado inválido");
  if (fecha_entrega !== undefined && !fechaValida(fecha_entrega)) return error(res, 400, "Fecha inválida");
  const punto = punto_entrega === undefined ? null : texto(punto_entrega, 200);
  if (punto_entrega !== undefined && !punto) return error(res, 400, "El punto de entrega no puede estar vacío");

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
