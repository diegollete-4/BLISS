#!/bin/sh
# Crea el archivo .env con contraseñas y secretos aleatorios. Uso: ./scripts/crear-env.sh
set -e
cd "$(dirname "$0")/.."

if [ -f .env ]; then
  echo "Ya existe un .env; no lo toqué. Bórralo si quieres generar uno nuevo."
  exit 0
fi

cat > .env <<ENV
POSTGRES_USER=bliss
POSTGRES_PASSWORD=$(openssl rand -hex 16)
POSTGRES_DB=bliss_desserts
JWT_SECRET=$(openssl rand -hex 32)
GOOGLE_CLIENT_ID=
ADMIN_EMAILS=
CORS_ORIGIN=http://localhost:5173
TZ=America/Mexico_City
TRUST_PROXY=
ENV
chmod 600 .env
echo ".env creado con contraseñas aleatorias."
echo "Falta llenar a mano: ADMIN_EMAILS (tu correo de Google) y GOOGLE_CLIENT_ID."
