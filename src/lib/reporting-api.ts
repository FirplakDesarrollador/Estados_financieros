import { cookies } from "next/headers";

// Cliente de la Reporting API de Firplak (repositorio firplak-reporting-api). Los datos salen de
// Planos_Symphony.dbo.Informe_balance e Informe_cuentas_14_74, que actualizan los jobs del SQL Server
// Agent todos los días a las 5:00. Solo corre en el servidor: el token nunca llega al navegador.

export type BalanceApiRow = {
  code: string;
  level: number;
  lvl1: string;
  lvl2: string | null;
  lvl3: string | null;
  lvl4: string | null;
  account: string | null;
  name: string;
  openingBalance: number;
  debit: number;
  credit: number;
  monthBalance: number;
  closingBalance: number;
  date: string;
};

type BalanceApiResponse = {
  period: { year: number; month: number };
  rows: BalanceApiRow[];
  previousYear: { period: { year: number; month: number }; rows: BalanceApiRow[] };
  periods: Array<{ year: number; month: number }>;
  loadedAt: string | null;
};

export type CuentaApiTotals = { account: string; name: string; debit: number; credit: number; balance: number; rows: number };

type Cuentas1474ApiResponse = {
  summary: { debit: number; credit: number; balance: number; rows: number; byAccount: CuentaApiTotals[] };
  loadedAt: string | null;
};

// Como mucho estas consultas a la vez: el informe de Excel pide decenas de meses y, todas juntas,
// la API empieza a fallar desde Vercel.
const MAX_SIMULTANEAS = 6;
let enCurso = 0;
const enEspera: Array<() => void> = [];

async function conTurno<T>(tarea: () => Promise<T>): Promise<T> {
  if (enCurso >= MAX_SIMULTANEAS) await new Promise<void>((resolve) => enEspera.push(resolve));
  enCurso++;
  try {
    return await tarea();
  } finally {
    enCurso--;
    enEspera.shift()?.();
  }
}

// Caché en memoria por unos minutos. Reemplaza a cache() de React, que solo funciona al renderizar
// páginas: en la ruta del Excel no evitaba nada y la misma consulta se repetía decenas de veces.
// Los datos se cargan una vez al día (5:00), así que unos minutos no dejan cifras viejas.
const TTL_MS = 5 * 60 * 1000;
const memo = new Map<string, { vence: number; valor: Promise<unknown> }>();

// Botón "Actualizar datos": al terminar una actualización, la ruta /api/actualizar vacía esta caché (en su
// instancia) y guarda en la cookie COOKIE_VERSION_DATOS la hora de fin. La versión va en la clave, así que ese
// usuario ve los datos nuevos aunque otra instancia del servidor (Vercel) tenga en caché los anteriores.
export const COOKIE_VERSION_DATOS = "ef_datos";

export function limpiarCache() {
  memo.clear();
}

async function versionDatos() {
  try {
    return (await cookies()).get(COOKIE_VERSION_DATOS)?.value ?? "";
  } catch {
    // Fuera de una petición (sin cookies) se usa la caché sin versión.
    return "";
  }
}

function memorizado<T>(clave: string, cargar: () => Promise<T>): Promise<T> {
  const ahora = Date.now();
  const previo = memo.get(clave);
  if (previo && previo.vence > ahora) return previo.valor as Promise<T>;
  const valor = cargar();
  memo.set(clave, { vence: ahora + TTL_MS, valor });
  // Si falla no se guarda, para que el siguiente intento vuelva a consultar.
  valor.catch(() => memo.delete(clave));
  return valor;
}

async function apiGet<T>(path: string, params: Record<string, string | number>): Promise<T> {
  try {
    return await conTurno(() => apiGetUnaVez<T>(path, params));
  } catch {
    // Un reintento: los fallos de la API suelen ser momentáneos.
    return conTurno(() => apiGetUnaVez<T>(path, params));
  }
}

async function apiGetUnaVez<T>(path: string, params: Record<string, string | number>): Promise<T> {
  const base = process.env.REPORTING_API_URL?.trim().replace(/\/+$/, "");
  const token = process.env.REPORTING_API_TOKEN?.trim();
  if (!base || !token) {
    throw new Error("Faltan REPORTING_API_URL o REPORTING_API_TOKEN en el entorno");
  }

  const url = new URL(base + path);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) {
    // Sin el cuerpo completo: la API ya responde sin detalles internos.
    throw new Error(`Reporting API ${res.status} en ${path}`);
  }
  return res.json() as Promise<T>;
}

// Empresas que tiene la API (parámetro empresa de los dos endpoints).
export type EmpresaApi = "firplak" | "viventta";

// Un mes del balance (todos los niveles) y el mismo mes del año anterior.
export async function getBalanceMes(anio: number, mes: number, empresa: EmpresaApi): Promise<BalanceApiResponse> {
  const version = await versionDatos();
  return memorizado(`balance|${anio}|${mes}|${empresa}|${version}`, () => apiGet("/api/v1/balance", { anio, mes, empresa }));
}

