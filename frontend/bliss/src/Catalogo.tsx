import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import "./Catalogo.css";
import { api, ESTADOS, ErrorApi, mensajeError } from "./api";
import type { CambiosPedido, DatosNuevoPedido, DatosPostre, EstadoPedido, Pedido, Postre, Usuario } from "./api";
import { useAuth } from "./auth";

/* =====================  Tipos  ===================== */
type FormProducto = Omit<Postre, "id" | "precio"> & { id: string | null; precio: number | string };
type CarritoMap = Record<string, number>;
type Pestana = "productos" | "pedidos" | "temporada";
type Carga = "cargando" | "listo" | "error";

interface Rutas {
  inicio: string;
  catalogo: string;
  contacto: string;
  login: string;
}

/* =====================  Configuración  ===================== */
const CLAVE_CARRITO = "bliss_carrito";
const CLAVE_VOLVER = "bliss_abrir_pedido"; // recuerda reabrir el pedido al volver del login
const WHATSAPP = "520000000000"; // ← cambia por tu número (con lada de país)
const RUTAS_POR_DEFECTO: Rutas = {
  inicio: "#/",
  catalogo: "#/",
  contacto: `https://wa.me/${WHATSAPP}`, // todavía no existe una página de contacto: abre WhatsApp
  login: "#/login",
};
const externo = (href: string) => (/^https?:/.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {});
const VACIO: FormProducto = { id: null, nombre: "", descripcion: "", precio: "", imagen: "", visible: true };

/* =====================  Utilidades  ===================== */
// Hoy + 2 días en hora local (toISOString usa UTC y por la tarde/noche daría un día de más)
function fechaMinima(): string {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}
const dinero = (n: number | string): string =>
  "$" + Number(n).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function leerCarrito(): CarritoMap {
  try {
    const v = localStorage.getItem(CLAVE_CARRITO);
    return v ? (JSON.parse(v) as CarritoMap) : {};
  } catch {
    return {};
  }
}
function guardarCarrito(c: CarritoMap): void {
  try {
    localStorage.setItem(CLAVE_CARRITO, JSON.stringify(c));
  } catch {
    /* sin almacenamiento: el pedido se conserva solo mientras la página siga abierta */
  }
}

function marcarVolver(): void {
  try {
    sessionStorage.setItem(CLAVE_VOLVER, "1");
  } catch {
    /* sin almacenamiento: el pedido se conserva, pero hay que abrirlo a mano */
  }
}
function debeReabrir(): boolean {
  try {
    return sessionStorage.getItem(CLAVE_VOLVER) !== null;
  } catch {
    return false;
  }
}
function quitarMarca(): void {
  try {
    sessionStorage.removeItem(CLAVE_VOLVER);
  } catch {
    /* nada que quitar */
  }
}

function reducirImagen(file: File, cb: (dataUrl: string) => void): void {
  const fr = new FileReader();
  fr.onload = () => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 500 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = img.width * s;
      c.height = img.height * s;
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      cb(c.toDataURL("image/jpeg", 0.75));
    };
    img.src = fr.result as string;
  };
  fr.readAsDataURL(file);
}

/* =====================  Íconos  ===================== */
const Estrella = ({ size = 30 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path
      fill="currentColor"
      d="M12 1.5l3.1 7.1 7.7.7-5.8 5.1 1.7 7.5L12 17.9 5.3 21.9 7 14.4 1.2 9.3l7.7-.7z"
    />
  </svg>
);

const IconoCarrito = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <path
      fill="currentColor"
      d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM1 2v2h2l3.6 7.6-1.4 2.4c-.1.3-.2.6-.2 1 0 1.1.9 2 2 2h12v-2H7.4a.25.25 0 0 1-.2-.4l.9-1.6h7.5c.8 0 1.4-.4 1.7-1l3.6-6.5A1 1 0 0 0 20 4H5.2l-.9-2H1zm16 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"
    />
  </svg>
);

/* =====================  Navegación y banner  ===================== */
interface NavProps {
  rutas: Rutas;
  cantidad: number;
  onCarrito: () => void;
}

