-- Bliss Desserts · esquema inicial (PostgreSQL 16)
-- Se ejecuta una sola vez, cuando se crea el volumen de datos.

CREATE TYPE estado_pedido AS ENUM (
  'pendiente_pago', 'pagado', 'en_preparacion', 'listo_para_entrega', 'entregado', 'cancelado'
);

-- Mantiene "actualizado_en" al día automáticamente
CREATE FUNCTION set_actualizado_en() RETURNS trigger AS $$
BEGIN
  NEW.actualizado_en = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------- Usuarios (datos del login) ----------
CREATE TABLE usuarios (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre         text NOT NULL CHECK (length(nombre) BETWEEN 1 AND 80),
  correo         text NOT NULL UNIQUE CHECK (correo = lower(correo)),
  telefono       text CHECK (telefono ~ '^[0-9+() -]{7,20}$'),   -- null si entró con Google y aún no lo da
  google_id      text UNIQUE,                                     -- null si se registró con el formulario
  rol            text NOT NULL DEFAULT 'cliente' CHECK (rol IN ('cliente', 'admin')),
  sesion         integer NOT NULL DEFAULT 0,                      -- sube cuando hay que invalidar los tokens anteriores
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

-- ---------- Postres (sin stock: solo visible / oculto) ----------
CREATE TABLE postres (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre         text NOT NULL CHECK (length(nombre) BETWEEN 1 AND 120),
  descripcion    text NOT NULL DEFAULT '' CHECK (length(descripcion) <= 500),
  precio         numeric(10,2) NOT NULL CHECK (precio >= 0),
  imagen         text NOT NULL DEFAULT '',      -- URL o data URL (imagen reducida)
  visible        boolean NOT NULL DEFAULT true, -- "disponible por ahora"
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

-- ---------- Ajustes simples (p. ej. el postre de temporada del banner) ----------
CREATE TABLE config (
  clave text PRIMARY KEY,
  valor text NOT NULL DEFAULT ''
);

-- ---------- Pedidos / reservaciones ----------
CREATE TABLE pedidos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id     uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  nombre_cliente text NOT NULL,
  telefono       text NOT NULL,
  fecha_entrega  date NOT NULL,
  punto_entrega  text NOT NULL,
  notas          text NOT NULL DEFAULT '',
  estado         estado_pedido NOT NULL DEFAULT 'pendiente_pago',
  total          numeric(10,2) NOT NULL CHECK (total >= 0),
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

-- Cada renglón guarda una "foto" del nombre y precio al momento de pedir,
-- así el historial no cambia si luego editas o borras un postre.
CREATE TABLE pedido_items (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pedido_id       uuid NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  postre_id       uuid REFERENCES postres(id) ON DELETE SET NULL,
  nombre          text NOT NULL,
  precio_unitario numeric(10,2) NOT NULL CHECK (precio_unitario >= 0),
  cantidad        integer NOT NULL CHECK (cantidad BETWEEN 1 AND 50)
);

CREATE INDEX idx_pedidos_estado_fecha ON pedidos (estado, fecha_entrega);
CREATE INDEX idx_pedidos_usuario      ON pedidos (usuario_id);
CREATE INDEX idx_items_pedido         ON pedido_items (pedido_id);

CREATE TRIGGER t_usuarios_upd BEFORE UPDATE ON usuarios FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();
CREATE TRIGGER t_postres_upd  BEFORE UPDATE ON postres  FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();
CREATE TRIGGER t_pedidos_upd  BEFORE UPDATE ON pedidos  FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();

-- ---------- Datos de ejemplo ----------
INSERT INTO config (clave, valor) VALUES ('temporada', 'Buñuelos');

INSERT INTO postres (nombre, descripcion, precio) VALUES
  ('BUÑUELOS: 6 piezas',  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Maecenas massa lorem, efficitur vel efficitur sit amet, rutrum ut nibh.', 60),
  ('BUÑUELOS: 12 piezas', 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Maecenas massa lorem, efficitur vel efficitur sit amet, rutrum ut nibh.', 105);
