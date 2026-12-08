/* Cliente de la API de Bliss Desserts.
   Variable de entorno (Vite): VITE_API_URL, por ejemplo http://localhost:3000 */

export const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

/* =====================  Tipos  ===================== */
export type EstadoPedido =
  | "pendiente_pago"
  | "pagado"
  | "en_preparacion"
  | "listo_para_entrega"
  | "entregado"
  | "cancelado";

export const ESTADOS: { valor: EstadoPedido; etiqueta: string }[] = [
  { valor: "pendiente_pago", etiqueta: "Pendiente de pago" },
  { valor: "pagado", etiqueta: "Pagado" },
  { valor: "en_preparacion", etiqueta: "En preparación" },
  { valor: "listo_para_entrega", etiqueta: "Listo para entrega" },
  { valor: "entregado", etiqueta: "Entregado" },
  { valor: "cancelado", etiqueta: "Cancelado" },
];

export interface Usuario {
  id: string;
  nombre: string;
  correo: string;
  telefono: string | null;
  rol: "cliente" | "admin";
}

export interface Postre {
  id: string;
  nombre: string;
  descripcion: string;
  precio: number;
  imagen: string;
  visible: boolean;
}
export type DatosPostre = Omit<Postre, "id">;

export interface ItemPedido {
  id: number;
  postre_id: string | null;
  nombre: string;
  precio: number;
  cantidad: number;
}

export interface Pedido {
  id: string;
  nombre_cliente: string;
  telefono: string;
  fecha_entrega: string; // AAAA-MM-DD
  punto_entrega: string;
  notas: string;
  estado: EstadoPedido;
  total: number;
  creado_en: string;
  items: ItemPedido[];
}

export interface DatosNuevoPedido {
  nombre: string;
  telefono: string;
  fecha_entrega: string;
  punto_entrega: string;
  notas: string;
  items: { postre_id: string; cantidad: number }[];
}
export type CambiosPedido = Partial<Pick<Pedido, "estado" | "fecha_entrega" | "punto_entrega">>;

export interface RespuestaAuth {
  token: string;
  usuario: Usuario;
}

/* La BD devuelve los precios como texto ("60.00"); aquí los pasamos a número */
type PostreCrudo = Omit<Postre, "precio"> & { precio: string };
type PedidoCrudo = Omit<Pedido, "total" | "items"> & {
  total: string;
  items: (Omit<ItemPedido, "precio"> & { precio: string })[];
};
const aPostre = (p: PostreCrudo): Postre => ({ ...p, precio: Number(p.precio) });
const aPedido = (p: PedidoCrudo): Pedido => ({
  ...p,
  total: Number(p.total),
  items: p.items.map((i) => ({ ...i, precio: Number(i.precio) })),
});

/* =====================  Sesión (token)  ===================== */
const CLAVE_TOKEN = "bliss_token";

export function obtenerToken(): string | null {
  try {
    return localStorage.getItem(CLAVE_TOKEN);
  } catch {
    return null;
  }
}

export function guardarToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(CLAVE_TOKEN, token);
    else localStorage.removeItem(CLAVE_TOKEN);
  } catch {
    /* sin almacenamiento disponible: la sesión durará solo mientras la pestaña siga abierta */
  }
}

/* =====================  Peticiones  ===================== */
export class ErrorApi extends Error {
  estado: number;
  constructor(mensaje: string, estado: number) {
    super(mensaje);
    this.estado = estado;
  }
}

export const mensajeError = (e: unknown): string => (e instanceof Error ? e.message : "Ocurrió un error");

async function pedir<T>(ruta: string, opciones: { metodo?: string; cuerpo?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opciones.cuerpo !== undefined) headers["Content-Type"] = "application/json";
  const token = obtenerToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${ruta}`, {
      method: opciones.metodo ?? "GET",
      headers,
      body: opciones.cuerpo !== undefined ? JSON.stringify(opciones.cuerpo) : undefined,
    });
  } catch {
    throw new ErrorApi("No se pudo conectar con el servidor", 0);
  }
  if (res.status === 204) return undefined as T;
  const datos: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const mensaje = (datos as { error?: string }).error ?? "Error del servidor";
    throw new ErrorApi(mensaje, res.status);
  }
  return datos as T;
}

/* =====================  API  ===================== */
export const api = {
  // Autenticación
  registro: (d: { nombre: string; correo: string; telefono: string }) =>
    pedir<RespuestaAuth>("/auth/registro", { metodo: "POST", cuerpo: d }),
  google: (credential: string) => pedir<RespuestaAuth>("/auth/google", { metodo: "POST", cuerpo: { credential } }),
  yo: () => pedir<Usuario>("/yo"),

  // Postres
  postres: async () => (await pedir<PostreCrudo[]>("/postres")).map(aPostre),
  postresAdmin: async () => (await pedir<PostreCrudo[]>("/admin/postres")).map(aPostre),
  crearPostre: async (d: DatosPostre) => aPostre(await pedir<PostreCrudo>("/postres", { metodo: "POST", cuerpo: d })),
  editarPostre: async (id: string, d: DatosPostre) =>
    aPostre(await pedir<PostreCrudo>(`/postres/${id}`, { metodo: "PUT", cuerpo: d })),
  borrarPostre: (id: string) => pedir<void>(`/postres/${id}`, { metodo: "DELETE" }),

  // Postre de temporada (banner)
  temporada: async () => (await pedir<{ temporada: string }>("/temporada")).temporada,
  guardarTemporada: async (temporada: string) =>
    (await pedir<{ temporada: string }>("/temporada", { metodo: "PUT", cuerpo: { temporada } })).temporada,

  // Pedidos
  crearPedido: async (d: DatosNuevoPedido) =>
    aPedido(await pedir<PedidoCrudo>("/pedidos", { metodo: "POST", cuerpo: d })),
  pedidos: async () => (await pedir<PedidoCrudo[]>("/pedidos")).map(aPedido),
  actualizarPedido: async (id: string, c: CambiosPedido) =>
    aPedido(await pedir<PedidoCrudo>(`/pedidos/${id}`, { metodo: "PATCH", cuerpo: c })),
  borrarPedido: (id: string) => pedir<void>(`/pedidos/${id}`, { metodo: "DELETE" }),
};