function Nav({ rutas, cantidad, onCarrito }: NavProps) {
  return (
    <header className="t-seccion t-nav">
      <div className="t-nav__barra">
        <a className="t-nav__circulo t-nav__logo" href={rutas.inicio} aria-label="Inicio">
          <Estrella size={26} />
        </a>
        <a className="t-nav__pill" href={rutas.inicio}>INICIO</a>
        <a className="t-nav__pill" href={rutas.catalogo}>CATALOGO</a>
        <a className="t-nav__pill" href={rutas.contacto} {...externo(rutas.contacto)}>CONTACTO</a>
        <button className="t-nav__circulo t-nav__carrito" onClick={onCarrito} aria-label="Ver mi pedido">
          <IconoCarrito />
          {cantidad > 0 && <span className="t-nav__badge">{cantidad}</span>}
        </button>
      </div>
    </header>
  );
}

function Banner({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <section className="t-seccion t-banner">
      <span className="t-banner__label">{titulo}</span>
      <span className="t-banner__nombre">{texto}</span>
      <span className="t-banner__estrellas" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <Estrella key={i} />
        ))}
      </span>
    </section>
  );
}

function Mensaje({ children }: { children: ReactNode }) {
  return (
    <section className="t-seccion t-fila">
      <div className="t-panel t-mensaje">{children}</div>
    </section>
  );
}

/* =====================  Tienda (lo que ve el cliente)  ===================== */
function TarjetaPostre({ p, onAnadir }: { p: Postre; onAnadir: () => void }) {
  return (
    <section className="t-seccion t-fila">
      <article className="t-card">
        <div className="t-card__img">{p.imagen && <img src={p.imagen} alt={p.nombre} />}</div>
        <div className="t-card__col">
          <h2 className="t-card__titulo">{p.nombre}</h2>
          <div className="t-card__caja">
            <p className="t-card__desc">{p.descripcion}</p>
            <div className="t-card__compra">
              <span className="t-card__precio">{dinero(p.precio)}</span>
              <button className="t-btn" onClick={onAnadir}>AÑADIR</button>
            </div>
          </div>
        </div>
      </article>
    </section>
  );
}

interface ModalPedidoProps {
  productos: Postre[];
  carrito: CarritoMap;
  setCarrito: (c: CarritoMap) => void;
  usuario: Usuario | null;
  rutaLogin: string;
  onCrear: (d: DatosNuevoPedido) => Promise<Pedido>;
  onCerrar: () => void;
}

