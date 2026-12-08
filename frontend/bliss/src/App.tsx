import { useSyncExternalStore } from "react";
import Login from "./Login";
import Catalogo from "./Catalogo";
import { AuthProvider } from "./AuthProvider";
import { useAuth } from "./auth";

// Rutas con "#" para que funcionen sin configurar el servidor:
//   "#/"       tienda (pública)
//   "#/login"  inicio de sesión
//   "#/admin"  panel de administración (pide sesión de administrador)
type Ruta = "tienda" | "login" | "admin";

const suscribir = (aviso: () => void) => {
  window.addEventListener("hashchange", aviso);
  return () => window.removeEventListener("hashchange", aviso);
};
const leerHash = () => window.location.hash;
const aRuta = (hash: string): Ruta => (hash === "#/login" ? "login" : hash === "#/admin" ? "admin" : "tienda");
const irATienda = () => {
  window.location.hash = "#/";
};

function Pantallas() {
  const ruta = aRuta(useSyncExternalStore(suscribir, leerHash));
  const { usuario, cargando } = useAuth();

  if (cargando) return <p className="app-cargando">Cargando…</p>;

  // Ver el catálogo no requiere sesión; solo reservar y el panel de administración.
  // Desde "#/login" se vuelve a la tienda al entrar; desde "#/admin" se queda en el panel.
  if (!usuario && ruta !== "tienda") return <Login onListo={ruta === "login" ? irATienda : undefined} />;

  return <Catalogo admin={ruta === "admin"} />;
}

export default function App() {
  return (
    <AuthProvider>
      <Pantallas />
    </AuthProvider>
  );
}
