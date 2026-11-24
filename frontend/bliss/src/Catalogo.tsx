import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import "./Catalogo.css";

/* =====================  Tipos  ===================== */
interface Producto {
  id: string;
  nombre: string;
  descripcion: string;
  precio: number;
  imagen: string;
  visible: boolean;
}

interface ItemPedido {
  id: string;
  nombre: string;
  precio: number;
  cant: number;
}

interface Pedido {
  id: string;
  creado: number;
  estado: string;
  nombre: string;
  telefono: string;
  fecha: string;
  punto: string;
  notas: string;
  items: ItemPedido[];
  total: number;
}

type DatosPedido = Omit<Pedido, "id" | "creado" | "estado">;
type FormPedido = Pick<Pedido, "nombre" | "telefono" | "fecha" | "punto" | "notas">;
type FormProducto = Omit<Producto, "id" | "precio"> & { id: string | null; precio: number | string };
type CarritoMap = Record<string, number>;
type Pestana = "productos" | "pedidos" | "temporada";

interface Config {
  temporada: string;
}
interface Rutas {
  inicio: string;
  catalogo: string;
  contacto: string;
}

/* =====================  Configuración  ===================== */
const CLAVE_PRODUCTOS = "bliss_productos";
const CLAVE_PEDIDOS = "bliss_pedidos";
const CLAVE_CONFIG = "bliss_config";
const WHATSAPP = "520000000000"; // ← cambia por tu número (con lada de país)
const ESTADOS: string[] = ["Pendiente de pago", "Pagado", "En preparación", "Listo para entrega", "Entregado", "Cancelado"];
const LOREM =
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Maecenas massa lorem, efficitur vel efficitur sit amet, rutrum ut nibh.";

const INICIALES: Producto[] = [
  { id: "p1", nombre: "BUÑUELOS: 6 piezas", descripcion: LOREM, precio: 60, imagen: "", visible: true },
  { id: "p2", nombre: "BUÑUELOS: 12 piezas", descripcion: LOREM, precio: 105, imagen: "", visible: true },
];

const VACIO: FormProducto = { id: null, nombre: "", descripcion: "", precio: "", imagen: "", visible: true };
const RUTAS_POR_DEFECTO: Rutas = { inicio: "/", catalogo: "/catalogo", contacto: "/contacto" };

/* =====================  Utilidades  ===================== */
function leer<T>(clave: string, def: T): T {
  try {
    const v = localStorage.getItem(clave);
    return v ? (JSON.parse(v) as T) : def;
  } catch {
    return def;
  }
}

function guardar(clave: string, valor: unknown): void {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    alert("No se pudo guardar: el almacenamiento del navegador está lleno.");
  }
}

const nuevoId = (): string => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

const dinero = (n: number | string): string =>
  "$" + Number(n).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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

function useHash(): string {
  const [h, setH] = useState<string>(window.location.hash);
  useEffect(() => {
    const f = () => setH(window.location.hash);
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return h;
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
        <a className="t-nav__pill" href={rutas.contacto}>CONTACTO</a>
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

/* =====================  Tienda (lo que ve el cliente)  ===================== */
function TarjetaPostre({ p, onAnadir }: { p: Producto; onAnadir: () => void }) {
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
  productos: Producto[];
  carrito: CarritoMap;
  setCarrito: (c: CarritoMap) => void;
  onCrear: (d: DatosPedido) => void;
  onCerrar: () => void;
}

function ModalPedido({ productos, carrito, setCarrito, onCrear, onCerrar }: ModalPedidoProps) {
  const [form, setForm] = useState<FormPedido>({ nombre: "", telefono: "", fecha: "", punto: "", notas: "" });
  const [listo, setListo] = useState<{ total: number; nombre: string } | null>(null);

  const items: ItemPedido[] = Object.entries(carrito)
    .map(([id, cant]): ItemPedido | null => {
      const p = productos.find((x) => x.id === id);
      return p ? { id, nombre: p.nombre, precio: p.precio, cant } : null;
    })
    .filter((i): i is ItemPedido => i !== null);

  const total = items.reduce((a, i) => a + i.precio * i.cant, 0);
  const minimo = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);

  const cambiar = (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [e.target.name]: e.target.value });

  const mover = (id: string, d: number) => {
    const n = (carrito[id] || 0) + d;
    const c = { ...carrito };
    if (n <= 0) delete c[id];
    else c[id] = n;
    setCarrito(c);
  };

  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onCrear({ ...form, items, total });
    setListo({ total, nombre: form.nombre });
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
                        {i.cant}
                        <button type="button" onClick={() => mover(i.id, 1)}>+</button>
                      </span>
                      <b>{dinero(i.precio * i.cant)}</b>
                    </li>
                  ))}
                  <li className="t-modal__total"><span>Total</span><b>{dinero(total)}</b></li>
                </ul>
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
                <div className="t-modal__acciones">
                  <button className="t-btn" id="btnReservar" type="submit">RESERVAR</button>
                  <button className="t-btn t-btn--claro" type="button" onClick={onCerrar}>CERRAR</button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* =====================  Administración (CRUD)  ===================== */
interface AdminProps {
  productos: Producto[];
  setProductos: (p: Producto[]) => void;
  pedidos: Pedido[];
  setPedidos: (p: Pedido[]) => void;
  config: Config;
  setConfig: (c: Config) => void;
}