function ModalPedido({ productos, carrito, setCarrito, usuario, rutaLogin, onCrear, onCerrar }: ModalPedidoProps) {
  const { salir } = useAuth();
  const [form, setForm] = useState({
    nombre: usuario?.nombre ?? "",
    telefono: usuario?.telefono ?? "",
    fecha: "",
    punto: "",
    notas: "",
  });
  const [listo, setListo] = useState<{ total: number; nombre: string } | null>(null);
  const [error, setError] = useState<string>("");
  const [enviando, setEnviando] = useState<boolean>(false);

  const items = Object.entries(carrito).flatMap(([id, cantidad]) => {
    const p = productos.find((x) => x.id === id);
    return p ? [{ id, nombre: p.nombre, precio: p.precio, cantidad }] : [];
  });
  const total = items.reduce((a, i) => a + i.precio * i.cantidad, 0);
  const [minimo] = useState<string>(fechaMinima);

  const cambiar = (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [e.target.name]: e.target.value });

  const mover = (id: string, d: number) => {
    const n = (carrito[id] || 0) + d;
    const c = { ...carrito };
    if (n <= 0) delete c[id];
    else c[id] = n;
    setCarrito(c);
  };

  const enviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setEnviando(true);
    try {
      const pedido = await onCrear({
        nombre: form.nombre,
        telefono: form.telefono,
        fecha_entrega: form.fecha,
        punto_entrega: form.punto,
        notas: form.notas,
        items: items.map((i) => ({ postre_id: i.id, cantidad: i.cantidad })),
      });
      setListo({ total: pedido.total, nombre: pedido.nombre_cliente });
    } catch (err) {
      if (err instanceof ErrorApi && err.estado === 401) salir(); // la sesión expiró
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="t-modal" onClick={onCerrar}>
      <div className="t-modal__card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        {listo ? (
          <>
            <h2 className="t-modal__titulo">¡RESERVACIÓN RECIBIDA!</h2>
            <p className="t-modal__txt">
              Total a pagar: <b>{dinero(listo.total)}</b>. Realiza tu pago para confirmar. Tu pedido estará listo en 1 o 2
              días y nos comunicaremos contigo para entregarlo en un punto medio.
            </p>
            <div className="t-modal__acciones">
              <a
                className="t-btn"
                target="_blank"
                rel="noopener noreferrer"
                href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
                  `Hola, hice una reservación a nombre de ${listo.nombre} por ${dinero(listo.total)}. Quiero confirmar mi pago.`
                )}`}
              >
                ENVIAR COMPROBANTE
              </a>
              <button className="t-btn t-btn--claro" onClick={onCerrar}>CERRAR</button>
            </div>
          </>
        ) : (
          <>
            <h2 className="t-modal__titulo">MI PEDIDO</h2>
            {items.length === 0 ? (
              <>
                <p className="t-modal__txt">Aún no has añadido postres.</p>
                <div className="t-modal__acciones">
                  <button className="t-btn t-btn--claro" onClick={onCerrar}>CERRAR</button>
                </div>
              </>
            ) : (
              <form onSubmit={enviar}>
                <ul className="t-modal__lista">
                  {items.map((i) => (
                    <li key={i.id}>
                      <span>{i.nombre}</span>
                      <span className="t-modal__cant">
                        <button type="button" onClick={() => mover(i.id, -1)}>−</button>
                        {i.cantidad}
                        <button type="button" onClick={() => mover(i.id, 1)}>+</button>
                      </span>
                      <b>{dinero(i.precio * i.cantidad)}</b>
                    </li>
                  ))}
                  <li className="t-modal__total"><span>Total</span><b>{dinero(total)}</b></li>
                </ul>

                {!usuario ? (
                  <>
                    <p className="t-modal__txt">Para reservar necesitas iniciar sesión. Tu pedido se conserva.</p>
                    <div className="t-modal__acciones">
                      <a className="t-btn" href={rutaLogin} onClick={marcarVolver}>INICIAR SESIÓN</a>
                      <button className="t-btn t-btn--claro" type="button" onClick={onCerrar}>CERRAR</button>
                    </div>
                  </>
                ) : (
                  <>
                    <label className="t-campo"><span>Tu nombre</span><input name="nombre" required value={form.nombre} onChange={cambiar} /></label>
                    <label className="t-campo"><span>Teléfono / WhatsApp</span><input name="telefono" type="tel" required value={form.telefono} onChange={cambiar} /></label>
                    <div className="t-dos">
                      <label className="t-campo"><span>Fecha de entrega</span><input name="fecha" type="date" min={minimo} required value={form.fecha} onChange={cambiar} /></label>
                      <label className="t-campo"><span>Punto medio sugerido</span><input name="punto" required value={form.punto} onChange={cambiar} /></label>
                    </div>
                    <label className="t-campo"><span>Notas (opcional)</span><input name="notas" value={form.notas} onChange={cambiar} /></label>
                    <p className="t-modal__nota">
                      No hay envío a domicilio. Tu pedido se prepara en 1 o 2 días tras confirmar el pago y te contactamos para
                      entregarlo en un punto medio.
                    </p>
                    <p className="t-modal__nota">
                      Sesión: {usuario.correo} ·{" "}
                      <button type="button" className="t-link" onClick={salir}>Salir</button>
                    </p>
                    {error && <p className="t-aviso" role="alert">{error}</p>}
                    <div className="t-modal__acciones">
                      <button className="t-btn" type="submit" disabled={enviando}>{enviando ? "ENVIANDO…" : "RESERVAR"}</button>
                      <button className="t-btn t-btn--claro" type="button" onClick={onCerrar}>CERRAR</button>
                    </div>
                  </>
                )}
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* =====================  Administración (CRUD)  ===================== */
interface PedidoAdminProps {
  pedido: Pedido;
  onCambio: (c: CambiosPedido) => void;
  onEliminar: () => void;
}

function PedidoAdmin({ pedido: o, onCambio, onEliminar }: PedidoAdminProps) {
  const [punto, setPunto] = useState<string>(o.punto_entrega);
  return (
    <section className="t-seccion t-fila">
      <div className="t-panel">
        <h2 className="t-panel__titulo">{o.nombre_cliente} · {dinero(o.total)}</h2>
        <p className="t-modal__txt">
          Tel. {o.telefono} · Creado {new Date(o.creado_en).toLocaleString("es-MX")}
          {o.notas ? ` · Notas: ${o.notas}` : ""}
        </p>
        <ul className="t-modal__lista">
          {o.items.map((i) => (
            <li key={i.id}><span>{i.cantidad} × {i.nombre}</span><b>{dinero(i.precio * i.cantidad)}</b></li>
          ))}
        </ul>
        <div className="t-dos">
          <label className="t-campo">
            <span>Fecha de entrega</span>
            <input type="date" value={o.fecha_entrega} onChange={(e) => e.target.value && onCambio({ fecha_entrega: e.target.value })} />
          </label>
          <label className="t-campo">
            <span>Punto medio</span>
            <input
              value={punto}
              onChange={(e) => setPunto(e.target.value)}
              onBlur={() => punto.trim() && punto !== o.punto_entrega && onCambio({ punto_entrega: punto })}
            />
          </label>
        </div>
        <label className="t-campo">
          <span>Estado</span>
          <select value={o.estado} onChange={(e) => onCambio({ estado: e.target.value as EstadoPedido })}>
            {ESTADOS.map((s) => <option key={s.valor} value={s.valor}>{s.etiqueta}</option>)}
          </select>
        </label>
        <div className="t-modal__acciones">
          <a className="t-btn t-btn--sm" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${o.telefono.replace(/\D/g, "")}`}>CONTACTAR</a>
          <button className="t-btn t-btn--sm t-btn--claro" onClick={onEliminar}>ELIMINAR</button>
        </div>
      </div>
    </section>
  );
}

