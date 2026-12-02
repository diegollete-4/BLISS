import pg from "pg";

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const query = (texto, params) => pool.query(texto, params);