// Débito, crédito y saldo por cuenta de las cuentas 14 y 74 entre dos fechas (yyyy-mm-dd, inclusive).
export async function getCuentas1474PorCuenta(desde: string, hasta: string, empresa: EmpresaApi): Promise<CuentaApiTotals[]> {
  const version = await versionDatos();
  return memorizado(`cuentas1474|${desde}|${hasta}|${empresa}|${version}`, async () => {
    const res = await apiGet<Cuentas1474ApiResponse>("/api/v1/cuentas-14-74", {
      empresa,
      fechaDesde: desde,
      fechaHasta: hasta,
      pageSize: 1,
    });
    return res.summary.byAccount;
  });
}

/* ───────────── Botón "Actualizar datos" ─────────────
   La API deja una solicitud y el SQL Server Agent la atiende (cada minuto): corre la carga incremental de
   cuentas 14 y 74 y balance de las dos empresas. Sin caché: el estado cambia mientras se espera. */

export type EstadoActualizacion = "pendiente" | "en_curso" | "ok" | "error";

export type SolicitudActualizacion = {
  id: number;
  requestedBy: string | null;
  requestedAt: string | null;
  status: EstadoActualizacion;
  startedAt: string | null;
  finishedAt: string | null;
  message: string | null;
};

function apiConfig() {
  const base = process.env.REPORTING_API_URL?.trim().replace(/\/+$/, "");
  const token = process.env.REPORTING_API_TOKEN?.trim();
  if (!base || !token) throw new Error("Faltan REPORTING_API_URL o REPORTING_API_TOKEN en el entorno");
  return { base, token };
}

export async function solicitarActualizacion(usuario: string | null) {
  const { base, token } = apiConfig();
  const res = await fetch(`${base}/api/v1/estados-financieros/actualizar`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ usuario }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Reporting API ${res.status} al solicitar la actualización`);
  return (await res.json()) as { request: SolicitudActualizacion; created: boolean };
}

export async function consultarActualizacion(id?: number) {
  const { base, token } = apiConfig();
  const url = new URL(`${base}/api/v1/estados-financieros/actualizacion`);
  if (id) url.searchParams.set("id", String(id));
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) throw new Error(`Reporting API ${res.status} al consultar la actualización`);
  return (await res.json()) as {
    request: SolicitudActualizacion | null;
    loadedAt: { firplak: string | null; viventta: string | null };
  };
}

/* ───────────── Balance Local e IFRS (comparativo) ─────────────
   Saldos por cuenta auxiliar entre dos fechas según el área de valoración de SAP. Ver
   docs/balances-local-ifrs-terceros.md. */

export type AreaValoracion = "local" | "ifrs";

export type BalanceAreaRow = {
  account: string;
  name: string;
  openingBalance: number;
  debit: number;
  credit: number;
  periodMovement: number;
  closingBalance: number;
};

export type BalanceAreaResponse = {
  company: string;
  area: AreaValoracion;
  period: { from: string; to: string };
  rows: BalanceAreaRow[];
  loadedAt: string | null;
};

export async function getBalanceArea(
  area: AreaValoracion,
  desde: string,
  hasta: string,
  empresa: EmpresaApi,
): Promise<BalanceAreaResponse> {
  const version = await versionDatos();
  return memorizado(`area|${area}|${desde}|${hasta}|${empresa}|${version}`, () =>
    apiGet<BalanceAreaResponse>("/api/v1/balance-area", { area, fechaDesde: desde, fechaHasta: hasta, empresa }),
  );
}

/* ───────────── Balance por tercero (proveedores) ─────────────
   Saldos por cuenta auxiliar y tercero entre dos fechas, paginado de a 1000 filas. Ver
   docs/balances-local-ifrs-terceros.md. */

type TotalesPeriodo = { openingBalance: number; debit: number; credit: number; periodMovement: number; closingBalance: number };

export type BalanceTerceroRow = TotalesPeriodo & {
  account: string;
  accountName: string;
  code: string;
  nit: string | null;
  name: string;
  group: string | null;
};

export type BalanceTercerosResponse = {
  company: string;
  period: { from: string; to: string };
  rows: BalanceTerceroRow[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  summary: TotalesPeriodo & { rows: number; byAccount: Array<TotalesPeriodo & { account: string; name: string; rows: number }> };
  filterOptions: { groups: string[] };
  loadedAt: string | null;
};

export const TERCEROS_POR_PAGINA = 1000;

export async function getBalanceTercerosPagina(
  desde: string,
  hasta: string,
  empresa: EmpresaApi,
  pagina: number,
): Promise<BalanceTercerosResponse> {
  const version = await versionDatos();
  return memorizado(`terceros|${desde}|${hasta}|${empresa}|${pagina}|${version}`, () =>
    apiGet<BalanceTercerosResponse>("/api/v1/balance-terceros", {
      fechaDesde: desde,
      fechaHasta: hasta,
      empresa,
      page: pagina,
      pageSize: TERCEROS_POR_PAGINA,
    }),
  );
}
