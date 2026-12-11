import Link from "next/link";
import type { Period } from "@/lib/data/estado-costo-mensual";
import { DEFAULT_EMPRESA, type EmpresaId } from "@/lib/companies";
import { MainNav } from "./main-nav";
import { PeriodoSelector } from "./periodo-selector";
import { EmpresaSelector } from "./empresa-selector";
import { ExportButton } from "./export-button";
import { ActualizarDatosButton } from "./actualizar-datos-button";
import { signOut } from "@/app/actions";

export function PageShell({
  current,
  titulo,
  subtitulo,
  periodos,
  actual,
  empresa,
  backHref,
  ancho = false,
  selectorEmpresa = true,
  exportar = true,
  children,
}: {
  // Módulos de una sola empresa (p. ej. Local vs IFRS) ocultan el selector de empresa y el Excel de Junta.
  selectorEmpresa?: boolean;
  exportar?: boolean;
  // Páginas con tablas anchas (p. ej. Situación Financiera lado a lado) usan casi todo el ancho de pantalla.
  ancho?: boolean;
  current: string;
  titulo: string;
  subtitulo?: string;
  periodos: Period[];
  actual: Period;
  empresa?: EmpresaId;
  backHref?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-8 py-4">
        <h1 className="text-sm font-semibold text-slate-500">Estados Financieros</h1>
        <form action={signOut}>
          <button type="submit" className="text-sm text-slate-500 hover:text-slate-800">
            Cerrar sesión
          </button>
        </form>
      </header>

      <MainNav current={current} anio={actual.anio} mes={actual.mes} empresa={empresa} />

      <main className={`mx-auto ${ancho ? "max-w-[1800px] px-4 lg:px-6" : "max-w-6xl px-8"} py-10`}>
        {backHref && (
          <Link
            href={backHref}
            className="mb-6 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"
          >
            ← Volver
          </Link>
        )}
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">{titulo}</h2>
            {subtitulo && <p className="text-sm text-slate-500">{subtitulo}</p>}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {selectorEmpresa && <EmpresaSelector actual={empresa ?? DEFAULT_EMPRESA} />}
            <ActualizarDatosButton />
            {exportar && <ExportButton anio={actual.anio} mes={actual.mes} empresa={empresa ?? DEFAULT_EMPRESA} />}
            <PeriodoSelector periodos={periodos} actual={actual} />
          </div>
        </div>

        {children}
      </main>
    </div>
  );
}
