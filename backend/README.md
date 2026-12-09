# Bliss Desserts · backend

PostgreSQL + API en Node.js (Express) + Docker.

## Arrancar
```bash
./scripts/crear-env.sh              # crea .env con contraseñas aleatorias (o: cp .env.example .env y llénalo)
# abre .env y escribe ADMIN_EMAILS (tu correo de Google) y, cuando lo tengas, GOOGLE_CLIENT_ID
docker compose up -d --build
curl http://localhost:3000/salud                    # → {"ok":true}
curl http://localhost:3000/api/postres              # → los 2 postres de ejemplo
docker compose logs -f api                          # ver la bitácora de la API
```
El `.env` es un archivo de líneas `CLAVE=valor`, sin explicaciones ni espacios alrededor del `=`.

## Probar sin Google
`GOOGLE_CLIENT_ID` puede estar vacío: todo funciona menos el botón de Google (responde 503). Puedes registrarte con el formulario:
```bash
curl -X POST http://localhost:3000/api/auth/registro -H "Content-Type: application/json" \
  -d '{"nombre":"Ana","correo":"ana@ejemplo.com","telefono":"6671234567"}'
```
El panel de administración solo se abre con Google (correos de `ADMIN_EMAILS`).

## Pruebas automáticas
```bash
cd api && npm install && npm test
```

## Base de datos
- `db/init.sql` solo se ejecuta cuando el volumen está vacío. Para empezar de cero (borra TODOS los datos):
  `docker compose down -v && docker compose up -d --build`
- **Si ya habías arrancado con una versión anterior** y no quieres perder datos, agrega la columna nueva:
  ```bash
  docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS sesion integer NOT NULL DEFAULT 0;"'
  ```
- Respaldo: `docker compose exec db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > respaldo.sql`
- Para cambios futuros del esquema usa migraciones (por ejemplo `node-pg-migrate`) en lugar de editar `init.sql`.

## Endpoints (`/api`)
| Método | Ruta | Quién |
|---|---|---|
| POST | `/auth/registro` `{nombre, correo, telefono}` | público (con límite de intentos) |
| POST | `/auth/google` `{credential}` | público (con límite de intentos) |
| GET | `/yo` | sesión |
| GET | `/postres` (solo visibles) · `/temporada` | público |
| GET | `/admin/postres` (incluye ocultos) | admin |
| POST · PUT `/:id` · DELETE `/:id` | `/postres` | admin |
| PUT | `/temporada` `{temporada}` | admin |
| POST | `/pedidos` `{fecha_entrega, punto_entrega, notas, telefono?, items:[{postre_id, cantidad}]}` | sesión |
| GET | `/pedidos/mios` | sesión con Google |
| GET `?limite=&desde=` · PATCH `/:id` · DELETE `/:id` | `/pedidos` | admin |

Las rutas protegidas piden `Authorization: Bearer <token>` (el token lo devuelven `/auth/registro` y `/auth/google`).
Estados de pedido: `pendiente_pago`, `pagado`, `en_preparacion`, `listo_para_entrega`, `entregado`, `cancelado`.

## Seguridad: lo que conviene saber
- El ingreso por formulario **no verifica el correo**: sirve para tomar datos de contacto. Por eso los correos de `ADMIN_EMAILS`
  no pueden usarlo, y el historial de pedidos (`/pedidos/mios`) exige cuenta de Google.
- Para producción: pon la API detrás de HTTPS (nginx, Caddy, Cloudflare…), define `TRUST_PROXY`, restringe `CORS_ORIGIN` a tu dominio
  y no publiques el puerto 5432.
- La API se conecta como el usuario dueño de la base. Más adelante conviene crear un rol con permisos solo de lectura/escritura de tablas.
