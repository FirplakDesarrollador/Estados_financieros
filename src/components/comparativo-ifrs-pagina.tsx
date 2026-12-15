import { getComparativoIfrs } from "@/lib/data/comparativo-ifrs";
import { getPeriodosDisponibles } from "@/lib/data/estado-costo-mensual";
import { getEmpresa, type SingleEmpresaId } from "@/lib/companies";
import type { EmpresaApi } from "@/lib/reporting-api";
import { PageShell } from "./page-shell";
import { ComparativoIfrsArbol } from "./comparativo-ifrs-arbol";
import { nombreMes } from "@/lib/format";

// Módulo Comparativo Local vs IFRS de una empresa (cada empresa tiene su propia página).
export async function ComparativoIfrsPagina({
  current,
  empresa,
  empresaApi,
  params,
}: {
  current: string;
  empresa: SingleEmpresaId;
  empresaApi: EmpresaApi;
  params: { anio?: string; mes?: string };
}) {
  const now = new Date();
  const periodos = await getPeriodosDisponibles(empresa);
  const actual =
    params.anio && params.mes
      ? { anio: Number(params.anio), mes: Number(params.mes) }
      : periodos[0] ?? { anio: now.getFullYear(), mes: now.getMonth() + 1 };
  const data = await getComparativoIfrs(actual, empresaApi);

  const cargado = data.cargadoEn
    ? new Date(data.cargadoEn).toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "medium", timeStyle: "short" })
    : null;

  return (
    <PageShell
      current={current}
      titulo={`Comparativo Local vs IFRS — ${getEmpresa(empresa).nombreCorto}`}
      subtitulo={`Del 1 de enero al ${nombreMes(actual.mes)} ${actual.anio}${cargado ? ` · Datos cargados ${cargado}` : ""}`}
      periodos={periodos}
      actual={actual}
      empresa={empresa}
      selectorEmpresa={false}
      exportar={false}
      ancho
    >
      <ComparativoIfrsArbol nodos={data.nodos} inicialResultados={data.inicialResultados} />
      <p className="mt-3 text-[11px] text-slate-400">
        Se revisa el saldo al cierre en las cuentas de balance (1, 2, 3) y el movimiento del año en las de
        resultado (4 a 7), que no deben tener saldo inicial: si lo traen, se marca como alerta. Naturaleza: clases
        1, 5, 6, 7 y 8 débito; 2, 3, 4 y 9 crédito. Correctoras del activo (depreciación,
        deterioro, provisiones, amortización) crédito; devoluciones en ventas débito; cuentas de orden por contra al
        revés. Sin evaluar: 36, 37, 59, 3910, traslados y el IVA 2408 distinto del generado. Saldos menores a $1.000
        no generan alerta.
      </p>
    </PageShell>
  );
}
