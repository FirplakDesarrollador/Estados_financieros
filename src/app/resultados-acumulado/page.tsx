import { getEstadoResultadosAcumulado } from "@/lib/data/estado-resultados-acumulado";
import { getPeriodosDisponibles } from "@/lib/data/estado-costo-mensual";
import { DEFAULT_EMPRESA } from "@/lib/companies";
import { PageShell } from "@/components/page-shell";
import { EstadoTabla } from "@/components/estado-tabla";
import { ComparativoBarChart } from "@/components/charts/comparativo-bar-chart";
import { columnasResultados, filasResultados, type PeriodoResultado } from "@/lib/informe/resultados";
import { nombreMes } from "@/lib/format";
import type { Period } from "@/lib/data/estado-costo-mensual";

export default async function ResultadosAcumuladoPage({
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

  // Mismas columnas que el Excel: acumulado del año, del año anterior y de hace dos años.
  const [data, dataAnioAnt] = await Promise.all([
    getEstadoResultadosAcumulado(actual, empresa),
    getEstadoResultadosAcumulado({ anio: actual.anio - 1, mes: actual.mes }, empresa),
  ]);
  const mes = nombreMes(actual.mes);
  const tres: [PeriodoResultado, PeriodoResultado, PeriodoResultado] = [
    { mes, anio: actual.anio, valores: data.valores.actual },
    { mes, anio: actual.anio - 1, valores: data.valores.anterior },
    { mes, anio: actual.anio - 2, valores: dataAnioAnt.valores.anterior },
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
      current="/resultados-acumulado"
      titulo="Estado de Resultado Integral Acumulado"
      subtitulo={`Comparativo contra el mismo periodo de ${actual.anio - 1} y ${actual.anio - 2}`}
      periodos={periodos}
      actual={actual}
      empresa={empresa}
      ancho
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm mb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-3">
          Acumulado {actual.anio} vs {actual.anio - 1}
        </p>
        <ComparativoBarChart data={chart} labelActual={`Acum. ${actual.anio}`} labelAnterior={`Acum. ${actual.anio - 1}`} />
      </div>
      <EstadoTabla
        conCodigo
        tituloConcepto="Acumulado"
        columnas={columnasResultados(tres, `Variación ${actual.anio}-${actual.anio - 1}`, `Variación ${actual.anio}-${actual.anio - 2}`)}
        filas={filasResultados(tres, empresa !== "firplak")}
        anchoMinimo={1150}
      />
    </PageShell>
  );
}
