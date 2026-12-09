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
export function getBalanceMes(anio: number, mes: number, empresa: EmpresaApi): Promise<BalanceApiResponse> {
  return memorizado(`balance|${anio}|${mes}|${empresa}`, () => apiGet("/api/v1/balance", { anio, mes, empresa }));
}

// Débito, crédito y saldo por cuenta de las cuentas 14 y 74 entre dos fechas (yyyy-mm-dd, inclusive).
export function getCuentas1474PorCuenta(desde: string, hasta: string, empresa: EmpresaApi): Promise<CuentaApiTotals[]> {
  return memorizado(`cuentas1474|${desde}|${hasta}|${empresa}`, async () => {
    const res = await apiGet<Cuentas1474ApiResponse>("/api/v1/cuentas-14-74", {
      empresa,
      fechaDesde: desde,
      fechaHasta: hasta,
      pageSize: 1,
    });
    return res.summary.byAccount;
  });
}
