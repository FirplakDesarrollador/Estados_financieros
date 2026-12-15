import { getBalanceTercerosPagina, TERCEROS_POR_PAGINA, type BalanceTerceroRow, type EmpresaApi } from "@/lib/reporting-api";
import type { Period } from "./fuente";
import { finDeMes } from "./comparativo-ifrs";
import { contraNaturaleza, esCuentaDeResultado, naturalezaDe, saldoARevisar, type Naturaleza } from "./naturaleza";

// Validación de cuentas por tercero: saldo de cada cuenta auxiliar por tercero (proveedores y empleados)
// y alerta cuando va contra la naturaleza de la cuenta. Las reglas de naturaleza son las mismas del
// comparativo Local vs IFRS (src/lib/data/naturaleza.ts).
//
// Balance (1, 2, 3): saldo al cierre del mes. Resultados (4 a 7): movimiento del año, con saldo inicial 0.
// El saldo inicial por tercero de esas cuentas no se suma ni se alerta: el cierre anual de SAP no queda
// por tercero, así que en Firplak unas 17.000 filas lo traen y taparían las demás alertas.

// El disponible (11) no se evalúa: en este reporte solo vienen las líneas de caja y bancos que tienen
// tercero (los pagos), así que su saldo por tercero no representa nada.
const NO_EVALUADAS = ["11"];

export type TerceroConAlerta = Pick<
  BalanceTerceroRow,
  "code" | "nit" | "name" | "group" | "openingBalance" | "debit" | "credit" | "closingBalance"
>;

export type CuentaConAlertas = {
  cuenta: string;
  nombre: string;
  naturaleza: Naturaleza;
  saldoCuenta: number; // suma de todos los terceros de la cuenta
  tercerosCuenta: number;
  terceros: TerceroConAlerta[]; // solo los que tienen alerta, del saldo más grande al más chico
};

export type ValidacionTerceros = {
  desde: string;
  hasta: string;
  filasEvaluadas: number;
  cuentas: CuentaConAlertas[]; // ordenadas por cuenta
  gruposTercero: string[];
  cargadoEn: string | null;
};

export async function getValidacionTerceros(periodo: Period, empresa: EmpresaApi): Promise<ValidacionTerceros> {
  const desde = `${periodo.anio}-01-01`;
  const hasta = finDeMes(periodo);
  const primera = await getBalanceTercerosPagina(desde, hasta, empresa, 1);

  // Las filas vienen ordenadas por cuenta: las páginas que solo tienen cuentas no evaluadas (el
  // disponible va primero) no se piden.
  const filasAlInicioSinEvaluar = primera.summary.byAccount
    .filter((a) => NO_EVALUADAS.some((p) => a.account.startsWith(p)))
    .reduce((t, a) => t + a.rows, 0);
  const paginas: number[] = [];
  for (let p = 2; p <= primera.pagination.totalPages; p++) {
    if (p * TERCEROS_POR_PAGINA > filasAlInicioSinEvaluar) paginas.push(p);
  }
  const resto = await Promise.all(paginas.map((p) => getBalanceTercerosPagina(desde, hasta, empresa, p)));
  const filas = [primera, ...resto].flatMap((r) => r.rows);

  const porCuenta = new Map(primera.summary.byAccount.map((a) => [a.account, a]));
  const cuentas = new Map<string, CuentaConAlertas>();
  let filasEvaluadas = 0;
  for (const f of filas) {
    if (NO_EVALUADAS.some((p) => f.account.startsWith(p))) continue;
    const nat = naturalezaDe(f.account, f.accountName);
    if (!nat) continue;
    filasEvaluadas++;
    const resultado = esCuentaDeResultado(f.account);
    const saldo = saldoARevisar(f.account, f);
    if (!contraNaturaleza(saldo, nat)) continue;
    let c = cuentas.get(f.account);
    if (!c) {
      const total = porCuenta.get(f.account);
      c = {
        cuenta: f.account,
        nombre: f.accountName,
        naturaleza: nat,
        saldoCuenta: total ? saldoARevisar(f.account, total) : 0,
        tercerosCuenta: total?.rows ?? 0,
        terceros: [],
      };
      cuentas.set(f.account, c);
    }
    c.terceros.push({
      code: f.code,
      nit: f.nit,
      name: f.name,
      group: f.group,
      openingBalance: resultado ? 0 : f.openingBalance,
      debit: f.debit,
      credit: f.credit,
      closingBalance: saldo,
    });
  }

  const lista = [...cuentas.values()].sort((a, b) => (a.cuenta < b.cuenta ? -1 : 1));
  for (const c of lista) c.terceros.sort((a, b) => Math.abs(b.closingBalance) - Math.abs(a.closingBalance));

  return {
    desde,
    hasta,
    filasEvaluadas,
    cuentas: lista,
    gruposTercero: primera.filterOptions.groups,
    cargadoEn: primera.loadedAt,
  };
}