function Admin({ productos, setProductos, pedidos, setPedidos, config, setConfig }: AdminProps) {
  const [tab, setTab] = useState<Pestana>("productos");
  const [form, setForm] = useState<FormProducto>(VACIO);

  const cambiar = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
  };

  const guardarProducto = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const datos: Producto = { ...form, id: form.id ?? nuevoId(), precio: parseFloat(String(form.precio)) };
    if (form.id) setProductos(productos.map((p) => (p.id === form.id ? datos : p)));
    else setProductos([...productos, datos]);
    setForm(VACIO);
  };

  const eliminarProducto = (id: string) => {
    if (window.confirm("¿Eliminar este postre?")) setProductos(productos.filter((p) => p.id !== id));
  };

  const actualizarPedido = (id: string, campos: Partial<Pedido>) =>
    setPedidos(pedidos.map((o) => (o.id === id ? { ...o, ...campos } : o)));

  const eliminarPedido = (id: string) => {
    if (window.confirm("¿Eliminar este pedido?")) setPedidos(pedidos.filter((o) => o.id !== id));
  };

  const subirFoto = (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    if (archivo) reducirImagen(archivo, (img) => setForm((f) => ({ ...f, imagen: img })));
  };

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
        </span>
      </section>

      {tab === "productos" && (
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

      {tab === "pedidos" &&
        (pedidos.length === 0 ? (
          <section className="t-seccion t-fila"><div className="t-panel"><p className="t-modal__txt">Aún no hay pedidos.</p></div></section>
        ) : (
          [...pedidos].reverse().map((o) => (
            <section className="t-seccion t-fila" key={o.id}>
              <div className="t-panel">
                <h2 className="t-panel__titulo">{o.nombre} · {dinero(o.total)}</h2>
                <p className="t-modal__txt">
                  Tel. {o.telefono} · Creado {new Date(o.creado).toLocaleString("es-MX")}
                  {o.notas ? ` · Notas: ${o.notas}` : ""}
                </p>
                <ul className="t-modal__lista">
                  {o.items.map((i) => (
                    <li key={i.id}><span>{i.cant} × {i.nombre}</span><b>{dinero(i.precio * i.cant)}</b></li>
                  ))}
                </ul>
                <div className="t-dos">
                  <label className="t-campo"><span>Fecha de entrega</span><input type="date" value={o.fecha} onChange={(e) => actualizarPedido(o.id, { fecha: e.target.value })} /></label>
                  <label className="t-campo"><span>Punto medio</span><input value={o.punto} onChange={(e) => actualizarPedido(o.id, { punto: e.target.value })} /></label>
                </div>
                <label className="t-campo">
                  <span>Estado</span>
                  <select value={o.estado} onChange={(e) => actualizarPedido(o.id, { estado: e.target.value })}>
                    {ESTADOS.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </label>
                <div className="t-modal__acciones">
                  <a className="t-btn t-btn--sm" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${String(o.telefono).replace(/\D/g, "")}`}>CONTACTAR</a>
                  <button className="t-btn t-btn--sm t-btn--claro" onClick={() => eliminarPedido(o.id)}>ELIMINAR</button>
                </div>
              </div>
            </section>
          ))
        ))}

      {tab === "temporada" && (
        <section className="t-seccion t-fila">
          <div className="t-panel">
            <h2 className="t-panel__titulo">POSTRE DE TEMPORADA</h2>
            <label className="t-campo">
              <span>Nombre que aparece en el banner (vacío = ocultar)</span>
              <input value={config.temporada} onChange={(e) => setConfig({ ...config, temporada: e.target.value })} />
            </label>
          </div>
        </section>
      )}
    </>
  );
}

/* =====================  Página completa  ===================== */
export default function Catalogo({ rutas = RUTAS_POR_DEFECTO }: { rutas?: Rutas }) {
  const hash = useHash();
  const [productos, setProductos] = useState<Producto[]>(() => leer<Producto[]>(CLAVE_PRODUCTOS, INICIALES));
  const [pedidos, setPedidos] = useState<Pedido[]>(() => leer<Pedido[]>(CLAVE_PEDIDOS, []));
  const [config, setConfig] = useState<Config>(() => leer<Config>(CLAVE_CONFIG, { temporada: "Buñuelos" }));
  const [carrito, setCarrito] = useState<CarritoMap>({});
  const [abierto, setAbierto] = useState<boolean>(false);

  useEffect(() => guardar(CLAVE_PRODUCTOS, productos), [productos]);
  useEffect(() => guardar(CLAVE_PEDIDOS, pedidos), [pedidos]);
  useEffect(() => guardar(CLAVE_CONFIG, config), [config]);

  const cantidad = Object.values(carrito).reduce((a, b) => a + b, 0);
  const anadir = (id: string) => setCarrito((c) => ({ ...c, [id]: (c[id] || 0) + 1 }));

  const crearPedido = (d: DatosPedido) => {
    setPedidos((o) => [...o, { id: nuevoId(), creado: Date.now(), estado: ESTADOS[0], ...d }]);
    setCarrito({});
  };

  return (
    <div className="t-pagina">
      <div className="t-marco">
        <Nav rutas={rutas} cantidad={cantidad} onCarrito={() => setAbierto(true)} />

        {hash === "#admin" ? (
          <Admin
            productos={productos} setProductos={setProductos}
            pedidos={pedidos} setPedidos={setPedidos}
            config={config} setConfig={setConfig}
          />
        ) : (
          <>
            {config.temporada.trim() && <Banner titulo="POSTRE DE TEMPORADA:" texto={config.temporada} />}
            {productos.filter((p) => p.visible).map((p) => (
              <TarjetaPostre key={p.id} p={p} onAnadir={() => anadir(p.id)} />
            ))}
          </>
        )}
      </div>

      {abierto && (
        <ModalPedido
          productos={productos}
          carrito={carrito}
          setCarrito={setCarrito}
          onCrear={crearPedido}
          onCerrar={() => setAbierto(false)}
        />
      )}
    </div>
  );
}