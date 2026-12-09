import pg from "pg";

// En Docker se usan PGHOST, PGUSER, PGPASSWORD y PGDATABASE (así la contraseña puede llevar cualquier símbolo).
// Fuera de Docker también funciona una DATABASE_URL.
export const pool = new pg.Pool({
  max: 10,
  ...(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {}),
});

// Sin este manejador, una conexión inactiva que se cae (por ejemplo al reiniciar la base) tumba todo el servidor
pool.on("error", (e) => console.error("Error en una conexión inactiva de PostgreSQL:", e.message));

export const query = (texto, params) => pool.query(texto, params);
