import { Suspense } from "react";
import { getValidacionTerceros } from "@/lib/data/validacion-terceros";
import { textoCorte } from "@/lib/data/comparativo-ifrs";
import { getPeriodosDisponibles } from "@/lib/data/estado-costo-mensual";
import { getEmpresa, type SingleEmpresaId } from "@/lib/companies";
import type { Period } from "@/lib/data/fuente";
import type { EmpresaApi } from "@/lib/reporting-api";
import { PageShell } from "./page-shell";
import { ValidacionTercerosTabla } from "./validacion-terceros-tabla";

// Módulo Validación cuentas x tercero de una empresa (cada empresa tiene su propia página).
export async function ValidacionTercerosPagina({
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

  return (
    <PageShell
      current={current}
      titulo={`Validación cuentas x tercero — ${getEmpresa(empresa).nombreCorto}`}
      subtitulo={`Terceros con saldo contrario a la naturaleza de la cuenta · Movimientos del ${textoCorte(actual)} (no incluye fechas posteriores)`}
      periodos={periodos}
      actual={actual}
      empresa={empresa}
      selectorEmpresa={false}
      exportar={false}
      ancho
    >
      {/* Traer todos los terceros toma unos segundos (Firplak: ~34 páginas de la API); el marco de la
          página se muestra de una vez y la tabla llega cuando termina. */}
      <Suspense
        key={`${actual.anio}-${actual.mes}`}
        fallback={
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
            Cargando los saldos por tercero… puede tardar hasta un minuto.
          </div>
        }
      >
        <Contenido periodo={actual} empresaApi={empresaApi} />
      </Suspense>
      <p className="mt-3 text-[11px] text-slate-400">
        Fuente: balance de terceros de SAP (proveedores y empleados; suma todas las áreas de valoración). No se evalúa el
        disponible (11). Cuentas de balance (1, 2, 3): saldo al cierre. Cuentas de resultado (4 a 7): movimiento del año, sin
        saldo inicial (el cierre anual de SAP no queda por tercero). Naturaleza: la misma regla del comparativo Local vs IFRS — clases 1, 5, 6, 7 y 8 débito; 2, 3, 4
        y 9 crédito; correctoras del activo crédito; devoluciones en ventas débito; sin evaluar 36, 37, 59, 3910,
        traslados y el IVA 2408 distinto del generado. Saldos menores a $1.000 no generan alerta.
      </p>
    </PageShell>
  );
}

async function Contenido({ periodo, empresaApi }: { periodo: Period; empresaApi: EmpresaApi }) {
  const data = await getValidacionTerceros(periodo, empresaApi);
  const cargado = data.cargadoEn
    ? new Date(data.cargadoEn).toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "medium", timeStyle: "short" })
    : null;
  return (
    <>
      {cargado && <p className="mb-3 text-xs text-slate-500">Última carga desde SAP: {cargado}</p>}
      <ValidacionTercerosTabla cuentas={data.cuentas} gruposTercero={data.gruposTercero} filasEvaluadas={data.filasEvaluadas} />
    </>
  );
}