function Admin() {
  const { salir } = useAuth();
  const [tab, setTab] = useState<Pestana>("productos");
  const [productos, setProductos] = useState<Postre[]>([]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [temporada, setTemporada] = useState<string>("");
  const [form, setForm] = useState<FormProducto>(VACIO);
  const [aviso, setAviso] = useState<string>("");
  const [cargando, setCargando] = useState<boolean>(true);

  useEffect(() => {
    Promise.all([api.postresAdmin(), api.pedidos(), api.temporada()])
      .then(([ps, os, t]) => {
        setProductos(ps);
        setPedidos(os);
        setTemporada(t);
      })
      .catch((e: unknown) => setAviso(mensajeError(e)))
      .finally(() => setCargando(false));
  }, []);

  // Ejecuta una acción contra la API y muestra el error si algo falla
  const ejecutar = async (accion: () => Promise<void>) => {
    setAviso("");
    try {
      await accion();
    } catch (e) {
      setAviso(mensajeError(e));
    }
  };

  const cambiar = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
  };

  const subirFoto = (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    if (archivo) reducirImagen(archivo, (img) => setForm((f) => ({ ...f, imagen: img })));
  };

  const guardarProducto = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const datos: DatosPostre = {
      nombre: form.nombre,
      descripcion: form.descripcion,
      precio: parseFloat(String(form.precio)),
      imagen: form.imagen,
      visible: form.visible,
    };
    void ejecutar(async () => {
      if (form.id) {
        const p = await api.editarPostre(form.id, datos);
        setProductos((ps) => ps.map((x) => (x.id === p.id ? p : x)));
      } else {
        const p = await api.crearPostre(datos);
        setProductos((ps) => [...ps, p]);
      }
      setForm(VACIO);
    });
  };

  const eliminarProducto = (id: string) => {
    if (!window.confirm("¿Eliminar este postre?")) return;
    void ejecutar(async () => {
      await api.borrarPostre(id);
      setProductos((ps) => ps.filter((p) => p.id !== id));
    });
  };

  const cambiarPedido = (id: string, cambios: CambiosPedido) =>
    void ejecutar(async () => {
      const p = await api.actualizarPedido(id, cambios);
      setPedidos((os) => os.map((x) => (x.id === id ? p : x)));
    });

  const eliminarPedido = (id: string) => {
    if (!window.confirm("¿Eliminar este pedido?")) return;
    void ejecutar(async () => {
      await api.borrarPedido(id);
      setPedidos((os) => os.filter((o) => o.id !== id));
    });
  };

  const guardarTemporada = () =>
    void ejecutar(async () => {
      setTemporada(await api.guardarTemporada(temporada));
    });

  const tabs: [Pestana, string][] = [
    ["productos", "PRODUCTOS"],
    ["pedidos", `PEDIDOS (${pedidos.length})`],
    ["temporada", "TEMPORADA"],
  ];

  return (
    <>
      <section className="t-seccion t-banner t-banner--admin">
        <span className="t-banner__label">ADMINISTRACIÓN:</span>
        <span className="t-tabs">
          {tabs.map(([k, t]) => (
            <button key={k} className={`t-nav__pill ${tab === k ? "on" : ""}`} onClick={() => setTab(k)}>{t}</button>
          ))}
          <button className="t-nav__pill" onClick={salir}>SALIR</button>
        </span>
      </section>

      {aviso && <Mensaje><p className="t-aviso" role="alert">{aviso}</p></Mensaje>}
      {cargando && <Mensaje>Cargando…</Mensaje>}

      {!cargando && tab === "productos" && (
        <>
          <section className="t-seccion t-fila">
            <form className="t-panel" onSubmit={guardarProducto}>
              <h2 className="t-panel__titulo">{form.id ? "EDITAR POSTRE" : "NUEVO POSTRE"}</h2>
              <label className="t-campo"><span>Nombre</span><input name="nombre" required placeholder="BUÑUELOS: 6 piezas" value={form.nombre} onChange={cambiar} /></label>
              <label className="t-campo"><span>Descripción</span><input name="descripcion" required value={form.descripcion} onChange={cambiar} /></label>
              <div className="t-dos">
                <label className="t-campo"><span>Precio (MXN)</span><input name="precio" type="number" min="0" step="0.01" required value={form.precio} onChange={cambiar} /></label>
                <label className="t-campo"><span>Foto</span><input type="file" accept="image/*" onChange={subirFoto} /></label>
              </div>
              <label className="t-check"><input name="visible" type="checkbox" checked={form.visible} onChange={cambiar} /> Visible en la tienda</label>
              {form.imagen && <img className="t-panel__prev" src={form.imagen} alt="Vista previa" />}
              <div className="t-modal__acciones">
                <button className="t-btn" type="submit">{form.id ? "GUARDAR" : "AGREGAR"}</button>
                {form.id && <button className="t-btn t-btn--claro" type="button" onClick={() => setForm(VACIO)}>CANCELAR</button>}
              </div>
            </form>
          </section>
          {productos.map((p) => (
            <section className="t-seccion t-fila" key={p.id}>
              <div className="t-panel t-item">
                <div className="t-item__img">{p.imagen && <img src={p.imagen} alt="" />}</div>
                <div className="t-item__info">
                  <b>{p.nombre}</b>
                  <span>{dinero(p.precio)} · {p.visible ? "Visible" : "Oculto"}</span>
                </div>
                <div className="t-item__acciones">
                  <button className="t-btn t-btn--sm" onClick={() => { setForm(p); window.scrollTo(0, 0); }}>EDITAR</button>
                  <button className="t-btn t-btn--sm t-btn--claro" onClick={() => eliminarProducto(p.id)}>ELIMINAR</button>
                </div>
              </div>
            </section>
          ))}
        </>
      )}

      {!cargando && tab === "pedidos" &&
        (pedidos.length === 0 ? (
          <Mensaje>Aún no hay pedidos.</Mensaje>
        ) : (
          pedidos.map((o) => (
            <PedidoAdmin
              key={`${o.id}-${o.estado}-${o.fecha_entrega}`}
              pedido={o}
              onCambio={(c) => cambiarPedido(o.id, c)}
              onEliminar={() => eliminarPedido(o.id)}
            />
          ))
        ))}

      {!cargando && tab === "temporada" && (
        <section className="t-seccion t-fila">
          <div className="t-panel">
            <h2 className="t-panel__titulo">POSTRE DE TEMPORADA</h2>
            <label className="t-campo">
              <span>Nombre que aparece en el banner (vacío = ocultar)</span>
              <input value={temporada} onChange={(e) => setTemporada(e.target.value)} />
            </label>
            <div className="t-modal__acciones">
              <button className="t-btn" onClick={guardarTemporada}>GUARDAR</button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}

/* =====================  Página completa  ===================== */
export default function Catalogo({ rutas = RUTAS_POR_DEFECTO, admin = false }: { rutas?: Rutas; admin?: boolean }) {
  const esAdmin = admin;
  const { usuario, cargando: validandoSesion, salir } = useAuth();

  const [productos, setProductos] = useState<Postre[]>([]);
  const [temporada, setTemporada] = useState<string>("");
  const [carga, setCarga] = useState<Carga>("cargando");
  const [carrito, setCarrito] = useState<CarritoMap>(leerCarrito);
  // Si venía de iniciar sesión desde el pedido, se vuelve a abrir con su carrito intacto
  const [abierto, setAbierto] = useState<boolean>(() => usuario !== null && debeReabrir());

  const cargar = () => {
    Promise.all([api.postres(), api.temporada()])
      .then(([ps, t]) => {
        setProductos(ps);
        setTemporada(t);
        setCarga("listo");
      })
      .catch(() => setCarga("error"));
  };

  // La tienda se vuelve a cargar cada vez que se sale del panel de administración
  useEffect(() => {
    if (!esAdmin) cargar();
  }, [esAdmin]);

  useEffect(() => guardarCarrito(carrito), [carrito]);
  useEffect(() => quitarMarca(), []);

  const cantidad = Object.entries(carrito)
    .filter(([id]) => productos.some((p) => p.id === id))
    .reduce((a, [, n]) => a + n, 0);

  const anadir = (id: string) => setCarrito((c) => ({ ...c, [id]: (c[id] || 0) + 1 }));

  const crearPedido = async (d: DatosNuevoPedido): Promise<Pedido> => {
    const pedido = await api.crearPedido(d);
    setCarrito({});
    return pedido;
  };

  let contenido: ReactNode;
  if (esAdmin) {
    if (validandoSesion) contenido = <Mensaje>Cargando…</Mensaje>;
    else if (usuario?.rol !== "admin")
      contenido = (
        <Mensaje>
          <p>Esta sección es solo para administración. Entra con una cuenta de Google autorizada.</p>
          <div className="t-modal__acciones">
            <a className="t-btn" href={rutas.catalogo}>VOLVER</a>
            <button className="t-btn t-btn--claro" onClick={salir}>CAMBIAR CUENTA</button>
          </div>
        </Mensaje>
      );
    else contenido = <Admin />;
  } else if (carga === "cargando") {
    contenido = <Mensaje>Cargando postres…</Mensaje>;
  } else if (carga === "error") {
    contenido = (
      <Mensaje>
        <p>No pudimos cargar los postres. Revisa tu conexión e inténtalo de nuevo.</p>
        <button className="t-btn" onClick={() => { setCarga("cargando"); cargar(); }}>REINTENTAR</button>
      </Mensaje>
    );
  } else {
    contenido = (
      <>
        {temporada.trim() && <Banner titulo="POSTRE DE TEMPORADA:" texto={temporada} />}
        {productos.length === 0 && <Mensaje>Por ahora no hay postres disponibles.</Mensaje>}
        {productos.map((p) => (
          <TarjetaPostre key={p.id} p={p} onAnadir={() => anadir(p.id)} />
        ))}
      </>
    );
  }

  return (
    <div className="t-pagina">
      <div className="t-marco">
        <Nav rutas={rutas} cantidad={cantidad} onCarrito={() => setAbierto(true)} />
        {contenido}
      </div>

      {abierto && (
        <ModalPedido
          productos={productos}
          carrito={carrito}
          setCarrito={setCarrito}
          usuario={usuario}
          rutaLogin={rutas.login}
          onCrear={crearPedido}
          onCerrar={() => setAbierto(false)}
        />
      )}
    </div>
  );
}
