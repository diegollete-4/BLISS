# Bliss Desserts · backend

PostgreSQL + API en Node.js (Express) + Docker.

## Arrancar
```bash
cp .env.example .env      # y llena los valores (JWT_SECRET, GOOGLE_CLIENT_ID, ADMIN_EMAILS…)
docker compose up -d --build
curl http://localhost:3000/salud          # → {"ok":true}
curl http://localhost:3000/api/postres
```

## Reiniciar la base desde cero (borra TODOS los datos)
```bash
docker compose down -v && docker compose up -d --build
```
`db/init.sql` solo se ejecuta cuando el volumen está vacío. Para cambios posteriores al esquema usa migraciones
(por ejemplo con `node-pg-migrate`) en lugar de editar `init.sql`.

## Endpoints (`/api`)
| Método | Ruta | Quién |
|---|---|---|
| POST | `/auth/registro` `{nombre, correo, telefono}` | público |
| POST | `/auth/google` `{credential}` | público |
| GET | `/yo` | sesión |
| GET | `/postres` (solo visibles) · `/temporada` | público |
| GET | `/admin/postres` (incluye ocultos) | admin |
| POST · PUT `/:id` · DELETE `/:id` | `/postres` | admin |
| PUT | `/temporada` `{temporada}` | admin |
| POST | `/pedidos` `{fecha_entrega, punto_entrega, notas, telefono?, items:[{postre_id, cantidad}]}` | sesión |
| GET | `/pedidos/mios` | sesión |
| GET · PATCH `/:id` · DELETE `/:id` | `/pedidos` | admin |

Las rutas protegidas piden `Authorization: Bearer <token>` (el token lo devuelven `/auth/registro` y `/auth/google`).
Estados de pedido: `pendiente_pago`, `pagado`, `en_preparacion`, `listo_para_entrega`, `entregado`, `cancelado`.
