import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { api, guardarToken, obtenerToken } from "./api";
import type { RespuestaAuth, Usuario } from "./api";
import { Contexto } from "./auth";
import type { AuthValor } from "./auth";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState<boolean>(() => obtenerToken() !== null);

  // Al abrir la página, si hay un token guardado, se valida con el servidor
  useEffect(() => {
    if (!obtenerToken()) return;
    api
      .yo()
      .then(setUsuario)
      .catch(() => guardarToken(null))
      .finally(() => setCargando(false));
  }, []);

  const iniciar = useCallback((r: RespuestaAuth): Usuario => {
    guardarToken(r.token);
    setUsuario(r.usuario);
    return r.usuario;
  }, []);

  const registrar = useCallback(
    async (d: { nombre: string; correo: string; telefono: string }) => iniciar(await api.registro(d)),
    [iniciar]
  );
  const entrarConGoogle = useCallback(async (credential: string) => iniciar(await api.google(credential)), [iniciar]);
  const salir = useCallback(() => {
    guardarToken(null);
    setUsuario(null);
  }, []);

  const valor = useMemo<AuthValor>(
    () => ({ usuario, cargando, registrar, entrarConGoogle, salir }),
    [usuario, cargando, registrar, entrarConGoogle, salir]
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
