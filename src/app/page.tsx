import { getPeriodosDisponibles } from "@/lib/data/estado-costo-mensual";
import { DEFAULT_EMPRESA } from "@/lib/companies";
import { PageShell } from "@/components/page-shell";
import { EstadoTabla } from "@/components/estado-tabla";
import { ComparativoBarChart } from "@/components/charts/comparativo-bar-chart";
import { cargarCosto, columnasCosto, filasCosto, resumenCosto } from "@/lib/informe/costo";
import type { Period } from "@/lib/data/estado-costo-mensual";

export default async function Home({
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

  const datos = await cargarCosto(actual, empresa, "mensual");
  const filas = filasCosto(datos);
  const etiquetaA = `${datos.colA.arriba} ${datos.colA.abajo}`;
  const etiquetaB = `${datos.colB.arriba} ${datos.colB.abajo}`;

  return (
    <PageShell
      current="/"
      titulo="Estado del Costo de Producción y Ventas Mensual"
      subtitulo="Comparativo"
      periodos={periodos}
      actual={actual}
      empresa={empresa}
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm mb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-3">
          Resumen — {etiquetaA} vs {etiquetaB}
        </p>
        <ComparativoBarChart data={resumenCosto(filas)} labelActual={etiquetaA} labelAnterior={etiquetaB} />
      </div>
      <EstadoTabla compacto anchoMinimo={760} tituloConcepto="Mensual" columnas={columnasCosto(datos)} filas={filas} />
    </PageShell>
  );
}

