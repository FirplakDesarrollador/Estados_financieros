import { getEstadoResultadosMensual } from "@/lib/data/estado-resultados-mensual";
import { getPeriodosDisponibles } from "@/lib/data/estado-costo-mensual";
import { DEFAULT_EMPRESA } from "@/lib/companies";
import { PageShell } from "@/components/page-shell";
import { EstadoTabla } from "@/components/estado-tabla";
import { ComparativoBarChart } from "@/components/charts/comparativo-bar-chart";
import { columnasResultados, filasResultados, type PeriodoResultado } from "@/lib/informe/resultados";
import { nombreMes } from "@/lib/format";
import type { Period } from "@/lib/data/estado-costo-mensual";

export default async function ResultadosMensualPage({
  searchParams,
}: {
  searchParams: Promise<{ anio?: string; mes?: string; empresa?: string }>;
}) {
  const params = await searchParams;
  const now = new Date();
  const empresa = params.empresa ?? DEFAULT_EMPRESA;
  const periodos = await getPeriodosDisponibles(empresa);
  const actual: Period = params.anio && params.mes
    ? { anio: Number(params.anio), mes: Number(params.mes) }
    : periodos[0] ?? { anio: now.getFullYear(), mes: now.getMonth() + 1 };

  // Mismas columnas que el Excel: mes actual, mes anterior y mismo mes del año anterior.
  const anioAnt: Period = { anio: actual.anio - 1, mes: actual.mes };
  const [data, dataAnioAnt] = await Promise.all([
    getEstadoResultadosMensual(actual, empresa),
    getEstadoResultadosMensual(anioAnt, empresa),
  ]);
  const pm = data.periodoAnterior;
  const abr = (p: Period) => `${nombreMes(p.mes).slice(0, 3)} ${p.anio}`;
  const tres: [PeriodoResultado, PeriodoResultado, PeriodoResultado] = [
    { mes: nombreMes(actual.mes), anio: actual.anio, valores: data.valores.actual },
    { mes: nombreMes(pm.mes), anio: pm.anio, valores: data.valores.anterior },
    { mes: nombreMes(actual.mes), anio: anioAnt.anio, valores: dataAnioAnt.valores.actual },
  ];

  const a = data.valores.actual, b = data.valores.anterior;
  const chart = [
    { name: "Ventas Netas", actual: a.totalVentasNetas, anterior: b.totalVentasNetas },
    { name: "Costo de Ventas", actual: a.totalCostoVentas, anterior: b.totalCostoVentas },
    { name: "Ut. Bruta", actual: a.utilidadBrutaVentas, anterior: b.utilidadBrutaVentas },
    { name: "Ut. Operacional", actual: a.utilidadOperacional, anterior: b.utilidadOperacional },
    { name: "Ut. Periodo", actual: a.utilidadPeriodo, anterior: b.utilidadPeriodo },
  ];

  return (
    <PageShell
      current="/resultados-mensual"
      titulo="Estado de Resultado Integral Mensual"
      subtitulo="Comparativo"
      periodos={periodos}
      actual={actual}
      empresa={empresa}
      ancho
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm mb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-3">
          {nombreMes(actual.mes)} {actual.anio} vs {nombreMes(pm.mes)} {pm.anio}
        </p>
        <ComparativoBarChart
          data={chart}
          labelActual={`${nombreMes(actual.mes)} ${actual.anio}`}
          labelAnterior={`${nombreMes(pm.mes)} ${pm.anio}`}
        />
      </div>
      <EstadoTabla
        conCodigo
        tituloConcepto="Mensual"
        columnas={columnasResultados(tres, `Var. ${abr(actual)} - ${abr(pm)}`, `Var. ${abr(actual)} - ${abr(anioAnt)}`)}
        filas={filasResultados(tres, empresa !== "firplak")}
        anchoMinimo={1150}
      />
    </PageShell>
  );
}
