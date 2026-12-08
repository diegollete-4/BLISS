import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import "./Login.css";
import { mensajeError } from "./api";
import { useAuth } from "./auth";

import fresa from "./assets/fondo/fresa-bliss.webp";

/* =====================  Google Identity Services  ===================== */
const GOOGLE_CLIENT_ID: string | undefined = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: { client_id: string; callback: (r: { credential: string }) => void }) => void;
          renderButton: (el: HTMLElement, opciones: Record<string, unknown>) => void;
        };
      };
    };
  }
}

function cargarGoogle(): Promise<void> {
  return new Promise((resolver, rechazar) => {
    if (window.google) return resolver();
    const existente = document.querySelector<HTMLScriptElement>(`script[src="${GOOGLE_SCRIPT}"]`);
    const script = existente ?? document.createElement("script");
    script.addEventListener("load", () => resolver());
    script.addEventListener("error", () => rechazar(new Error("No se pudo cargar Google")));
    if (!existente) {
      script.src = GOOGLE_SCRIPT;
      script.async = true;
      document.head.appendChild(script);
    }
  });
}

/* =====================  Campos y decoración  ===================== */
interface Campo {
  name: "nombre" | "correo" | "telefono";
  label: string;
  type: string;
  auto: string;
}

const CAMPOS: Campo[] = [
  { name: "nombre", label: "¿Cuál es tu nombre?", type: "text", auto: "name" },
  { name: "correo", label: "Correo electrónico:", type: "email", auto: "email" },
  { name: "telefono", label: "Número telefónico:", type: "tel", auto: "tel" },
];

// Estrellas del fondo de la tarjeta (x, y en px desde la esquina de la tarjeta; s = tamaño; r = giro)
const ESTRELLAS = [
  { x: 81, y: 34, s: 80, r: -12 },
  { x: 330, y: 29, s: 80, r: 8 },
  { x: 532, y: 64, s: 76, r: 14 },
  { x: -10, y: 164, s: 80, r: -20 },
  { x: 430, y: 177, s: 80, r: 6 },
  { x: 288, y: 599, s: 80, r: -4 },
  { x: 93, y: 664, s: 80, r: 10 },
  { x: 350, y: 744, s: 80, r: -10 },
];

interface LoginProps {
  /** Opcional: se llama al iniciar sesión con éxito */
  onListo?: () => void;
}

export default function Login({ onListo }: LoginProps) {
  const { registrar, entrarConGoogle } = useAuth();
  const [datos, setDatos] = useState<Record<Campo["name"], string>>({ nombre: "", correo: "", telefono: "" });
  const [error, setError] = useState<string>("");
  const [enviando, setEnviando] = useState<boolean>(false);

  const botonVisible = useRef<HTMLDivElement>(null);
  const botonGoogle = useRef<HTMLDivElement>(null);

  // Siempre se usa la versión más reciente de onListo sin reiniciar el botón de Google
  const alListo = useRef<(() => void) | undefined>(onListo);
  useEffect(() => {
    alListo.current = onListo;
  }, [onListo]);

  // El botón real de Google (invisible) se estira para cubrir exactamente tu botón del diseño
  useEffect(() => {
    const visible = botonVisible.current;
    const real = botonGoogle.current;
    if (!visible || !real) return;
    const ajustar = () => {
      real.style.transform = `scale(${visible.offsetWidth / 400}, ${visible.offsetHeight / 40})`;
    };
    ajustar();
    const observador = new ResizeObserver(ajustar);
    observador.observe(visible);
    return () => observador.disconnect();
  }, []);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let activo = true;
    cargarGoogle()
      .then(() => {
        if (!activo || !window.google || !botonGoogle.current) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: ({ credential }) => {
            setError("");
            entrarConGoogle(credential).then(
              () => alListo.current?.(),
              (e: unknown) => setError(mensajeError(e))
            );
          },
        });
        window.google.accounts.id.renderButton(botonGoogle.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "signin_with",
          width: 400,
        });
      })
      .catch((e: unknown) => setError(mensajeError(e)));
    return () => {
      activo = false;
    };
  }, [entrarConGoogle]);

  const cambiar = (e: ChangeEvent<HTMLInputElement>) => setDatos({ ...datos, [e.target.name]: e.target.value });

  const enviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setEnviando(true);
    try {
      await registrar(datos);
      alListo.current?.();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="login">
      <div className="login__stage">
        {/* Fresa izquierda y derecha (la derecha es la misma imagen volteada) */}
        <img src={fresa} alt="" aria-hidden="true" className="login__fresa login__fresa--izq" />
        <img src={fresa} alt="" aria-hidden="true" className="login__fresa login__fresa--der" />

        <form className="login__card" onSubmit={enviar}>
          {ESTRELLAS.map((e, i) => (
            <i
              key={i}
              className="login__estrella"
              style={{
                left: e.x,
                top: e.y,
                width: e.s,
                height: e.s,
                transform: `translate(-50%, -50%) rotate(${e.r}deg)`,
              }}
            />
          ))}

          <h1 className="login__titulo">BLISS DESSERTS</h1>
          <span className="login__by">By Vale!</span>

          <div className="login__campos">
            {CAMPOS.map((c) => (
              <label key={c.name} className="login__campo">
                <span>{c.label}</span>
                <input
                  name={c.name}
                  type={c.type}
                  autoComplete={c.auto}
                  value={datos[c.name]}
                  onChange={cambiar}
                  disabled={enviando}
                  required
                />
              </label>
            ))}
          </div>

          {error && (
            <p className="login__error" role="alert">
              {error}
            </p>
          )}

          {/* Tu botón del diseño; encima va el botón oficial de Google, invisible, que recibe el clic */}
          <div
            className="login__google"
            ref={botonVisible}
            onClick={() => {
              if (!GOOGLE_CLIENT_ID) setError("Falta configurar VITE_GOOGLE_CLIENT_ID");
            }}
          >
            <b className="login__g" aria-hidden="true">G</b>
            <span>Acceder con Google</span>
            <div className="login__google-real" ref={botonGoogle} />
          </div>

          {/* Permite enviar el formulario con Enter sin mostrar un botón que no está en el diseño */}
          <button type="submit" className="login__oculto" tabIndex={-1} aria-hidden="true" />
        </form>
      </div>
    </div>
  );
}
