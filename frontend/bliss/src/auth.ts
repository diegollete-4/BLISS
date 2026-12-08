import { createContext, useContext } from "react";
import type { RespuestaAuth, Usuario } from "./api";

export interface AuthValor {
  usuario: Usuario | null;
  cargando: boolean; // true mientras se valida una sesión guardada
  registrar: (d: { nombre: string; correo: string; telefono: string }) => Promise<Usuario>;
  entrarConGoogle: (credential: string) => Promise<Usuario>;
  salir: () => void;
}
export type { RespuestaAuth };

export const Contexto = createContext<AuthValor | null>(null);

export function useAuth(): AuthValor {
  const v = useContext(Contexto);
  if (!v) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return v;
}
