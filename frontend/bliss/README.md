# Bliss Desserts · frontend

React + TypeScript + Vite. Se conecta con la API de `bliss-backend`.

## Arrancar
```bash
cp .env.example .env     # llena VITE_API_URL y VITE_GOOGLE_CLIENT_ID
npm install
npm run dev              # http://localhost:5173
```

## Rutas (con "#", no necesitan configurar el servidor)
| Ruta | Pantalla |
|---|---|
| `#/` | Tienda: el catálogo es público; para reservar se pide iniciar sesión |
| `#/login` | Inicio de sesión (al entrar regresa a la tienda con el pedido abierto) |
| `#/admin` | Panel de administración (solo correos de `ADMIN_EMAILS`) |

## Estructura
- `src/api.ts` tipos y llamadas a la API · `src/auth.ts` + `src/AuthProvider.tsx` sesión
- `src/Login.tsx`, `src/Catalogo.tsx` pantallas · `src/App.tsx` decide qué pantalla mostrar

## Comprobar antes de subir cambios
```bash
npm run lint && npm run build
```
